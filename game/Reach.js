import * as T from 'three';
import {foley} from './Foley.js';
const maxItems=12,N=5*maxItems;
const clamp=(t,l,h)=>Math.max(l,Math.min(h,t));
const $=id=>document.getElementById(id);
const tmp=new T.Vector3(),projected=new T.Vector3(),extent=new T.Vector3();
// Secondary activation directly on the existing upper-wing animating props.
// Same camera/depth test and range as their companion mechanisms.
const counterparts={gambit:[-17.191,62.136,-39.537,.339],letters:[-36.414,54.949,-26.863,.281],brew:[-17.50,55.361,-17.581,.473]};
const memory='college.explored.2';
function recall(){
 try{return JSON.parse(localStorage.getItem(memory))||{}}catch{return {}}
}
// Sample the visible skin, rather than estimating depth from a sphere.
// Moving spoked wheels, wide hollow bells and edge-on clock hands may
// contain no metal at their geometric centre.
const scratch=new T.Vector3(),view=new T.Matrix4(),side=new T.Vector3();
function tapSurface(g){
 const m=g.m.geometry,ix=m.index.array,a=m.getAttribute('position'),k=ix.length/3;
 const n=Math.min(73,k),points=[];
 for(let j=0;j<n;j++){
    const t=3*Math.min(k-1,Math.floor((j+.413)*k/n));
    const v=new T.Vector3().fromBufferAttribute(a,ix[t]);
    v.add(side.fromBufferAttribute(a,ix[t+1])).add(side.fromBufferAttribute(a,ix[t+2]));
    points.push(v.multiplyScalar(1/3));
 }
 return points;
}
function skin(points,j,item,cam){
 const {g,x,y,depth,radius}=item;
 const source=g.skin??=tapSurface(g);
 view.multiplyMatrices(cam.matrixWorldInverse,g.m.matrix);
 let best=[1e4,1e4,1e4,1e4];
 for(const s of source){
    scratch.copy(s).applyMatrix4(view);
    const d=-scratch.z;
    if(d<.04)continue;
    scratch.applyMatrix4(cam.projectionMatrix);
    if(Math.abs(scratch.x)>.978||Math.abs(scratch.y)>.97)continue;
    const u=(scratch.x-x)*cam.aspect,v=(scratch.y-y);
    const k=Math.abs(u)>Math.abs(v)?u<0?0:1:v<0?2:3;
    const t=d+.44*depth*(u*u+v*v);
    if(t>=best[k])continue;
    best[k]=t;
    points[j+k].set(.5+.5*scratch.x,.5+.5*scratch.y,d,.04+Math.min(.064,.133*radius));
 }
}
export class Reach{
 constructor(world,audio,atlas){
   this.w=world;this.audio=audio;this.atlas=atlas;
   this.hands=world.rooms.devices;
   if(world.crossings)world.crossings.onSignal=(station,settled,i)=>{
      if(!audio?.active||audio.ctx?.state!=='running'||world.room!=='grand')return;
      const [X,Z,Y]=station,t=world.walker,p=t.p;
      const dx=X-p.x,dz=Z-p.z;
      const range=Math.hypot(dx,dz,Y+2.1-p.y);
      if(range>21)return;
      const pan=clamp((dx*Math.cos(t.heading)+dz*Math.sin(t.heading))/Math.max(2,Math.hypot(dx,dz)),-.88,.88);
      const volume=.13/(1+range*range*.018);
      if(!settled)audio.play(audio.samples.get('timber'),volume,pan,.67+i*.023);
      audio.play(audio.stepset[settled?0:1],volume*(settled?1.05:.66),pan,settled?.56:.71);
   };
   this.visits=recall();
   this.visits.floors??={};this.visits.works??={};
   this.pick=null;this.probeAt=-1;this.probe=0;this.visible=[];this.mode='walk';
   this.aim=$('focus');this.button=$('handle');this.copy=$('handle-text');
   this.button.addEventListener('click',()=>this.activate());
   this.hands.onAct=(g,label)=>{
     const key=g.key;
     const ledger=this.visits.works[key]??(this.visits.works[key]={});
     ledger[g.id]=label;
     this.save();this.atlas.refreshNotes?.();
     foley(this.audio,g,this.w.cam);
     this.flash(g,label);
   };
   this.prepare();
 }
 save(){try{localStorage.setItem(memory,JSON.stringify(this.visits))}catch{}}
 flash(g,label){
   const el=$('action-message');
   clearTimeout(this.dismiss);
   el.textContent=label;
   el.hidden=false;el.classList.remove('rise');
   requestAnimationFrame(()=>el.classList.add('rise'));
   this.dismiss=setTimeout(()=>{el.hidden=true},1650);
 }
 prepare(){
    const w=this.w;
    // One horizontal scan of 60 texels, sharing the actual resolved scene depth.
    // Query batches of up to twelve movable objects at the centre and the four sides.
    const at=Array.from({length:N},()=>new T.Vector4());
    const target=this.target=new T.WebGLRenderTarget(N,1,{depthBuffer:false,magFilter:T.NearestFilter,minFilter:T.NearestFilter});
    this.points=at;
    this.material=new T.ShaderMaterial({
       depthWrite:false,depthTest:false,blending:T.NoBlending,toneMapped:false,
       uniforms:{mapZ:{value:w.film.main.depthTexture},clip:{value:new T.Vector2(w.cam.near,w.cam.far)},at:{value:at}},
       vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
       fragmentShader:`uniform sampler2D mapZ;
       uniform vec4 at[${N}];
       uniform vec2 clip;
       void main(){
          vec4 p=at[int(gl_FragCoord.x)];
          float z=texture2D(mapZ,p.xy).r;
          float d=clip.x*clip.y/max(.000001,clip.y-(clip.y-clip.x)*z);
          float hit=step(p.z-p.w,d)*step(d,p.z+2.08*p.w);
          gl_FragColor=vec4(hit,step(p.z-p.w,d),d*.18,1.);
       }`
    });
    this.triangle=new T.Mesh(w.film.quad.geometry,this.material);this.triangle.frustumCulled=false;
 }
 // Prepare the depth probe against a resolved frame. Otherwise opening
 // the first usable object can trigger a synchronous program link.
 drawProbe(){
    const {renderer:r,cam,film}=this.w,prev=r.getRenderTarget();
    this.material.uniforms.mapZ.value=film.main.depthTexture;
    this.material.uniforms.clip.value.set(cam.near,cam.far);
    try{r.setRenderTarget(this.target);r.render(this.triangle,film.cam)}
    finally{r.setRenderTarget(prev)}
 }
 offers(pointer=false){
    const w=this.w,cam=w.cam,p=cam.position,aspect=Math.min(1.731,cam.aspect);
    const list=[];
    for(const it of w.rooms.live.values()){
       if(!it.group.visible||it.row.distance>4.16)continue;
       for(let g of it.gizmos){
         if(g.parentBell)continue;
         const twin=pointer&&counterparts[g.kind];
         for(let n=0;n<=(twin?1:0);n++){
         if(n)tmp.set(...twin);else this.hands.point(g,tmp);
         const dist=tmp.distanceTo(p),size=n?twin[3]:Math.min(1.13,g.scale);
         if(dist>2.82+size*.85||dist<.085)continue;
         projected.copy(tmp).applyMatrix4(cam.matrixWorldInverse);
         const depth=-projected.z;if(depth<.03)continue;
         projected.applyMatrix4(cam.projectionMatrix);
         const {x,y}=projected;
         if(Math.abs(x)>.961||Math.abs(y)>.964)continue;
         const score=Math.hypot(x*aspect,y*.85)+.128*dist-(this.pick===g?.142:0)-Math.min(.16,size*.166);
         const s=g.m.geometry.boundingBox.getSize(extent);
         const radius=clamp(size*.61+.074,.096,.673);
         list.push({g,dist,score,x,y,depth,radius,size,twin:n,rx:clamp((s.x+s.z)*.079/depth,.004,.061),ry:clamp(s.y*.222/depth,.005,.068)});
         }
       }
    }
    return list.sort((a,b)=>a.score-b.score).slice(0,maxItems);
 }
 scan(list,done,immediate=false){
    if(!list.length){done([]);return}
    const {renderer:r,cam}=this.w;
    const bytes=new Uint8Array(4*N),n=list.length*5;
    let i=0;
    for(const it of list){
       const {x,y,depth,radius,rx,ry}=it;
       const u=x*.5+.5,v=y*.5+.5;
       for(const [dx,dy]of [[0,0],[-rx,0],[rx,0],[0,-ry],[0,ry]])this.points[i++].set(u+dx,v+dy,depth,Math.min(.253,radius));
       if(!it.twin)skin(this.points,i-4,it,cam);
    }
    this.drawProbe();
    const finish=()=>{
      done(list.filter((it,k)=>{
         const j=20*k;let seen=0,hit=0;
         for(let p=j;p<j+20;p+=4){
            if(bytes[p+1])seen++;
            if(bytes[p])hit++;
         }
         return hit>0;
      }));
    };
    if(immediate){r.readRenderTargetPixels(this.target,0,0,n,1,bytes);finish();return}
    this.waiting=true;
    r.readRenderTargetPixelsAsync(this.target,0,0,n,1,bytes).then(finish).catch(()=>{done([])}).finally(()=>{this.waiting=false});
 }
 update(){
    const {cam,rooms,time}=this.w;
    const row=rooms.now;
    if(row&&row.xy<-.12&&row.dy<.1&&row.where&&!this.visits.floors[row.key]){
       this.visits.floors[row.key]=Date.now();
       this.save();this.atlas.refreshNotes?.();
    }
    if(!this.waiting&&time-this.probeAt>.106){
       this.probeAt=time;
       const list=this.offers();
       this.scan(list,data=>{
          this.visible=data;
          const first=data[0];
          this.pick=first&&first.score<.989?first.g:null;
       });
    }
    const g=this.pick;
    let valid=g&&g.item.group.visible&&rooms.live.get(g.key)===g.item;
    const p=g?this.hands.point(g,tmp):tmp;
    if(valid){
       projected.copy(p).project(cam);
       valid=p.distanceToSquared(cam.position)<15.13&&Math.abs(projected.x)<.968&&Math.abs(projected.y)<.94&&projected.z<1.;
    }
    const button=this.button;
    this.call=valid?null:this.w.crossings?.offer(this.w.walker);
    if(this.call){
       this.aim.hidden=true;
       if(this.copy.textContent!==this.call.label)this.copy.textContent=this.call.label;
       button.hidden=false;
       return;
    }
    if(!valid){
       if(!button.hidden){button.hidden=true;this.aim.hidden=true}
       return;
    }
    const dx=projected.x*.5,dy=projected.y*.5;
    this.aim.style.transform='translate3d('+((.5+dx)*innerWidth).toFixed(1)+'px,'+((.5-dy)*innerHeight).toFixed(1)+'px,0)';
    this.aim.hidden=false;
    const label=this.hands.label(g);
    if(this.copy.textContent!==label)this.copy.textContent=label;
    button.hidden=false;
 }
 activate(x,y){
   if(this.call&&x==null){
      const d=this.w.crossings,now=d.offer(this.w.walker);
      if(now&&now.i===this.call.i&&now.alt===this.call.alt){
         d.setRequest(now.i,now.alt);
         this.flash(null,now.here?'可以通行，楼梯会稍作停留':'已召唤楼梯，请在平台上等候');
         return true;
      }
   }
   let list=this.offers(x!=null);
   if(x!=null){
     const u=2*x/innerWidth-1,v=1-2*y/innerHeight;
     const dist=k=>Math.hypot((u-k.x)*innerWidth,(v-k.y)*innerHeight)*.5;
     list=list.filter(k=>dist(k)<Math.max(26,Math.min(.14*innerHeight,innerHeight*.56*k.size/k.depth))).sort((a,b)=>dist(a)-dist(b));
   }else list=list.filter(k=>k.g===this.pick&&k.score<1.03);
   let used=false;
   this.scan(list,visible=>{
     if(visible.length){
       const g=visible[0].g;
       used=this.hands.play(g,this.w.time);
       if(used){this.pick=g;this.copy.textContent=this.hands.label(g);this.probeAt=this.w.time-.08}
     }
   },true);
   return used;
 }
}
