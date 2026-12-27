import {asset} from './Resources.js';
// A local conservative depth hierarchy rebuilt at the eye of each camera.
// It never occludes an object across the near plane or beyond the surveyed area.
const here=import.meta.url;
async function get(path){
   const r=await fetch(path[0]==='.'?asset(path.slice(3)):new URL(path,here));if(!r.ok)throw Error(path);
   return r;
}
export class Masonry{
  constructor(){
    this.touched=0;this.culled=0;this.active=false;this.enabled=true;this.raster=0;
    this.prepare=this.prepare.bind(this);
  }
  async open(){
    try{
      const [code,packed]=await Promise.all([get('walls.wasm'),get('../navigation/sight.z')]);
      const [assembly,bytes]=await Promise.all([code.arrayBuffer().then(data=>WebAssembly.instantiate(data)),new Response(packed.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()]);
      const api=assembly.instance.exports;
      const ptr=api.store(),mem=api.memory;
      const h=new Uint32Array(bytes,0,2);
      if(bytes.byteLength!==8+32*h[0]+18*h[1])throw Error('Visibility index is incomplete');
      const delta=ptr+8+h[0]*32+h[1]*36+64-mem.buffer.byteLength;
      if(delta>0)mem.grow(Math.ceil(delta/65536));
      new Uint8Array(mem.buffer,ptr,bytes.byteLength).set(new Uint8Array(bytes));
      if(api.install()!==h[1])throw Error('Invalid cell count');
      this.table=new Float32Array(mem.buffer,api.settings(),21);
      this.api=api;this.checkBox=api.box;this.checkBall=api.ball;this.near=0;
    }catch(e){console.warn('Occlusion disabled',e.message);this.error=e.message}
  }
  prepare(camera,matrix,raw,enclosed=false){
    const p=camera.position;
    const adapt=this.local!==false&&this.testDistance==null;
    const present=this.enabled&&this.api&&!raw&&!(adapt&&enclosed)&&camera.isPerspectiveCamera&&camera.near<.12&&camera.projectionMatrix.elements[6]===0;
    const near=present&&((p.y>46&&p.x>-104&&p.x<144&&p.z<69&&p.z> -104)
        ||(p.x<-230&&p.z<14&&p.z> -133)||(p.x<290&&p.z< -188)||(p.z>52&&p.x<-58&&p.x> -114&&p.y<24));
    this.touched=this.culled=this.raster=0;
    this.active=!!near;if(!near)return null;
    const e=matrix.elements,b=this.table;
    // From the glasshouses a view to the west crosses two whole ranges
    // before the woodland. Test the far shell only in that direction.
    const west=camera.matrixWorld.elements[8];
    const garden=p.x>83&&p.z>-70&&p.z<68&&p.y>46&&p.y<57&&west>.59;
    // At the double door the near jamb and side walls do nearly all
    // the work. A shorter list of blockers can only reveal more meshes.
    const porch=adapt&&p.y>52.7&&p.y<60.5&&p.x> -65.7&&p.x< -48.3&&p.z>11.4&&p.z<32.3;
    const r=this.testDistance??(porch?13.2:garden?167:p.y>57?16:p.y<30?53:p.x>43?78:43);
    let changed=r!==this.near;
    for(let j=0;j<16;j++)if(b[j]!==Math.fround(e[j])){changed=true;break}
    if(changed){
       const t=performance.now();
       b.set(e);b[16]=p.x;b[17]=p.y;b[18]=p.z;
       b[19]=camera.projectionMatrix.elements[0];b[20]=camera.projectionMatrix.elements[5];
       this.count=this.api.build(r);this.near=r;
       this.raster=performance.now()-t;
    }
    return this;
  }
  ball(x,y,z,r){
    this.touched++;
    if(this.checkBall(x,y,z,r)){this.culled++;return true}
    return false;
  }
  box(b){
    const a=b.min,c=b.max;
    this.touched++;
    if(this.checkBox(a.x,a.y,a.z,c.x,c.y,c.z)){this.culled++;return true}
    return false;
  }
}
