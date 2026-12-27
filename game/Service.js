// A second index stream for distant, opaque, stationary table settings.
// Lift the positions and tangent frames to world space just once and collect
// only the vertices needed by the coarser index lists. Each original dish
// keeps its independent culling, LOD and full-resolution mesh up close.
import * as T from 'three';
// Only the index list is rebuilt while moving. A dense local lookup
// avoids allocating a Map entry for every corner of every serving dish.
// Pack static meshes in a single queue for the whole hall. Individual
// meshes remain drawable until their replacement is complete. In particular,
// crossing the courtyard does not require a synchronous rebuild of H02.
const pending=new Set();
let ticket=0;
function pump(){
 ticket=0;
 const stop=performance.now()+1.28;
 for(const job of pending){
   job.drain(stop);
   if(performance.now()>=stop)break;
 }
 if(pending.size)ticket=requestAnimationFrame(pump);
}
function remove(job){
 pending.delete(job);
 if(ticket&&!pending.size){cancelAnimationFrame(ticket);ticket=0}
}
function* join(group,rows,first,budget){
 const v=new T.Vector3(),nm=new T.Matrix3();
 const fmt=rows[0].g.attributes,m=rows[0].o.material;
 const slots=Object.keys(fmt),pick=[];
 let n=0,capacity=0;
 for(const r of rows){
    const indices=new Map(),names=new Uint32Array(r.g.attributes.position.count);
    let src=new Uint32Array(Math.min(names.length,4096)),size=0;
    const start=n;
    for(let k=first;k<=6;k++){
       const old=r.row.ix[k];if(!old||indices.has(old))continue;
       const remap=new Uint32Array(old.count),a=old.array;
       for(let j=0;j<a.length;j++){
          const t=a[j];
          if(!names[t]){
             if(size===src.length){
                const a=new Uint32Array(Math.min(names.length,size*2));
                a.set(src);src=a;
             }
             names[t]=++n;src[size++]=t;
          }
          remap[j]=names[t]-1;
          if((j&4095)===4095)yield;
       }
       indices.set(old,remap);
    }
    if(!indices.size||n>budget.max){n=start;continue}
    pick.push({r,indices,src:src.subarray(0,size),last:null});
    yield;
    capacity+=Math.max(...Array.from(indices.values(),a=>a.length));
 }
 if(!n||pick.length<3)return;
 budget.max-=n;
 const g=new T.BufferGeometry();
 for(const key of slots){
   const f=fmt[key],depth=f.itemSize,t=new f.array.constructor(n*depth);
   const d=new T.BufferAttribute(t,depth,f.normalized);
   let i=0;
   for(const {r,src} of pick){
      const a=r.g.attributes[key],mx=r.o.matrixWorld;
      if(key==='normal')nm.getNormalMatrix(mx);
      for(let offset=0;offset<src.length;offset++){
         const j=src[offset];
         if(key==='position'||key==='normal'||key==='tangent'){
            v.fromBufferAttribute(a,j);
            if(key==='position')v.applyMatrix4(mx);
            else if(key==='normal')v.applyNormalMatrix(nm);
            else v.transformDirection(mx);
            d.setXYZ(i,v.x,v.y,v.z);
            if(depth===4)d.setW(i,a.getW(j));
         }else for(let k=0;k<depth;k++)t[i*depth+k]=a.array[j*depth+k];
         if((++i&2047)===0)yield;
      }
   }
   g.setAttribute(key,d);
   yield;
 }
 const ix=new T.BufferAttribute(new (n<65535?Uint16Array:Uint32Array)(capacity),1);
 ix.setUsage(T.DynamicDrawUsage);
 g.setIndex(ix);g.setDrawRange(0,0);
 // Same centre and radius as the ordinary BufferGeometry pass. These
 // two scans are chunked as well, including batches above 130k vertices.
 const pos=g.attributes.position;
 const box=g.boundingBox=new T.Box3();
 for(let i=0;i<n;i++){
    box.expandByPoint(v.fromBufferAttribute(pos,i));
    if((i&4095)===4095)yield;
 }
 const sphere=g.boundingSphere=new T.Sphere();
 box.getCenter(sphere.center);
 let radius=0;
 for(let i=0;i<n;i++){
    radius=Math.max(radius,sphere.center.distanceToSquared(v.fromBufferAttribute(pos,i)));
    if((i&4095)===4095)yield;
 }
 sphere.radius=Math.sqrt(radius);
 const mesh=new T.Mesh(g,m);
 mesh.name='Buttery · '+m.name;
 mesh.frustumCulled=false;mesh.visible=false;
 mesh.userData.service=true;
 group.add(mesh);
 for(const entry of pick)entry.src=null;
 function gather(on,lower){
   let change=false;
   if(!on){mesh.visible=false;return}
   for(let i=0;i<pick.length;++i){
     const item=pick[i],r=item.r;
     // Per-receiver light maps may replace an individual material once
     // the stream arrives. Never draw it with the previous material.
     const a=r.o.visible&&r.o.material===m&&r.key>=lower?item.indices.get(r.g.index):null;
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
function* lay(group,fixed,first,budget,entries){
 const sets=new Map();
 let i=0;
 for(const r of fixed){
    if((++i&63)===0)yield;
    const {o,g,row}=r;
    if(!row||r.dynamic||o.isInstancedMesh||o.material.transparent||o.matrixWorld.determinant()<0||o.material.userData.surface!=='solid'||Object.keys(g.morphAttributes).length)continue;
    const slots=Object.keys(g.attributes);
    if(slots.some(k=>g.attributes[k].isInterleavedBufferAttribute))continue;
    const key=o.material.id+' '+slots.map(k=>[k,g.attributes[k].itemSize,g.attributes[k].normalized,g.attributes[k].array.constructor.name].join('/')).join('+');
    if(!sets.has(key))sets.set(key,[]);
    sets.get(key).push(r);
 }
 for(const rows of sets.values())if(rows.length>=3){
    const item=yield* join(group,rows,first,budget);
    if(item)entries.push(item);
 }
}
export function supper(group,fixed,id='H07',enqueue=true){
 const trays=id==='H07'||id==='H07a';
 const first=id==='H02'?2:3;
 const limit=id==='H02'?270000:390000;
 const budget={max:limit},entries=[];
 let work=lay(group,fixed,first,budget,entries);
 const job={
   get n(){return entries.length},
   get vertices(){return limit-budget.max},
   get drained(){return !work},
   drain(end=performance.now()+1.28){
     if(!work)return;
     do{
       if(work.next().done){work=null;remove(job);break}
     }while(performance.now()<end);
   },
   update(on,extend=true){
      for(const e of entries)e.gather(on&&(trays||extend),extend?first:4);
   },
   dispose(){
      remove(job);work=null;
      for(const e of entries)e.dispose();
      entries.length=0;
   }
 };
 if(enqueue){
    pending.add(job);
    if(!ticket)ticket=requestAnimationFrame(pump);
 }
 return job;
}
