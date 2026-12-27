import * as T from 'three';
import {asset} from './Resources.js';
import {unpackPlane} from './Transfer.js';
import {contribute} from './Footlights.js';

// M1935. Separate short-range visibility from the two emitter integrals.
// Only the horizontal faces of the upper planks can receive this field.
const shade=`
   vec2 deskUV=(vCampus.xz+vec2(16.15,38.297))/vec2(2.432,1.296);
   float joinDesk=smoothstep(54.809,54.817,vCampus.y)*(1.-smoothstep(54.823,54.837,vCampus.y));
   joinDesk*=smoothstep(.25,.84,(nonPerturbedNormal*mat3(viewMatrix)).y);
   vec4 occDesk=texture2D(uInkstone,deskUV)*joinDesk*uInkValid;
   float burn=.37+.043*sin(7.39*uTime)+.018*sin(4.37*uTime);
   float occult=mix(occDesk.a,occDesk.b,burn);
   float underBoard=clamp(.997-.944*occDesk.r-.639*occDesk.g,.064,1.);
   float lustre=max(.032,1.-1.37*occDesk.r-.567*occDesk.g);
   reflectedLight.indirectDiffuse*=mix(vec3(1.),vec3(1.,.985,.963)*underBoard,joinDesk*uInkValid);
   reflectedLight.indirectSpecular*=lustre;
   reflectedLight.directDiffuse*=underBoard*(1.-.321*occult);
   reflectedLight.directSpecular*=lustre*(1.-.823*occult);
`;

export function deskShade(m){
 const original=m.onBeforeCompile.bind(m),key=m.customProgramCacheKey();
 const ink={value:null},ready={value:0};
 let active=true;
 unpackPlane(asset('craft/inkstone.ray').href,false).then(({raw})=>{
    if(!active)return;
    if(raw.byteLength!==1216*648*4)throw Error('Unrecognised writing desk');
    const t=ink.value=new T.DataTexture(new Uint8Array(raw),1216,648);
    t.generateMipmaps=true;t.anisotropy=4;
    t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.needsUpdate=true;
    ready.value=1;
 }).catch(e=>console.warn('Using room shadows alone',e));
 m.customProgramCacheKey=()=>key+'.inkstone';
 m.onBeforeCompile=(shader,r)=>{
    original(shader,r);
    shader.uniforms.uInkstone=ink;shader.uniforms.uInkValid=ready;
    shader.fragmentShader='uniform sampler2D uInkstone; uniform float uInkValid;\n'+
       shader.fragmentShader.replace(contribute,contribute+shade);
 };
 return ()=>{active=false;ready.value=0;ink.value?.dispose();ink.value=null};
}
