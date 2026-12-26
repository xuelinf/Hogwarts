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


def marker(base, name, record):
    path = destination(base, name)
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        require(json.loads(path.read_text(encoding='utf-8')) == record, 'Marker mismatch: ' + name)
    else:
        with path.open('x', encoding='utf-8') as out:
            json.dump(record, out, separators=(',', ':'))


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
    selected = [p for p in lock['packs'] if gpu or not p['optional']]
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
            marker(base, 'packs/' + key + '.json', {'id': lock['id'], 'key': key})
        elif mode == 'verify':
            if not destination(base, 'packs/' + key + '.json').is_file():
                failures.append(key + ' marker missing')
            for name, size, sha in p['files']:
                if not valid(destination(base, name), size, sha):
                    failures.append(key + ' / ' + name)
        else:
            require(valid(source / p['archive'], p['bytes'], p['sha256']),
                    'Wrong file or checksum: ' + p['archive'])
    if mode == 'install':
        if gpu:
            marker(base, 'gpu.json', {'id': lock['id'], 'format': 'bc7'})
        status = ready(lock)
        status['gpu'] = (base / 'gpu.json').is_file()
        where = destination(base, 'ready.json')
        if where.exists():
            prior = json.loads(where.read_text(encoding='utf-8'))
            require(all(prior.get(k) == v for k, v in ready(lock).items()), 'Release marker mismatch')
            if prior != status:
                temp = destination(base, 'ready-' + os.urandom(6).hex() + '.tmp')
                with temp.open('x', encoding='utf-8') as output:
                    json.dump(status, output, separators=(',', ':'))
                temp.replace(where)
        else:
            marker(base, 'ready.json', status)
    elif mode == 'verify':
        status = destination(base, 'ready.json')
        record = json.loads(status.read_text()) if status.is_file() else {}
        if any(record.get(k) != v for k, v in ready(lock).items()) or (gpu and not record.get('gpu')):
            failures.append('ready.json')
        if gpu and not destination(base, 'gpu.json').is_file():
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
