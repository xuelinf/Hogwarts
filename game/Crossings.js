// Edits to the ordinary campus grid are sparse. The four flights define
// nine legal combinations, rasterised with the same body and corner guards.
// Bits 0–8 mark supporting poses. Bits 9–12 mark the swept volumes.
const transitions=[[0,1,2,1],[0,1,0,2]];
const states=[[0,0,0,0],[0,0,1,0],[0,0,0,1],
              [0,1,0,0],[0,1,1,0],[0,1,0,1],
              [1,1,0,0],[1,1,1,0],[1,1,0,1]];
const duration=[7.34,7.57,7.74,7.18];
const wait=[[10.45,3.21,11.81,4.15],[5.43,10.71,6.35,9.43]];
const ease=t=>t<=0?0:t>=1?1:t*t*t*(10.+t*(-15.+6.*t));
const half=Math.PI*.5;
const uid=['M1812','M1813','M1814','M1815'];
const turns=[-1,-1,1,-1];
const angles=[half,Math.PI,-half,-half];
const approachDir=[[[0,-1],[1,0]],[[-1,0],[0,-1]],[[0,1],[1,0]],[[0,1],[-1,0]]];
const station=[[-32.7,10.7,54.,60.4],[-21.3,10.7,60.4,66.],
   [-32.7,-.7,66.,72.5],[-21.3,-.7,72.5,78.5]];

export class Landings{
 constructor(g,buffer){
   if(!buffer?.byteLength||buffer.byteLength%6!==0||Math.abs(g.cell-.1)>1e-8||g.units!==200)throw Error('转梯通行数据版本不符');
   this.g=g;
   const positions=new Map(),entries=new Map(),table=new Uint16Array(buffer);
   let extras=0;
   for(let j=0;j<table.length;j+=3){
     const x=(table[j]&255)*.1-39.95,z=(table[j]>>8)*.1-7.95;
     const index=g.index(x,z),h=table[j+1],mask=table[j+2];
     const list=positions.get(index)||[];
     let id=-1;
     if(mask&1){
       id=g.at(index,h);
       if(id<0||g.get(id)!==h)throw Error('转梯与地层未对齐');
     }else{
       id=index+(g.maxLevels+1+list.length)*g.size;
       extras++;
     }
     const record={id,h,mask};
     list.push(record);entries.set(id,record);positions.set(index,list);
   }
   this.extra=extras;this.entries=entries;this.columns=positions;
   this.active=1;this.turning=0;
   const local=this.grid=Object.create(g);
   local.junction=this;
   local.get=id=>entries.get(id)?.h??g.get(id);
   local.at=(i,h)=>{
      const list=positions.get(i);
      if(!list)return g.at(i,h);
      let choose=-1,d=g.stepUnits+1;
      for(const r of list){
        const dh=Math.abs(r.h-h);
        if(dh<d&&this.allows(r.mask)){choose=r.id;d=dh}
      }
      if(choose>=0)return choose;
      const old=g.at(i,h);
      return old<0||entries.has(old)?-1:old;
   };
 }
 allows(mask){
   return (mask&this.active)===this.active&&!(mask&this.turning);
 }
 // Include alternate floor addresses in the walking map and map picking.
 delta(i,sample,best){
   const stack=this.columns.get(i);
   if(!stack)return best;
   const g=this.g;
   let delta=Infinity;
   const add=(id,h)=>{
      const d=h-sample;
      if(Math.abs(d)<Math.abs(delta)&&this.permits(id))delta=d;
   };
   if(g.low[i])add(i,g.low[i]);
   const ext=g.extra;
   for(let k=g.alt.get(i),n=1;ext[k]===i;k+=2,n++)add(i+g.size*n,ext[k+1]);
   for(const r of stack)add(r.id,r.h);
   return delta;
 }
 permits(cell){
   const r=this.entries.get(cell);
   return !r||this.allows(r.mask);
 }
}


