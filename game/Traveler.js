const TAU=2*Math.PI;
const arrivalPitch={B:.25,G:.19,T:.06,C:-.18,D:-.17,E:-.07,N:-.26,U:-.28,M:-.08,H:0,F:.17,
  BR:.13,K:.11,AT:.38,SKY:.14,LANTERN:.025,GEARS:-.11,WATCH:.04,ROOF:.08,WOOD:.03,WH:.08,O:-.04,
  PITCH:.17,OWL:-.07,R:-.36,Q:-.2,FOR:.025,J:.06,YARD:.08,CL:.17,STONE:.135,SUN:.03};
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
export function angle(x){return x-TAU*Math.round(x/TAU)}
export const metres=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const length=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

export class Traveler{
  constructor(g,at){
    this.g=g;
    let id=g.fromPoint(at);
    if(id<0)id=g.nearest(at.x,at.y,at.z,.65,.5);
    if(id<0)throw Error('落脚点不在步行区内');
    const p=g.point(id);
    this.p=g.index(at.x,at.z)===id%g.size?{x:at.x,y:p.y,z:at.z}:p;
    this.cell=id;this.eye=p.y+g.eye;
    this.heading=at.yaw??(at.heading||0)*Math.PI/180;
    this.pitch=at.pitch??.065;
    this.speed=0;this.distance=0;this.motion=0;
    this.vx=this.vz=0;this.footfall=0;this.route=null;
    this.keys=new Set();this.stick=[0,0];this.lookTime=0;this.guiding=false;
    this.onArrive=()=>{};this.onStop=()=>{};this.onBlocked=()=>{};
    this.limit=()=>true;this.sway=true;
  }
  snapshot(){return this.crossings?this.crossings.saving(this):{...this.p,yaw:this.heading,pitch:this.pitch}}
  look(dx,dy){
    this.arrival=null;
    this.heading=angle(this.heading+dx);
    this.pitch=clamp(this.pitch-dy,-1.47,1.46);
    this.lookTime=2.1;
  }
  release(){this.keys.clear();this.stick=[0,0];this.vx=this.vz=0}
  stop(reason=''){
    this.route=null;this.guiding=false;this.arrival=null;
    this.vx=this.vz=0;this.onStop(reason);
  }
  follow(points,target,guide=false){
    if(!points.length)return;
    if(this.g.fromPoint(points[0])!==this.cell){this.onBlocked('起点已经变化，请重新选点');return}
    const start={...this.p};
    const path=[start,...points];
    const left=new Float32Array(path.length);
    for(let i=path.length-2;i>=0;i--)left[i]=left[i+1]+length(path[i],path[i+1]);
    this.route={points:path,at:1,stop:points.stop||0,lead:points.lead||0,left,total:left[0],remain:left[0],target,guide};
    this.guiding=!guide;
    this.arrival=null;this.lookTime=0;this.release();
  }
  step(x,z){
    const g=this.g,p=this.p;
    const t=g.trace(this.cell,p.x,p.z,x,z);
    if(t<0||!this.limit(x,z))return false;
    if(this.guiding&&this.crossings?.waiting(this)&&this.crossings.map.entries.has(t))return false;
    const dist=Math.hypot(p.x-x,p.z-z);
    p.x=x;p.z=z;p.y=g.get(t)/g.units;this.cell=t;
    this.distance+=dist;return true;
  }
  walk(dx,dz){
    const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.042));
    const p=this.p;
    for(let i=0;i<n;i++){
      const x=p.x+dx/n,z=p.z+dz/n;
      if(this.step(x,z))continue;
      const xFirst=Math.abs(dx)>Math.abs(dz);
      const a=()=>Math.abs(dx)>1e-7&&this.step(x,p.z);
      const b=()=>Math.abs(dz)>1e-7&&this.step(p.x,z);
      if(!(xFirst?a()||b():b()||a()))break;
    }
  }
  ahead(m){
    let p=this.p;
    const {at,points}=this.route;
    for(let i=at;i<points.length;i++){
      const q=points[i],d=metres(p,q);
      if(d>=m&&d>0){
        const f=m/d;
        return{x:p.x+f*(q.x-p.x),y:p.y+f*(q.y-p.y),z:p.z+f*(q.z-p.z)};
      }
      m-=d;p=q;
    }
    return p;
  }
  followStep(dt,run){
    const p=this.p,r=this.route;
    r.waiting=false;
    let q=this.ahead(1.85);
    if(Math.abs(q.y-p.y)>.37)q=this.ahead(1.06);
    const dy=(q.y-p.y)/Math.max(.32,metres(p,q));
    const dir=Math.atan2(q.x-p.x,p.z-q.z);
    const delta=angle(dir-this.heading);
    if(this.lookTime<=0){
      this.heading=angle(this.heading+clamp(delta*(1-Math.exp(-7.4*dt)),-2.7*dt,2.7*dt));
      this.pitch+=(clamp(-.054+Math.atan(dy)*.66,-.64,.43)-this.pitch)*(1-Math.exp(-4.9*dt));
    }
    const close=(p.x< -8&&p.x>-68&&p.z<28&&p.z>-49)||(p.z<-96&&p.x< -243&&p.x>-262&&p.z>-120);
    const rate=clamp(1-.45*Math.abs(dy),.57,1);
    const turn=this.lookTime>0?1:clamp(1.58-Math.abs(delta)*.84,0,1);
    const speed=(run?6.2:close?2.28:3.75)*turn*rate*clamp(r.remain,.35,1);
    let d=dt*speed;
    while(d>0&&r.at<r.points.length){
      const b=r.points[r.at],s=metres(p,b);
      const k=Math.min(.038,d,s);
      if(r.lead&&r.at>r.lead)r.lead=0;
      if(s<=1e-7){r.at++;continue}
      const x=s<=k?b.x:p.x+(b.x-p.x)*k/s,z=s<=k?b.z:p.z+(b.z-p.z)*k/s;
      if(!this.step(x,z)){
        if(!this.limit(x,z))return;
        if(this.crossings?.waiting(this)){r.waiting=true;return}
        this.stop();this.onBlocked('前面通道变窄了，已停下');return;
      }
      d-=k;
      if(s<=k)r.at++;
    }
    if(r.at>=r.points.length){
      this.route=null;this.guiding=false;
      if(this.lookTime<=0&&Number.isFinite(r.target.heading)){
        this.arrival={heading:r.target.heading*Math.PI/180,pitch:r.target.pitch??arrivalPitch[r.target.id]??.055};
      }
      this.onArrive(r.target);return;
    }
    r.remain=r.left[r.at]+length(p,r.points[r.at]);
  }
  tick(dt){
    const old=this.distance,keys=this.keys;
    const held=(...ids)=>Number(ids.some(k=>keys.has(k)));
    const [x,y]=this.stick;
    const side=held('KeyD')-held('KeyA')+x;
    const forward=held('KeyW','ArrowUp')-held('KeyS','ArrowDown')+y;
    const turn=held('ArrowRight','KeyE')-held('ArrowLeft','KeyQ');
    const tilt=held('PageDown')-held('PageUp');
    if(turn||tilt)this.look(turn*dt*1.68,tilt*dt*1.18);
    this.lookTime=Math.max(0,this.lookTime-dt);
    const run=held('ShiftLeft','ShiftRight')||this.run;
    const moving=Math.hypot(side,forward);
    if(moving>.025){
      if(this.guiding)this.stop('自由行走');
      this.arrival=null;
    }
    if(this.arrival){
      const e=this.arrival,delta=angle(e.heading-this.heading),factor=1-Math.exp(-4.8*dt);
      this.heading=angle(this.heading+clamp(delta*factor,-2.05*dt,2.05*dt));
      this.pitch+=(e.pitch-this.pitch)*factor;
      if(Math.abs(delta)+Math.abs(e.pitch-this.pitch)<.001)this.arrival=null;
    }
    if(this.guiding)this.followStep(dt,run);
    else{
      const a=this.heading,s=Math.sin(a),c=Math.cos(a);
      const speed=(run?5.7:2.75)/Math.max(1,moving);
      const f=1-Math.exp(-dt*(moving?17:29));
      this.vx+=((side*c+forward*s)*speed-this.vx)*f;
      this.vz+=((side*s-forward*c)*speed-this.vz)*f;
      if(Math.abs(this.vx)+Math.abs(this.vz)>.006)this.walk(this.vx*dt,this.vz*dt);
    }
    this.speed=(this.distance-old)/dt;
    this.motion+=(Math.min(1,this.speed/2.7)-this.motion)*(1-Math.exp(-12*dt));
    this.eye+=(this.p.y+this.g.eye-this.eye)*(1-Math.exp(-18*dt));
    this.footfall+=(this.distance-old)*4.13;
  }
  pose(cam){
    const a=this.sway?this.motion:0;
    const offset=.010*a*Math.sin(this.footfall);
    cam.rotation.order='YXZ';cam.rotation.set(this.pitch,-this.heading,-offset*.10);
    cam.position.set(this.p.x+Math.cos(this.heading)*offset,this.eye+Math.sin(this.footfall*2-.8)*.014*a,this.p.z+Math.sin(this.heading)*offset);
    cam.updateMatrixWorld();
  }
}
