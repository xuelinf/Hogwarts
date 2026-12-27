import * as T from 'three';
import {unpackPlane,transfer} from './Transfer.js';
import {asset} from './Resources.js';

// Installation stays local to the two rotating-stair zones. Share the
// compressed geometry and original shading with all static materials.
// Each real vertex has a stable address in the diffuse light field.
async function build(name,r){
 const url=asset('craft/'+name);
 const [layout,blob]=await Promise.all([fetch(url+'.json').then(r=>r.json()),unpackPlane(url+'.ray')]);
 const {parts,count,stops}=layout;
 const {width,height,raw}=blob;
 if(width!==2048||height!==Math.ceil(count*stops/2048)||raw.byteLength!==width*height*4)throw Error('楼梯光照表尺寸不符');
 let base=0;
 const address=parts.map(a=>a.map(n=>{const start=base;base+=n;return [start,n]}));
 if(base!==count)throw Error('楼梯光照表与模型不符');
 const page=new T.DataTexture(new Uint8Array(raw),width,height,T.RGBAFormat,T.UnsignedByteType);
 page.name='Radiance · '+name;
 page.needsUpdate=true;
 await transfer(r,page);
 return {count,stops,address,page};
}
function shade(m,field,rotation,stair){
 const material=m.clone();
 const {count,stops,page}=field;
 // onBeforeCompile includes the ordinary surface tuning, PBR response,
 // candle flicker and atmospheric perspective of the source model.
 const run=m.onBeforeCompile.bind(m);
 const cache=m.customProgramCacheKey();
 material.customProgramCacheKey=()=>cache+'.radiance.'+count+'x'+stops;
 material.onBeforeCompile=(shader,renderer)=>{
    run(shader,renderer);
    Object.assign(shader.uniforms,{uSweep:{value:rotation},uMovingLight:{value:page}});
    const top=`
      uniform vec4 uSweep;
      uniform highp sampler2D uMovingLight;
      attribute vec2 _address;
      vec4 receiver(int address){
         vec4 q=texelFetch(uMovingLight,ivec2(address&2047,address>>11),0);
         return vec4((exp2(q.rgb*9.5)-1.)*.025,q.a);
      }
    `;
    const change=stair?`
      float stepT=uSweep[int(_address.y)]*`+String(stops-1)+`.;
      int step0=int(stepT),step1=min(step0+1,`+String(stops-1)+`);
      vec4 startLight=receiver(int(_address.x)+`+count+`*step0);
      vec4 endLight=receiver(int(_address.x)+`+count+`*step1);
      vGi=mix(startLight,endLight,fract(stepT));
    `:`
      int slot=int(_address.y);
      #ifdef USE_INSTANCING
         vec3 hinge=instanceMatrix[3].xyz;
         slot=hinge.y<64.?int(hinge.x>-27.):(hinge.y<75.?4+int(hinge.x>-27.):6+int(hinge.x< -27.));
      #endif
      vec4 lightAbove=receiver(int(_address.x)+`+count+`*slot);
      float plate=slot<2?60.4:(slot<4?66.:(slot<6?72.5:78.5));
      float clear=smoothstep(-.052,.041,vCampus.y-plate);
      vGi=mix(vGi*.72,lightAbove,clear);
    `;
    if(!shader.vertexShader.includes('vTrait=_surface;'))throw Error('移动照明插入点丢失');
    shader.vertexShader=top+shader.vertexShader.replace('vTrait=_surface;',change+'\n vTrait=_surface;');
 };
 return material;
}
export class Candlefield{
 constructor(r){
   this.renderer=r;this.rotation=new T.Vector4();
   this.present=new Map();
 }
 read(zone){
    const name=zone==='I06'?'flights':'arcades';
    if(!this.present.has(zone)){
      this.present.set(zone,build(name,this.renderer).catch(e=>{this.present.delete(zone);throw e}));
    }
    return this.present.get(zone);
 }
 bind(group,field,zone){
    const mats=new Map();
    const stair=zone==='I06';
    for(const node of group.children){
       const k=Number(node.userData.uid.slice(1)),j=stair?k-1812:(k-1786)%7;
       if(stair?k<1812||k>1815:k<1786||k>1799)continue;
       const records=field.address[j];
       let part=0;
       node.traverse(o=>{
         if(!o.isMesh)return;
         if(!stair&&k===1793&&part===records.length)return;
         const r=records[part++],g=o.geometry,m=o.material;
         if(!r||g.attributes.position.count!==r[1])throw Error('光照索引与台阶顶点不符 '+k+'/'+part);
         const [first,n]=r,which=stair?j:(k>1792?3:2);
         const attrib=new Float32Array(n*2);
         for(let i=0;i<n;i++){attrib[i*2]=first+i;attrib[i*2+1]=which}
         g.setAttribute('_address',new T.BufferAttribute(attrib,2));
         if(!mats.has(m))mats.set(m,shade(m,field,this.rotation,stair));
         o.material=mats.get(m);
       });
       if(part!==records.length)throw Error('不完整的光照分组 '+k);
    }
 }
}
