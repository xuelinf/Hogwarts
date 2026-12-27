"""Exercise packaging independently of the large world data."""
import hashlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT/'tools'))
import assets


class ArchiveTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.work = Path(tmp.name)
        self.dest = self.work / 'data'
        self.packs = []
        for key, name in [('base', 'campus.json'), ('bc7', 'craft/bptc/table.json')]:
            content = b'{"campus":1}'
            mem = io.BytesIO()
            with ZipFile(mem, 'w') as pack:
                pack.writestr(name, content)
            raw = mem.getvalue()
            sha = hashlib.sha256(raw).hexdigest()
            archive = key+'-'+sha[:12]+'.zip'
            (self.work / archive).write_bytes(raw)
            files = [[name, len(content), hashlib.sha256(content).hexdigest()]]
            self.packs.append(dict(key=key, optional=key=='bc7', archive=archive,
                                   bytes=len(raw), sha256=sha, files=files))
        lock = dict(id='demo', files=2, schema=1, digest=assets.release_hash(self.packs), packs=self.packs)
        path = self.work / 'lock.json'
        path.write_text(json.dumps(lock))
        self.lock = assets.read_lock(path)

    def task(self, mode, gpu=False):
        assets.process(self.lock, self.dest, mode, self.work, gpu)

    def test_install_resume_and_gpu(self):
        self.task('install')
        self.task('install')
        self.task('verify')
        self.assertFalse((self.dest/'demo/craft').exists())
        self.task('install', True)
        self.task('verify', True)
        self.assertTrue(json.loads((self.dest/'demo/ready.json').read_text())['gpu'])

    def test_integrity(self):
        arc = self.work/self.packs[0]['archive']
        arc.write_bytes(arc.read_bytes()[:-4])
        with self.assertRaises(ValueError):
            self.task('install')
        self.assertFalse((self.dest/'demo/ready.json').exists())

    def test_preserves_local_edits(self):
        self.task('install')
        file = self.dest/'demo/campus.json'
        file.write_bytes(b'local')
        with self.assertRaises(ValueError):
            self.task('install')
        self.assertEqual(file.read_bytes(), b'local')

    def test_rebuilds_incomplete_or_stale_markers(self):
        self.task('install', True)
        base = self.dest / 'demo'
        for name, bad in [('packs/base.json', '{"id":"previous","key":"base"}'),
                          ('packs/bc7.json', '{"id":"demo","key":"other"}'),
                          ('gpu.json', '{"id":"demo","format":"other"}'),
                          ('ready.json', json.dumps(dict(assets.ready(self.lock), gpu=1))),
                          ('ready.json', '{"id":')]:
            with self.subTest(name=name):
                (base / name).write_text(bad, encoding='utf-8')
                with self.assertRaisesRegex(ValueError, name):
                    self.task('verify')
                self.task('install')
                self.task('verify', True)

    def test_stale_gpu_marker_cannot_enable_missing_data(self):
        self.task('install')
        base = self.dest / 'demo'
        (base / 'gpu.json').write_text('{"id":"demo","format":"bc7"}')
        self.task('install')
        self.assertIs(json.loads((base / 'ready.json').read_text())['gpu'], False)
        self.task('verify')
        with self.assertRaises(ValueError):
            self.task('verify', True)
        self.task('install', True)
        (base / 'craft/bptc/table.json').write_bytes(b'local changes')
        with self.assertRaisesRegex(ValueError, 'table.json'):
            self.task('verify')
        self.task('install')
        self.assertIs(json.loads((base / 'ready.json').read_text())['gpu'], False)
        self.assertEqual((base / 'craft/bptc/table.json').read_bytes(), b'local changes')

    def test_interrupted_publication_preserves_previous_marker(self):
        self.task('install')
        base = self.dest / 'demo'
        prior = (base / 'ready.json').read_bytes()
        with patch.object(assets.json, 'dump', side_effect=OSError('write interrupted')):
            with self.assertRaises(OSError):
                assets.marker(base.resolve(), 'ready.json', dict(assets.ready(self.lock), gpu=True))
        self.assertEqual((base / 'ready.json').read_bytes(), prior)
        self.assertEqual(list(base.glob('ready.json.*.tmp')), [])
        self.task('verify')

    def test_manifest(self):
        record = assets.read_lock(ROOT / 'assets.lock.json')
        self.assertGreater(record['files'], 0)
        for name in ['../file', 'data/../../file', 'craft/a\\b', 'data/sub:C', '/data/file', 'game/walls.wasm']:
            self.assertFalse(assets.valid_path(name))


if __name__ == '__main__':
    unittest.main()
