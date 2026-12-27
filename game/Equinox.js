import {unpackPlane} from './Transfer.js';
import {cartway} from './Cartway.js';
import {contactTexture} from './Contact.js';
import {asset} from './Resources.js';
/**
 * A damp surface belongs to its world position. The cover and illumination
 * channels come from the same scene as traversal. The alpha of solid HDR
 * pavement carries the view-dependent wet film into the linear resolve pass.
 */
import * as T from 'three';
import {disturbance} from './FourWinds.js';
const U=value=>({value});
async function plate(name,repeat){
  const {raw,width,height}=await unpackPlane(asset('craft/'+name+'.ray'));
  const bytes=new Uint8Array(raw);
  if(bytes.length!==width*height*4)throw Error('表面采样表长度不符');
  const tex=new T.DataTexture(bytes,width,height);
  tex.minFilter=T.LinearMipmapLinearFilter;
  tex.magFilter=T.LinearFilter;tex.generateMipmaps=true;tex.anisotropy=2;
  if(repeat)tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.needsUpdate=true;tex.name=name;
  return tex;
}
export async function exposure(campus,fields){
  const trail=async file=>{
    const t=await campus.maps.read(campus.url('textures/'+file));
    t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=6;
    t.colorSpace=file.includes('color-')?T.SRGBColorSpace:T.NoColorSpace;
    t.needsUpdate=true;t.name=file;return t;
  };
  const [soils,grounding,floor,wet,verge,grit,detail]=await Promise.all([cartway(campus),fields.uniform('contact',contactTexture),fields.uniform('courtyard',()=>plate('courtyard',false)),fields.uniform('whinstone',()=>plate('whinstone',true)),plate('verges',false),
     trail('rocky-trail-color-5434c6377.jpg'),trail('rocky-trail-height-965df3124-normal.jpg')]);
  return {uGravel:soils,uContact:grounding,uCourt:floor,uGrain:wet,uPaving:U(1.),uVerge:U(verge),uGrit:U(grit),uGritN:U(detail)};
}
export const ballast=`
uniform sampler2D uCourt;
uniform sampler2D uGrain;
uniform float uPaving;
`;
export const inlay=`
vec2 bedPoint=vCampus.xz*vec2(.10857763,-.10857763);
vec3 pavingNormal=normalize(nonPerturbedNormal*mat3(viewMatrix));
vec4 rain=texture2D(uGrain,bedPoint);
vec2 span=(vCampus.xz*vec2(1.,-1.)+vec2(96.,68.))/vec2(232.,160.);
float floodplain=(1.-smoothstep(.085,.153,abs(vCampus.y-54.)))*smoothstep(.72,.987,pavingNormal.y);
floodplain*=step(.0,min(span.x,span.y))*step(max(span.x,span.y),1.)*abs(uPaving);
vec4 blaze=texture2D(uCourt,span);
float distanceToEye=length(vCampus-cameraPosition);
float puddle=0.;
if(floodplain>.012){
   float weather=texture2D(uGrain,bedPoint.yx*3.613+.241).g;
   float area=texture2D(uGrain,bedPoint*.3271+vec2(.27,.156)).r;
   float local=dot(rain.rg,vec2(.739,.155))+weather*.088+area*.188-.093;
   float footing=clamp(1.03-blaze.x,0.,1.);
   float moisture=smoothstep(.214,.758,local+footing*.176);
   float seal=smoothstep(.632,.691,local+footing*.086);
   float wear=.94+.13*(weather-.5)+.45*(rain.g-.5);
   float seep=mix(.57,1.,smoothstep(.03,.28,blaze.y));
   float detritus=smoothstep(.113,.297,footing+(rain.g-.5)*.21);
   float roof=1.-step(.0,uPaving);
   float veil=moisture*seep*(1.-roof);
   float land=mix(.207,.882,seal);
   puddle=land*veil*floodplain;
   vec3 aged=diffuseColor.rgb*(.91+vec3(-.16,-.093,.016))*wear*(1.-.383*veil);
   aged*=mix(vec3(1.),vec3(.584,.686,.452),detritus*.786);
   diffuseColor.rgb=mix(diffuseColor.rgb,aged,floodplain);
   normal=normalize(mix(normal,nonPerturbedNormal,puddle*.884));
   roughnessFactor=mix(roughnessFactor,mix(.486,.136,puddle)+roof*(.172+.26*(weather-.5)),floodplain);
}
`;
export const transmitted=`
if(floodplain>.012){
   float n=blaze.r;
   float sky=blaze.g;
   float torch=(exp2(6.*blaze.a)-1.)*.02439;
   float direct=blaze.b;
   vec3 ambient=vec3(.195,.288,.512)*(.247+sky*1.58)*mix(1.,.44,uTwilight);
   ambient+=vec3(.134,.089,.056)*(.44+.71*sky);
   ambient+=vec3(.822,.412,.163)*direct*(1.-uTwilight)*.682;
   ambient+=vec3(1.,.43,.147)*torch*1.21;
   float openness=smoothstep(.0,.965,n);
   if(uPaving<0.)ambient=vec3(.113,.109,.114)*(.427+sky)+vec3(.97,.498,.194)*torch*.9+incident.rgb*.31;
   vec3 real=ambient*(.241+.759*openness)*(.856+.244*n);
   real+=min(incident.rgb*vec3(.117,.131,.19),vec3(.134,.114,.086));
   incident=mix(incident,vec4(real,clamp(n*.982,0.,1.)),floodplain);
   float diffuseExtinction=(.052+.493*sky+.384*direct)*openness;
   reflectedLight.directDiffuse*=mix(1.,diffuseExtinction,floodplain);
   reflectedLight.indirectDiffuse*=mix(1.,sky*openness*.887,floodplain);
   reflectedLight.indirectSpecular*=mix(1.,(.318+sky*.932)*openness,floodplain);
   reflectedLight.directSpecular*=mix(1.,(.178+direct*.575)*openness,floodplain);
}
`;
export const sheen=`
${disturbance}
uniform mat4 eyeMatrix;
uniform float wetStrength;
vec2 projectRay(vec3 a){
   return .5-.5*(a.xy/a.z)/ndc;
}
vec3 glancing(vec3 c,vec2 uv,float d,float wet){
   vec3 up=vec3(eyeMatrix[0][1],eyeMatrix[1][1],eyeMatrix[2][1]);
   vec3 pp=vec3((uv*2.-1.)*ndc,-1.)*d;
   vec3 pos=(eyeMatrix*vec4(pp,1.)).xyz;
   bool font=abs(pos.y-54.662)<.03&&length(pos.xz-cistern.xz)<2.21;
   if(!font&&abs(pos.y-54.)>.146)return c;
   // Limit the cone to the front side of the measured ground.
   vec3 eye=normalize(pp);
   float cosine=-dot(eye,up);
   if(cosine<.012)return c;
   vec2 grain=textureLod(wetGrain,pos.xz*.10857763,clamp(log2(.135*d),.0,5.)).ba-.5;
   vec2 bend=textureLod(wetGrain,pos.xz*.0332-.41,0.).ba-.5;
   vec2 shift=(grain*.129+bend*.044)*mix(1.,.377,smoothstep(4.,17.,d));
   if(font)shift=slopeBasin(pos.xz-cistern.xz).xy;
   vec3 n=normalize(vec3(shift.x,1.,shift.y)*mat3(eyeMatrix));
   vec3 R=reflect(eye,n);
   float nearD=max(.057,d*.017);
   vec3 p=pp+R*nearD+up*.036;
   float t=nearD,stepD=.17+.044*d,lo=0.;
   float confidence=0.;
   vec2 found=vec2(.5);
   for(int j=0;j<24;j++){
      vec3 v=p+R*t;
      if(v.z>-.1)break;
      vec2 tc=projectRay(v);
      if(any(lessThan(tc,vec2(.002)))||any(greaterThan(tc,vec2(.998))))break;
      float delta=-v.z-distAt(tc);
      if(delta>.0){
         float hi=t;
         for(int k=0;k<5;k++){
             float mid=(lo+hi)*.5;
             vec3 s=p+R*mid;
             float error=-s.z-distAt(projectRay(s));
             if(error<0.)lo=mid;else hi=mid;
         }
         vec3 hit=p+R*hi;
         found=projectRay(hit);
         float gap=-hit.z-distAt(found);
         float edge=min(min(found.x,1.-found.x),min(found.y,1.-found.y));
         confidence=smoothstep(.012,.09,edge)*(1.-smoothstep(.177,.309+.042*hi,gap));
         confidence*=smoothstep(.04,.381,hi)*(1.-smoothstep(34.,74.,hi));
         t=hi;break;
      }
      lo=t;t+=stepD;stepD*=1.146;
   }
   vec2 da=1./vec2(textureSize(image,0));
   vec3 bright=texture2D(image,found).rgb;
   // Integrate a short reflection cone, wider for rough flags. Bound fireflies
   // at the HDR radiance of the surrounding reflected scene.
   if(confidence>.014){
      vec2 arc=da*mix(.49,2.17,clamp(.043*t+(1.-wet)*.66,.0,1.));
      vec2 inv=vec2(arc.x,-arc.y);
      vec3 avg=(texture2D(image,found+arc).rgb+texture2D(image,found-arc).rgb+
                 texture2D(image,found+inv).rgb+texture2D(image,found-inv).rgb)*.25;
      bright=mix(min(bright,avg*2.1+.218),avg,font?.281:.671);
   }
   vec3 glossy=min(vec3(2.22,1.98,1.64),bright);
   vec3 mist=texture2D(m1,found).rgb;
   float fresnel=.049+.811*pow(1.-cosine,4.3);
   float fraction=wet*min(.914,(font?.217:.122)+fresnel);
   vec3 reflected=glossy+mist*.294;
   return mix(c,reflected,confidence*fraction*wetStrength);
}
`;
export function applyBed(shader){
  const after='#include <normal_fragment_maps>';
  shader.fragmentShader=ballast+shader.fragmentShader
     .replace(after,after+'\n'+inlay)
     .replace('// RECEIVER',transmitted)
     .replace('#include <opaque_fragment>','#include <opaque_fragment>\n gl_FragColor.a=1.-puddle;');
}


export function courtStone(material){
    const m=material.clone();
    m.name='Cut paving / dressed whinstone';
    m.customProgramCacheKey=()=> 'whinstone.1';
    m.onBeforeCompile=(s,r)=>{
       material.onBeforeCompile(s,r);
       const stone=ballast.replace('uniform sampler2D uGrain;','uniform float uTwilight;');
       s.fragmentShader=stone+s.fragmentShader.replace(
         'normal=normalize(normal*max(.41,relief.z)+(tan0*relief.x+bitan0*relief.y)*inv*soft);',
         'normal=normalize(normal*max(.45,relief.z)+(tan0*relief.x+bitan0*relief.y)*inv*.441);'+inlay.replace('smoothstep(.632,.691','smoothstep(.586,.652'))
         .replace('float freeSky=clamp(vSheen.a,.0,1.);','vec4 incident=vec4(vRad.rgb,vSheen.a);'+transmitted+'float freeSky=clamp(incident.a,.0,1.);')
         .replace('vRad.rgb+vec3(.067,.048,.034)*cliff','incident.rgb*.74')
         .replace('#include <opaque_fragment>','#include <opaque_fragment>\n gl_FragColor.a=1.-puddle;');
    };
    return m;
}
