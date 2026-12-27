import {asset,streaming} from './Resources.js';
import {restoreLand} from './WalkSheet.js';
// Positions in metres. Y is up. A surface address includes its floor, even under an overpass.
export const navUrl=name=>asset('navigation/'+name);
export async function unpack(name){
  const response=await fetch(streaming&&name==='survey'?asset('stream/walk/survey.deflate'):navUrl(name+'.deflate'));
  if(!response.ok)throw Error('Navigation '+name+': '+response.status);
  if(!('DecompressionStream' in globalThis))throw Error('请换用新版 Chrome 打开本机网址');
  return new Response(response.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
}
export class Ground {
  static async open(sheet=null){
    const [cfg,blob]=sheet?[sheet.cfg,sheet.blob]:await Promise.all([
       fetch(navUrl('info.json')).then(r=>r.json()),
       fetch(streaming?asset('stream/walk/land.deflate'):navUrl('land.deflate')).then(r=>{if(!r.ok)throw Error('缺少行走地面 '+r.status);return r.blob()})]);
    if(!('DecompressionStream' in globalThis))throw Error('请换用支持 WebGL 2 和流式解压的新版浏览器');
    const bin=await new Response(blob.stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
    const g=new Ground(cfg,restoreLand(cfg,bin));
    // Blob bytes are immutable, so workers can share them without another
    // network request or a blocking copy of the expanded height field.
    if(!sheet)g.source={cfg,blob};
    return g;
  }
  constructor(cfg,buf){
    Object.assign(this,cfg);
    const {width:w,height:h}=this;
    this.size=w*h; this.scale=1/this.cell;
    this.alt=new Map();
    const f=this.low=new Uint16Array(buf,0,this.size);
    for(let i=0;i<this.size;i+=w){
      let d=0;
      for(let p=i;p<i+w;p++){d=(d+f[p])&65535;f[p]=d;}
    }
    const ext=this.extra=new Uint32Array(buf,this.size*2);
    for(let i=ext.length-2;i>=0;i-=2)this.alt.set(ext[i],i);
    // C11 is a cloth group except for the four solid banner plinths (M0089).
    // Their 0.87 by 0.90 m footprints are cut out on the court level only.
    const margin=this.radius+this.cell*Math.SQRT1_2;
    for(const [x,z,c,s] of [
      [-61.66086,27.98128,0.99244,-0.12269],
      [-52.3461,27.98388,0.97719,-0.21237],
      [-32.94932,28.44477,0.91309,-0.40776],
      [-21.24458,28.45874,0.83094,-0.55636]
    ]){
      const start=this.index(x,z);
      if(start<0)continue;
      for(let j=-10;j<=10;j++)for(let i=-10;i<=10;i++){
        const k=start+i+j*w,y=f[k]/this.units;
        if(y<53.65||y>54.28||this.alt.has(k))continue;
        const dx=this.left+(k%w+.5)*this.cell-x;
        const dz=this.near+(Math.floor(k/w)+.5)*this.cell-z;
        const u=Math.max(0,Math.abs(c*dx+s*dz)-.435);
        const v=Math.max(0,Math.abs(c*dz-s*dx)-.45);
        if(u*u+v*v<margin*margin)f[k]=0;
      }
    }
  }
  index(x,z){
    const i=Math.floor((x-this.left)*this.scale+1e-8),j=Math.floor((z-this.near)*this.scale+1e-8);
    return i<0||j<0||i>=this.width||j>=this.height?-1:i+j*this.width;
  }
  get(id){
    if(id<this.size)return this.low[id]||0;
    const i=id%this.size;
    return this.extra[this.alt.get(i)+2*(Math.floor(id/this.size)-1)+1]||0;
  }
  point(id){
    const i=id%this.size;
    return {x:this.left+(i%this.width+.5)*this.cell,y:this.get(id)/this.units,z:this.near+(Math.floor(i/this.width)+.5)*this.cell};
  }
  // Check only the requested adjacent column. Floor changes require a chain of real stair treads.
  at(i,u){
    const y=this.low[i];if(!y)return -1;
    if(Math.abs(y-u)<=this.stepUnits)return i;
    if(y>u)return -1;
    const a=this.extra;
    for(let j=this.alt.get(i),n=1;a[j]===i;j+=2,n++){
      const h=a[j+1];if(Math.abs(h-u)<=this.stepUnits)return i+n*this.size;
      if(h>u)break;
    }
    return -1;
  }
  nearest(x,y,z,r=1.45,vertical=1.5){
    const cx=Math.round((x-this.left)*this.scale-.5),cz=Math.round((z-this.near)*this.scale-.5);
    const a=Math.ceil(r*this.scale),s=this.cell;let closest=-1,cost=Infinity;
    for(let j=Math.max(0,cz-a);j<=Math.min(this.height-1,cz+a);j++){
      const dz=this.near+(j+.5)*s-z;
      for(let k=Math.max(0,cx-a);k<=Math.min(this.width-1,cx+a);k++){
        const i=k+j*this.width;
        if(!this.low[i]&&!this.junction?.columns.has(i))continue;
        const dx=this.left+(k+.5)*s-x,d=dx*dx+dz*dz;
        if(d>r*r||d>cost)continue;
        const choose=(h,id)=>{
          const dy=Math.abs(h/this.units-y);
          const distance=d+dy*dy*(vertical>=100?.00022:1);
          if(dy<=vertical&&distance<cost&&(!this.junction||this.junction.permits(id))){closest=id;cost=distance}
        };
        if(this.low[i])choose(this.low[i],i);
        const links=this.junction?.columns.get(i);
        if(links)for(const r of links)choose(r.h,r.id);
        const e=this.extra;
        for(let n=this.alt.get(i),l=1;e[n]===i;n+=2,l++)choose(e[n+1],i+l*this.size);
      }
    }
    return closest;
  }
  // Adjacent destination with diagonal corner guards.
  next(id,target){
    const i=id%this.size;
    if(i===target)return id;
    const u=this.get(id),k=this.at(target,u);
    if(k<0)return -1;
    const d=target-i;
    if(d===1||d===-1||d===this.width||d===-this.width)return k;
    const dx=target%this.width-i%this.width;
    if(Math.abs(dx)!==1||Math.abs(d-dx)!==this.width)return -1;
    const a=this.at(i+dx,u),b=this.at(target-dx,u);
    if(a<0||b<0)return -1;
    const v=this.get(k);
    return Math.abs(this.get(a)-v)>this.stepUnits||Math.abs(this.get(b)-v)>this.stepUnits?-1:k;
  }
  // Exact supercover traversal. Used by manual motion, route following and path smoothing.
  trace(id,x,z,X,Z){
    let i=id%this.size;
    const t=this.index(X,Z);
    if(i===t)return id;
    if(t<0)return -1;
    const w=this.width,dx=X-x,dz=Z-z,sx=Math.sign(dx),sz=Math.sign(dz);
    const kx=Math.abs(this.cell/dx),kz=Math.abs(this.cell/dz);
    let ax=sx?((i%w+(sx>0))*this.cell+this.left-x)/dx:Infinity;
    let az=sz?((Math.floor(i/w)+(sz>0))*this.cell+this.near-z)/dz:Infinity;
    const tx=t%w,tz=Math.floor(t/w);
    while(i!==t){
      const changeX=i%w!==tx,changeZ=Math.floor(i/w)!==tz;
      const goX=changeX&&(!changeZ||ax<=az+1e-9),goZ=changeZ&&(!changeX||az<=ax+1e-9);
      if(!goX&&!goZ)return -1;
      if(goX){i+=sx;ax+=kx}
      if(goZ){i+=sz*w;az+=kz}
      id=this.next(id,i);if(id<0)return -1;
    }
    return id;
  }
  clear(a,b){
    const f=this.point(a),t=this.point(b);
    return this.trace(a,f.x,f.z,t.x,t.z)===b;
  }
  fromPoint(p){return this.at(this.index(p.x,p.z),Math.round(p.y*this.units))}
}
