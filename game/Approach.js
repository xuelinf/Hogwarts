// Two independent lanes: doorways/structural coverage and close-range detail.
// Coverage can overtake a large scenic mesh. A visitor may turn back or look
// around while a slow connection finishes furnishing the next room.
import {spaceAt} from '../src/Views.js';
const rooms={
  hall:['H01','H03','H07','H08','H06','H07a','H02','H04','W04'],
  grand:['I02','I06','I05','I01'],
  library:['I03','I07','I08'],
  potions:['I04','I09','I10'],
  keeper:['I11','I12']
};
const threshold={
  hall:['H01','H03','H07','H08','H06'],grand:['I05','I06','I02'],library:['I07','I08'],
  potions:['I09','I10'],keeper:['I12']
};
const interiors=new Set(Object.values(rooms).flat());
export const required=p=>rooms[spaceAt(p)]||[];
const dist=(p,x,z)=>Math.hypot(p.x-x,p.z-z);
const minimum=(p,x1,x2,z1,z2)=>Math.hypot(Math.max(0,x1-p.x,p.x-x2),Math.max(0,z1-p.z,p.z-z2));
const changing=new Set(['L08','L09','C14','C02','H05','W05']);
const dressing=new Set(['H03','H06','H07','H07a','H08','W04','I05','I06','I07','I08','I09','I10','I12']);
const extras=['C02','C11','C14','L01','L08','L09','L10','L11','L15','L17','W01','W03','W05'];
export class Approach{
  constructor(stream){
    this.stream=stream;
    this.dropped=new Map();this.done=new Set();this.once=new Set();this.small=[];this.polish=[];
    this.waiting='';this.retry=new Map();this.last=-1;this.intervals=0;
    this.saver=!!navigator.connection?.saveData;
    this.light=(navigator.deviceMemory||8)<=4;
  }
  cover(p,cam,jobs,now,quality){
    const s=this.stream,c=s.campus;
    const room=spaceAt(p),open=room==='crown';
    const hall=dist(p,-57,20.28);
    const grand=Math.min(dist(p,-27,16.81),minimum(p,-31,-23,-48,-6));
    const steps=minimum(p,-43,-10,-48,-8);
    const sections=s.detail.sections;
    const work=new Map(jobs);
    const want=(ids,at)=>{
       for(const id of ids)work.set(id,Math.min(at,work.get(id)??Infinity));
    };
    // The first step in each classroom, stair and passage must not wait for
    // adjacent towers to be downloaded. The distance is to a traversable door.
    if(hall<29)want(rooms.hall,hall/29-.89);
    if(grand<31)want(rooms.grand,grand/31-.74);
    if(steps<22){
       const d=minimum(p,-43,-30,-47,-8);
       const a=minimum(p,-24,-10,-34,-8);
       const b=minimum(p,-24,-10,-48,-34);
       if(d<19)want(rooms.library,d/19-.73);
       if(a<17)want(rooms.potions,a/17-.72);
       if(b<16)want(rooms.keeper,b/16-.74);
    }
    want(rooms[room]||[],-1);
    // Include the underside of the bridge, cliffs, shoreline and flags when
    // approached. Do not promote kilometres of distant foliage at the gate.
    for(const id of extras){
       let d=s.bounds.get(id).distanceToPoint(p);
       // The gate and the verges match the full survey in both loads.
       // Request the wider forest a few steps beyond the gate.
       if(id==='L01')d=p.y<44||p.x< -111||p.z>51||p.z< -90?0:150;
       if(id==='L08'||id==='L09')d=p.x< -75||p.z< -57||p.x>92||p.y<45?0:72;
       if(id==='C14')d=minimum(p,-73,-14,22,45);
       if(id==='C11')d=hall;
       if(d<84)want([id],.035+d/52);
    }
    // Bring the shore in at the head of the steps. The switchback
    // looks straight down the face before the walker is near lake level.
    if(open&&minimum(p,-82,-27,51,103)<6.7)want(['L02'],.35);
    const order=[...work].sort((a,b)=>a[1]-b[1]);
    this.order=order;
    const seed=[],hd=[];
    const strict=quality===0||this.saver||this.light;
    for(const [id,d]of order){
       if(s.pending.has(id)||(this.retry.get(id)??0)>now)continue;
       if((id==='L05'||id==='L06')&&p.y>43&&p.z<50)continue;
       const z=c.zones.get(id);
       if(z&&(!z.meta.shell||z.meta.canopy))continue;
       // On a small device the near packet already includes every vertex
       // of the seven exposed ledges. Skip it if the full cliffs are due.
       const detailShore=id==='L02'&&(!strict||quality===2&&!this.saver&&
          (navigator.deviceMemory||8)>=4&&s.hardware.maxTextureSize>=16384);
       const preview=detailShore?null:s.previews[id];
       const indoor=interiors.has(id),inRoom=rooms[room]?.includes(id);
       const look=s.clip.intersectsBox(s.bounds.get(id));
       if(!z&&preview&&(indoor||d<.63)){
         seed.push([id,d+(indoor?-.4:.21)]);continue;
       }
       if(!z&&!s.farKeys.has(id)&&!preview){seed.push([id,d]);continue}
       if(!inRoom&&(!open||indoor&&!look&&d>.02))continue;
       if(!inRoom&&dressing.has(id))continue;
       if(!inRoom&&id[0]==='H'&&hall>12)continue;
       if(!inRoom&&id[0]==='I'&&grand>14&&steps>13)continue;
       if(!inRoom&&id==='C01'&&dist(p,-27,5)>(strict?31:50))continue;
       if(id==='H05'&&hall>14)continue;
       if(id==='H08'&&preview)continue; // Same mesh, full-rate flame channels.
       if(z&&z.meta.shell&&['C06','W01','W03','W04'].includes(id))continue;
       const active=inRoom||d<(look?.24:.13)||changing.has(id)&&d<.22;
       if(!active&&(!look||d>(quality===2?.84:.46)))continue;
       if(strict&&z&&preview&&!changing.has(id)&&!inRoom&&d>.13)continue;
       if(strict&&!detailShore&&s.farKeys.has(id)&&d>.25)continue;
       const bytes=c.meta.get(id).bytes;
       let cost=Math.max(0,d)+Math.min(.85,bytes/180e6);
       if(!look)cost+=.25;
       if(inRoom)cost-=.93;
       if(id==='H05'&&hall<11)cost-=.44;
       hd.push([id,cost]);
    }
    this.small=seed.sort((a,b)=>a[1]-b[1]).map(x=>x[0]);
    this.large=hd.sort((a,b)=>a[1]-b[1]).map(x=>x[0]);
    s.queue=[...this.small,...this.large];
    s.interest=new Set(work.keys());
    this.activeRoom=room;
    this.strict=strict;
    this.quality=quality;
    this.props=[];
    // 296 triangles represent the distant skyline alone. A visitor already
    // inside the circle should not wait for the courtyard's warm-up timer.
    this.standing=open&&!this.saver&&s.bounds.get('L15').distanceToPoint(p)<16;
    if(this.standing&&!strict)this.props.push('grain');
    if(hall<25&&open)this.props.push('warm:hall');
    if(grand<22&&open)this.props.push('warm:grand');
    if(steps<12&&!open&&room!=='hall')this.props.push('warm:library','warm:potions','warm:keeper');
    if(open){
      if(p.y>51&&p.x>-95&&p.z<56&&s.hardware.maxTextureSize>=4176)this.props.push('courtyard');
      if(p.y<49||p.x< -84||p.z< -63||p.x>86)this.props.push('ground','contact','whinstone');
      if(p.y<43||p.z>50)this.props.push('fetch');
      if(!strict&&(quality===2||cam?.matrixWorld.elements[9]<-.12||p.y<35||now>5))this.props.push('sky:west');
      if(!strict&&(room!=='crown'||p.y>60||hall<13))this.props.push('lanternlight');
    }else{
      if(room==='hall'||room==='grand')this.props.push('sky:vault');
      this.props.push('lanternlight','fire');
      if(!strict)this.props.push('art','sky:'+room);
    }
    if(!strict&&!this.standing&&now>1.4)this.props.push('grain');
    if(open&&!strict&&now>3.4)this.props.push('breaklight');
    if(!strict&&now>7)this.props.push('sky:west-radiance','sky:dusk-radiance','contact','whinstone','ground','art');
  }
  gate(p,door,goal){
    const s=this.stream;
    const missing=key=>threshold[key]?.some(k=>!s.detail.sections.has(k));
    const blocked=goal===1&&missing('hall')&&spaceAt(p)!=='hall';
    door.goal=blocked?0:goal;
    this.door=door;
  }
  pass(point,x,z){
    const d=Math.hypot(x+57,z-20.22);
    if(this.door&&this.door.value<.71&&Math.abs(point.y-54)<2&&
       Math.abs(x+57)<2.42&&Math.abs(z-20.22)<1.05&&
       Math.abs(z-20.22)<Math.abs(point.z-20.22)){
       if(threshold.hall.some(k=>!this.stream.detail.sections.has(k)))this.blocked=performance.now();
       return false;
    }
    const room=d<1.48&&Math.abs(point.y-54)<2?'hall':spaceAt({x,y:point.y+1.58,z});
    if(!threshold[room])return true;
    if(!threshold[room].some(k=>!this.stream.detail.sections.has(k)))return true;
    if(spaceAt({x:point.x,y:point.y+1.58,z:point.z})===room)return true;
    if(room==='hall'&&d>Math.hypot(point.x+57,point.z-20.22))return true;
    this.blocked=performance.now();return false;
  }
  request(id,preview){
    const s=this.stream;
    this.last=s.lastTime;
    s.fetch(id,preview).then(()=>{this.retry.delete(id);this.dropped.delete(id)}).catch(error=>{
      const n=(this.dropped.get(id)||0)+1;
      this.dropped.set(id,n);
      this.retry.set(id,s.lastTime+Math.min(15,2**n));
      if(n===2&&!s.errors.includes(id))s.errors.push(id);
      console.warn('Retrying zone',id,error);
    });
  }
  pump(){
    const s=this.stream,c=s.campus;
    if(s.lastTime<.28&&!this.standing)return;
    if(this.standing&&!s.pending.size&&this.large.includes('L15')){
      this.large.splice(this.large.indexOf('L15'),1);
      this.request('L15',false);
    }
    if(this.small.length&&s.pending.size<3){
      const id=this.small.shift();
      if(id&&!s.pending.has(id))this.request(id,true);
      return;
    }
    if(s.pending.size>1||this.small.length)return;
    if(this.large.length&&!s.pending.size&&s.lastTime>1.35){
      this.request(this.large.shift(),false);
    }
    if(this.polishing||s.lastTime<(this.standing?.066:.76))return;
    const item=this.props.find(k=>!this.done.has(k));
    const tiers=c.maps.tiers;
    if(--this.intervals<=0){
      this.intervals=52;
      this.polish=tiers.visible(this.order,this.quality,this.strict);
    }
    const next=this.polish.shift();
    if(!next&&!item)return;
    const use=!!item&&(!next||this.intervals%6===3);
    if(use&&next)this.polish.unshift(next);
    this.polishing=Promise.resolve().then(()=>{
      if(!use)return tiers.promote(next.url,next.level);
      this.done.add(item);
      if(item.startsWith('warm:'))return s.look.prepareRoom(item.slice(5));
      if(item==='breaklight')return s.look.upgradeSun();
      if(item==='art')return s.look.upgradeArt();
      if(item==='grain')return s.detail.repl.promote();
      if(item==='ground')return c.highGround?.();
      if(item.startsWith('sky:'))return s.look.upgradeSky(item.slice(4));
      return s.look.upgradeField(item);
    }).catch(e=>console.warn('Keeping local preview',use?item:next?.url,e)).finally(()=>this.polishing=null);
  }
}