// No global replanning on every frame. If we start on a turned flight we
// walk to the nearest public landing, then join the ordinary campus graph.
function anchor(local,start){
 if(!local.entries.has(start))return [start];
 const {g,grid}=local,w=g.width;
 const pending=[start],prev=new Map([[start,-1]]);
 for(let j=0;j<pending.length&&j<20000;j++){
   const id=pending[j],i=id%g.size;
   if(!local.entries.has(id)){
     const result=[];
     for(let u=id;u>=0;u=prev.get(u))result.push(u);
     return result.reverse();
   }
   for(const d of [1,-1,w,-w,w-1,w+1,-w-1,-w+1]){
     const v=grid.next(id,i+d);
     if(v>=0&&!prev.has(v)){prev.set(v,id);pending.push(v)}
   }
 }
 return [];
}

function control(delay){
 return {station:0,arrival:0,swing:-1,delay,clearance:0,obstruction:-1,elapsed:0,cycle:0,request:null};
}

export class Crossings{
 constructor(g,buffer){
   this.map=new Landings(g,buffer);
   this.g=g;this.grid=this.map.grid;
   this.pairs=[control(2.16),control(4.77)];
   this.shaft=[0,0,0,0];
   this.guards=[0,0,0,1,0,1,0,1];
   this.onSignal=()=>{};this.planning=false;
   this.moves=0;this.held=false;
 }
 get at(){return 3*this.pairs[0].station+this.pairs[1].station}
 get destination(){return this.pairs[0].arrival*3+this.pairs[1].arrival}
 get busy(){return !!this.map.turning}
 sync(){
   const [a,b]=this.pairs;
   const start=a.station*3,end=a.arrival*3;
   this.map.active=(1<<(start+b.station))|(1<<(end+b.station))|
                   (1<<(start+b.arrival))|(1<<(end+b.arrival));
   this.map.turning=(a.swing<0?0:512<<a.swing)|(b.swing<0?0:512<<b.swing);
   const base=states[this.at];
   for(let i=0;i<4;i++)this.shaft[i]=base[i];
   const locks=this.guards;
   for(let i=0;i<4;i++){
      locks[i*2]=base[i];locks[i*2+1]=1-base[i];
   }
   locks[1]*=base[1];
   locks[5]*=1-base[3];
   for(const pair of this.pairs){
      const n=pair.swing;
      if(n<0)continue;
      const p=pair.elapsed/duration[n];
      const u=(p-.117)/.766;
      this.shaft[n]=base[n]+(1.-2.*base[n])*ease(u);
      // Raise the lock behind the stair first. Open the facing
      // lock only when the landing is aligned. At two corners the heel
      // of a second stair runs through the same radial slot.
      const up=ease(p/.113),down=1.-ease((p-.887)/.113);
      locks[n*2]=base[n]?down:up;
      locks[n*2+1]=base[n]?up:down;
      if(n===1)locks[1]=base[n]?1-up:1-down;
      if(n===3)locks[5]=base[n]?1-down:1-up;
   }
 }
 // Positions saved on moving links include the actual combination. Reload
 // at the same landing if the body is still supported by this revision.
 restore(at){
   if(!at||!Number.isInteger(at.stops)||at.stops<0||at.stops>8)return false;
   const stops=at.stops;
   for(let j=0;j<2;j++){
     const pair=this.pairs[j],v=j?stops%3:Math.floor(stops/3);
     pair.station=pair.arrival=v;pair.cycle=transitions[j].indexOf(v);
     pair.delay=6.5;pair.clearance=0;pair.obstruction=-1;pair.swing=-1;pair.elapsed=0;pair.request=null;
   }
   this.sync();
   return this.grid.fromPoint(at)>=0;
 }
 saving(t){
   return {...t.p,yaw:t.heading,pitch:t.pitch,stops:this.at};
 }
 begin(n,to,id){
   const pair=this.pairs[n],last=pair.station;
   if(pair.swing>=0||to===last)return false;
   const row=states[this.at],next=states[n?this.at+to-last:this.at+3*(to-last)];
   let swing=-1;
   for(let j=0;j<4;j++){
     if(row[j]!==next[j]){
        if(swing>=0)return false;
        swing=j;
     }
   }
   pair.arrival=to;pair.elapsed=0;pair.swing=swing;
   this.sync();
   if(!this.map.permits(id)){
      pair.swing=-1;pair.arrival=last;
      this.sync();return false;
   }
   this.moves++;
   this.onSignal(station[swing],false,swing);
   return true;
 }
 finish(n){
   const p=this.pairs[n],next=p.arrival;
   const sequence=transitions[n];
   let i=(p.cycle+1)%4;
   if(sequence[i]!==next)i=sequence.indexOf(next);
   this.onSignal(station[p.swing],true,p.swing);
   p.cycle=i;p.station=next;p.swing=-1;p.elapsed=0;
   p.delay=wait[n][i];
   if(p.request===next){p.request=null;p.delay=Math.max(18,p.delay)}
   this.sync();
 }
 // The lower member of a pair can only change direction when the other
 // member is in its clearing position. Release each catch in sequence.
 next(n,request){
   const p=this.pairs[n];
   if(request==null)return transitions[n][(p.cycle+1)%4];
   if(!n)return p.station+Math.sign(request-p.station);
   return p.station?0:request;
 }
 target(t,n){
   if(this.planning)return this.pairs[n].station;
   if(t.route){
      if(t.route.lead>0&&this.map.entries.has(t.cell))return this.pairs[n].station;
      return n?t.route.stop%3:Math.floor(t.route.stop/3);
   }
   return this.pairs[n].request;
 }
 waiting(t){
   return t.guiding&&!t.route.lead&&(this.busy||this.at!==t.route.stop)&&
       Math.abs(t.p.x+27)<9.8&&Math.abs(t.p.z-5)<9.8&&t.p.y>52&&t.p.y<80;
 }
 chart(c,p,map,scale){
   if(Math.abs(p.x+27)>17||Math.abs(p.z-5)>17||p.y<52||p.y>80||scale<6)return;
   c.save();
   for(let i=0;i<4;i++){
      const [x,z,lo,hi]=station[i];
      if(p.y<lo-.53||p.y>hi+.53)continue;
      const [[a,b],[d,e]]=approachDir[i];
      const u=this.shaft[i]*half;
      const dx=a*Math.cos(u)+d*Math.sin(u),dz=b*Math.cos(u)+e*Math.sin(u);
      const moving=this.pairs[i>>1].swing===i;
      const [X,Z]=map({x,z});
      c.save();c.translate(X,Z);c.rotate(Math.atan2(dz,dx));c.scale(scale,scale);
      c.strokeStyle='rgba(35,35,29,.62)';c.fillStyle=moving?'rgba(85,73,51,.53)':'rgba(199,174,119,.69)';
      c.lineWidth=.112;c.fillRect(1.28,-.76,8.49,1.52);c.strokeRect(1.28,-.76,8.49,1.52);
      c.beginPath();
      for(let r=1.82;r<9.7;r+=.7){c.moveTo(r,-.75);c.lineTo(r,.75)}
      c.lineWidth=.071;c.stroke();
      c.beginPath();c.moveTo(3.3,0);c.lineTo(7.37,0);c.moveTo(6.21,-.43);c.lineTo(7.4,0);c.lineTo(6.21,.43);
      c.lineWidth=.17;c.strokeStyle=moving?'rgba(239,184,88,.95)':'rgba(255,241,186,.96)';c.stroke();
      c.restore();
   }
   c.restore();
 }
 offer(t){
   const {x,y,z}=t.p;
   if(t.route||Math.abs(x+27)>8.45||Math.abs(z-5)>8.45||y<53.6||y>79||t.speed>.92||Math.abs(t.pitch)>1.04)return null;
   const sx=Math.sin(t.heading),sz=-Math.cos(t.heading);
   let choice=null,best=.5;
   for(let i=0;i<4;i++){
      const [x0,z0,lo,hi]=station[i];
      const top=Math.abs(y-hi)<.26;
      if(!top&&Math.abs(y-lo)>.26)continue;
      const k=top?-1:1;
      for(let j=0;j<2;j++){
         const [dx,dz]=approachDir[i][j];
         const ax=x-x0-(top?11.4*dx:0),az=z-z0-(top?11.4*dz:0);
         if(ax*ax+az*az>4.2||(ax*dx+az*dz)*k>.46)continue;
         // Two landings accept either an up stair or a down stair in
         // exactly the same direction. Looking up/down chooses between
         // them. Near eye level prefer the already available stair.
         const facing=k*(sx*dx+sz*dz);if(facing<=.73)continue;
         const pair=this.pairs[i>>1];
         const here=pair.swing!==i&&states[this.at][i]===j;
         const inbound=pair.swing===i&&states[this.at][i]!==j;
         const score=facing+(Math.abs(t.pitch)>.087?k*t.pitch*.12:here?.048:inbound?.024:0);
         if(score<=best)continue;
         const calling=pair.request!=null||inbound;
         const label=pair.request!=null&&pair.obstruction===t.cell?'请退到平台中央':(calling?'等待':here?'留住':'召来')+(top?'下行':'上行')+'楼梯';
         choice={i,alt:j,here,calling,label};best=score;
      }
   }
   return choice;
 }
 setRequest(i,alt){
   const p=this.pairs[i>>1];
   const to=states[this.at][i]===+alt&&p.swing<0?p.station:i===0?(alt?2:1):alt?(i===3?2:1):0;
   p.request=to;p.delay=0;
   if(p.station===to&&p.swing<0){p.request=null;p.delay=18}
 }
 advance(t,dt){
   // Keep the static graph valid until the guide has joined a permanent
   // cell at either end. Occupancy always wins over the idle timetable.
   if(this.held)return;
   for(let j=0;j<2;j++){
     const pair=this.pairs[j];
     if(pair.swing>=0){
       pair.elapsed=Math.min(duration[pair.swing],pair.elapsed+dt);
       if(pair.elapsed>=duration[pair.swing])this.finish(j);
       continue;
     }
     pair.delay-=dt;
     pair.clearance-=dt;
     const request=this.target(t,j);
     if(request===pair.station)continue;
     if(request==null&&pair.delay>0)continue;
     const next=this.next(j,request);
     // Let a departing visitor step clear of the last tread and adjoining
     // seams before unlocking the drive, even with a request queued.
     if(pair.clearance<=0){
       pair.obstruction=-1;
       if(!this.begin(j,next,t.cell)){
          pair.obstruction=t.cell;pair.clearance=1.26;
       }
     }
   }
   this.sync();
 }
 pose(campus){
   for(let i=0;i<4;i++){
      const o=campus.get(uid[i]);if(!o)continue;
      const a=(angles[i]+turns[i]*this.shaft[i]*half)*.5;
      o.quaternion.set(0,Math.sin(a),0,Math.cos(a));
      o.updateMatrix();
   }
   // Segment heights are taken from the original telescopic rails.
   for(let i=0;i<6;i++){
      const a=campus.get('M'+(1787+i)),b=campus.get('M'+(1794+i));
      if(a){a.position.y=retracted[i]+this.guards[2]*travel[i];a.updateMatrix()}
      if(b){b.position.y=retracted[i]+this.guards[3]*travel[i];b.updateMatrix()}
   }
 }
}


