"""Local-only preview for a static Three.js folder. No dependencies or network requests."""
import argparse, errno, functools, pathlib, subprocess, sys, threading, webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, unquote
ROOT = pathlib.Path(__file__).resolve().parent

class Assets(SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    versioned = False
    extensions_map = dict(SimpleHTTPRequestHandler.extensions_map)
    extensions_map.update({'.js':'text/javascript','.mjs':'text/javascript','.glb':'model/gltf-binary',
        '.hdr':'image/vnd.radiance','.f32':'application/octet-stream','.wasm':'application/wasm'})
    def translate_path(self,url):
        name=pathlib.Path(super().translate_path(url))
        if name.exists() or (ROOT/'vendor').exists():return str(name)
        if ROOT not in name.parents:return str(name)
        other=ROOT.parent/'校园自由漫游'/name.relative_to(ROOT)
        return str(other if other.exists() else name)
    def end_headers(self):
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Cache-Control','no-cache' if self.versioned else 'no-store')
        super().end_headers()
    def send_head(self):
        self.versioned = False
        host=self.headers.get('Host','').split(':')[0]
        parts=unquote(urlsplit(self.path).path).replace('\\', '/').lstrip('/').split('/')
        if any(p.startswith('.') for p in parts) or parts[0].lower() in ('packs','bin','tools','launcher','tests'):
            self.send_error(403);return
        name=pathlib.Path(self.translate_path(self.path)).resolve()
        if ROOT in name.parents and any(p.startswith('.') for p in name.relative_to(ROOT).parts):
            self.send_error(403);return
        if host not in ('127.0.0.1','localhost') or (name!=ROOT and ROOT not in name.parents and not (not (ROOT/'vendor').exists() and ROOT.parent/'校园自由漫游' in name.parents)):
            self.send_error(403);return
        # Only immutable payloads have a versioned URL. An older build on
        # the same port must not reuse scripts or readiness records by date.
        self.versioned = (len(parts) >= 3 and parts[0] == 'assets'
                          and parts[2] not in ('ready.json', 'gpu.json', 'packs'))
        if not self.versioned and 'If-Modified-Since' in self.headers:
            del self.headers['If-Modified-Since']
        return super().send_head()
    def list_directory(self, path):self.send_error(404)
    def log_message(self,fmt,*args):
        if len(args)>1 and str(args[1])[:1] in ('4','5'):super().log_message(fmt,*args)
class Local(ThreadingHTTPServer):
    request_queue_size=96
    def handle_error(self,request,client_address):
        if not isinstance(sys.exc_info()[1], (BrokenPipeError,ConnectionResetError,ConnectionAbortedError)):
            super().handle_error(request,client_address)
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--port',type=int,default=0)
    parser.add_argument('--no-open',action='store_true')
    pages={'campus':'','check':'game/check.html'}
    parser.add_argument('--page',choices=list(pages),default='campus')
    args=parser.parse_args()
    handler=functools.partial(Assets,directory=str(ROOT))
    try:
        local=Local(('127.0.0.1',args.port),handler)
    except OSError as error:
        if error.errno!=errno.EADDRINUSE:raise
        local=Local(('127.0.0.1',0),handler)
    with local as server:
        url='http://127.0.0.1:%d/'%server.server_port+pages[args.page]
        print('\n  '+url+'\n  Ctrl+C to quit\n',flush=True)
        def launch():
            if sys.platform=='darwin' and pathlib.Path('/Applications/Google Chrome.app').exists():
                if subprocess.run(['open','-a','Google Chrome',url]).returncode==0:return
            webbrowser.open(url)
        if not args.no_open:threading.Timer(.35,launch).start()
        try:server.serve_forever()
        except KeyboardInterrupt:pass
