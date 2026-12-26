/**
 * Conservative CPU occlusion for the static exterior terrain. Each bin is a bound
 * on the whole azimuth interval, never a depth sample at an object's centre.
 * Only applies while the source height field and the scatter transforms are intact.
 */
const N=2048, M=N-1, ANG=N/(2*Math.PI);
export async function loadHorizon(campus) {
  const r=await fetch(campus.url('data/ground.deflate'));
  if(!r.ok)throw Error('Terrain field unavailable');
  const b=await new Response(r.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
  if(b.byteLength!==4*1024**2)throw Error('Terrain field length mismatch');
  return new Horizon(campus,new Int16Array(b));
}
export class Horizon {
  constructor(campus,bounds){
    this.campus=campus;this.limits=bounds;this.enabled=true;
    this.ranges=[];
    for(let d=4;d<1240;d=Math.max(d+2,d*1.059))this.ranges.push(d);
    this.lookUp=new Int32Array(1250).fill(-1);
    for(let i=0;i<this.ranges.length;i++)this.lookUp.fill(i*N,Math.ceil(this.ranges[i]+.5));
    this.slopes=new Float32Array(this.ranges.length*N);
    this.dirX=new Float64Array(N);this.dirZ=new Float64Array(N);
    for(let j=0;j<N;j++){
      const a=(j+.5)/ANG;
      this.dirX[j]=Math.cos(a);this.dirZ[j]=Math.sin(a);
    }
    this.x=this.y=this.z=NaN;
  }
  prepare(camera) {
    const terrain=this.campus.get('M1983');
    if(!this.enabled||!terrain||!camera.isPerspectiveCamera||camera.near>1)return false;
    const p=camera.projectionMatrix.elements;
    if(p[2]||p[6])return false; // oblique reflection plane
    for(let o=terrain;o;o=o.parent)if(!o.visible)return false;
    terrain.updateWorldMatrix(true,false);
    if(!terrain.matrixWorld.elements.every((x,i)=>x===(i%5===0?1:0)))return false;
    const {x,y,z}=camera.position;
    const ix=Math.floor(512+x*.5),iz=Math.floor(512+z*.5);
    if(ix<0||ix>=1024||iz<0||iz>=1024||y<this.limits[1048576+ix+iz*1024]*.1+.11)return false;
    if(x===this.x&&y===this.y&&z===this.z)return true;
    this.x=x;this.y=y;this.z=z;
    const {slopes,limits,dirX,dirZ,ranges}=this;
    // Every arc travels at most 1240*pi/2048 = 1.91 m to either side of its midpoint.
    // Each cell stores the minimum over its whole 3 x 3 neighbourhood of 2 m cells.
    const cx=512+.5*x,cz=512+.5*z;
    let row=0;
    for(const d of ranges){
      const h=d*.5;
      for(let j=0;j<N;j++){
        const a=Math.floor(cx+h*dirX[j]),b=Math.floor(cz+h*dirZ[j]);
        const lo=a<0||b<0||a>=1024||b>=1024?-1e5:(limits[a+b*1024]*.1-y)/d;
        slopes[row+j]=row?Math.max(slopes[row-N+j],lo):lo;
      }
      row+=N;
    }
    return true;
  }
  blocked(x,y,z,r){
    x-=this.x;z-=this.z;
    const d=Math.sqrt(x*x+z*z),front=d-r;
    if(front<5)return false;
    const row=this.lookUp[Math.min(1249,Math.floor(front))];
    const a=ANG*Math.atan2(z,x);
    const high=y+r-this.y;
    const upper=high/(high>=0?front:d+r)+.00008;
    const slopes=this.slopes;
    if(slopes[row+(Math.floor(a)&M)]<=upper)return false;
    const w=ANG*Math.asin(Math.min(1,r/d))+.0001;
    for(let i=Math.floor(a-w),end=Math.floor(a+w);i<=end;i++)
      if(slopes[row+(i&M)]<=upper)return false;
    return true;
  }
}