export const retracted=[65.818,65.858,65.880,65.918,65.939,65.962];
export const travel=[.161,.310,.493,.657,.833,1.022];


// The worker uses one connected-component overlay for each settled pose.
// Dynamic addresses are ordinary endpoints in the matching overlay.
export class Junction{
 constructor(paths,buffer){
   this.g=paths.g;this.normal=paths;
   this.map=new Landings(this.g,buffer);
   this.alt=paths.withStairs(this.map);
 }
 solve(from,to,stop=0){
    if(!stop)return {...this.normal.solve(from,to),stop:0};
    const m=this.map;
    m.active=1<<stop;
    if(!m.permits(from))throw Error('楼梯已转向，请重新选点');
    if(m.permits(to)){
       this.alt.turns.select(stop);
       try{return {...this.alt.solve(from,to),stop}}
       catch(err){if(!m.entries.has(to))throw err}
    }
    // A map click can explicitly target a tread in its default pose.
    // First escort the visitor to a permanent landing at the current end.
    const link=anchor(m,from);
    if(!link.length)throw Error('等楼梯停稳后再选点');
    const result=this.normal.solve(link.at(-1),to);
    const prefix=link.slice(0,-1).map(id=>m.grid.point(id));
    result.points=prefix.concat(result.points);
    return {...result,stop:0,lead:prefix.length?prefix.length+1:0};
 }
}
