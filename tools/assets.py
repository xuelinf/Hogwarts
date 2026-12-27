#!/usr/bin/env python3
"""Install and verify campus data; Python 3.8+, no dependencies or network calls."""
import argparse
import hashlib
import json
import os
import re
import sys
from pathlib import Path, PurePosixPath
from zipfile import ZipFile, BadZipFile

ROOT = Path(__file__).resolve().parent.parent
BLOCK = 1024 * 1024
HEX = re.compile(r'[a-f0-9]{64}')
TAG = re.compile(r'[a-z0-9][a-z0-9_-]{0,72}')
CATEGORIES = {'audio', 'campus.json', 'craft', 'data', 'distant', 'levels',
              'lighting', 'navigation', 'sky', 'stream', 'textures', 'zones'}


def require(value, message):
    if not value:
        raise ValueError(message)


def valid_path(name):
    chunks = name.split('/')
    return (len(name) < 320 and chunks[0] in CATEGORIES
            and all(p and p.strip('. ') == p and not any(c in p for c in '\\:\0') for p in chunks)
            and PurePosixPath(name).as_posix() == name)


def release_hash(packs):
    lines = []
    for pack in packs:
        for name, size, sha in pack['files']:
            lines.append(f"{pack['key']}\t{name}\t{size}\t{sha}\n")
    return hashlib.sha256(''.join(sorted(lines)).encode()).hexdigest()


def read_lock(path):
    lock = json.loads(path.read_text(encoding='utf-8'))
    require(lock['schema'] == 1 and TAG.fullmatch(lock['id']), 'Unsupported release')
    require(HEX.fullmatch(lock['digest']), 'Invalid release hash')
    seen, names = set(), set()
    for p in lock['packs']:
        key = p['key']
        require(TAG.fullmatch(key) and key not in seen, 'Invalid pack key')
        seen.add(key)
        require(HEX.fullmatch(p['sha256']) and p['bytes'] > 0, 'Invalid archive digest')
        require(p['archive'] == key + '-' + p['sha256'][:12] + '.zip', 'Invalid archive path')
        require(p['files'] and isinstance(p['optional'], bool), 'Invalid pack')
        for name, size, sha in p['files']:
            require(valid_path(name) and size >= 0 and HEX.fullmatch(sha), 'Invalid asset ' + name)
            require(name.casefold() not in names, 'Duplicate destination ' + name)
            names.add(name.casefold())
    require('campus.json' in names and len(names) == lock['files'], 'Incomplete manifest')
    require(release_hash(lock['packs']) == lock['digest'], 'Asset lock does not match the file list')
    return lock


def digest(stream, target=None, length=None):
    h = hashlib.sha256()
    count = 0
    for block in iter(lambda: stream.read(BLOCK), b''):
        count += len(block)
        require(length is None or count <= length, 'Unexpected data in archive')
        h.update(block)
        if target is not None:
            target.write(block)
    require(length is None or count == length, 'Truncated file')
    return h.hexdigest()


def valid(path, size, sha):
    if not path.is_file() or path.stat().st_size != size:
        return False
    with path.open('rb') as stream:
        return digest(stream) == sha


def destination(base, name):
    path = base / name
    require(base in path.resolve().parents, f"Asset path leaves this release: {name}")
    return path


def read_marker(base, name):
    path = destination(base, name)
    try:
        record = json.loads(path.read_text(encoding='utf-8'))
    except (FileNotFoundError, UnicodeDecodeError, json.JSONDecodeError):
        return {}
    return record if isinstance(record, dict) else {}


def matches(record, expected):
    # JSON numbers and booleans differ in the web client, even when 1 == True.
    return record == expected and all(type(record[k]) is type(v) for k, v in expected.items())


def marker(base, name, record):
    # Derived metadata can be rebuilt after the payloads have been verified.
    # Publish complete records only, including on the first installation.
    if matches(read_marker(base, name), record):
        return
    path = destination(base, name)
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_name(path.name + '.' + os.urandom(6).hex() + '.tmp')
    out = temp.open('x', encoding='utf-8')
    try:
        with out:
            json.dump(record, out, separators=(',', ':'))
        temp.replace(path)
    finally:
        temp.unlink(missing_ok=True)


