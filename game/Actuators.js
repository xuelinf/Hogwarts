import * as T from 'three';
const { sin,cos,exp,log2,pow,max,min,PI }=Math;
const tau=2*PI;
const mat=new T.Matrix4(),origin=new T.Matrix4(),shift=new T.Matrix4(),point=new T.Vector3();
const clamp=t=>max(0,min(1,t));
const interp=t=>t*t*(3-2*t);
const gradual=t=>t*t*t*(10+t*(-15+6*t));
export const labels={
 herse:['降下铁闸','升起铁闸'],
 'case':['打开行李箱','合上箱盖'], codex:['翻开藏书','合上藏书'],light:['熄灯','点灯'],
 scope:['抬高望远镜','放低望远镜'],salute:['升起仪仗剑','放下仪仗剑'],
 gate:['推开门扇','合上门扇'],hatch:['推开百叶窗','合上百叶窗'],
 sluice:['关闭四风泉','打开四风泉'],valve:['开启温室喷淋','关闭喷淋'],post:['拆阅来信','折好信笺'],leaf:['翻页','翻回上一页'],drawer:['打开抽屉','关上抽屉']
};
const seconds={herse:3.818,vespers:12.5,letters:8.131,gambit:1.621,brew:6.43,loan:5.7,valve:1.05,post:.77,rise:3.9,counter:.537,case:.67,codex:.92,quill:5.3,bell:6.1,tongue:5.6,harp:1.7,swing:7.15,press:1.7,scope:1.27,globe:4.8,stir:3.28,fire:6.7,embers:3.7,orb:4.78,orbit:6.71,light:.431,organ:.95,fork:2.61,winch:2.45,dial:1.91,leaf:.87,spin:4.12};
const key='college.visits.3';
function restored(){
  try{return new Set(JSON.parse(localStorage.getItem(key))||[])}catch{return new Set()}
}
function persist(states){
  try{localStorage.setItem(key,JSON.stringify(Array.from(states)))}catch{}
}
function matrix(g,x=0,y=0,z=0,deform){
 const m=g.m,c=g.center;
 shift.makeTranslation(-c.x,-c.y,-c.z);
 mat.makeRotationAxis(g.axis,g.angle*g.amount);
 if(deform)mat.scale(deform);
 m.matrix.makeTranslation(c.x+x,c.y+y,c.z+z).multiply(mat).multiply(shift);
 m.matrixWorldNeedsUpdate=true;
}
function coal(g,emission){
 if(Math.abs((g.fade??1)-emission)<.003&&emission!==0&&emission!==1)return;
 const attr=g.m.geometry.getAttribute('aFinish'),raw=attr.array;
 if(!g.coals){
   const lit=[];
   for(let j=2;j<raw.length;j+=4)if(raw[j]>0)lit.push([j,pow(2,raw[j]/48)-1]);
   g.coals=lit;
 }
 for(const [j,k]of g.coals)raw[j]=min(255,Math.round(log2(1+k*emission)*48));
 if(g.coals.length)attr.needsUpdate=true;
 if(g.lamp)g.lamp.factor=emission;
 if(g.heat)g.heat.value=g.bed*(1.+(emission-1.)*.648);
 g.fade=emission;
}
function motion(g,time){
 const k=g.kind;
 const progress=clamp((time-g.start)/g.duration),t=progress*g.duration;
 const s=sin(PI*progress);
 const q=1-progress;
 const finish=progress>=1;
 let a=gradual(progress),drift=0,dx=0,dz=0;
 if(labels[k]){
    if(k==='light'){
       const f=g.goal?1-interp(progress):interp(progress);
       coal(g,clamp(g.goal?f:f*(1.0+sin(25*progress)*.28*(1.-progress))));
       g.amount=1-f;return finish;
    }
    const hinge=k==='case'||k==='hatch';
    if(hinge)a=1-pow(q,2)*cos(progress*2.03);
    g.amount=g.rest+(g.goal-g.rest)*a;
    if(k==='drawer'){drift=g.amount*.035;dx=g.axis.x*.24*g.amount;dz=g.axis.z*.24*g.amount}
 }else if(k==='counter'){
    g.amount=finish?g.step:g.rest+interp(progress)+.021*sin(progress*22.)*s;
 }else if(k==='rise'){
    const clear=interp(clamp(progress/.163))*interp(clamp(q/.164));
    const roll=gradual(clamp((progress-.146)/.273))*gradual(clamp((q-.133)/.337));
    g.amount=-roll*(.931+.067*sin(t*5.6));
    dx=-g.axis.z*.362*clear;dz=g.axis.x*.362*clear;
    drift=.243*clear+.342*roll+.032*s*cos(7*t);
 }else if(k==='vespers'){
    g.amount=gradual(progress);
 }else if(k==='letters'){
    const p=clamp(t/.709);
    drift=.033*Math.sin(PI*p);
    g.amount=p<1?sin(t*9.)*sin(p*PI):0;
 }else if(k==='brew'){
    g.amount=gradual(clamp(progress*1.817));
 }else if(k==='gambit'){
    g.amount=interp(clamp(t*1.477));
 }else if(k==='loan'){
    const rise=gradual(clamp(progress*3.3))*gradual(clamp(q*3.238));
    drift=rise*(.442+.031*sin(t*4.8));
    g.amount=rise*(.917+.127*sin(t*3.6));dz=.531*rise;
 }else if(k==='fire'||k==='embers'){
    const v=s*exp(-t*.243)*(1.37+.16*sin(time*17));
    g.amount=.0;coal(g,1+v*1.83);
    matrix(g,0,0,0,point.set(1+v*.09,1+v*.43,1+v*.08));return finish;
 }else if(k==='quill'){
    g.amount=s*(.39*sin(t*10.1)+.139*sin(t*29.721)+.192);
    const row=t*.854%1;
    dx=(row-.38)*.147*s;dz=.012*sin(t*14.31)*s;
    drift=.017*max(0,sin(t*24.98))*s+.027*sin(PI*clamp((row-.892)/.108));
 }else if(k==='bell'||k==='swing'||k==='tongue'){
    const speed=k==='swing'?5.378:k==='bell'?4.976:5.931;
    g.amount=sin(speed*t)*exp(-t*(k==='swing'?.199:.488))*min(1,q*8);
 }else if(k==='harp'||k==='fork'){
    g.amount=sin(t*(k==='fork'?85.:62.))*exp(-2.91*t)*min(1,q*4);
 }else if(k==='organ'){
    g.amount=Math.min(1,t*15)*(1-interp(clamp((progress-.47)*2.)));
 }else if(k==='press'||k==='winch'){
    g.amount=interp(progress)+.012*sin(t*22)*s;
    drift=k==='press'?-.161*s*s:0;
 }else if(k==='orb'||k==='spin'||k==='fly'){
    g.amount=interp(progress);drift=(k==='orb'?.339:.194)*s*s;
 }else if(k==='rune'||k==='compass'){
    g.amount=g.rest+1-pow(q,2.31)*cos(progress*1.9);
 }else g.amount=interp(progress);
 matrix(g,dx,drift,dz);
 return finish;
}
export class Mechanisms{
 constructor(rooms){
   this.rooms=rooms;this.jobs=new Set();this.states=restored();this.actions=0;this.last=null;
 }
 register(item){
   const all=item.gizmos;
   for(const part of item.driven){
      const used=all.filter(g=>g.extra===part.target);
      if(used.length)part.control=used.reduce((a,g)=>a.center.distanceToSquared(part.center)<g.center.distanceToSquared(part.center)?a:g);
   }
   for(const g of all){
     g.item=item;
     g.scale=g.m.geometry.boundingSphere.radius;
     const k=g.kind;
     if(k==='fire'||k==='light'){
       g.lamp=item.raw.emit.reduce((best,l)=>{
          const d=point.set(...l.p).distanceTo(g.focus);
          if(l.k==='window'||d>(k==='light'?.523:1.357))return best;
          return !best||d<best.d?{d,l}:best;
       },null)?.l;
     }
     if(k==='tongue'){
       const bell=all.filter(h=>h.kind==='bell').sort((l,r)=>l.center.distanceToSquared(g.center)-r.center.distanceToSquared(g.center))[0];
       if(bell&&g.center.distanceTo(bell.center)<.717){bell.clapper=g;g.parentBell=bell}
     }
     if(k==='counter'||g.extra==='phase'){
       g.step=0;
       for(let i=1;i<(k==='counter'?10:8);i++){
         if(this.states.has(g.id+'@'+i))g.step=i;
       }
       if(k==='counter'){g.amount=g.step;matrix(g)}
       else if(g.step){g.banked=g.step-1;g.triggered=true;g.start=-4000;g.duration=1}
     }
     if(this.states.has(g.id)&&labels[k]){
       g.goal=1;g.rest=0;g.start=-40;g.duration=1;
       motion(g,0);
     }
   }
 }
 forget(item){
   for(const g of item.gizmos)this.jobs.delete(g);
 }
 label(g){
    if(g.kind==='gambit')return this.salon?.next()||g.label;
    if(g.kind==='counter')return g.label+'  '+g.step*10+' → '+((g.step+1)%10)*10;
    if(g.extra==='chest')return g.goal?'合上球箱':g.label;
    if(g.extra==='pippins')return g.goal?'合上果箱':g.label;
    return labels[g.kind]?.[g.goal?1:0]||g.label;
 }
 point(g,to){return to.copy(g.focus).applyMatrix4(g.m.matrix)}
 play(g,t,related=false){
    if(!g||!g.item.group.visible)return false;
    if(g.kind==='herse'&&this.jobs.has(g))return false;
    if(g.parentBell&&!related)return this.play(g.parentBell,t);
    const toggle=labels[g.kind];
    if(this.jobs.has(g)&&t-g.start<(toggle?.269:g.kind==='bell'?1.3:.58))return false;
    const label=this.label(g);
    if(g.kind==='gambit'&&this.salon&&t-this.salon.move<(this.salon.final<this.salon.initial?2.67:1.56))return false;
    if(['vespers','gambit','letters','loan','brew'].includes(g.kind)){
       if(this.jobs.has(g)&&t-g.start<(g.kind==='gambit'&&this.salon?.final<this.salon?.initial?2.67:g.duration))return false;
       this.salon?.play(g,t);
    }
    if(g.extra==='orrery'||g.extra==='train'||g.extra==='drive'||g.extra==='carousel'||g.extra==='phase'){
       const previous=Math.max(0,Math.min(1,(t-(g.start??-5000))/(g.duration||1)));
       g.banked=(g.banked||0)+(g.triggered?gradual(previous):0);
       g.triggered=true;
    }
    g.start=t;g.rest=g.amount;g.duration=seconds[g.kind]??1.48;
    if(g.kind==='counter'||g.extra==='phase'){
       this.states.delete(g.id+'@'+g.step);
       g.step=(g.step+1)%(g.kind==='counter'?10:8);
       if(g.step)this.states.add(g.id+'@'+g.step);
       persist(this.states);
    }
    if(toggle){
       g.goal=g.goal?0:1;
       if(g.goal)this.states.add(g.id);else this.states.delete(g.id);
       persist(this.states);
    }
    this.jobs.add(g);
    if(g.clapper)this.play(g.clapper,t,true);
    if(!related){this.actions++;this.last={id:g.id,label,time:t};this.onAct?.(g,label)}
    return true;
 }
 drive(item,t,p){
    for(const a of item.driven){
       const g=a.control,dt=g?.triggered?t-g.start:1e4;
       const u=t*(tau/a.period)+a.phase;
       const push=g?.triggered?(g.banked+gradual(clamp(dt/g.duration))):0;
       let y=0;
       if(a.mode==='sally'){
          const pulse=(g?.amount||0);
          a.amount=0;
          y=a.gain*pulse+.0127*sin(pulse*63.44)*sin(pulse*PI);
       }else if(a.mode==='spool'){
          a.amount=a.gain*(g?.amount||0);
       }else if(a.mode==='watch'){
          const dx=p.x-a.center.x,dz=p.z-a.center.z,dist=Math.hypot(dx,dz);
          const turn=Math.atan2(dx,dz)-a.phase;
          const near=clamp((3.3-dist)*.81)*clamp((1.6-Math.abs(p.y-a.center.y))*1.51);
          const theta=Math.max(-1.44,Math.min(1.44,Math.atan2(Math.sin(turn),Math.cos(turn))));
          const scan=Math.tanh(Math.sin(u*1.65+.38*Math.sin(u*2.2))*5.6)*a.gain+.178*Math.cos(u*3.14);
          const goal=theta*near+scan*(1.-near*.866);
          // A timeline scrub may move backwards. Settle to this pose without
          // extrapolating a negative time step in the damping integrator.
          const delta=t-(a.last??(t-.09));
          const k=delta<0 ? 1 : -Math.expm1(-Math.min(.1,delta)*11.6);
          a.amount+=k*(goal-a.amount);a.last=t;
       }else if(a.mode==='balance')a.amount=sin(u+sin(u)*.018)*a.gain;
       else if(a.mode==='hover'){
          a.amount=a.gain*.085*cos(u*.5);
          y=a.gain*(.114*sin(u)+.018*sin(u*2.832));
       }else if(a.mode==='lift'){
          a.amount=0;
          y=a.gain*(.5-.5*cos(u));
       }else if(a.mode==='wave'){
          a.amount=a.gain*(sin(u)+.316*sin(2.918*u));
       }else a.amount=u+push*tau*a.gain;
       matrix(a,0,y,0);
    }
 }
 tick(t){
    for(const g of this.jobs)if(motion(g,t))this.jobs.delete(g);
 }
}
