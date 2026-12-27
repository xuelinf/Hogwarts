import {openGround} from './WestScarp.js';
import {asset,streaming} from './Resources.js';
import * as T from 'three';
import {grate} from './Embers.js';
import {bankStone} from './BankStone.js';
import {courtStone} from './Equinox.js';
import {installJets,flow} from './Irrigation.js';
import {Mechanisms} from './Actuators.js';
import {makeJoinery,shadowTexture} from './Footlights.js';
const data=async f=>{
 const r=await fetch(asset(f));if(!r.ok)throw Error(f);return r.json();
};
const {sin,cos,min,max,abs,exp}=Math;
function metrics(row,p){
 const b=row.house;
 const x=p.x-b.center[0],z=p.z-b.center[1];
 const u=x*b.c-z*b.s,v=-x*b.s-z*b.c;
 const dx=abs(u)-b.size[0]*.5,dz=abs(v)-b.size[1]*.5;
 const wall=b.r>0?Math.hypot(u,v)-b.r:max(dx,dz);
 const alt=max(row.h-p.y+.41,p.y-(row.levelEnd??row.top)-.095);
 row.xy=wall;row.dy=alt;
 const dx1=max(row.lo[0]-p.x,0,p.x-row.hi[0]),z1=max(row.lo[2]-p.z,0,p.z-row.hi[2]);
 row.box=Math.hypot(dx1,z1);
 return Math.hypot(max(0,min(row.box,wall)),max(0,alt)*1.32)+min(-.034,wall,0)*.001+min(alt,0)*.001;
}
class Porters{
 constructor(){
    this.waiting=new Map();
    const w=this.worker=new Worker(new URL('./Workshop.js',import.meta.url),{type:'module'});
    w.onmessage=({data:{key,data,error}})=>{
       const p=this.waiting.get(key);this.waiting.delete(key);
       if(error)p.reject(new Error(error));else p.resolve(data);
    };
    w.onerror=e=>{for(const p of this.waiting.values())p.reject(Error(e.message));this.waiting.clear()};
 }
 ask(key,size){
    if(this.waiting.has(key))return this.waiting.get(key).promise;
    const p={};p.promise=new Promise((resolve,reject)=>Object.assign(p,{resolve,reject}));
    this.waiting.set(key,p);this.worker.postMessage({key,size});
    return p.promise;
 }
}
export class Rooms{
 constructor(scene,look,renderer){
   this.scenery=new T.Group();this.scenery.name='The College · Small halls & stair towers';
   this.look=look;this.renderer=renderer;scene.add(this.scenery);
   this.now=null;this.all=new Map();this.live=new Map();this.history=new Map();
   this.pending=new Map();this.errors=[];this.queue=[];this.target=null;
   this.devices=new Mechanisms(this);
   this.worker=new Porters();this.lampFactor=0;this.first=0;this.elapsed=0;
   this.empty=[look.uniforms.uRayDepth.value,look.uniforms.uCompound.value];
   this.changed=new Set();this.busy=0;this.material=null;this.tickAt=-99;
 }
 async open(){
   const [grounds,list,plan,atlas]=await Promise.all([data('craft/grounds.json'),data('craft/catalog.json'),data('navigation/buildings.json'),this.worker.ask('$grain',streaming?512:1024)]);
   this.material=makeJoinery(this.look,atlas,this.renderer);
   this.causeway=courtStone(this.material);
   this.houses=plan.map(g=>({...g,c:cos(g.yaw),s:sin(g.yaw)}));
   this.index=new Map(this.houses.map(g=>[g.code,g]));
   for(const r of grounds){
      const house={code:r.code,kind:'gardens',center:[(r.lo[0]+r.hi[0])/2,(r.lo[2]+r.hi[2])/2],size:[r.hi[0]-r.lo[0],r.hi[2]-r.lo[2]],c:1,s:0};
      this.all.set(r.key,{...r,house,where:null,levelEnd:r.top,distance:999,age:-99});
   }
   for(const r of list){
      const house=this.index.get(r.code);
      this.all.set(r.key,{...r,house,where:r.floor<0?null:house.floors[r.floor],levelEnd:r.floor<0?r.top:house.floors[r.floor+1]?.elevation||r.top,distance:999,age:-99});
   }
 }
 async promote(){
    if(!streaming||!this.material)return;
    return this.upgrade??=this.worker.ask('$grain',1024).then(atlas=>this.material.promote(atlas));
 }
 unpack(raw,row){
    const group=new T.Group(),gizmos=[],driven=[];
    group.name=row.key;group.matrixAutoUpdate=false;group.visible=false;
    const surface=raw.atmosphere?(this.outdoor??=openGround(this.material,this.renderer)):
       row.key.startsWith('yard-cause-')?this.causeway:this.material;
    for(const part of raw.parts){
       const geom=new T.BufferGeometry(),a=part.arrays;
       geom.setAttribute('position',new T.BufferAttribute(new Float32Array(a[0].buffer),3));
       geom.setAttribute('normal',new T.BufferAttribute(new Int8Array(a[1].buffer),4,true));
       geom.setAttribute('uv',new T.BufferAttribute(new Float32Array(a[2].buffer),2));
       for(const [j,key]of ['aPigment','aFinish','aStatic'].entries())geom.setAttribute(key,new T.BufferAttribute(a[j+3],4,true));
       geom.setIndex(new T.BufferAttribute(new Uint32Array(a[6].buffer),1));
       geom.boundingBox=new T.Box3(new T.Vector3(...part.lo),new T.Vector3(...part.hi));
       geom.boundingSphere=geom.boundingBox.getBoundingSphere(new T.Sphere());
       const fixed=row.key==='yard-well'&&!part.act&&!part.drive;
       const m=new T.Mesh(geom,fixed?(this.bank??=bankStone(this.material)):surface);m.matrixAutoUpdate=false;
       m.name=row.key+(part.act?' | '+part.act.label:part.fine?' · Carving':' · Structure');
       m.userData.fine=part.fine;
       if(part.act){
          const a=part.act;
          const obj={...a,id:row.key+'-'+gizmos.length,key:row.key,m,amount:0,goal:0,time:0,axis:new T.Vector3(...a.axis).normalize(),center:new T.Vector3(...a.pivot),focus:new T.Vector3(...a.focus)};
          grate(obj,this.look);gizmos.push(obj);
       }
       if(part.drive){
          const a=part.drive;
          driven.push({...a,m,center:new T.Vector3(...a.pivot),axis:new T.Vector3(...a.axis).normalize(),amount:0,angle:1});
       }
       group.add(m);
       part.arrays=null;
    }
    const sh=raw.shadow,patch=raw.ground;
    const depth=sh?shadowTexture(new Uint16Array(sh.data.buffer),sh.size,sh.size,raw.emit.length):null;
    const floor=patch?new T.DataTexture(patch.data,patch.width,patch.height):null;
    if(floor){floor.minFilter=T.LinearMipMapLinearFilter;floor.generateMipmaps=true;floor.magFilter=T.LinearFilter;floor.needsUpdate=true}
    this.scenery.add(group);
    const item={raw,row,group,gizmos,driven,depth,floor,bytes:row.n*36+row.t*12+(depth?sh.data.byteLength:0)+(floor?patch.data.byteLength:0)};
    const hearth=gizmos.find(g=>g.kind==='fire'&&(g.extra==='reading'||g.extra==='fire'));
    if(hearth){
       if(hearth.extra==='fire')item.stove=hearth;
       for(const mesh of group.children){
          if(mesh.material===surface&&mesh.geometry.boundingBox.distanceToPoint(hearth.center)<1.6)
             mesh.material=this.material.firebox;
       }
    }
    this.devices.register(item);
    installJets(item);
    this.live.set(row.key,item);
    return item;
 }
 fetch(r){
    const k=r.key;
    if(this.live.has(k))return Promise.resolve(this.live.get(k));
    if(this.pending.has(k))return this.pending.get(k);
    const promise=this.worker.ask(k).then(d=>this.unpack(d,r)).catch(e=>{r.error=true;this.errors.push(String(e));console.error(k,e)}).finally(()=>this.pending.delete(k));
    this.pending.set(k,promise);return promise;
 }
 release(k){
    const item=this.live.get(k);
    if(!item)return;
    this.devices.forget(item);
    this.scenery.remove(item.group);this.live.delete(k);
    for(const child of item.group.children){child.geometry.dispose();
       const fire=child.userData.flue;if(fire){fire.material.dispose();fire.geometry.dispose()}
       if(child.isPoints)child.material.dispose()}
    item.depth?.dispose();item.floor?.dispose();
 }
 range(r){
    if(streaming){
      if(r.floor===-2)return r.far+8;
      if(r.key==='oratory01')return 94;
      if(r.floor<0)return 24;
      if(['botany','roof','pass','stand','stadium'].includes(r.house.kind))return 29;
      if(!r.floor)return 17;
      return 10;
    }
    if(r.floor===-2)return r.far+8;
    if(r.key==='oratory01')return 94;
    if(r.floor<0)return (r.house.kind==='stand'?51:39);
    if(['botany','roof','pass','stand','stadium'].includes(r.house.kind))return 35;
    if(!r.floor)return 22;
    return 14;
 }
 rank(p){
    const nearby=[],occupants=[];
    // Floor metadata is resident even when a neighbouring room finishes
    // loading first. Use the same safety margin as the residency check.
    for(const r of this.all.values()){
       const d=r.distance=metrics(r,p);
       if(r.floor>=0&&d<7.2)occupants.push(r);
       if(d>this.range(r)+8||r.error)continue;
       r.age=this.elapsed;
       r.score=d+(r.dy>1.?r.dy*.54:0)+((r.floor===-1||r.floor===0)&&r.box<25?-1.56:0);
       nearby.push(r);
    }
    nearby.sort((a,b)=>a.score-b.score);
    this.nearby=nearby;this.occupants=occupants;
    // Architecture seen through a window must not evict the floor a visitor is
    // standing on. Load the outdoor cells to their own horizon, independently.
    const buffer=[];
    let rooms=0;
    for(const r of nearby){
       if(r.distance>=this.range(r))continue;
       if(r.floor!==-2&&++rooms>26&&r.distance>10.2)continue;
       buffer.push(r);
    }
    const wanted=new Set(buffer);
    this.queue=buffer.filter(r=>!this.live.has(r.key)&&!this.pending.has(r.key));
    let use=0;
    const keep=[...this.live.values()].sort((a,b)=>a.row.distance-b.row.distance);
    for(const item of keep){
       const {row:r,bytes}=item;
       use+=bytes;
       if(r.distance<7.2||r===this.now||wanted.has(r))continue;
       if((use>312e6&&r.distance>14)||(r.distance>this.range(r)+8&&this.elapsed-r.age>9))this.release(r.key);
    }
 }
 async prime(p,quick=false,camera=null){
    this.rank(p);
    // The first frame must include the sightline, not only a disk around
    // the eye. A 50 m arcade can be in full view from the opposite corner.
    let frustum;
    const box=new T.Box3();
    if(camera){
       camera.updateMatrixWorld(true);
       frustum=new T.Frustum().setFromProjectionMatrix(
         new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    }
    const inView=r=>{
       if(!frustum)return false;
       box.min.fromArray(r.lo);box.max.fromArray(r.hi);
       return frustum.intersectsBox(box.expandByScalar(.7));
    };
    const items=this.nearby.filter(r=>{
       if(r.floor===-2)return r.distance<r.far&&(!quick||r.distance<33.5||inView(r));
       if(!quick&&r.distance<12.3||r.distance<8)return true;
       if(r.distance>=this.range(r)||!inView(r))return false;
       if(r.floor<0)return r.distance<26;
       if(r.key==='oratory01')return r.distance<86;
       if(['pass','roof','stand','stadium','botany'].includes(r.house.kind))return r.distance<30;
       return r.dy<3.67&&r.distance<(r.floor===0?19:11);
    });
    for(let j=0;j<items.length;j+=3)await Promise.all(items.slice(j,j+3).map(r=>this.fetch(r)));
    this.rank(p);
    // Preloading must not rewind owls, instruments or in-flight doors.
    this.update(p,this.elapsed,.1,true);
 }
 light(item,t,wet){
    const u=this.look.uniforms,stove=item?.stove;
    if(stove)u.uStove.value.copy(stove.center).w=stove.heat.value/stove.bed;
    else u.uStove.value.w=0;
    if(!item||!item.depth){
       u.uRoomCount.value=0;u.uRayDepth.value=this.empty[0];u.uCompound.value=this.empty[1];return;
    }
    const {raw,row,floor,depth}=item;
    const b=row.house;
    u.uRoomCount.value=raw.emit.length;u.uRayDepth.value=depth;
    u.uCompound.value=floor||this.empty[1];
    u.uEntry.value.set(...raw.eye,wet);
    u.uAxis.value.set(b.c,-b.s,-b.s,-b.c);
    const garden=row.code==='glass6';
    u.uWalls.value.set(garden?5.64:b.size[0]/2,garden?6.3:b.size[1]/2,row.top-row.h,b.kind==='botany'?1:0);
    const sz=raw.ground?.scale||b.size;
    u.uLampParams.value.set(1/raw.shadow.size,floor?1:0,1/sz[0],1/sz[1]);
    for(let j=0;j<raw.emit.length;j++){
        const l=raw.emit[j],p=l.p;
        const pulse=l.k==='window'?1:1.+.025*sin(5.*t+p[1])+.016*sin(11.*t+p[0]);
        u.uRoomLight.value[j].set(...p,l.k==='window'?-l.r:l.r);
        u.uRoomColour.value[j].set(...l.c,l.l*pulse*(l.factor??1));
    }
 }
 update(p,t,dt,init,quality=1){
   this.elapsed=t;
   this.devices.tick(t);
   if(t-this.tickAt>.177||init){this.tickAt=t;this.rank(p)}
   if((!streaming||!init&&t>.16)&&this.queue.length&&this.pending.size<2)this.fetch(this.queue.shift());
   let next=null,score=2.64,best=score;
   let triangles=0;
   for(const item of this.live.values()){
     const {row:r,group}=item;
     const d=metrics(r,p);
     if(r.floor===-2){
        group.visible=d<r.far;
        if(group.visible){
           if(r.key==='yard-westscarp'&&(!streaming||d<137))this.outdoor?.warmBank?.();
           if(item.driven.length)this.devices.drive(item,t,p);
           for(const child of group.children)if(child.userData.fine)child.visible=d<r.near*(quality===2?1.4:quality===0?.62:1.);
           triangles+=r.t;
        }
        continue;
     }
     const tower=r.floor===-1,ground=r.floor===0;
     const outer=r.key==='oratory01'||['pass','roof','stand','stadium','botany'].includes(r.house.kind);
     const view=tower?this.range(r)-3:r.key==='oratory01'?86:outer?31:ground?19:11.;
     const dy=max(0,r.dy);
     const web=r.code==='aula'&&r.floor>=0&&r.floor<4&&r.xy<7&&p.y<81.49;
     const vis=web||(d<view&&(dy<(r.key==='clock04'?4.86:3.67)||tower||r.xy>1.77&&dy<6.31||outer&&dy<17.));
     group.visible=vis;
     if(vis){
        if(item.driven.length)this.devices.drive(item,t,p);
        if(r.house.kind==='botany')flow(item,t);
        for(const m of group.children)if(m.userData.fine)m.visible=d<(quality===2?15:quality===0?4.5:7.8);
        triangles+=r.t;
     }
   }
   for(const r of this.occupants){
     if(!this.live.has(r.key))metrics(r,p);
     // Ownership follows the walkable interior; activation and streaming
     // still use the original shell so a view through an opening stays intact.
     const kind=r.house.kind;
     if(r.code==='crow'&&r.floor>=3&&r.floor<=5){
        // The projecting study includes the straight gallery beyond the drum.
        const b=r.house,x=p.x-b.center[0],z=p.z-b.center[1];
        const u=x*b.c-z*b.s,v=-x*b.s-z*b.c;
        const gallery=max(abs(u)-.611,-v-(r.floor===3?3.329:4.461),v);
        r.xy=min(r.xy,gallery);
     }
     // The upper roof of a hanging roost rises past the owlery's next landing.
     // Only the inhabited lower bay is entered through the 2.44 m arch.
     if(kind==='roost')r.dy=max(r.dy,p.y-r.h-2.44);
     const s=max(r.xy,r.dy*1.35)+max(.0,r.h-p.y+1.49)*.66;
     // Use the radius cut out of the adjoining wing when the stair was built.
     // Existing oriels and the clock gallery keep their own wall profiles.
     const shaft=kind==='step'||kind==='picket'||kind==='roost';
     // The lower band ends 9.5 cm above the slab. The upper band starts
     // 41 cm above it. Keep the shaft continuous across that narrow seam,
     // without stretching the top floor or claiming a cellar below the first.
     const seam=r.floor+1<r.house.floors.length&&p.y>r.levelEnd||
        r.floor>0&&p.y<r.h+.41;
     const inset=r.dy<(seam ? .26 : .04)&&((kind==='eyrie'||r.code==='clockN')&&r.xy<-.013||
        shaft&&r.xy<.167-min(.504,.28*r.house.r));
     const rank=inset?s-12:s;
     if(rank<best){best=rank;score=s;next=r}
   }
   const hit=next?this.live.get(next.key)??null:null;
   const transition=this.now!==next;
   this.now=next;this.current=hit;
   this.triangles=triangles;
   const target=hit?1.-T.MathUtils.smoothstep(score,-.33,1.93):0.;
   if(transition)this.lampFactor=0;
   this.lampFactor+=(target-this.lampFactor)*(init?1:1-exp(-dt*8.43));
   this.light(hit,t,this.lampFactor);
 }
}
