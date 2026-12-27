import {Directory} from './Directory.js';
import {restoreSurvey} from './WalkSheet.js';
import {unpack} from './Ground.js';
import {Floor,confined} from './Floor.js';
import {metres,angle} from './Traveler.js';
const $=k=>document.getElementById(k);
const CIRCLE=2*Math.PI,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const radial=(ctx,x,y,r)=>{ctx.beginPath();ctx.arc(x,y,r,0,CIRCLE)};
const delta=(u,v)=>Math.hypot(u.x-v.x,u.z-v.z,u.y-v.y);
const colors=[[28,51,61],[76,91,79],[130,109,82],[176,153,113],[207,177,120],[53,64,60],[108,126,96]];
const palettes=colors.map(([r,g,b])=>Array.from({length:256},(_,k)=>{
  const dx=(k-128)*.76;return[r+dx,g+dx,b+dx*.94];
}));
const next=(w)=>{
  const {points,at}=w.route,p=w.p;
  let j=at;
  if(w.guiding)return w.ahead(2.6);
  while(j<points.length-1&&delta(p,points[j])<1.45)j++;
  return points[j];
};
export class Atlas {
  constructor(ground,walker,places){
    this.g=ground;this.t=walker;this.places=places;
    this.floor=new Floor(ground);
    this.paper=$('paper');this.map=this.paper.getContext('2d');
    this.radar=$('dial').getContext('2d');this.strip=$('ribbon').getContext('2d');
    this.center={...walker.p};this.zoom=4;this.hot=[];this.visible=false;
    this.points=null;this.pending=false;this.hover=null;this.built=false;
    this.survey=document.createElement('canvas');
    this.ready=this.engrave();
    this.rebuild();this.listen();
  }
  async engrave(){
    const data=new Uint8Array(restoreSurvey(this.g,await unpack('survey')));
    const w=this.survey.width=this.g.width/2,h=this.survey.height=this.g.height/2;
    const ctx=this.survey.getContext('2d'),tex=ctx.createImageData(w,h),dst=tex.data;
    if(data.length!==w*h*2)throw Error('地图尺寸不符');
    let seed=499;
    for(let j=0,i=0;j<data.length;j+=2,i+=4){
      const k=data[j],p=palettes[k][data[j+1]];
      seed=(Math.imul(seed,1664525)+1013904223)|0;
      const dx=seed/2147483648*4;
      const edge=(data[j-2]!==k||data[j-2*w]!==k)&&(k===2||k===3||k===4)?-20:0;
      dst[i]=p[0]+dx+edge;dst[i+1]=p[1]+dx+edge;dst[i+2]=p[2]+dx+edge;dst[i+3]=255;
    }
    ctx.putImageData(tex,0,0);this.built=true;this.render();
  }
  bind(rooms,reach){
    this.registry=new Directory(this,rooms,reach);
    this.refreshNotes=()=>this.registry.dirty=true;
  }
  rebuild(){
    if(this.registry)return this.registry.rebuild();
    const query=$('filter').value.trim().toLowerCase();
    const list=$('places');list.replaceChildren();this.buttons=new Map();let group;
    for(const p of this.places){
      if(query&&!(p.group+' '+p.name+' '+p.english).toLowerCase().includes(query))continue;
      if(group!==p.group){
        const title=document.createElement('h3');title.textContent=group=p.group;list.append(title);
      }
      const b=document.createElement('button'),s=document.createElement('span');
      b.type='button';b.append(document.createTextNode(p.name),s);b.dataset.place=p.id;
      if(this.target?.id===p.id)b.classList.add('active');
      b.addEventListener('click',()=>this.select(p,true));
      this.buttons.set(p.id,b);list.append(b);
    }
    this.distances();
  }
  distances(){
    for(const p of this.places){
      const node=this.buttons.get(p.id);if(!node)continue;
      const s=delta(this.t.p,p);node.firstElementChild.textContent=s<1.2?'在此':Math.round(s)+' m';
    }
  }
  select(p,frame){
    this.target=p;this.points=null;
    this.registry?.selected(p);
    for(const [k,b]of this.buttons)b.classList.toggle('active',k===p.id);
    $('destination').textContent=p.name;
    $('length').textContent='计算步行距离…';
    $('plan').hidden=false;$('guide').disabled=$('follow').disabled=true;
    this.render();
    this.onPlan?.(p,(e,path)=>{
      if(this.target!==p)return;
      if(e){$('length').textContent=e;this.render();return}
      this.points=path;
      const total=path.reduce((s,p,i)=>s+(i?delta(p,path[i-1]):0),0);
      const rise=p.y-this.t.p.y;
      $('length').textContent=total<.35?'就在这里':'步行 '+Math.round(total)+' 米'+(Math.abs(rise)>4?' · '+(rise>0?'↑':'↓')+Math.round(Math.abs(rise))+' 米':'');
      $('guide').disabled=$('follow').disabled=total<.35;
      if((frame||this.registry?.selectedFloor)&&this.registry?.modeMap!=='floor')this.fit(path);
      this.render();
    });
  }
  fit(points){
    let x=Infinity,z=Infinity,X=-Infinity,Z=-Infinity;
    for(const p of points){x=Math.min(x,p.x);z=Math.min(z,p.z);X=Math.max(X,p.x);Z=Math.max(Z,p.z)}
    const top=this.registry?.selectedFloor?112:88,bottom=this.h>581?198:151;
    this.zoom=clamp(Math.min((this.w-122)/Math.max(24,X-x),Math.max(80,this.h-top-bottom)/Math.max(24,Z-z)),.095,15);
    this.center={x:(x+X)/2,z:(z+Z)/2+(bottom-top)*.5/this.zoom};
  }
  show(tab){
    this.visible=true;this.distances();
    $('here').textContent='当前位置　'+$('place').textContent;
    this.target=null;this.points=null;$('plan').hidden=true;
    this.registry?.opened(tab);
    for(const b of this.buttons.values())b.classList.remove('active');
    this.resize();
    if(this.t.route){
      this.fit([this.t.p,...this.t.route.points.slice(this.t.route.at)]);
    }else{
      const close=confined(this.t.p);
      this.zoom=close?clamp(Math.min(this.w/69,this.h/56),8,17):clamp(Math.min(this.w/252,this.h/196),1.1,6);
      this.center={...this.t.p};
      if(!close&&Math.abs(this.center.x)<105&&Math.abs(this.center.z)<90){
        this.center.x=-9;this.center.z=-9;
      }
    }
    this.render();
  }
  resize(){
    if(!this.visible)return;
    const r=this.paper.getBoundingClientRect();this.w=r.width;this.h=r.height;this.ratio=Math.min(2,devicePixelRatio||1);
    const width=Math.round(this.w*this.ratio),height=Math.round(this.h*this.ratio);
    const changed=this.paper.width!==width||this.paper.height!==height;
    this.paper.width=width;this.paper.height=height;
    if(changed){
       if(this.registry?.modeMap==='floor'&&this.registry.selectedFloor)this.registry.focus(false);
       else if(this.points?.length)this.fit(this.points);
       else if(this.t.route)this.fit([this.t.p,...this.t.route.points.slice(this.t.route.at)]);
    }
    this.render();
  }
  display(c,x,z,w,h,zoom){
    c.fillStyle='#1a3038';c.fillRect(0,0,w,h);
    if(!this.built)return;
    const {left,near,cell}=this.g;
    const a=(left-x)*zoom+w*.5,b=(near-z)*zoom+h*.5;
    const src=this.survey;
    c.imageSmoothingEnabled=true;c.imageSmoothingQuality='medium';
    c.drawImage(src,a,b,src.width*cell*2*zoom,src.height*cell*2*zoom);
  }
  trail(c,points,start,map,scale){
    if(!points?.length)return;
    c.save();c.lineWidth=scale*5.6;c.lineCap=c.lineJoin='round';
    c.beginPath();c.moveTo(...map(this.t.p));
    for(let k=start;k<points.length;k++)c.lineTo(...map(points[k]));
    c.strokeStyle='rgba(31,34,30,.82)';c.stroke();
    c.lineWidth=scale*2.75;c.strokeStyle='#ffe8a6';c.stroke();
    radial(c,...map(points.at(-1)),scale*5);
    c.fillStyle='#f0ce72';c.strokeStyle='#251f10';c.lineWidth=scale*1.6;c.fill();c.stroke();c.restore();
  }
  arrow(c,x,y,s,cone){
    c.save();c.translate(x,y);c.rotate(this.t.heading);c.scale(s,s);
    if(cone){
      const f=c.createRadialGradient(0,0,4,0,0,52);
      f.addColorStop(0,'#ffefb484');f.addColorStop(1,'#ffefb400');
      c.beginPath();c.moveTo(0,0);c.arc(0,0,52,-2.43,-.71);c.closePath();c.fillStyle=f;c.fill();
    }
    c.beginPath();c.moveTo(0,-11);c.lineTo(7.6,8.3);c.lineTo(0,5);c.lineTo(-7.6,8.3);c.closePath();
    c.fillStyle='#fdf7d9';c.strokeStyle='#11232a';c.lineWidth=1.8;c.lineJoin='round';c.stroke();c.fill();c.restore();
  }
  render(){
    if(!this.visible)return;
    const c=this.map,{w,h,zoom:s,center:{x,z}}=this,p=this.t.p;
    c.setTransform(this.ratio,0,0,this.ratio,0,0);this.display(c,x,z,w,h,s);
    const close=s>7&&Math.abs(x-p.x)<w*.5/s+16&&Math.abs(z-p.z)<h*.5/s+16;
    if(this.registry?.modeMap==='floor'){this.registry.draw(c,x,z,w,h,s);return}
    if(close)this.floor.draw(c,p,x,z,w,h,s);
    const label=document.querySelector('.cartography');
    label.textContent=close?'脚下楼层　·　暖色上行　·　青色下行　·　点地面选目的地':'拖动地图　·　滚轮缩放　·　点地面选目的地';
    const map=u=>[(u.x-x)*s+w*.5,(u.z-z)*s+h*.5];
    if(close)this.t.crossings?.chart(c,p,map,s);
    const fog=c.createRadialGradient(w/2,h/2,0,w/2,h/2,Math.hypot(w,h)*.53);
    fog.addColorStop(0,'rgba(10,18,20,.04)');fog.addColorStop(1,'rgba(10,18,22,.43)');c.fillStyle=fog;c.fillRect(0,0,w,h);
    const band=[.5,1,2,5,10,20,50,100,200].find(v=>v*s>=55)||200;
    $('scale').textContent=band+' m';$('ruler').style.width=band*s+'px';
    const route=this.t.route;
    const pts=this.points??route?.points;
    this.trail(c,pts,this.points?0:route?.at,map,1);
    const order=(this.registry?.nodes(s)??this.places.slice()).sort((a,b)=>{
      const priority=u=>u===this.target?-1000:({G:-49,O:-48,F:-47,PITCH:-46,OWL:-45,HUT:-44,J:-43,B:-42,BR:-41,FOR:-37,C:-36,WOOD:-35,A:-34,AT:-33,CL:-32}[u.id]||0);
      return priority(a)-priority(b)
    });
    const records=this.hot=[],boxes=[];
    c.font='600 14px "Songti SC","Noto Serif CJK SC",serif';
    c.textAlign='center';c.textBaseline='middle';
    for(const q of order){
      const [a,b]=map(q);if(a<0||b<0||a>w||b>h)continue;
      const chosen=q===this.target;
      if(!chosen&&!q.branch&&close&&Math.abs(q.y-p.y)>3&&metres(p,q)<21)continue;
      const len=c.measureText(q.name).width/2+8;
      const y=b-21,rect=[a-len,y-13,a+len,b+9];
      const text=chosen||!boxes.some(r=>rect[0]<r[2]&&rect[2]>r[0]&&rect[1]<r[3]&&rect[3]>r[1]);
      if(!text&&s<2)continue;
      if(text)boxes.push(rect);
      records.push({p:q,x:a,y:b,rect:text?rect:null});
    }
    for(let j=records.length-1;j>=0;j--){
      const {p:q,x:a,y:b,rect}=records[j],hot=q===this.target||q===this.hover;
      c.save();c.translate(a,b);c.rotate(Math.PI/4);
      c.fillStyle=hot?'#ebbf64':'#ead6aa';c.strokeStyle='#162124';c.lineWidth=1.7;
      const r=hot?6:rect?4.8:2.8;
      c.fillRect(-r,-r,r*2,r*2);c.strokeRect(-r,-r,r*2,r*2);c.restore();
      if(!rect&&!hot)continue;
      c.lineWidth=3.8;c.lineJoin='round';c.strokeStyle='#17232bba';c.fillStyle=hot?'#ffda83':'#f7edd3';
      c.strokeText(q.name,a,b-19);c.fillText(q.name,a,b-19);
    }
    if(this.target&&!this.target.id){radial(c,...map(this.target),6);c.fillStyle='#ecc67a';c.fill()}
    this.arrow(c,...map(p),1.12,true);
  }
  dial(){
    const c=this.radar,w=c.canvas.width,r=w/2,t=this.t,p=t.p;
    const inside=confined(p),s=inside?10.6:5.45;
    c.clearRect(0,0,w,w);c.save();radial(c,r,r,r-3);c.clip();
    this.display(c,p.x,p.z,w,w,s);
    if(inside)this.floor.draw(c,p,p.x,p.z,w,w,s);
    const v=c.createRadialGradient(r,r,r*.21,r,r,r);
    v.addColorStop(0,'#07101328');v.addColorStop(.8,'#08101377');v.addColorStop(1,'#091417f2');
    c.fillStyle=v;c.fillRect(0,0,w,w);
    const map=q=>[(q.x-p.x)*s+r,(q.z-p.z)*s+r];
    if(inside)t.crossings?.chart(c,p,map,s);
    if(t.route){
      const {points,at}=t.route;
      if(!inside)this.trail(c,points,at,map,2.2);
      else{
        let end=at+1;
        while(end<points.length&&Math.abs(points[end-1].y-p.y)<2.2&&metres(points[end-1],p)<23)end++;
        this.trail(c,points.slice(at,end),0,map,2.2);
      }
    }
    for(const q of this.places){
      if(Math.abs(q.y-p.y)>4||metres(p,q)>33||metres(p,q)<2)continue;
      c.save();c.translate(...map(q));c.rotate(.7854);c.strokeStyle='#1c2723';c.lineWidth=2;c.strokeRect(-6,-6,12,12);c.fillStyle='#efcd8c';c.fillRect(-6,-6,12,12);c.restore();
    }
    this.arrow(c,r,r,2,true);
    c.restore();
    for(const [a,b,k]of [[2,3,'#c8b58c'],[6,5,'#171f20'],[12,1.4,'#e2cf9c']]){
      radial(c,r,r,r-a);c.lineWidth=b;c.strokeStyle=k;c.stroke();
    }
    c.textAlign='center';c.font='bold 23px Georgia';c.fillStyle='#fbe7b8';c.fillText('N',r,40);
  }
  ribbon(){
    const c=this.strip,w=c.canvas.width,r=w/2,t=this.t;
    c.clearRect(0,0,w,104);
    const fade=c.createLinearGradient(0,0,w,0);
    for(const [x,a]of [[0,0],[.33,.78],[.5,1],[.67,.78],[1,0]])fade.addColorStop(x,'rgba(255,242,213,'+a+')');
    c.strokeStyle=fade;c.fillStyle=fade;c.lineWidth=1.5;c.textAlign='center';
    const yaw=t.heading*180/Math.PI;const gap=5.1;
    const names=['N','NE','E','SE','S','SW','W','NW'];
    c.beginPath();
    for(let i=Math.floor(yaw/5)-16;i<=Math.ceil(yaw/5)+16;i++){
      const x=(i*5-yaw)*gap+r;
      if(i%9===0){
        c.font=(i%18?'19':'25')+'px Georgia';c.fillText(names[(i/9+16)%8],x,52);
      }else{c.moveTo(x,39);c.lineTo(x,i%3?46:54)}
    }
    c.stroke();c.fillStyle='#efd69c';c.beginPath();c.moveTo(r-6,14);c.lineTo(r+6,14);c.lineTo(r,23);c.fill();
    if(t.route){
      const q=next(t),a=angle(Math.atan2(q.x-t.p.x,t.p.z-q.z)-t.heading);
      const x=clamp(r+gap*a*180/Math.PI,17,w-17);
      c.save();c.translate(x,75);c.rotate(a);c.fillStyle='#ffe494';c.beginPath();c.moveTo(0,-14);c.lineTo(10,9);c.lineTo(0,5);c.lineTo(-10,9);c.fill();c.restore();
    }
  }

