import {Approach,required} from './Approach.js';
import {streaming} from './Resources.js';
import {growLimbs} from './Lobes.js';
import {sward,bindSward} from './Sward.js';
import {unfold,nursery} from './Nursery.js';
import {soak} from './Citrus.js';
import * as T from 'three';
import {spaceAt} from '../src/Views.js';
const exterior='C02 C11 C14 L01 L03 L08 L09 L10 L11 L15 L17 W01 W03 W05'.split(' ');
// Door casings and the west-wing teaching collections are visited repeatedly.
// Protect the resident set for a full trip across the courts and back.
const circuit=new Set('I01 I02 I03 I04 I05 I06 I07 I08 I09 I10 I11 I12 H01 H02 H04 H05 C01 C04 C05 C10'.split(' '));
const contents='H03 H06 H07 H07a H08 W04'.split(' ');
const inside=new Set([...contents,'I05','I06','I07','I08','I09','I10','I12']);
const shell=new Set(['H01','H02','H04','H05']);
const nearRange={C01:43,C03:48,C04:45,C05:49,C06:64,C07:43,C08:45,C09:45,C10:45,
  H01:49,H02:40,H04:31,H05:61,
  I01:48,I02:49,I03:29,I04:24,I11:38,L02:42,L04:55,L05:78,L06:50,L12:46,L13:65,L14:54,L16:83,L18:96};
