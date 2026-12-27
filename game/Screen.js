// Inscribed volumes within enclosed masonry. Each screen casts a convex occlusion
// frustum, extended only beyond the wall. A partial overlap is always rendered.
import * as T from 'three';
const walls=[
  ['H',-65,53.84,-22.2,-49,69.5,19.85],
  // The lower tower is a passage, with open arches along the north-south axis.
  ['C01',-35,61.4,-3,-19,106,13],
  ['C01',-35,53.94,-3,-30.45,61.4,13],
  ['C01',-23.55,53.94,-3,-19,61.4,13],
  ['I03',-42,54,-46.75,-31,62,-9],
  ['I04',-23,54,-33,-11.8,60,-9],
  ['I11',-22.6,54,-45.8,-11.7,65,-35],
  ['C07',53.2,54,-16.2,61,104,-8.2],
  ['C08',96.45,54,13.55,104.6,95,21.6],
  ['C08',110.2,54,13.55,118.2,95,21.6],
];
const sphere=new T.Sphere(),box=new T.Box3(),vec=new T.Vector3();
export class Screen{
  constructor(){this.layers=[];this.face=false}
  prepare(camera,clip){
    const p=camera.position,l=this.layers;l.length=0;this.face=false;
    if(p.y<0)return this;
    const x=p.x,y=p.y,z=p.z;
    this.entrance=z>20.47&&z<31&&x>-68&&x<-46&&y<83;
    for(const [key,x1,y1,z1,x2,y2,z2] of walls){
      // A box enclosing a room may hide the landscape, but it cannot hide its
      // own open doors, treads or furniture when approached on foot.
      if(key==='C01'&&Math.hypot(x+27,z-5)<15)continue;
      if(key[0]==='I'&&x>-46&&x<-8&&z>-52&&z<3&&y<72)continue;
      if(key==='H'&&x>-68&&x<-46&&z>-25&&z<(this.landing===false?31:20.48)&&y<83)continue;
      if((key==='C07'||key==='C08')&&x>x1-7&&x<x2+7&&z>z1-9&&z<z2+9)continue;
      box.min.set(x1,y1,z1);box.max.set(x2,y2,z2);
      if(!clip.intersectsBox(box))continue;
      const X=x<x1?x1:x>x2?x2:null,Z=z<z1?z1:z>z2?z2:null;
      if(X!==null&&Math.abs(x-X)>.13)this.build(key,true,x,y,z,X,y1,y2,z1,z2);
      if(Z!==null&&Math.abs(z-Z)>.13)this.build(key,false,z,y,x,Z,y1,y2,x1,x2);
    }
    if(z>19.85&&z<32&&x>-65.5&&x< -48.5){
      this.face=true;
      for(const dx of [-1,1])for(const dy of [-1,1]){
        vec.set(dx,dy,.5).unproject(camera).sub(p);
        if(vec.z>=-.000001){this.face=false;continue}
        const u=(19.85-z)/vec.z;
        if(x+vec.x*u< -65.1||x+vec.x*u> -48.9||y+vec.y*u>69.3)this.face=false;
      }
    }
    return this;
  }
  build(key,swap,x,y,z,wall,y1,y2,z1,z2){
    const d=wall-x,s=Math.sign(d);
    const planes=[];
    const add=(a,b,c,u)=>{
      const f=1/Math.hypot(a,b,c);
      planes.push([swap?a*f:c*f,b*f,swap?c*f:a*f,u*f]);
    };
    add(s,0,0,-s*wall-.1);
    for(const [k,i] of [[y1,1],[y2,-1]]){
      const v=(k-y)/d;add(-v*i,i,0,(v*x-y)*i);
    }
    for(const [k,i] of [[z1,1],[z2,-1]]){
      const v=(k-z)/d;add(-v*i,0,i,(v*x-z)*i);
    }
    this.layers.push({key,planes});
  }
  hidden(x,y,z,r){
    loop:for(let j=0;j<this.layers.length;j++){
      const ps=this.layers[j].planes;
      for(let k=0;k<5;k++){
        const p=ps[k];
        if(p[0]*x+p[1]*y+p[2]*z+p[3]<r)continue loop;
      }
      return true;
    }
    return false;
  }
  covered(box,id){
    const a=box.min,b=box.max;
    loop:for(let j=0;j<this.layers.length;j++){
      const {key,planes}=this.layers[j];
      if(id.startsWith(key)||id.startsWith('d'+key))continue;
      // From the porch the great west window remains transmissive all
      // the way to the clock roof. Do not remove the backdrop of the glass.
      if(this.entrance&&key==='H'&&(this.chapel===false?!/^d?L/.test(id):/^(d?C05|W04)$/.test(id)))continue;
      if(key==='C01'&&(id.startsWith('I')||id.startsWith('dI')))continue;
      if(key[0]==='I'&&id[0]==='I')continue;
      for(let k=0;k<5;k++){
        const p=planes[k];
        if(p[0]*(p[0]>0?a.x:b.x)+p[1]*(p[1]>0?a.y:b.y)+p[2]*(p[2]>0?a.z:b.z)+p[3]<0)continue loop;
      }
      return true;
    }
    return false;
  }
}
// Light reaching an exterior eye through the actual opening cannot come from
// out-of-aperture tables, lights or bench settings. Clip interior draw lists only.
export function throughDoor(p,b){
  if(p.z<20.4||b.max.z>19.96)return true;
  const d=p.z-20.08,z0=p.z-b.max.z,z1=p.z-b.min.z;
  function outside(u,lo,hi,l,r){
    const a=(lo-u)/d,b=(hi-u)/d;
    return r<u+Math.min(z0*a,z1*a)||l>u+Math.max(z0*b,z1*b);
  }
  return !outside(p.x,-59.34,-54.66,b.min.x,b.max.x)&&!outside(p.y,53.89,58.72,b.min.y,b.max.y);
}
