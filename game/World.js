import * as T from 'three';
import {nativeTextures,warmSamplerSet} from './Samplers.js';
import {WestWing} from './WestWing.js';
import {Rooms} from './Rooms.js';
import {openCampus} from '../src/Campus.js';
import {createLook} from '../src/Look.js';
import {Photography} from '../src/Photography.js';
import {spaceAt,exposureOf} from '../src/Views.js';
import {GreatDoor} from '../src/Interactions.js';
import {loadHorizon} from '../src/Horizon.js';
import {Detail} from './Detail.js';
import {Stream} from './Stream.js';
import {MeshoptDecoder} from '../vendor/meshoptimizer/meshopt_decoder.mjs';

const clamp=T.MathUtils.clamp;
export class World{
  constructor(canvas){
    this.canvas=canvas;
    const renderer=this.renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
    renderer.toneMapping=T.AgXToneMapping;
    this.scene=new T.Scene();
    this.lantern=new T.PointLight(0xffd4a2,0,10,1.82);this.scene.add(this.lantern);this.lamp='auto';
    this.cam=new T.PerspectiveCamera(66,1,.104,15900);
    this.film=new Photography(renderer,{samples:4});
    this.quality=1;this.time=0;this.animate=true;this.lastPrep=-1;
    this.frame=0;this.lastReflect=-4;this.lastPose=-1;this.lastCull=-1;
    this.seen=-1;this.transition=null;
  }
  size(w,h,factor=1){
    this.w=w;this.h=h;this.cam.aspect=w/h;this.cam.updateProjectionMatrix();
    const samples=this.quality===0?0:Math.min(this.renderer.capabilities.maxSamples,4);
    const target=this.film.main;
    if(target.samples!==samples){target.dispose();target.samples=samples}
    const max=this.quality===2?3600000:this.quality===0?975000:1920*1080;
    const s=Math.min(window.devicePixelRatio||1,Math.sqrt(max/(w*h)))*factor;
    const a=Math.max(2,Math.round(w*s*.5)*2),b=Math.max(2,Math.round(h*s*.5)*2);
    if(this.canvas.width===a&&this.canvas.height===b)return;
    this.renderer.setSize(a,b,false);this.film.setSize(a,b);
  }
  async open(walker,progress){
    this.walker=walker;walker.pose(this.cam);
    await MeshoptDecoder.ready;
    if(MeshoptDecoder.useWorkers)MeshoptDecoder.useWorkers(3);
    const fast=await nativeTextures(this.renderer);
    const c=this.campus=await openCampus(undefined,{anisotropy:8,concurrency:3,fast,incremental:true});
    c.seekFrame(1198);c.pinZoneFrame('I06',1198);
    this.door=new GreatDoor(c);
    this.door.set(this.gateDistance()<9?1:0);this.door.speed=.88;
    const [look,horizon]=await Promise.all([createLook(this.scene,c,this.renderer),loadHorizon(c)]);
    this.look=look;this.film.mist=look.mist;this.film.optics=look.optics;
    for(const k of ['wetGrain','poolTime','sluice','afterglow'])this.film.finish.uniforms[k]=look.fountain.u[k];this.scene.add(c.root);
    this.detail=new Detail(c,horizon);
    const rooms=this.rooms=new Rooms(this.scene,look,this.renderer);
    this.detail.repl=rooms;
    this.salon=new WestWing(c,rooms.devices);
    const college=rooms.open();
    const stream=this.stream=new Stream(c,this.detail,this.look);
    await stream.open();progress?.(.16);
    await stream.start(this.cam.position,r=>progress?.(.16+r*.78));
    await this.roomAt(true);
    await college;await rooms.prime(this.cam.position,true);
    progress?.(.98);
  }
  async warm(progress){
    const {renderer:r,scene,cam,detail,stream}=this;
    const home=cam.position.clone(),opening=this.door.value;
    const saved=cam.quaternion.clone(),prev=r.getRenderTarget(),small=new T.WebGLRenderTarget(96,54,{type:T.HalfFloatType,samples:this.film.main.samples,depthTexture:new T.DepthTexture(96,54,T.UnsignedIntType)});
    const paint=()=>new Promise(requestAnimationFrame);
    const job=async(f)=>{
      cam.updateMatrixWorld(true);
      r.setRenderTarget(small);r.render(scene,cam);
      progress?.(f);await paint();
    };
    try{
      this.mapCount=warmSamplerSet(r,this.campus);
      const room=spaceAt(cam.position);
      for(let j=0;j<6;j++){
        cam.quaternion.copy(saved);
        cam.rotateOnWorldAxis(new T.Vector3(0,1,0),j*Math.PI/3);
        if(j%2)cam.rotateX(-.26);
        cam.updateMatrixWorld(true);
        stream.visibility(cam,room);detail.update(cam,900);
        await job((j+1)*.095);
      }
      // Some grasses are first visible through the slit between two
      // moving door leaves. Link these uncommon instanced programs now.
      const sward=detail.sections.get('L09');
      if(sward)await r.compileAsync(sward.group,cam,scene);
      // The planar pass uses single-sample floating-point surfaces. On Metal
      // this is a separate pipeline, and first use can hitch at the threshold.
      if(this.quality>0){
        cam.position.set(-53.91,55.62,25.34);
        cam.lookAt(-39.73,55.2,51.1);cam.updateMatrixWorld(true);
        this.look.water.setSea(true);
        stream.visibility(cam,room);
        const width=this.quality===2?1152:832;
        this.look.water.capture(scene,cam,width,Math.round(width/cam.aspect),detail);
        await paint();progress?.(.601);
        cam.position.copy(home);cam.quaternion.copy(saved);
      }
      // Make each nearby indoor material resident before first crossing a threshold.
      for(const [id,s] of detail.sections){
        const warm=id[0]==='H'||id[0]==='I'||id==='W04'||id==='C05'||id==='C04'||id==='C06'||id==='C10'||id==='C14';
        s.group.visible=warm;
        if(!warm)continue;
        for(const q of s.fixed){
          q.o.visible=true;
          const idx=q.row?.ix[4];if(idx)q.g.setIndex(idx);
        }
      }
      await this.look.setRoom('crown');
      if(detail.sections.has('H05')){
        cam.position.set(-56.46,55.622,23.89);
        cam.lookAt(-57,60.34,-18.46);
        this.door.set(.249);
      }
      await job(.68);
      // The room probes and the sky have different PMREM resolutions. WebGL
      // specializes surface programs for each resolution, even on identical walls.
      await this.look.setRoom('hall');
      await job(.79);
      // Build reflections while still behind the entry screen, including the probe roughness levels.
      const ball=new T.Mesh(new T.SphereGeometry(1,8,6),new T.MeshStandardMaterial({roughness:.65}));
      ball.frustumCulled=false;scene.add(ball);
      for(const {group}of detail.sections.values())group.visible=false;
      let k=0;
      for(const name of Object.keys(this.campus.manifest.reflections)){
        await this.look.setRoom(name);await job(.88+.022*++k);
      }
      ball.removeFromParent();ball.material.dispose();ball.geometry.dispose();
      this.seen=-1;await this.roomAt();
    }finally{
      this.door.set(opening);cam.position.copy(home);cam.quaternion.copy(saved);cam.updateMatrixWorld(true);
      r.setRenderTarget(prev);small.dispose();this.draw(.016,true);progress?.(1);
    }
  }
  gateDistance(){
    const {x,z}=this.cam.position;return Math.hypot(x+57,z-20);
  }
  roomAt(initial=false){
    if(this.transition)return this.transition;
    const room=spaceAt(this.cam.position),revision=this.stream.revision;
    if(this.room===room&&this.seen===revision)return;
    this.room=room;this.seen=revision;
    const outside=room==='crown';
    this.look.tune({outside,dusk:.46,light:1});
    if(initial)this.renderer.toneMappingExposure=exposureOf({preset:room});
    this.transition=this.look.setRoom(room).finally(()=>this.transition=null);
    return this.transition;
  }
  draw(dt,init=false){
    const t0=performance.now();
    const {cam,walker,campus:c,look,renderer:r,stream,detail,film}=this;
    walker.pose(cam);
    const p=cam.position;
    this.time+=dt;const time=this.time;
    const d=this.gateDistance();
    if(d<9.8)this.door.goal=1;
    else if(d>13)this.door.goal=0;
    this.door.update(dt);
    if(this.animate&&(time-this.lastPose>.039||init)){
      this.lastPose=time;this.salon.update(time);
      c.seekFrame(1+(1197+time*24)%1439);
    }
    if(this.time-this.lastPrep>.32||init){
      this.lastPrep=this.time;
      stream.prepare(p,time);
    }
    if(!init&&!this.hold)stream.pump();
    this.roomAt();
    const room=this.room;
    const interiorHigh=room==='crown'&&p.y>57.2&&p.x> -99&&p.x<139&&p.z<40&&p.z> -92;
    const darkWood=room==='crown'&&p.x< -87&&p.x> -167&&Math.abs(p.z+64)<3.5;
    const hut=p.x< -242&&p.x> -260&&p.z< -105&&p.z> -118;
    const tower=p.x< -294&&p.z> -16&&p.z<1&&p.y>76;
    this.rooms.update(p,time,dt,init,this.quality);
    look.fountain.update(p,this.rooms,time,dt);
    const light=interiorHigh||darkWood||hut||tower;
    const f=this.rooms.current?.depth?this.rooms.lampFactor:0;
    const exposure=T.MathUtils.lerp(light?1.52:exposureOf({preset:room}),1.56,f);
    r.toneMappingExposure+=(exposure-r.toneMappingExposure)*(1-Math.exp(-4.6*dt));
    look.uniforms.uVespers.value=time-this.salon.vespers;
    look.update(cam,time);
    const flame=this.lamp==='on'?7.1:this.lamp==='off'?0:T.MathUtils.lerp(light?(interiorHigh?5.6:darkWood?.371:2.6):room==='crown'?0:.46,.292,f);
    const lantern=this.lantern;
    const fade=init?1:1-Math.exp(-5.5*dt);
    lantern.intensity+=(flame*(1+.015*Math.sin(time*7.7)+.011*Math.sin(time*4.73))-lantern.intensity)*fade;
    lantern.position.set(.26,-.34+.025*Math.sin(walker.footfall),-.14).applyQuaternion(cam.quaternion).add(p);
    stream.visibility(cam,room);
    detail.factor=(this.quality===0?1.45:this.quality===2?.69:1)/Math.sqrt(cam.zoom);
    look.water.setSea(room==='crown');
    const reflect=(init||look.water.exposed())&&(p.y<29||darkWood||p.z>45||p.z>33&&p.x< -44&&p.y<59||p.z>25&&p.y<57&&cam.matrixWorld.elements[10]<-.56)&&this.quality>0&&look.water.present&&room==='crown';
    if(reflect&&(init||time-this.lastReflect>(this.quality===2?.083:p.y<5?.102:.204))){
      this.lastReflect=time;
      const width=this.quality===2?1152:832;
      look.water.capture(this.scene,cam,width,Math.round(width/cam.aspect),detail);
    }
    look.water.enabled(reflect);
    const t1=performance.now();
    const stats=detail.update(cam,this.canvas.height);
    const t2=performance.now();
    film.finish.uniforms.wetStrength.value=this.quality&&p.y>53.7&&p.y<68.?T.MathUtils.smoothstep(68.-p.y,0,8):0.;
    film.draw(this.scene,cam);
    const t3=performance.now();
    this.stats={...film.stats,scene:stats.count,instances:stats.vis,parts:stats.parts,
      width:this.canvas.width,height:this.canvas.height,tick:t1-t0,cull:t2-t1,draw:t3-t2,
      room,zones:this.detail.sections.size,waiting:stream.queue.length+stream.pending.size,door:this.door.value};
    c.drain(t3-t0<12?.75:.284);
    this.frame++;
  }
}
