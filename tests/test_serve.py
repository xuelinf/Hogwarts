"""Exercise the local preview handler in memory, without opening a port."""
import io
import sys
import tempfile
import unittest
from http.client import HTTPMessage
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import serve


class LocalPreviewTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve() / '校园 Walk'
        self.root.mkdir()

    def request(self, path):
        file = self.root / (path or 'index.html')
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(b'older build')
        handler = serve.Assets.__new__(serve.Assets)
        handler.directory = str(self.root)
        handler.path = '/' + path
        handler.command = 'GET'
        handler.request_version = 'HTTP/1.1'
        handler.requestline = 'GET ' + handler.path + ' HTTP/1.1'
        handler.headers = HTTPMessage()
        handler.headers['Host'] = '127.0.0.1:59749'
        handler.headers['If-Modified-Since'] = 'Thu, 01 Jan 2099 00:00:00 GMT'
        handler.wfile = io.BytesIO()
        with patch.object(serve, 'ROOT', self.root):
            stream = handler.send_head()
            if stream is not None:
                with stream:
                    handler.wfile.write(stream.read())
        return handler.wfile.getvalue()

    def test_rollback_ignores_cached_page_and_marker_dates(self):
        for path in ('', 'site.config.js', 'game/Edition.js', 'vendor/runtime.mjs', 'campus.json',
                     'assets/demo/ready.json', 'assets/demo/packs/base.json', 'assets/demo/gpu.json'):
            with self.subTest(path=path):
                response = self.request(path)
                self.assertIn(b'200 OK', response)
                self.assertIn(b'Cache-Control: no-store', response)
                self.assertTrue(response.endswith(b'older build'))

    def test_versioned_payload_keeps_conditional_requests(self):
        response = self.request('assets/demo/zones/C01.glb')
        self.assertIn(b'304 Not Modified', response)
        self.assertIn(b'Cache-Control: no-cache', response)
