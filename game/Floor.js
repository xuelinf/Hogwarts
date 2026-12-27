// A short-range plan sampled from the same floor stack used for collision.
// Retain nearby steps and ramps but mute disconnected walkways above the eye.
import {spaceAt} from '../src/Views.js';
export function confined(p){
  const {x,y,z}=p;
  return spaceAt({x,y:y+1.625,z})!=='crown'||
    y>56.4&&x>-101&&x<128&&z<46&&z>-90||
    z>73&&z<89&&y<4&&x< -76&&x> -95||
    x< -294&&z> -22&&z<7&&y>68||
    x< -242&&x> -261&&z< -105&&z> -119;
}
const N=300,H=N/2;
export class Floor {
  constructor(g){
    this.g=g;
    this.sheet=document.createElement('canvas');
    this.sheet.width=this.sheet.height=N;
    this.context=this.sheet.getContext('2d');
    this.image=this.context.createImageData(N,N);
    this.mask=new Uint8Array(N*N);
    for(let i=0;i<N*N;i++){
      const d=Math.hypot(i%N-H,Math.floor(i/N)-H);
      this.mask[i]=Math.min(245,Math.max(0,(H-d)*7.1));
    }
  }
  update(p){
    const here=p.y>51&&p.y<81&&Math.abs(p.x+27)<30&&Math.abs(p.z-5)<30;
    const active=here&&this.g.junction;
    const pose=active?active.active+512*active.turning:0;
    if(this.pose===pose&&this.ready&&Math.abs(p.y-this.y)<.63&&Math.hypot(this.x-p.x,this.z-p.z)<5)return;
    const g=this.g,step=2*g.cell,base=g.index(p.x,p.z),x0=base%g.width-N,z0=Math.floor(base/g.width)-N;
    this.x=g.left+(x0+N+.5)*g.cell;this.z=g.near+(z0+N+.5)*g.cell;
    this.y=p.y;this.ready=true;this.pose=pose;
    const a=this.image.data,w=g.width,unit=g.units,sample=Math.round(unit*p.y),alt=g.extra,low=g.low;
    for(let z=0,j=0;z<N;z++){
      let n=(z0+z*2)*w+x0;
      for(let x=0;x<N;x++,n+=2,j++){
        const i=j*4,alpha=this.mask[j];
        if(!alpha){a[i+3]=0;continue}
        let best=low[n]-sample;
        if(best< -unit&&low[n]){
          for(let k=g.alt.get(n);alt[k]===n;k+=2){
            const d=alt[k+1]-sample;
            if(Math.abs(d)<Math.abs(best))best=d;
            if(d>=0)break;
          }
        }
        const delta=(active?active.delta(n,sample,best):best)/unit;
        if(Math.abs(delta)<1.47){
          const rise=Math.min(1,Math.abs(delta)*.83);
          a[i]=delta>=0?193+58*rise:193-98*rise;
          a[i+1]=163-34*rise;a[i+2]=113+(delta>=0?-51:27)*rise;
          a[i+3]=alpha;
        }else{
          a[i]=25;a[i+1]=34;a[i+2]=37;a[i+3]=alpha*.88;
        }
      }
    }
    this.context.putImageData(this.image,0,0);
    this.width=step*N;
  }
  draw(c,p,x,z,w,h,s){
    this.update(p);
    const span=this.width*s;
    c.drawImage(this.sheet,(this.x-x)*s+(w-span)*.5,(this.z-z)*s+(h-span)*.5,span,span);
  }
}
