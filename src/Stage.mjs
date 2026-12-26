/** Node-only static data staging. Does not write to, import, or recompress the original models. */
import {constants,createReadStream} from 'node:fs';
import {readFile,copyFile,stat,writeFile,realpath,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {dirname,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const names=['vendor/meshoptimizer/LICENSE.md','vendor/three-mesh-bvh/LICENSE','vendor/three/LICENSE'];
async function hash(path){
  const h=createHash('sha256');
  for await(const buf of createReadStream(path))h.update(buf);
  return h.digest('hex');
}
export async function stage(root,keys,dir,dry=false){
  const base=await realpath(fileURLToPath(root));
  const items=new Map(),target=resolve(dir);
  const json=async name=>JSON.parse(await readFile(await file(name),'utf8'));
  async function file(name) {
    if(!/^[a-zA-Z0-9_/\.\-]+$/.test(name)||name.split('/').includes('..'))throw Error('Invalid input name '+name);
    const path=await realpath(resolve(base,name));
    if(!path.startsWith(base+sep))throw Error('Not in package '+name);
    return path;
  }
  async function add(name){
    if(items.has(name))return;
    const input=await file(name);
    items.set(name,{input,size:(await stat(input)).size});
  }
  function put(name,data){
    const text=JSON.stringify(data)+'\n';
    items.set(name,{text,size:Buffer.byteLength(text)});
  }
  const m=await json('campus.json'),selected=new Set();
  for(const key of keys) {
    const preset=Object.hasOwn(m.presets,key)?m.presets[key]:null;
    const z=m.zones.find(z=>z.id.toLowerCase()===key.toLowerCase());
    if(!preset&&!z)throw Error('未知分区或组合 '+key);
    for(const id of preset??[z.id])selected.add(id);
  }
  if(!selected.size)throw Error('请指定分区或组合，例如 library、hall 或 H05');
  m.zones=m.zones.filter(z=>selected.has(z.id));
  m.presets=Object.fromEntries(Object.entries(m.presets).filter(([name,ids])=>name!=='all'&&ids.every(id=>selected.has(id))));
  m.presets.all=m.zones.map(z=>z.id);
  m.selection=keys;
  for(const key of Object.keys(m.counts))m.counts[key]=m.zones.reduce((s,z)=>s+(z[key]||0),0);
  for(const z of m.zones){
    await add(z.file);
    for(const n of z.textures)await add('textures/'+n);
  }
  const objects=(await json(m.data.objects)).filter(x=>selected.has(x.zone));
  put(m.data.objects,objects);
  if(objects.length!==m.counts.nodes)throw Error('Object count mismatch');
  const rec=(await json(m.data.receivers)).filter(x=>selected.has(x.zone));
  put(m.data.receivers,rec);
  for(const r of rec)await add(r.file);
  for(const name of Object.values(m.data))await add(name);
  const fixed=['CREDITS.md',...names,...Object.values(m.sky),...Object.values(m.reflections),
    (await json(m.data.artwork)).file,'data/ground.deflate','data/floor.deflate','data/edges.deflate','data/energy.f32',
    'data/light_color.f32','data/light_matrix.f32','data/emission.f32'];
  if(selected.has('L08')||selected.has('L09'))fixed.push('data/canopy.f32');
  if(selected.has('I08'))fixed.push('data/ink.json');
  if(selected.has('L05'))fixed.push('data/mooring.meshopt','data/mooring.json');
  for(const name of fixed)await add(name);
  put('campus.json',m);
  const out={selection:keys,zones:m.presets.all,presets:Object.keys(m.presets),counts:m.counts,
    textures:[...items.keys()].filter(s=>s.startsWith('textures/')).length,bytes:[...items.values()].reduce((s,f)=>s+f.size,0),files:items.size,dry};
  if(dry)return out;
  await mkdir(dirname(target),{recursive:true});
  await mkdir(target,{recursive:false});
  const hashes=[];
  for(const [name,obj] of items){
    const path=resolve(target,name);
    if(!path.startsWith(target+sep))throw Error('Invalid destination');
    await mkdir(dirname(path),{recursive:true});
    if(obj.input)await copyFile(obj.input,path,constants.COPYFILE_EXCL);
    else await writeFile(path,obj.text,{flag:'wx'});
    const actual=await hash(path);
    const expected=obj.input?await hash(obj.input):createHash('sha256').update(obj.text).digest('hex');
    if(actual!==expected)throw Error('File mismatch '+name);
    hashes.push(actual+'  '+name);
  }
  await writeFile(resolve(target,'SHA256SUMS.txt'),hashes.sort().join('\n')+'\n',{flag:'wx'});
  return {...out,target};
}