const box=(p,a,b,x,z)=>Math.hypot(Math.max(0,a-p.x,p.x-b),Math.max(0,x-p.z,p.z-z));
const dist=(p,x,z)=>Math.hypot(p.x-x,p.z-z);
export class Stream{
  constructor(campus,detail,look){
    this.campus=campus;this.look=look;this.detail=detail;
    this.far=[];this.pending=new Map();this.queue=[];this.interest=new Set();
    this.clip=new T.Frustum();this.view=new T.Matrix4();
    this.entry=new T.Box3(new T.Vector3(-59.28,53.96,19.6),new T.Vector3(-54.72,58.7,20.4));
    const portal=(z,w,h)=>new T.Box3(new T.Vector3(-27-w,53.7,z-.44),new T.Vector3(-27+w,h,z+.44));
    this.south=portal(16.65,2.64,60);
    this.north=portal(-47.44,2.97,61.5);
    this.grace=(navigator.deviceMemory||8)>=8?165:77;
    this.revision=0;this.errors=[];this.retire=new Map();this.lastTime=0;
  }
  async open(){
    const [a,wax]=await Promise.all(['index','wax'].map(k=>fetch(this.campus.url('distant/'+k+'.json')).then(r=>r.json())));
    this.campus.meta.set('H08',wax);
    for(const m of a){
      this.campus.meta.set(m.id,m);this.far.push(m.id);
    }
    if(streaming){
      const response=await fetch(this.campus.url('stream/zones/index.json'));
      if(!response.ok)throw Error('Missing campus previews');
      this.previews=await response.json();
      this.previews.L01={file:'stream/land/L01.glb',bytes:3799128};
      this.approach=new Approach(this);
      // Order an intact tree once. Promoting stems while walking would
      // rebuild the wind arrays and replace every active instance at once.
      // On metered devices keep all the original branches and wind anchors,
      // but retain the quantised positions and do not redownload the zone.
      if(!this.approach.saver&&!this.approach.light){
        delete this.previews.L08;delete this.previews.L09;
      }
      this.essentials=[...this.far,...exterior,'H05','C03','C06'];
    }
    this.farKeys=new Set(a.map(m=>m.id.slice(1)));
    this.bounds=new Map(Array.from(this.campus.meta,([k,m])=>[k,new T.Box3(new T.Vector3(...m.bounds[0]),new T.Vector3(...m.bounds[1]))]));
  }
  async fetch(id,preview=false){
    if(this.pending.has(id))return this.pending.get(id);
    const c=this.campus,prior=c.zones.get(id),compact=preview&&this.previews?.[id];
    if(this.detail.sections.has(id)&&(compact||!prior?.meta.shell||id.startsWith('d')))return prior;
    const meta=compact?{...c.meta.get(id),...compact,shell:true}:c.meta.get(id);
    const job=this.install(meta,prior).finally(()=>this.pending.delete(id));
    this.pending.set(id,job);
    return job;
  }
  async install(meta,prior){
    const {campus:c,detail}=this,{id}=meta;
    const reading=meta.shell||prior?c._read(meta,prior):c.loadZone(id);
    const orchard=id==='L12'&&!meta.shell?(this.garden??=soak(this.rehearsal,this.look.uniforms.uCitrus).catch(error=>{this.garden=null;throw error})):null;
    const turf=id==='L17'&&!meta.shell?(this.grass??=sward(this.rehearsal).catch(error=>{this.grass=null;throw error})):null;
    // Canopy previews are quantised, but have exact topology and share the
    // full-detail wind rig, material bindings and distance-dependent indices.
    const [model,deck,bed]=await Promise.allSettled([reading,detail.read(id,!!meta.shell&&!meta.canopy),turf||orchard]);
    if(model.status==='rejected'||deck.status==='rejected'||bed.status==='rejected'){
      if(model.status==='fulfilled'){
        if(prior)c.discardZone(model.value);
        else c.unload(id);
      }
      detail.decks.delete(id);
      throw model.reason||deck.reason||bed.reason;
    }
    const z=model.value;
    let ready=false;
    if(id==='L08')await growLimbs(z,deck.value,this.opened);
    if(this.opened&&id==='L12'&&!meta.shell){
       try{
         await unfold(z,deck.value);
         // L12 is decoded directly. Its meshes stay hidden until the
         // detail table is installed. Prepare the leaf and pot materials
         // before that first visible frame, with the dressed plant shaders.
         if(!prior&&this.primer){
           nursery(z,deck.value);
           this.rehearsal?.protect(z);
           await this.primer(z.group);
           ready=true;
         }
       }
       catch(error){
         detail.decks.delete(id);
         if(prior)c.discardZone(z);else c.unload(id);
         throw error;
       }
    }
    // Upload the large keep and pitch-side buffers over several frames
    // while the observer still sees the preview or distant geometry.
    if((id==='C01'||id==='L18')&&!meta.shell&&this.opened&&this.rehearsal){
       try{await this.rehearsal.resident(z)}
       catch(error){
          detail.decks.delete(id);
          if(prior)c.discardZone(z);else c.unload(id);
          throw error;
       }
    }
    let fitted;
    if(turf&&prior&&this.opened&&this.primer){
      const pending=new T.Group();
      try{
        this.look.dress(z);
        fitted=bindSward(z,bed.value,this.look.uniforms);
        pending.add(z.group,fitted.mesh);
        await this.primer(pending);
        ready=true;
      }catch(error){
        this.look.forget(z);
        fitted?.release();
        c.discardZone(z);
        throw error;
      }finally{pending.clear()}
    }
    if(prior){
      if(c.zones.get(id)!==prior||c.closed){
        if(fitted){this.look.forget(z);fitted.release()}
        c.discardZone(z);return;
      }
      detail.unbind(id);c.unload(id);
      c._pose(z);c.commitZone(z);
    }
    detail.bind(z,deck.value);
    if(turf){
       this.bent=fitted||bindSward(z,bed.value,this.look.uniforms);
       z.group.add(this.bent.mesh);
    }
    this.revision++;
    if(!ready&&this.opened&&this.primer){
      this.rehearsal.protect(z);
      await this.primer(z.group);
      if(!meta.shell&&this.trials?.has(id))ready=true;
    }
    if(ready&&this.trials?.has(id)){
      for(const m of this.trials.get(id))m.dispose();
      this.trials.delete(id);
    }
    return z;
  }
  weights(p){
    const entries=[];
    const near=(list,d,lim,bonus=0)=>{
      if(d>lim)return;
      for(const id of list)entries.push([id,d/lim+bonus]);
    };
    const gate=dist(p,-57,20.2),inHall=spaceAt(p)==='hall';
    near(contents,inHall?0:gate,16);
    near(['I05','I06'],dist(p,-27,5),40);
    if(p.z< -20&&p.z> -63&&Math.abs(p.x+27)<9)near(['I05','I06'],0,1);
    near(['I07','I08'],box(p,-43,-30,-47,-8),29);
    near(['I09','I10'],box(p,-24,-10,-34,-8),27);
    near(['I12'],box(p,-24,-10,-48,-34),16);
    for(const [key,range] of Object.entries(nearRange)){
      let d=this.bounds.get(key).distanceToPoint(p);
      if(key==='H04')d=box(p,-68,-46,-23,23);
      if(key==='L12')d=Math.min(box(p,86,121,-67,-25),box(p,63,114,46,61));
      if(key==='L02')d=Math.max(0,p.y-31)+Math.max(0,-30-p.z);
      near([key],d,range,key==='H05'?-.42:key==='L02'?.27:.08);
    }
    entries.sort((a,b)=>a[1]-b[1]);return entries;
  }
  async start(p,progress){
    if(streaming){
      const all=[...this.essentials];
      if(this.bounds.get('L17').distanceToPoint(p)<35)delete this.previews.L17;
      // A save inside the ring otherwise opens with only the far silhouette.
      if(!this.approach.saver&&this.bounds.get('L15').distanceToPoint(p)<13)
        delete this.previews.L15;
      // A saved interior is fully present on return. Never send a player to
      // a first frame behind the shell without their room and stair surface.
      all.push(...required(p));
      if(dist(p,-57,20)<29)all.push('H01','H02','H04');
      if(this.bounds.get('C01').distanceToPoint(p)<33)all.push('C01');
      if(dist(p,-57,20)<11)all.push(...required({x:-57,y:55,z:19}));
      if(dist(p,-27,5)<18)all.push(...required({x:-27,y:55,z:6}));
      const list=[...new Set(all)];
      this.startArea=new Set(list);
      const bytes=k=>this.previews[k]?.bytes??this.campus.meta.get(k).bytes;
      const total=list.reduce((s,k)=>s+bytes(k),0);
      let applied=0;
      const load=async()=>{
        while(list.length){
          const id=list.shift();await this.fetch(id,true);
          applied+=bytes(id);progress?.(applied/total);
        }
      };
      await Promise.all(Array.from({length:6},load));return;
    }
    const all=[...this.far,...exterior];
    const nearby=this.weights(p);
    for(const [id,q] of nearby)all.push(id);
    if(dist(p,-57,20)<29)all.push(...contents,'C05','C10','I03','I04');
    if(dist(p,-27,5)<47)all.push('I05','I06','I01');
    // The clock tower has a large moving works assembly. A first upload exactly
    // at the north crossing used to compete with the doorway and the tree line.
    if(this.grace>100&&dist(p,-57,20)<29)all.push('C04','C06');
    if(box(p,-43,-10,-48,-8)<52)all.push('I07','I08','I09','I10','I12','I11');
    this.startArea=new Set(all);
    const wanted=[...new Set(all)],total=wanted.reduce((s,id)=>s+this.campus.meta.get(id).bytes,0);
    let i=0,done=0;
    const next=async()=>{
      while(i<wanted.length){
        const id=wanted[i++];await this.fetch(id);
        done+=this.campus.meta.get(id).bytes;progress?.(done/total);
      }
    };
    await Promise.all(Array.from({length:5},next));
  }
  prepare(p,now,cam,quality=1){
    this.lastTime=now;
    const jobs=this.weights(p);
    if(this.approach)this.approach.cover(p,cam,jobs,now,quality);
    else{
      this.interest=new Set(jobs.map(r=>r[0]));
      this.queue=jobs.filter(([id])=>!this.pending.has(id)&&!this.campus.zones.has(id)&&!this.errors.includes(id)).map(r=>r[0]);
    }
    for(const id of this.detail.sections.keys()){
      if(id.startsWith('d')||exterior.includes(id)||this.pending.has(id)||this.essentials?.includes(id))continue;
      if(this.interest.has(id)){this.retire.delete(id);continue}
      const last=this.retire.get(id);
      if(!last)this.retire.set(id,now);
      else if(now-last>(circuit.has(id)?this.grace:52)&&this.bounds.get(id).distanceToPoint(p)>62){
        this.detail.unbind(id);this.campus.unload(id);this.retire.delete(id);
      }
    }
  }
  pump(){
    if(this.approach)return this.approach.pump();
    if(this.pending.size||!this.queue.length)return;
    const id=this.queue.shift();
    this.fetch(id).catch(e=>{this.errors.push(id);console.error('Stream '+id,e)});
  }
  visibility(cam,room){
    const p=cam.position,sections=this.detail.sections;
    const hall=room==='hall',library=room==='library',grand=room==='grand';
    const other=room==='potions'||room==='keeper';
    const passage=grand&&p.z< -6.25;
    const gallery=grand&&!passage;
    const door=dist(p,-57,20.2);
    this.clip.setFromProjectionMatrix(this.view.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
    this.bent?.update(p,this.clip);
    const ready=(this.campus.pinnedFrames.get('H05')??1015)>1018;
    const throughGate=ready&&this.clip.intersectsBox(this.entry);
    const facingSouth=cam.matrixWorld.elements[10]<.748;
    const showCourt=hall&&throughGate&&p.z<20.26&&facingSouth;
    const indoors=hall||library||grand||other;
    // The north walk and south vestibule are open at opposite ends. Keep the
    // court, the land beyond and the connecting arches in sight through them.
    const south=grand&&p.y<64&&this.clip.intersectsBox(this.south);
    const north=grand&&p.y<64&&this.clip.intersectsBox(this.north);
    const insideOnly=indoors&&!showCourt&&!south&&!north;
    // These enclosed draw lists contain no landscape or courtyard mesh.
    // Their visibility is already decided by the room and its portals.
    this.detail.enclosed=insideOnly&&(hall||library);
    const beyond=(id)=>south&&['C01','C02','C03','C11','C14','I01','I02','L01','L08','L09','W01','W02','W05','H01','H02','H04','H05'].includes(id)||
      north&&['C01','C02','C04','C05','C06','C10','C14','I01','I02','I03','I04','I11','L01','L08','L09','L10','L11','W05'].includes(id);
    const lk=box(p,-43,-30,-47,-8),pk=box(p,-24,-10,-34,-8),tr=box(p,-24,-10,-48,-34);
    const prefer=new Map();
    for(const [id,s] of sections){
      if(id.startsWith('d'))continue;
      let draw=true;
      if(contents.includes(id))draw=hall||(!indoors&&door<14&&throughGate);
      else if(id==='I05'||id==='I06')draw=grand||(!indoors&&(dist(p,-27,5)<37||p.z< -47&&p.z> -61&&Math.abs(p.x+27)<7));
      else if(id==='I07'||id==='I08')draw=library||(!hall&&lk<10);
      else if(id==='I09'||id==='I10')draw=room==='potions'||(!hall&&pk<10);
      else if(id==='I12')draw=room==='keeper'||(!hall&&tr<10);
      else if(shell.has(id))draw=hall||!indoors||showCourt;
      else if(id==='C02')draw=!insideOnly;
      else if(id==='C01')draw=!insideOnly||gallery||passage;
      else if(id.startsWith('I'))draw=!insideOnly||!hall;
      else if(id==='C10')draw=!insideOnly||p.z< -32;
      else if(id==='W02'||id==='W01')draw=!indoors;
      else if(id==='L12')draw=!indoors&&(lk>22);
      else if(id==='W05')draw=!insideOnly;
      else draw=!insideOnly;
      if(showCourt&&!shell.has(id)&&!contents.includes(id))draw=['C01','C02','C03','C11','C14','I02','L01','L08','L09','W01','W02','W05'].includes(id);
      if((north||south)&&!id.startsWith('I'))draw=beyond(id);
      if(insideOnly&&id.startsWith('I')&&!inside.has(id)&&!hall){
        if(id==='I02')draw=gallery||passage;
        if(id==='I04'||id==='I11'||id==='I03')draw=passage||other||library||p.z<0;
      }
      if(draw&&this.farKeys.has(id)&&!indoors&&this.bounds.get(id).distanceToPoint(p)>nearRange[id]+10){
        s.group.visible=false;continue;
      }
      s.group.visible=draw;prefer.set(id,draw);
    }
    for(const key of this.far){
      const s=sections.get(key);if(!s)continue;
      const base=key.slice(1);
      s.group.visible=!prefer.has(base)&&(!indoors||!!beyond(base)||showCourt&&['C03','C01'].includes(base)||streaming&&(hall?shell.has(base):base.startsWith('I')));
    }
    // A zone can be decoded before the async index deck has finished.
    for(const [k,s] of this.campus.zones)if(!sections.has(k))s.group.visible=false;
  }
}
