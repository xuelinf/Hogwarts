/**
 * An ordered Build surface and seven vertex-group Hooks animated by the original boat controls.
 * Full-precision samples for the moving vertices only. The rest of each indexed mesh stays shared.
 */
import * as T from 'three';
import { MeshoptDecoder } from '../vendor/meshoptimizer/meshopt_decoder.mjs';

async function read(campus,path,binary=false) {
  const r=await fetch(campus.url(path));
  if (!r.ok) throw new Error('Missing modification cache '+path);
  return binary?r.arrayBuffer():r.json();
}
function geometry(group,id) {
  const node=group.children.find(n=>n.userData.uid===id);
  if (!node?.isMesh || !node.geometry.index) throw new Error('Incompatible surface '+id);
  return node.geometry;
}
async function writing(campus,group) {
  const keys=await read(campus,'data/ink.json');
  const items=Object.entries(keys).map(([id,key])=>{
    const g=geometry(group,id);
    g.userData.dynamicSurface=true;
    if(g.index.count!==key.counts.at(-1))throw new Error('Ink order '+id);
    return {g,...key};
  });
  return frame=>{
    const t=Math.floor(frame+1e-6);
    for(const {g,first,counts} of items)g.setDrawRange(0,t<first?0:counts[Math.min(t-first,counts.length-1)]);
  };
}
async function moorings(campus,group) {
  const {items,vertices,frames,file}=await read(campus,'data/mooring.json');
  const buf=new Uint8Array(vertices*frames*24);
  const raw=new Uint8Array(await read(campus,file,true));
  await MeshoptDecoder.ready;
  MeshoptDecoder.decodeVertexBuffer(buf,vertices*frames,24,raw);
  const values=new Float32Array(buf.buffer);
  for (const item of items) {
    const g=geometry(group,item.id);
    const p=g.attributes.position,n=g.attributes.normal;
    if(p.count!==427 || n.count!==p.count) throw new Error('Mooring topology '+item.id);
    g.userData.dynamicSurface=true;
    p.setUsage(T.DynamicDrawUsage);n.setUsage(T.DynamicDrawUsage);
    g.boundingBox=new T.Box3(new T.Vector3().fromArray(item.lo),new T.Vector3().fromArray(item.hi));
    g.boundingSphere=g.boundingBox.getBoundingSphere(new T.Sphere());
    item.p=p;item.n=n;
  }
  let last=-1;
  return frame=>{
    if (frame===last) return;
    last=frame;
    const a=Math.floor(frame)-1,t=frame-1-a;
    let k=a*6;
    for(const {indices,p,n} of items) {
      for(const i of indices) {
        if(t===0){
          p.setXYZ(i,values[k],values[k+1],values[k+2]);
          n.setXYZ(i,values[k+3],values[k+4],values[k+5]);
        } else {
          const u=1-t;
          p.setXYZ(i,values[k]*u+values[k+6]*t,values[k+1]*u+values[k+7]*t,values[k+2]*u+values[k+8]*t);
          n.setXYZ(i,values[k+3]*u+values[k+9]*t,values[k+4]*u+values[k+10]*t,values[k+5]*u+values[k+11]*t);
        }
        k+=frames*6;
      }
      p.needsUpdate=true;n.needsUpdate=true;
    }
  };
}
export function bindModifiers(campus,segment) {
  if(segment.id==='I08')return writing(campus,segment.group);
  if(segment.id==='L05')return moorings(campus,segment.group);
  return null;
}