def install_pack(pack, source, dest):
    # A verified file from an interrupted install can be reused. Never replace
    # an existing file silently, even if a release was edited after extraction.
    missing = []
    for name, size, sha in pack['files']:
        path = destination(dest, name)
        if path.exists():
            require(valid(path, size, sha), f"Unexpected local file: {path}. Move it aside and retry.")
        else:
            missing.append((name, size, sha))
    if not missing:
        return
    archive = source / pack['archive']
    require(valid(archive, pack['bytes'], pack['sha256']), 'Missing or damaged pack: ' + archive.name)
    with ZipFile(archive) as z:
        require(sorted(z.namelist()) == sorted(row[0] for row in pack['files']),
                'Archive contents changed: ' + archive.name)
        for name, size, sha in missing:
            file = destination(dest, name)
            file.parent.mkdir(parents=True, exist_ok=True)
            require(z.getinfo(name).file_size == size, 'Wrong member size ' + name)
            temp = file.with_name(file.name + '.install-' + os.urandom(5).hex())
            with z.open(name) as inp, temp.open('xb') as out:
                require(digest(inp, out, size) == sha, 'Wrong member digest ' + name)
            require(not file.exists(), 'Installation conflict ' + name)
            temp.rename(file)


def ready(lock):
    return {k: lock[k] for k in ('id', 'files', 'digest')}


def process(lock, root, mode, source=None, gpu=False):
    base = (root / lock['id']).resolve()
    require(root.resolve() in base.parents, 'Release folder escaped assets directory')
    optional = [p for p in lock['packs'] if p['optional']]
    status = read_marker(base, 'ready.json') if mode == 'verify' else {}
    # Validate every group the browser is told to use.
    with_gpu = bool(optional) and (gpu or status.get('gpu') is True)
    selected = [p for p in lock['packs'] if with_gpu or not p['optional']]
    total = sum(p['bytes'] for p in selected)
    print(f"{lock['id']}  {len(selected)} packs  {total / 1e6:.1f} MB download")
    if mode == 'list':
        for p in lock['packs']:
            print(f"{p['bytes']/1e6:6.1f} MB  {p['archive']}" + ('  (optional BC7)' if p['optional'] else ''))
        return
    failures = []
    for p in selected:
        key = p['key']
        print(f"  {key}  {len(p['files'])} files", flush=True)
        if mode == 'install':
            install_pack(p, source, base)
        elif mode == 'verify':
            name = 'packs/' + key + '.json'
            if not matches(read_marker(base, name), {'id': lock['id'], 'key': key}):
                failures.append(name + ' missing or inconsistent')
            for name, size, sha in p['files']:
                if not valid(destination(base, name), size, sha):
                    failures.append(key + ' / ' + name)
        else:
            require(valid(source / p['archive'], p['bytes'], p['sha256']),
                    'Wrong file or checksum: ' + p['archive'])
    gpu_marker = {'id': lock['id'], 'format': 'bc7'}
    if mode == 'install':
        if optional and not gpu:
            # Preserve an existing complete BC7 installation on a base-only
            # retry. A leftover gpu.json by itself proves nothing.
            with_gpu = all(valid(destination(base, name), size, sha)
                           for p in optional for name, size, sha in p['files'])
        for p in lock['packs']:
            if with_gpu or not p['optional']:
                key = p['key']
                marker(base, 'packs/' + key + '.json', {'id': lock['id'], 'key': key})
        if with_gpu:
            marker(base, 'gpu.json', gpu_marker)
        marker(base, 'ready.json', dict(ready(lock), gpu=with_gpu))
    elif mode == 'verify':
        if not matches(status, dict(ready(lock), gpu=with_gpu)):
            failures.append('ready.json')
        if with_gpu and not matches(read_marker(base, 'gpu.json'), gpu_marker):
            failures.append('gpu.json')
        require(not failures, f"{len(failures)} missing or changed files\n" + '\n'.join(failures[:12]))
    print(f"Verified {len(selected)} packs. " + (str(base) if mode != 'check' else 'Archives OK'))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command', choices=('list', 'install', 'verify', 'check'))
    parser.add_argument('source', type=Path, nargs='?', help='Folder of ZIP packs, required for check/install')
    parser.add_argument('--gpu', action='store_true', help='Include the optional desktop BC7 pack set')
    parser.add_argument('--root', type=Path, default=ROOT / 'assets', help='Destination parent, defaults to ./assets')
    args = parser.parse_args()
    if args.command in ('install', 'check') and args.source is None:
        parser.error('Supply the folder containing the matching ZIP packs')
    lock = read_lock(ROOT / 'assets.lock.json')
    process(lock, args.root, args.command, args.source, args.gpu)


if __name__ == '__main__':
    try:
        main()
    except (OSError, BadZipFile, ValueError, KeyError, TypeError) as error:
        print('ERROR:', error, file=sys.stderr)
        sys.exit(1)
