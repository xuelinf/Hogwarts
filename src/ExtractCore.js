/** Lossless prop extraction. Repack only the referenced buffers and source images, without a round trip through a renderer. */
import { MeshoptDecoder } from '../vendor/meshoptimizer/meshopt_decoder.mjs';

const gpu='EXT_mesh_gpu_instancing',compression='EXT_meshopt_compression';
const clon=x=>structuredClone(x);
const align=n=>(4-(n%4))%4;
async function read(url) {
  const r=await fetch(url);
  if(!r.ok)throw new Error('Missing file '+url);
  return r.arrayBuffer();
}
function assemble(doc,chunks,length){
  doc.buffers=[{byteLength:length}];
  const json=new TextEncoder().encode(JSON.stringify(doc)),padding=align(json.byteLength);
  const header=new Uint32Array([0x46546c67,2,28+json.byteLength+padding+length,json.byteLength+padding,0x4e4f534a]);
  const bin=new Uint32Array([length,0x004e4942]);
  return new Blob([header,json,new Uint8Array(padding).fill(32),bin,...chunks],{type:'model/gltf-binary'});
}

function anchor(input,selected,mode,pivot,{Box3,Vector3,Matrix4,Quaternion}) {
  if(mode==='world'||!pivot)return [0,0,0];
  if(mode==='pivot')return pivot;
  if(mode!=='auto'&&mode!=='base'&&mode!=='center')throw new RangeError('Unknown origin '+mode);
  const result=new Box3(),piece=new Box3(),mat=new Matrix4();
  for(const i of selected){
    const n=input.nodes[i];
    if(n.extensions?.[gpu])return pivot;
    mat.compose(new Vector3().fromArray(n.translation??[0,0,0]),new Quaternion().fromArray(n.rotation??[0,0,0,1]),new Vector3().fromArray(n.scale??[1,1,1]));
    for(const p of input.meshes[n.mesh].primitives){
      const a=input.accessors[p.attributes.POSITION];
      piece.min.fromArray(a.min);piece.max.fromArray(a.max);
      result.union(piece.applyMatrix4(mat));
    }
  }
  if(result.isEmpty())return pivot;
  const size=result.getSize(new Vector3());
  if(mode==='auto' && result.distanceToPoint(new Vector3().fromArray(pivot))<Math.max(.035,size.length()*.45))return pivot;
  const centre=result.getCenter(new Vector3());
  if(mode!=='center')centre.y=result.min.y;
  return centre.toArray();
}

/** Keep a single compressed zone in memory when browsing several props from the same set. */
export class ZoneBytes {
  constructor(reader=read){this.reader=reader}
  async read(url) {
    if(this.url!==url){this.clear();this.url=url;this.data=this.reader(url);}
    try{return await this.data;}catch(e){if(this.url===url)this.clear();throw e}
  }
  clear(){this.url=null;this.data=null}
}

/**
 * A geometry-preserving, self-contained GLB. Passing no uid exports a full zone.
 * With a uid, local origin is the authored pivot, except where origin:'world' is requested.
 * origin:'auto' keeps hinges intact and grounds outlying pivots. origin:'base' or 'center' also work on complete zones.
 * Passing instanceId selects the original scatter index, prior to frustum compaction.
 */
