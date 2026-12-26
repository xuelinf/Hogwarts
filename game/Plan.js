const {cos,sin,PI,hypot,min,max,abs,round,floor,ceil}=Math;
const $=id=>document.getElementById(id);
const TAU=2*PI;
function surface(g,n,datum){
  if(!g.low[n])return -999;
  const y=datum*g.units;
  let d=g.low[n]-y;
  if(d<-.5*g.units){
    for(let i=g.alt.get(n);g.extra[i]===n;i+=2){
       const v=g.extra[i+1]-y;
       if(abs(v)<abs(d))d=v;
       if(v>=0)break;
    }
  }
  return d/g.units;
}
function plate(g,house,f){
 const x=house.center[0],z=house.center[1],a=house.c,b=house.s,W=house.size[0]*.5,D=house.size[1]*.5;
 const r=ceil((abs(a)*W+abs(b)*D+1.892)/g.cell),t=ceil((abs(b)*W+abs(a)*D+1.892)/g.cell);
 const start=g.index(x,z),origin=start-t*g.width-r,nr=2*r,nt=2*t;
 const pic=document.createElement('canvas');pic.width=nr;pic.height=nt;
 const ctx=pic.getContext('2d'),img=ctx.createImageData(nr,nt),m=img.data;
 const xc=g.left+origin%g.width*g.cell,zc=g.near+floor(origin/g.width)*g.cell;
 let kinds=new Int8Array(nr*nt);
 for(let j=0;j<nt;j++)for(let i=0;i<nr;i++){
    const u=xc+(i+.5)*g.cell-x,v=zc+(j+.5)*g.cell-z;
    const s=a*u-b*v,d=-b*u-a*v;
    const edge=house.r>0?hypot(s,d)-house.r:max(abs(s)-W,abs(d)-D);
    const offset=surface(g,origin+g.width*j+i,f.elevation);
    const ix=j*nr+i,l=ix*4;
    if(edge>0&&abs(offset)>.49)continue;
    kinds[ix]=edge>-.08?-1:abs(offset)>.994?0:offset>.16?2:offset<-.16?3:1;
    let k=kinds[ix],r=65,h=59,b0=47;
    if(k===-1){r=81;h=96;b0=90}
    else if(k===1){r=111;h=115;b0=96}
    else if(k===2){r=175;h=128;b0=70}
    else if(k===3){r=57;h=117;b0=125}
    else{r=39;h=49;b0=49}
    const pat=(7*(Math.sin(ix*.727)+Math.sin(j*.791+i))/2)|0;
    m[l]=r+pat;m[l+1]=h+pat;m[l+2]=b0+pat;
    m[l+3]=k===-1?76:248;
 }
 // Extract a linear outline of the walking clearances. The plan shares the 10 cm cell size of the solver.
 const path=new Path2D();
 const neighbours=[[0,-1,0,0,1,0],[1,0,1,0,1,1],[0,1,1,1,0,1],[-1,0,0,1,0,0]];
 for(let j=1;j<nt-1;j++)for(let i=1;i<nr-1;i++){
   if(kinds[i+j*nr]<=0)continue;
   for(let [dx,dy,x1,y1,x2,y2] of neighbours)if(kinds[i+dx+(j+dy)*nr]<=0){
     path.moveTo(i+x1,j+y1);path.lineTo(i+x2,j+y2);
   }
 }
 ctx.putImageData(img,0,0);
 return {id:f.id,xc,zc,pic,path};
}
export function drawPlan(c,x,z,w,h,s){
 const a=this.a,f=this.selectedFloor,g=a.g,block=this.h;
 if(!f||!block)return;
 if(this.image?.id!==f.id)this.image=plate(g,block,f);
 const {xc,zc,pic,path}=this.image;
 const plot=(u,v)=>[(u-x)*s+w*.5,(v-z)*s+h*.5];
 const [xx,zz]=plot(xc,zc);const step=s*g.cell;
 a.hot=[];
 c.save();
 c.fillStyle='#0d1c22ef';c.fillRect(0,0,w,h);
 const sun=c.createRadialGradient(w*.47,h*.41,0,w*.5,h*.49,Math.hypot(w,h)*.551);
 sun.addColorStop(0,'#3d5b5b7d');sun.addColorStop(1,'#06121740');
 c.fillStyle=sun;c.fillRect(0,0,w,h);
 const interval=s>23?1:s>12?2:5;
 for(let axis=0;axis<2;axis++){
    const origin=axis?(-z*s+h*.5):(-x*s+w*.5),dim=axis?h:w;
    for(let k=floor(-origin/s/interval);k<=(dim-origin)/s/interval;k++){
       const d=k*s*interval+origin;
       c.strokeStyle=k%5?'#d1cfb012':'#e2d4a723';c.lineWidth=1;
       c.beginPath();c.moveTo(axis?0:d,axis?d:0);c.lineTo(axis?w:d,axis?d:h);c.stroke();
    }
 }
 c.save();c.translate(xx,zz);c.scale(step,step);c.imageSmoothingEnabled=true;
 c.drawImage(pic,0,0);
 c.strokeStyle='#e4cb9574';c.lineWidth=.83/step;c.lineJoin='round';c.lineCap='round';c.stroke(path);
 c.restore();
 const sheet=this.sheets.get(f.id);
 if(sheet){
   const zoom=s/sheet.scale;
   c.save();c.translate(...plot(sheet.x,sheet.z));c.rotate(-block.yaw);
   c.scale(zoom,zoom);c.translate(-sheet.w*.5,-sheet.d*.5);
   for(const [k,col]of ['#dfbc861e','#77624136','#302d23ab','#172126ab'].entries()){
      const curve=sheet.group[k];
      c.fillStyle=col;c.fill(curve,'evenodd');
      c.lineWidth=(k===0?1.2:k===3?.88:.82)/zoom;
      c.strokeStyle=['#f8dca486','#dbc094b5','#ded4aa94','#ead6aeaf'][k];
      c.lineJoin='round';c.stroke(curve);
   }
   c.restore();
 }
 const [cx,cz]=sheet?plot(sheet.x,sheet.z):plot(...block.center);
 c.save();c.translate(cx,cz);c.rotate(-block.yaw);
 c.strokeStyle='#e1ca8fc7';c.lineWidth=1.41;
 for(let j of [0,4]){
    c.beginPath();
    if(block.r)c.arc(0,0,s*block.r+j,0,TAU);
    else {
      const rw=(sheet?sheet.w/sheet.scale:block.size[0])*s,rd=(sheet?sheet.d/sheet.scale:block.size[1])*s;
      c.rect(-rw*.5-j,-rd*.5-j,rw+2*j,rd+2*j);
    }
    c.stroke();c.lineWidth=.5;
 }
 c.restore();
 const route=a.points||[];
 if(route?.length){
    c.strokeStyle='#f4cb7ddd';c.lineWidth=2.5;c.lineJoin='round';c.lineCap='round';
    let pen=false;
    c.beginPath();
    for(const p of route){
       if(abs(p.y-f.y)>1.312){pen=false;continue}
       const pos=plot(p.x,p.z);
       if(pen)c.lineTo(...pos);else c.moveTo(...pos);
       pen=true;
    }
    c.stroke();
 }
 const device=this.guide.get(f.id)||[];
 let at=[];
 for(const o of device){
    let [u,v]=plot(o.x,o.z);
    if(u<0||v<0||u>w||v>h)continue;
    const hot=o===a.hover||a.target?.source===o.key;
    const seen=!!this.reach.visits.works[f.id]?.[o.key];
    c.save();c.translate(u,v);c.rotate(PI/4);
    c.fillStyle=hot?'#eece84':'#13232b';c.strokeStyle=hot?'#fff8e7':'#e2c480';c.lineWidth=1.35;
    c.fillRect(-6.2,-6.2,12.4,12.4);c.strokeRect(-6.2,-6.2,12.4,12.4);
    c.fillStyle=hot?'#21363a':seen?'#c4ddcf':'#f0d591';c.fillRect(-2.1,-2.1,4.2,4.2);c.restore();
    const bw=8+o.name.length*6.6;
    let rect;
    if(hot||(!at.some(([a,b,m])=>abs(a-u)<bw+m&&abs(b-v)<29)&&s>12)){
       c.fillStyle='#0b161aeb';c.fillRect(u-bw,v-34,bw*2,19.8);
       c.font='12px "PingFang SC",sans-serif';c.fillStyle=hot?'#ffe6ad':'#eadcbf';
       c.textAlign='center';c.textBaseline='middle';c.fillText(o.name,u,v-23.7);
       rect=[u-bw,v-34,u+bw,v-12];at.push([u,v,bw]);
    }
    a.hot.push({p:o,x:u,y:v,rect});
 }
 if(a.target){
    const pos=plot(a.target.x,a.target.z);
    c.beginPath();c.arc(...pos,7.36,0,TAU);c.strokeStyle='#f2cd7f';c.lineWidth=1.5;c.stroke();
    c.beginPath();c.arc(...pos,4.1,0,TAU);c.fillStyle='#ffd88a';c.fill();
 }
 const p=a.t.p;
 if(abs(p.y-f.y)<1.18)a.arrow(c,...plot(p.x,p.z),1.3,true);
 const scale=[.5,1,2,5,10,20,50].find(k=>k*s>36)||100;
 $('scale').textContent=scale+' m';$('ruler').style.width=scale*s+'px';
 c.restore();
}
