/** Portable preview with Node's standard library. This service only accepts loopback requests. */
import { createServer } from 'node:http';
import { createReadStream, realpathSync, statSync, existsSync } from 'node:fs';
import { extname, join, sep, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { pipeline } from 'node:stream';

const root=realpathSync(dirname(fileURLToPath(import.meta.url)));
const argv=process.argv.slice(2);
const pages=new Map([['campus',''],['check','game/check.html']]);
const page=argv.includes('--page')?argv[argv.indexOf('--page')+1]:'campus';
if(!pages.has(page))throw Error('Unknown --page');
const port=argv.includes('--port')? Number(argv[argv.indexOf('--port')+1]):0;
if(!Number.isInteger(port)||port>65535||port<0) throw Error('Invalid --port');
const types={
 '.html':'text/html;charset=utf-8','.js':'text/javascript','.mjs':'text/javascript',
 '.json':'application/json','.css':'text/css','.hdr':'image/vnd.radiance',
 '.glb':'model/gltf-binary','.wasm':'application/wasm','.svg':'image/svg+xml',
 '.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.md':'text/plain;charset=utf-8',
 '.mp3':'audio/mpeg','.txt':'text/plain;charset=utf-8'
};
const loop='127.0.0.1';
const server=createServer((req,res)=>{
 const stop=c=>{res.writeHead(c).end()};
 if(!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host||''))return stop(403);
 if(!['GET','HEAD'].includes(req.method))return stop(405);
 let file,stat;
 try{
   const path=decodeURIComponent(new URL(req.url,'http://'+loop).pathname);
   if(path.includes('\\')||path.split('/').some(part=>part[0]==='.')||/^\/(?:packs|bin|tools|launcher|tests)(?:\/|$)/i.test(path))return stop(403);
   const name=path.endsWith('/')?'index.html':'';
   const origin=existsSync(join(root,path,name))||existsSync(join(root,'vendor'))?root:realpathSync(join(dirname(root),'校园自由漫游'));
   file=realpathSync(join(origin,path,name));
   if(!file.startsWith(origin+sep)||file.slice(origin.length+1).split(sep).some(part=>part[0]==='.'))return stop(403);
   stat=statSync(file);
   if(!stat.isFile())return stop(404);
 }catch{return stop(404)}
 res.writeHead(200,{
   'Content-Type':types[extname(file).toLowerCase()]||'application/octet-stream',
   'Content-Length':stat.size,'X-Content-Type-Options':'nosniff',
   'Cache-Control':'no-cache','Referrer-Policy':'no-referrer'
 });
 if(req.method==='HEAD')return res.end();
 pipeline(createReadStream(file),res,()=>{});
});
server.once('error',error=>{
 if(error.code!=='EADDRINUSE'||port===0)throw error;
 console.log('The port is in use. Opening a separate local session.');
 server.listen(0,loop);
});
server.listen(port,loop,()=>{
 const url='http://'+loop+':'+server.address().port+'/'+pages.get(page);
 console.log('\n  '+url+'\n  Ctrl+C to quit\n');
 if(!argv.includes('--no-open')){
   const [app,...args]=process.platform==='darwin'?(existsSync('/Applications/Google Chrome.app')?['open','-a','Google Chrome',url]:['open',url]):process.platform==='win32'?['rundll32.exe','url.dll,FileProtocolHandler',url]:['xdg-open',url];
   const p=spawn(app,args,{stdio:'ignore',detached:true,windowsHide:true});
   p.on('error',()=>console.log('Open '+url+' in a browser.'));
   p.unref();
 }
});