export async function extract(three,campus,zone,{uid=null,instanceId=null,family=true,origin=uid?'pivot':'world',cache:sourceCache=null}={}) {
  const meta=campus.meta.get(zone);
  if(!meta)throw new Error('Unknown zone '+zone);
  const url=campus.url(meta.file);
  const [src]=await Promise.all([sourceCache?sourceCache.read(url):(campus.bytes??read)(url),MeshoptDecoder.ready]);
  const v=new DataView(src);
  if(v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||src.byteLength!==meta.bytes)throw new Error('Invalid source GLB');
  const jsonLength=v.getUint32(12,true),offset=28+jsonLength;
  const input=JSON.parse(new TextDecoder().decode(new Uint8Array(src,20,jsonLength)));
  const roots=input.nodes, ids=roots.map((_,i)=>i);
  const index=uid?roots.findIndex(n=>n.extras?.uid===uid):-1;
  if(uid&&index<0)throw new Error('Missing node '+uid);
  let root=index;
  if(index>=0&&family) {
    for(let guard=0;guard<roots.length;guard++){
      const key=roots[root].extras.pivotParent;
      const parent=key?roots.findIndex(n=>n.extras.sourceName===key):-1;
      if(parent<0||parent===root)break;
      root=parent;
    }
  }
  const selected=new Set(uid?[root]:ids);
  if(uid&&family){
    // Empty flight controllers do not carry a mesh. Keep the sibling body and both wings.
    const ancestor=roots[root].extras?.pivotParent;
    if(ancestor)for(const j of ids)if(roots[j].extras?.pivotParent===ancestor)selected.add(j);
    let changes;
    do {
      changes=0;
      const names=new Set([...selected].map(i=>roots[i].extras.sourceName));
      for(const i of ids)if(!selected.has(i)&&names.has(roots[i].extras?.pivotParent)){
        selected.add(i);changes++;
      }
    } while(changes);
  }
  const doc={asset:{version:'2.0',generator:'SnowLeaf / campus component exporter'},scene:0,scenes:[{name:uid??zone,nodes:[]}],nodes:[],meshes:[],materials:[],bufferViews:[],accessors:[]};
  const chunks=[],cache=new Map(),views=new Map(),used=new Set(),required=new Set();
  let size=0;
  function addPart(buf,attr) {
    const id=doc.bufferViews.length;
    const bv={buffer:0,byteOffset:size,byteLength:buf.byteLength};
    if(attr?.target)bv.target=attr.target;
    if(attr?.byteStride)bv.byteStride=attr.byteStride;
    doc.bufferViews.push(bv);
    chunks.push(buf);
    size+=buf.byteLength;
    const pad=align(size);
    if(pad){chunks.push(new Uint8Array(pad));size+=pad;}
    return id;
  }
  function bytes(a){
    const idx=a.bufferView;
    const view=input.bufferViews[idx],opt=view.extensions[compression];
    if(!views.has(idx)){
      const dst=new Uint8Array(view.byteLength);
      MeshoptDecoder.decodeGltfBuffer(dst,opt.count,opt.byteStride,new Uint8Array(src,offset+(opt.byteOffset||0),opt.byteLength),opt.mode,opt.filter);
      views.set(idx,dst);
    }
    const start=a.byteOffset||0;
    return views.get(idx).subarray(start,start+a.count*opt.byteStride);
  }
  function single(accessor,at) {
    const a=input.accessors[accessor],block=bytes(a);
    if(!Number.isInteger(at)||at<0||at>=a.count)throw new RangeError('Instance outside original array');
    const w=a.type==='VEC4'?4:3;
    return Array.from(new Float32Array(block.buffer,block.byteOffset+at*w*4,w));
  }
  const pickInstance=uid&&roots[root].extensions?.[gpu]!=null&&instanceId!==null;
  const localPoint=pickInstance?single(roots[root].extensions[gpu].attributes.TRANSLATION,instanceId):roots[root]?.translation;
  const shift=anchor(input,selected,origin,localPoint||[0,0,0],three);
  doc.scenes[0].extras={source:zone,uid,translationRemoved:shift,origin,metresPerUnit:1,poseFrame:1198};
  function accessor(i,translate=false){
    const key=i+'/'+translate;
    if(cache.has(key))return cache.get(key);
    const a=clon(input.accessors[i]),old=input.bufferViews[a.bufferView];
    let block=bytes(a);
    if(translate&&shift.some(x=>x!==0)){
      block=block.slice();
      const f=new Float32Array(block.buffer);
      for(let j=0;j<f.length;j++)f[j]-=shift[j%3];
      delete a.min;delete a.max;
    }
    a.bufferView=addPart(block,old);a.byteOffset=0;
    const id=doc.accessors.push(a)-1;
    cache.set(key,id);return id;
  }
  const pendingImages=[],imageMap=new Map(),texMap=new Map(),matMap=new Map(),meshMap=new Map(),mapping=new Map();
  function texture(t) {
    if(!t)return;
    if(!texMap.has(t.index)){
      const d=clon(input.textures[t.index]);
      const id=d.source;
      if(!imageMap.has(id)){
        const uri=input.images[id].uri;
        const j=pendingImages.length;
        imageMap.set(id,j);pendingImages.push({j,uri,url:new URL(uri,url).href});
      }
      d.source=imageMap.get(id);
      doc.textures??=[];doc.samplers??=clon(input.samplers);
      texMap.set(t.index,doc.textures.push(d)-1);
    }
    t.index=texMap.get(t.index);
  }
  function material(index) {
    if(matMap.has(index))return matMap.get(index);
    const m=clon(input.materials[index]);
    const p=m.pbrMetallicRoughness;
    for(const t of [p?.baseColorTexture,p?.metallicRoughnessTexture,m.normalTexture,m.emissiveTexture,m.occlusionTexture])texture(t);
    for(const e of Object.keys(m.extensions??{}))used.add(e);
    const r=doc.materials.push(m)-1;
    matMap.set(index,r);return r;
  }
  function mesh(index){
    if(meshMap.has(index))return meshMap.get(index);
    const m=clon(input.meshes[index]);
    for(const p of m.primitives){
      p.material=material(p.material);
      p.indices=accessor(p.indices);
      for(const k in p.attributes)p.attributes[k]=accessor(p.attributes[k]);
      for(const target of p.targets??[])for(const k in target)target[k]=accessor(target[k]);
    }
    const r=doc.meshes.push(m)-1;meshMap.set(index,r);return r;
  }
  for(const i of selected) {
    const n=clon(roots[i]);
    if(n.extensions?.[gpu]) {
      const attrs=n.extensions[gpu].attributes;
      if(pickInstance&&i===root) {
        n.translation=single(attrs.TRANSLATION,instanceId);
        n.rotation=single(attrs.ROTATION,instanceId);
        n.scale=single(attrs.SCALE,instanceId);
        n.extras.sourceInstanceId=instanceId;n.extras.count=1;delete n.extensions;
      } else {
        for(const k in attrs) attrs[k]=accessor(attrs[k]);
        used.add(gpu);required.add(gpu);
      }
    }
    if(n.translation||shift.some(Boolean))n.translation=(n.translation??[0,0,0]).map((x,k)=>x-shift[k]);
    n.mesh=mesh(n.mesh);
    mapping.set(i,doc.nodes.length);doc.scenes[0].nodes.push(doc.nodes.length);doc.nodes.push(n);
  }
  for(const clip of input.animations??[]){
    const a={name:clip.name,channels:[],samplers:[]};
    for(const item of clip.channels) {
      if(!selected.has(item.target.node))continue;
      const ch=clon(item),sampler=clon(clip.samplers[ch.sampler]);
      ch.target.node=mapping.get(ch.target.node);
      sampler.input=accessor(sampler.input);
      sampler.output=accessor(sampler.output,ch.target.path==='translation');
      ch.sampler=a.samplers.push(sampler)-1;
      a.channels.push(ch);
    }
    if(a.channels.length){doc.animations??=[];doc.animations.push(a);}
  }
  if(used.size)doc.extensionsUsed=[...used];
  if(required.size)doc.extensionsRequired=[...required];
  for(const image of pendingImages){
    const raw=await (campus.bytes??read)(image.url);
    doc.images??=[];
    doc.images.push({name:image.uri.split('/').at(-1),mimeType:/\.png$/i.test(image.uri)?'image/png':'image/jpeg',bufferView:addPart(new Uint8Array(raw))});
  }
  return assemble(doc,chunks,size);
}
