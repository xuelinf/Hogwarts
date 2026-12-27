import * as T from 'three';
import {asset} from './Resources.js';
import {unpackPlane} from './Transfer.js';

// The existing receiver integrates the opaque wood, copper and iron. This
// detail layer retains short-range contact for transparent glass, labels,
// mortar and ginger, along with three finite, independently lit wicks.
async function charge(){
    const result=await unpackPlane(asset('craft/phials.ray').href,false);
    const bytes=result.raw??result;
    if(bytes.byteLength!==1536*728*4)throw Error('Unrecognised worktop lighting');
    const t=new T.DataTexture(new Uint8Array(bytes),1536,728);
    t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;
    t.anisotropy=4;t.generateMipmaps=t.needsUpdate=true;
    return t;
}
let holder;
export const study=()=>holder??=charge().catch(error=>{holder=null;throw error});
export function distillery(m,field){
    const prior=m.onBeforeCompile.bind(m),old=m.customProgramCacheKey();
    m.customProgramCacheKey=()=>old+'.flasks';
    m.onBeforeCompile=(shader,r)=>{
       prior(shader,r);
       shader.uniforms.uDistil={value:field};
       shader.fragmentShader='uniform sampler2D uDistil;\n'+shader.fragmentShader
         .replace('#include <opaque_fragment>',`
           vec4 labMap=texture2D(uDistil,(vCampus.xz+vec2(19.4,18.4))/vec2(3.8,1.8));
           float top=smoothstep(54.794,54.806,vCampus.y)*smoothstep(.15,.84,faceN.y);
           vec2 a=vCampus.xz+vec2(18.279,17.2766);
           vec2 b=vCampus.xz+vec2(15.958,17.7723);
           vec2 c=vCampus.xz+vec2(19.261,17.3313);
           vec3 dominance=vec3(1.36,.95,.086)/pow(vec3(dot(a,a)+.453,dot(b,b)+.304,dot(c,c)+.051),vec3(1.5));
           dominance*=1.+vec3(.037,.026,.041)*sin(uTime*vec3(7.83,6.24,8.51)+vec3(.41,3.7,1.18));
           float shadow=dot(labMap.gba,dominance)/(.253+dot(dominance,vec3(1.)));
           float occlusion=clamp(labMap.r,0.,1.);
           vec3 join=vec3(.041)+.959*pow(max(vec3(0.),vec3(1.)-occlusion),vec3(2.15,2.52,2.8));
           join*=vec3(1.)-vec3(.354,.286,.192)*shadow;
           outgoingLight*=mix(vec3(1.),join,top);
           #include <opaque_fragment>
         `);
    };
}
