// A second index stream for distant, opaque, stationary table settings.
// Lift the positions and tangent frames to world space just once and collect
// only the vertices needed by the coarser index lists. Each original dish
// keeps its independent culling, LOD and full-resolution mesh up close.
import * as T from 'three';
const first=4;
const v=new T.Vector3(),nm=new T.Matrix3();
function join(group,rows){
 const fmt=rows[0].g.attributes,m=rows[0].o.material;
 const slots=Object.keys(fmt),pick=[];
 let n=0,capacity=0;
 for(const r of rows){
    const indices=new Map(),names=new Map(),src=[];
    for(let k=first;k<=6;k++){
       const old=r.row.ix[k];if(!old||indices.has(old))continue;
       const remap=new Uint32Array(old.count),a=old.array;
       for(let j=0;j<a.length;j++){
          const t=a[j];let u=names.get(t);
          if(u===undefined){u=n++;names.set(t,u);src.push(t)}
          remap[j]=u;
       }
       indices.set(old,remap);
    }
    if(!indices.size)continue;
    pick.push({r,indices,src,last:null});
    capacity+=Math.max(...Array.from(indices.values(),a=>a.length));
 }
 if(!n||pick.length<3)return;
 const g=new T.BufferGeometry();
 for(const key of slots){
   const f=fmt[key],depth=f.itemSize,t=new f.array.constructor(n*depth);
   const d=new T.BufferAttribute(t,depth,f.normalized);
   let i=0;
   for(const {r,src} of pick){
      const a=r.g.attributes[key],mx=r.o.matrixWorld;
      if(key==='normal')nm.getNormalMatrix(mx);
      for(const j of src){
         if(key==='position'||key==='normal'||key==='tangent'){
            v.fromBufferAttribute(a,j);
            if(key==='position')v.applyMatrix4(mx);
            else if(key==='normal')v.applyNormalMatrix(nm);
            else v.transformDirection(mx);
            d.setXYZ(i,v.x,v.y,v.z);
            if(depth===4)d.setW(i,a.getW(j));
         }else for(let k=0;k<depth;k++)t[i*depth+k]=a.array[j*depth+k];
         ++i;
      }
   }
   g.setAttribute(key,d);
 }
 const ix=new T.BufferAttribute(new (n<65535?Uint16Array:Uint32Array)(capacity),1);
 ix.setUsage(T.DynamicDrawUsage);
 g.setIndex(ix);g.setDrawRange(0,0);
 g.computeBoundingBox();g.computeBoundingSphere();
 const mesh=new T.Mesh(g,m);
 mesh.name='Buttery · '+m.name;
 mesh.frustumCulled=false;mesh.visible=false;
 mesh.userData.service=true;
 group.add(mesh);
 for(const entry of pick)entry.src=null;
 function gather(on){
   let change=false;
   if(!on){mesh.visible=false;return}
   for(let i=0;i<pick.length;++i){
     const item=pick[i],r=item.r;
     const a=r.o.visible&&r.key>=first?item.indices.get(r.g.index):null;
     if(a)r.o.visible=false;
     if(item.last!==a){change=true;item.last=a}
   }
   if(change){
     let l=0;
     for(let i=0;i<pick.length;i++){
        const a=pick[i].last;
        if(a){ix.array.set(a,l);l+=a.length}
     }
     g.setDrawRange(0,l);
     if(l){
       ix.clearUpdateRanges();
       ix.addUpdateRange(0,l);
       ix.needsUpdate=true;
     }
   }
   mesh.visible=g.drawRange.count>0;
 }
 return {mesh,gather,dispose(){group.remove(mesh);g.dispose()}};
}
export function supper(group,fixed){
 const sets=new Map(),entries=[];
 for(const r of fixed){
    const {o,g,row}=r;
    if(!row||r.dynamic||o.isInstancedMesh||o.material.transparent||o.matrixWorld.determinant()<0||o.material.userData.surface!=='solid'||Object.keys(g.morphAttributes).length)continue;
    const slots=Object.keys(g.attributes);
    if(slots.some(k=>g.attributes[k].isInterleavedBufferAttribute))continue;
    const key=o.material.id+' '+slots.join('+');
    if(!sets.has(key))sets.set(key,[]);
    sets.get(key).push(r);
 }
 for(const rows of sets.values())if(rows.length>=3){
    const item=join(group,rows);
    if(item)entries.push(item);
 }
 return {n:entries.length,update(on){for(const e of entries)e.gather(on)},dispose(){for(const e of entries)e.dispose()}};
}