  listen(){
    const hit=(u,v)=>this.hot.find(({x,y,rect:r})=>Math.hypot(u-x,v-y)<10||(r&&u>r[0]&&u<r[2]&&v>r[1]&&v<r[3]))?.p;
    const zoomBy=(ratio,u=this.w/2,v=this.h/2)=>{
      const s=this.zoom;
      this.zoom=clamp(s*ratio,.5,this.registry?.modeMap==='floor'?132:36);
      this.center.x+=(u-this.w/2)*(1/s-1/this.zoom);
      this.center.z+=(v-this.h/2)*(1/s-1/this.zoom);this.render();
    };
    $('filter').oninput=()=>this.rebuild();
    $('in').onclick=()=>zoomBy(1.6);$('out').onclick=()=>zoomBy(1/1.6);
    $('center').onclick=()=>{
      if(this.registry?.modeMap==='floor')this.registry.focus();
      else{this.center={...this.t.p};this.zoom=15;this.render()}
    };
    const c=this.paper;
    c.addEventListener('wheel',e=>{e.preventDefault();zoomBy(Math.exp(-e.deltaY*.0023),e.offsetX,e.offsetY)},{passive:false});
    const touches=new Map();let drag=null;
    const span=()=>{const [a,b]=[...touches.values()];return Math.hypot(b.x-a.x,b.y-a.y)};
    c.onpointerdown=e=>{
      c.setPointerCapture(e.pointerId);
      touches.set(e.pointerId,{x:e.offsetX,y:e.offsetY});
      drag={x:e.offsetX,y:e.offsetY,base:{...this.center},moved:false};
      if(touches.size>1)drag.moved=true;
    };
    c.onpointermove=e=>{
      if(!drag){
        const v=hit(e.offsetX,e.offsetY);
        if(this.hover!==v){this.hover=v;c.style.cursor=v?'pointer':'';this.render()}
        return;
      }
      const d=touches.size>1?span():0;
      if(touches.has(e.pointerId))touches.set(e.pointerId,{x:e.offsetX,y:e.offsetY});
      if(d>0){zoomBy(span()/d);return}
      const dx=e.offsetX-drag.x,dy=e.offsetY-drag.y;
      if(Math.hypot(dx,dy)>5)drag.moved=true;
      if(drag.moved){
        this.center.x=clamp(drag.base.x-dx/this.zoom,-356,324);this.center.z=clamp(drag.base.z-dy/this.zoom,-396,134);this.render();
      }
    };
    c.onpointerup=e=>{
      touches.delete(e.pointerId);
      const start=drag;drag=null;if(!start||start.moved)return;
      const q=hit(e.offsetX,e.offsetY);
      if(q?.branch){this.registry.enter(q.branch);return}
      if(q?.action){this.registry.object(q);return}
      if(q){this.select(q,false);return}
      const x=this.center.x+(e.offsetX-this.w/2)/this.zoom,z=this.center.z+(e.offsetY-this.h/2)/this.zoom;
      if(this.registry?.modeMap==='floor'){this.registry.pick(x,z);return}
      const r=Math.min(3,Math.max(1,8/this.zoom));
      let k=this.zoom>7&&metres({x,z},this.t.p)<27?this.g.nearest(x,this.t.p.y,z,.82,1.47):-1;
      if(k<0)k=this.g.nearest(x,this.t.p.y,z,r,120);
      if(k>=0)this.select({...this.g.point(k),name:'地图选点'},false);
      else this.warn('这里没有可走的地面');
    };
    c.onpointercancel=()=>{touches.clear();drag=null};
  }
}
