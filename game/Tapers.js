import * as T from 'three';
import {MeshoptDecoder} from '../vendor/meshoptimizer/meshopt_decoder.mjs';
const structs=`
uniform highp sampler2D uCandles;
attribute float _object;
attribute vec3 _flicker;
attribute vec3 _draft;
vec3 turnBy(vec4 q, vec3 a){return a+2.*cross(q.xyz,cross(q.xyz,a)+q.w*a);}
`;
const setup=`
int idx=int(_object);
vec4 poseA=texelFetch(uCandles,ivec2(0,idx),0);
vec4 rot=normalize(texelFetch(uCandles,ivec2(1,idx),0));
vec4 poseB=texelFetch(uCandles,ivec2(2,idx),0);
#include <beginnormal_vertex>
objectNormal=normalize(turnBy(rot,objectNormal/poseB.xyz));
#ifdef USE_TANGENT
objectTangent=normalize(turnBy(rot,objectTangent*poseB.xyz));
#endif
`;
const vertex=`
#include <begin_vertex>
transformed=poseA.xyz+turnBy(rot,(position+_flicker*poseA.w+_draft*poseB.w)*poseB.xyz);
`;
export async function readTapers(campus){
  const r=await fetch(campus.url('distant/wax.meshopt'));
  if(!r.ok)throw Error('缺少礼堂烛光动画');
  const m=campus.meta.get('H08');
  const data=await MeshoptDecoder.decodeGltfBufferAsync(m.count*m.frames,48,new Uint8Array(await r.arrayBuffer()),'ATTRIBUTES');
  return {pose:new Float32Array(data.buffer,data.byteOffset,data.byteLength/4),all:new Map(),nodes:{}};
}
export function bindTapers(c,z,deck){
  const {frames,count}=z.meta,b=deck.pose,values=new Float32Array(count*12);
  const tex=new T.DataTexture(values,3,count,T.RGBAFormat,T.FloatType);
  tex.needsUpdate=true;
  for(const m of z.materials){
    const original=m.onBeforeCompile;
    const key=m.customProgramCacheKey();
    m.customProgramCacheKey=()=>key+'.wax';
    m.onBeforeCompile=(shader,renderer)=>{
      original.call(m,shader,renderer);
      shader.uniforms.uCandles={value:tex};
      shader.vertexShader=structs+shader.vertexShader.replace('#include <beginnormal_vertex>',setup).replace('#include <begin_vertex>',vertex);
    };
  }
  z.group.traverse(o=>{
    if(!o.isMesh)return;
    const g=o.geometry;
    if(!g.getAttribute('_object'))throw Error('缺少蜡烛位置索引');
    g.boundingBox=new T.Box3(new T.Vector3(...z.meta.bounds[0]),new T.Vector3(...z.meta.bounds[1])).expandByScalar(.45);
    g.boundingSphere=g.boundingBox.getBoundingSphere(new T.Sphere());
  });
  z.modifiers=frame=>{
    if(!z.group.visible)return;
    const k=Math.floor(frame)-1,f=frame-k-1,step=k<frames-1?12:0;
    let elapsed=c.vespersElapsed??1e4;
    if(deck.apply)deck.apply(values,frame);
    for(let j=0;j<count;j++){
      const p=(j*frames+k)*12;
      if(!deck.apply)for(let a=0;a<12;a++)values[j*12+a]=b[p+a]+(b[p+step+a]-b[p+a])*f;
      if(elapsed<16.61){
        // Apply the same vertical displacement to separate wax/flame pairs.
        const z=values[j*12+2],x=values[j*12]+57.;
        const reach=elapsed-(18.73-z)*.084-.021*Math.abs(x+2.547);
        const t=Math.min(1,Math.max(0,reach*.0894));
        const a=Math.sin(3.14159265359*t);
        const y=Math.min(1,Math.max(0,reach*.57));
        const c0=1-Math.max(0,(t-.648)*2.84);
        values[j*12+1]+=.922*y*y*(3-2*y)*c0*c0*(3-2*c0)+a*(.20*Math.sin(2.361*reach+x*.317)+.114*Math.cos(z*.564));
      }
    }
    tex.needsUpdate=true;
  };
  z.modifiers(c.frame);
  z.resetTapers=()=>tex.dispose();
}
