"""Exercise packaging independently of the large world data."""
import hashlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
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

    def test_manifest(self):
        record = assets.read_lock(ROOT / 'assets.lock.json')
        self.assertGreater(record['files'], 0)
        for name in ['../file', 'data/../../file', 'craft/a\\b', 'data/sub:C', '/data/file', 'game/walls.wasm']:
            self.assertFalse(assets.valid_path(name))


if __name__ == '__main__':
    unittest.main()
