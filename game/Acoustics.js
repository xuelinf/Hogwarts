import {asset} from './Resources.js';
// No autoplay. Open a single, local Web Audio graph only on explicit request.
// Spatial emitters are in the same metre coordinate system as the floor.
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const length=(p,x,y,z)=>Math.hypot(x-p.x,y-p.y,z-p.z);
const fade=(d,r)=>1/(1+(d/r)**2);
const ambience=['wind','ripples','hearth','gears','quill','broth'];
const transients=['door','timber','owl'];
export class Acoustics{
  constructor(){
    this.active=false;this.voices=new Map();this.samples=new Map();
    this.mark=0;this.swing=1;this.previous=null;this.woodTime=-1;this.callTime=26;
    this.lastUpdate=-1;this.steps=0;
  }
  async load(){
    const c=this.ctx;
    this.master=c.createGain();this.master.gain.value=0;
    const limiter=c.createDynamicsCompressor();limiter.threshold.value=-11;limiter.ratio.value=6;
    limiter.attack.value=.005;limiter.release.value=.28;this.master.connect(limiter).connect(c.destination);
    const room=c.createConvolver(),ir=c.createBuffer(2,Math.round(c.sampleRate*1.35),c.sampleRate);
    for(let k=0;k<2;k++){
      const a=ir.getChannelData(k);
      for(let i=0;i<a.length;i++)a[i]=i<c.sampleRate*.02?0:(Math.random()*2-1)*Math.exp(-7.5*i/a.length);
    }
    room.buffer=ir;this.send=c.createGain();this.send.gain.value=.08;
    this.send.connect(room).connect(this.master);
    this.stepset=Array.from({length:6},(_,i)=>this.impact(i));
    await Promise.all([...ambience,...transients].map(async key=>{
      const r=await fetch(asset('audio/'+key+'.mp3'));
      if(!r.ok)throw Error('Missing recording '+key);
      const buf=await c.decodeAudioData(await r.arrayBuffer());this.samples.set(key,buf);
    }));
    for(const name of ambience)this.voices.set(name,this.play(this.samples.get(name),0,0,1,true));
  }
  impact(i){
    const c=this.ctx,b=c.createBuffer(1,Math.floor(c.sampleRate*.27),c.sampleRate);
    const a=b.getChannelData(0),wood=i>=2&&i<4,dirt=i>3;
    let lo=0,mid=0,high=0,s=0;
    for(let n=0;n<a.length;++n){
      const t=n/c.sampleRate,sample=Math.random()*2-1;
      lo+=.022*(sample-lo);mid+=.17*(sample-mid);high+=.36*(sample-high);s+=.028*(lo-s);
      const heel=Math.min(t/.004,1)*Math.exp(-t*(wood?33:45));
      const toe=t>.066?Math.min(1,(t-.066)/.016)*Math.exp(-(t-.066)*31):0;
      const grit=dirt?.35:.09;
      a[n]=(heel+.46*toe)*(3.1*s+(wood?1.7:1)*(lo-s)+.32*(mid-lo))
         +(grit*(high-mid)+.02*(sample-high))*(heel+toe*.83);
    }
    return b;
  }
  play(buf,value,pan,rate,loop=false){
    if(!buf)return;
    const c=this.ctx,node=c.createBufferSource(),v=c.createGain(),p=c.createStereoPanner();
    node.buffer=buf;node.loop=loop;node.playbackRate.value=rate;
    v.gain.value=value;p.pan.value=clamp(pan,-1,1);
    node.connect(v).connect(p).connect(this.master);
    if(!loop)p.connect(this.send);
    node.start();return {node,v,p};
  }
  async toggle(){
    if(!this.ctx){
      const Audio=window.AudioContext||window.webkitAudioContext;
      this.ctx=new Audio();
      this.ready=this.load();
    }
    this.active=!this.active;
    if(this.active){
      await this.ctx.resume();await this.ready;
      this.mark=0;this.previous=null;
    }
    this.sync();return this.active;
  }
  sync(){
    if(!this.ctx||!this.master)return;
    const c=this.ctx,enabled=this.active&&!document.hidden;
    if(enabled&&c.state==='suspended')c.resume().catch(()=>{});
    this.master.gain.setTargetAtTime(enabled?.67:0,c.currentTime,.085);
    if(!enabled)setTimeout(()=>{if(!this.active||document.hidden)c.suspend().catch(()=>{})},390);
  }
  update(world,t){
    const c=this.ctx;
    if(!this.active||!this.voices.size||!c||c.state!=='running')return;
    const time=world.time;
    if(time-this.lastUpdate<.033)return;
    this.lastUpdate=time;
    const p=t.p,x=p.x,y=p.y,z=p.z,room=world.room;
    const now=c.currentTime,approach=(key,value,pan=0)=>{
      const {p:stereo,v}=this.voices.get(key);
      v.gain.setTargetAtTime(value,now,.31);stereo.pan.setTargetAtTime(pan,now,.2);
    };
    const align=(a,b)=>clamp(((a-x)*Math.cos(t.heading)+(b-z)*Math.sin(t.heading))/Math.max(2,Math.hypot(a-x,b-z)),-.9,.9);
    const dock=z>71&&x<-58&&y<8;
    const wood=x< -88&&x> -165&&Math.abs(z+64)<3.5;
    const hut=x< -242&&x> -260&&z< -105&&z> -118;
    const inside=room!=='crown'||hut;
    const fire=room==='hall'?Math.min(length(p,-64.7,54.9,1),length(p,-49.2,54.9,3)):
      room==='keeper'?length(p,-17,62,-41):hut?length(p,-254,38,-113):400;
    const shore=length(p,-80,1,87),mech=length(p,-56,81,-64);
    this.send.gain.setTargetAtTime(inside?.32:dock||wood?.16:.04,now,.24);
    approach('wind',inside?.021:wood||dock?.12:clamp(.22+(y-36)*.0012,.13,.35));
    approach('ripples',inside?0:clamp(.95*fade(shore,27)+.28*fade(y,9),0,.94));
    approach('hearth',.92*fade(fire,8),room==='hall'?clamp((x+57)/9,-.6,.6):0);
    approach('gears',1.2*fade(mech,7),align(-56,-64));
    approach('quill',room==='library'?.46*fade(length(p,-36.5,54.6,-27),2.45):0,align(-36.5,-27));
    approach('broth',room==='potions'?.52*fade(length(p,-17.3,54.6,-17),3.2):0,align(-17.3,-17));
    if(this.previous!==null&&this.previous!==world.door.goal&&world.gateDistance()<15)
      this.play(this.samples.get('door'),.28,align(-57,20),world.door.goal?.88:.74);
    this.previous=world.door.goal;
    if(time>this.callTime&&!inside&&!wood){
      this.play(this.samples.get('owl'),x< -150?.17:.055,align(-305,-7),.965);
      this.callTime=time+49+Math.random()*24;
    }
    if(t.speed>.34&&t.distance>=this.mark){
      const running=t.speed>4.05;
      this.mark=t.distance+(running?1.48:Math.max(.72,t.speed*.343));
      const earth=z< -90||x< -170;
      const index=wood||dock||hut?2:earth?4:0;
      this.swing=-this.swing;this.steps++;
      this.play(this.stepset[index+(this.swing>0?1:0)],.22*clamp(t.speed/2.6,.3,1.14),this.swing*.14,.87+Math.random()*.19);
      if((dock||wood)&&time>this.woodTime){
        this.woodTime=time+5+Math.random()*7;
        this.play(this.samples.get('timber'),.105,-this.swing*.35,.84+Math.random()*.14);
      }
    }
  }
}
