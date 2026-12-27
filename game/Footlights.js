import * as T from 'three';
import {carbon,carbonGrain} from './Hearthwork.js';
import {transfer} from './Transfer.js';
import {watchBounds,watchFloor} from './NightWatch.js';
import {placeSun} from './Breaklight.js';
import {autumnSkin,peatStain} from './Deciduous.js';
import {ivyPigment} from './Understorey.js';
import {cabinet,tooth} from './Samples.js';
import {conservatorySurface,canopyLight} from './Nursery.js';
import {stoneAge,rock,winds} from './Weathering.js';
const U=value=>({value}),set=(n,f)=>Array.from({length:n},f);
const big=7;
export function shadowTexture(data,w,h,n){
 const t=new T.DataArrayTexture(data,w,h,n);
 t.format=T.RedFormat;t.type=T.HalfFloatType;
 t.minFilter=t.magFilter=T.LinearFilter;t.generateMipmaps=false;t.needsUpdate=true;
 return t;
}
function tile(data,n,size,mip=true){
 const t=new T.DataArrayTexture(data,size,size,n);
 t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;
 t.generateMipmaps=mip;t.minFilter=mip?T.LinearMipMapLinearFilter:T.LinearFilter;
 t.anisotropy=4;t.needsUpdate=true;return t;
}
export function candleUniforms(){
 const blank=shadowTexture(new Uint16Array(4),2,2,1);
 const floor=new T.DataTexture(new Uint8Array(4),1,1);floor.needsUpdate=true;
 return {uDraft:U(1),uStove:U(new T.Vector4()),uTracery:U(null),uSpecimen:U(new URL(location.href).searchParams.has('rawGrain')?0:1),uRoomCount:U(0),uRoomLight:U(set(big,()=>new T.Vector4())),uRoomColour:U(set(big,()=>new T.Vector4())),uRayDepth:U(blank),
  uCompound:U(floor),uEntry:U(new T.Vector4()),uAxis:U(new T.Vector4()),uWalls:U(new T.Vector4()),uLampParams:U(new T.Vector4())};
}
export const declarations=`
precision highp sampler2DArray;
uniform int uRoomCount;
uniform sampler2DArray uRayDepth;
uniform sampler2D uCompound;
uniform vec4 uEntry, uAxis, uWalls, uLampParams;
uniform vec4 uRoomLight[7],uRoomColour[7];
vec2 octUv(vec3 v){
  vec3 a=vec3(v.x,-v.z,-v.y)/(abs(v.x)+abs(v.z)+abs(v.y)+1e-6);
  if(a.z<0.)a.xy=(1.-abs(a.yx))*mix(vec2(-1.),vec2(1.),step(vec2(0.),a.xy));
  return a.xy*.5+.5;
}
float penumbra(vec3 delta,float len,float cosine,int i,vec3 N,float areaLight){
  vec2 uv=octUv(delta);
  float lamp=float(i);
  float pitch=uLampParams.x;
  float b=.008+(1.46+2.68*(1.-cosine))*len*pitch;
  float r=texture(uRayDepth,vec3(uv,lamp)).r;
  float difference=len-r-b;
  if(difference< -3.4*b)return 1.;
  float t=max(.006,b*.764);
  float bright=smoothstep(-t,t,-difference);
  // Estimate the blocker radius in lamp space. Source diameter is independent
  // of view and texel density. The narrow wick, bulb and frosted casement
  // throw soft penumbrae at different rates with distance.
  float search=pitch*(.697+min(1.946,max(.0,difference)*1.32));
  vec2 stride=vec2(.394,.919)*search;
  vec4 z=vec4(texture(uRayDepth,vec3(uv+stride,lamp)).r,
              texture(uRayDepth,vec3(uv-stride,lamp)).r,
              texture(uRayDepth,vec3(uv+vec2(stride.y,-stride.x),lamp)).r,
              texture(uRayDepth,vec3(uv-vec2(stride.y,-stride.x),lamp)).r);
  float nearZ=min(min(z.x,z.y),min(min(z.z,z.w),r));
  float hard=(dot(vec4(1.),smoothstep(vec4(-t),vec4(t),z-len+b))+bright)*.2;
  float separation=max(0.,len-nearZ);
  if(separation<=b+.009||len<.129)return hard;
  float cone=min(.233,areaLight*separation/(len*max(.192,nearZ)));
  if(cone<2.9*pitch)return hard;
  // Cross octahedral seams in 3D. Correct receiver distance on the surface
  // tangent plane instead of fitting disjoint hard borders to a ceiling.
  vec3 axis=delta/len;
  vec3 longAxis=normalize(cross(axis,abs(axis.y)<.92?vec3(0,1,0):vec3(0,0,1)));
  vec3 shortAxis=cross(axis,longAxis);
  float sum=hard*1.631;
  vec2 d=vec2(.485,.874);
  for(int j=0;j<12;++j){
     vec3 w=normalize(axis+cone*sqrt((float(j)+.48)/12.)*(longAxis*d.x+shortAxis*d.y));
     vec2 xy=octUv(w);
     float trace=texture(uRayDepth,vec3(xy,lamp)).r;
     float hit=len*cosine/max(.069,-dot(w,N));
     float deltaZ=trace-clamp(hit,.74*len,1.32*len)+b;
     sum+=smoothstep(-t,t,deltaZ);
     d=mat2(-.7373689,.6754903,-.6754903,-.7373689)*d;
  }
  return mix(hard,sum*(1./13.631),smoothstep(2.9*pitch,6.17*pitch,cone));
}
void schoolLight(vec3 point,vec3 vn,vec3 ray,float rough,vec3 kd,vec3 spec,
                 inout vec3 diffuse,inout vec3 glossy,inout vec3 ambient){
   if(uRoomCount==0)return;
   vec3 s=point-uEntry.xyz;
   vec2 local=vec2(dot(s.xz,uAxis.xy),dot(s.xz,uAxis.zw));
   ${watchBounds}
   float band=max(max(q.x,q.y),max(-s.y-.04,s.y-uWalls.z));
   float wet=uEntry.w*(1.-smoothstep(.21,.98,band));
   if(wet<.002)return;
   vec3 nw=normalize(vn*mat3(viewMatrix));
   vec3 V=normalize(ray*mat3(viewMatrix));
   vec3 heat=vec3(0.),glints=vec3(0.);
   float floorWeight=uLampParams.y*(1.-smoothstep(.061,.194,abs(s.y)))*smoothstep(.56,.87,nw.y);
   float rr=max(.026,rough*rough);
   float rr2=rr*rr;
   float nv=max(.055,dot(nw,V));
   for(int i=0;i<7;i++){
      if(i>=uRoomCount)break;
      vec4 e=uRoomLight[i];
      vec3 delta=point-e.xyz;
      float d2=dot(delta,delta);
      if(d2>e.w*e.w||d2<1.e-7)continue;
      float d=sqrt(d2);
      vec3 L=-delta/d;
      float facing=dot(nw,L);
      if(facing<=0.)continue;
      vec4 tint=uRoomColour[i];
      float window=clamp(1.-d2/(e.w*e.w),.0,1.);
      float lux=tint.w*(window*window)/(d2+(e.w<.0?2.81:.164));
      float aperture=e.w<0.?.182:clamp(.052+.0048*e.w,.056,.108);
      float shade=penumbra(delta,d,facing,i,nw,aperture);
      // A lantern shield also receives a little indirect light from the
      // adjacent stone. No corresponding specular highlight in its shadow.
      heat+=tint.rgb*lux*(1.-shade)*(.013+.018*facing)*smoothstep(.01,.395,facing)*(1.-smoothstep(.53,2.76,d));
      vec3 beam=tint.rgb*(lux*shade*facing);
      heat+=beam*.31830988618;
      vec3 bisect=normalize(L+V);
      float nh=clamp(dot(nw,bisect),0.,1.);
      float nd=(nh*nh*(rr2-1.)+1.);
      float distribution=.31830989*rr2/max(nd*nd,.000001);
      float vis=.5/max(.0001,facing*mix(nv,1.,rr)+nv*mix(facing,1.,rr));
      vec3 fresnel=spec+(1.-spec)*pow(1.-max(.0,dot(V,bisect)),5.);
      glints+=fresnel*beam*min(e.w<0.?1.73:8.,distribution*vis);
   }
   if(floorWeight>.01){
      vec4 ground=texture(uCompound,local*uLampParams.zw+.5);
      vec3 real=(exp2(ground.rgb*9.5)-1.)*.025;
      ${watchFloor}
      heat=mix(heat,real*(.85+min(.25,length(heat)*.1))*mix(.71,1.04,nw.y),floorWeight*.89);
      ambient*=mix(1.,.26+.74*ground.w,wet*floorWeight);
      heat*=mix(1.,.65+.35*ground.w,floorWeight);
      // Near-ground visibility is sampled independently from the lamp
      // contribution. A pot casts its shadow on both dry and glossy stone.
      float shroud=(1.-ground.w)*wet*floorWeight*uWalls.w;
      diffuse*=1.-.864*shroud;
      glossy*=1.-.915*shroud;
      glints*=1.-.711*shroud;
      heat*=1.-.767*shroud;
      ambient*=1.-.634*shroud;
   }
   diffuse+=kd*wet*heat;
   glossy+=spec*vec3(.014,.011,.009)*wet+min(vec3(4.2),glints)*wet;
}
`;
export const contribute=`
   schoolLight(vCampus,normal,vViewPosition,roughnessFactor,material.diffuseContribution,material.specularColor,
               reflectedLight.directDiffuse,reflectedLight.directSpecular,reflectedLight.indirectDiffuse);
`;
export function makeJoinery(look,atlas,renderer){
 let colour=tile(atlas.surface,atlas.count,atlas.size),relief=tile(atlas.relief,10,atlas.small);
 // Upload once under the opening screen. The first swivel may face away
 // from all joinery, but should never trigger an unplanned 168 MiB transfer.
 renderer.initTexture(colour);renderer.initTexture(relief);
 look.uniforms.uTracery.value=colour;
 const engraving=U(relief);
 const mat=new T.MeshStandardMaterial({color:0xffffff,roughness:.8,metalness:.0});
 mat.name='Ash, oak, metal, glass, braid & paper';
 mat.customProgramCacheKey=()=> 'tracery.4';
 const prepare=(s,fired)=>{
    Object.assign(s.uniforms,look.uniforms,{uEngraving:engraving});
    s.vertexShader=`
attribute vec4 aPigment,aFinish,aStatic;
uniform float uTime;
centroid varying vec2 vWeave;
centroid varying vec4 vStone,vSheen,vRad;
centroid varying vec3 vCampus;
`+s.vertexShader.replace('#include <project_vertex>',winds+`
#include <project_vertex>
vWeave=uv;vCampus=(modelMatrix*vec4(transformed,1.)).xyz;
vStone=vec4(aPigment.rgb,aPigment.a*255.);
vSheen=vec4(aFinish.rg,exp2(aFinish.b*5.3125)-1.,aFinish.a);
vRad=vec4((exp2(aStatic.rgb*9.5)-1.)*.025,aStatic.w);
`);
    s.fragmentShader=declarations+stoneAge+`
centroid varying vec2 vWeave;
centroid varying vec4 vStone,vSheen,vRad;
centroid varying vec3 vCampus;
uniform sampler2DArray uTracery,uEngraving;
uniform float uSpecimen;
${autumnSkin}
uniform float uTime;
${fired?'uniform float uDraft; uniform vec4 uStove;'+carbonGrain:''}
`+s.fragmentShader
    .replace('#include <color_fragment>',`
        float layer=floor(vStone.w+.5);
        bool cambium=layer==40.&&vWeave.x>24.&&vWeave.x<63.;
        bool auburn=layer==36.&&vWeave.x>18.&&vWeave.x<22.;
        vec3 coord=vec3(vWeave,layer);
        vec4 fibres0=texture(uTracery,coord);
        vec3 dye=fibres0.rgb;
        float packNap=layer==41.?clamp(fibres0.a-.537,-.14,.155)*step(fibres0.a,.964)*1.000:0.;
        bool pile=layer<8.;
        bool velour=layer==41.;
        bool ticking=layer==7.&&abs(vWeave.x-912.)<2.22&&abs(vWeave.y-1.)<2.18&&abs(vSheen.x-.87843)<.0004&&textureSize(uTracery,0).z>54;
        float weaveStrength=0.;
        float slub=0.;
        bool rind=layer==40.||layer==42.;
        bool sprig=layer==35.||layer==36.;
        if(sprig){
           vec3 average=layer==35.?vec3(.75,.804,.593):vec3(.897,.691,.489);
           dye=mix(average,dye,.569);
        }
        ${cabinet}
        ${ivyPigment}
        ${peatStain}
        vec2 nap=dye.gb*2.-1.;
        bool treePaper=layer==40.&&vWeave.x>127.99&&vWeave.x<158.&&abs(vCampus.x-98.514)<4.5;
        if(treePaper){
           // The relief grows around the trunk; bark peels across the grain.
           vec2 barkUV=vWeave.yx;
           vec2 du=dFdx(barkUV),dv=dFdy(barkUV);
           vec2 margin=abs(fract(barkUV)-.5);
           vec2 fade=smoothstep(vec2(.392),vec2(.499),margin);
           vec3 satin=textureGrad(uTracery,vec3(barkUV,51.),du,dv).rgb;
           vec3 seam=textureGrad(uTracery,vec3(barkUV+vec2(.384,.614),51.),du,dv).rgb;
           satin=mix(satin,seam,max(fade.x,fade.y));
           float lenticel=dot(satin,vec3(.285,.62,.095));
           float tear=1.-smoothstep(.144,.639,lenticel);
           float ageing=1.-smoothstep(.536,.883,vStone.g);
           dye=(satin*vec3(.923,1.002,1.112)+.015)*(.93+.117*satin.g);
           dye=mix(dye,texture(uTracery,coord).rgb,.014+.281*ageing);
           dye*=.967+.069*tear;
           pocket=.758-lenticel;tooling=.374;
        }else if(layer==40.&&vWeave.x>16.)dye=mix(vec3(.66,.62,.57),dye,.38);
        if(velour)dye=vec3(.423+dye.r*.877+.968*packNap);
        if(pile)dye=clamp(mix(vec3(1.),dye*2.056,layer==7.?.64:.82),vec3(.28),vec3(1.62));
        if(ticking){
            vec2 repeatL=(vWeave-vec2(912.,0.))*2.501;
            vec2 du=dFdx(repeatL),dv=dFdy(repeatL);
            vec4 thread=textureGrad(uTracery,vec3(repeatL,54.),du,dv);
            float footprint=max(length(du),length(dv));
            weaveStrength=thread.a*(1.-smoothstep(.0061,.019,footprint));
            slub=clamp(dot(thread.rgb,vec3(.27,.58,.15))-.88867,-.15,.11);
            dye*=1.+weaveStrength*(2.24*slub-.009);
            ticking=thread.a>.99;
        }
        vec4 engrave=texture(uEngraving,vec3(vWeave,rind?(layer==40.?8.:9.):min(layer,7.)));
        diffuseColor.rgb=pow(clamp(vStone.rgb*dye,vec3(.001),vec3(.984)),vec3(2.16));
        ${rock}
        if(layer==40.)diffuseColor.rgb*=1.32;
        if(layer==36.)diffuseColor.rgb*=vec3(1.234,1.521,1.52);
        ${conservatorySurface}
    `)
    .replace('#include <roughnessmap_fragment>',`
        float roughnessFactor=clamp(vSheen.x*((pile||rind)?.57+.86*engrave.a:1.),.115,.97);
    `)
    .replace('#include <metalnessmap_fragment>','float metalnessFactor=vSheen.y*(1.-.63*wear.oxide);roughnessFactor=mix(roughnessFactor,.287,wear.soak*cliff)+wear.oxide*.21;')
    .replace('#include <normal_fragment_maps>',`
        vec3 u=dFdx(-vViewPosition),v=dFdy(-vViewPosition);
        vec2 a=dFdx(vWeave),b=dFdy(vWeave);
        vec3 vp=cross(v,normal),up=cross(normal,u);
        vec3 tan0=vp*a.x+up*b.x,bitan0=vp*a.y+up*b.y;
        float inv=inversesqrt(max(1e-15,max(dot(tan0,tan0),dot(bitan0,bitan0))));
        vec3 relief=engrave.xyz*2.-1.;
        if(treePaper)relief=mix(vec3(.0,.0,1.),relief,.191);
        if(cambium)relief=mix(vec3(.0,.0,1.),relief,.176);
        if(!pile&&!rind)relief=vec3((dye.rg-.5)*.043,1.);
        if(velour){relief=vec3(nap,.86);roughnessFactor=clamp(roughnessFactor-.637*packNap,.571,.957);}
        if(ticking){
            relief.xy*=1.-.31*weaveStrength;
            float resolution=max(.00051,.5*(length(u)+length(v)));
            normal=normalize(normal-.00107*weaveStrength/resolution*
              (normalize(u)*dFdx(slub)+normalize(v)*dFdy(slub)));
        }
        if(layer==52.){
           float fibre=(dye.r*.39+dye.g*.51+dye.b*.1);
           // The visible height variation of a coarse sacking weave.
           float ux=dFdx(fibre),uy=dFdy(fibre);
           float metric=max(.00045,.5*(length(u)+length(v)));
           normal=normalize(normal-.0026/metric*
               (normalize(u)*ux+normalize(v)*uy));
           relief=vec3(0.,0.,1.);
        }
        float soft=(layer==5.?.41:layer==7.?.62:layer==40.?1.22:layer==42.?.931:.75);
        normal=normalize(normal*max(.41,relief.z)+(tan0*relief.x+bitan0*relief.y)*inv*soft);
        ${tooth}
    `)
    .replace('#include <emissivemap_fragment>',`
        float flame=sin(dot(vCampus,vec3(.28,.54,.91))+uTime*7.5)+.41*sin(uTime*11.56);
        totalEmissiveRadiance=pow(vStone.rgb,vec3(1.76))*vSheen.z*(1.+.055*flame);
        if(sprig){
           vec3 V=normalize(vViewPosition);
           vec3 ray=mat3(viewMatrix)*normalize(vec3(-.444,.234,-.881));
           float gilt=pow(clamp(dot(-V,ray),0.,1.),4.);
           float back=clamp(dot(normal,-ray),0.,1.);
           float rim=pow(1.-clamp(dot(normal,V),0.,1.),2.7);
           float visible=mix(.27,1.,vSheen.a);
           float warm=layer==35.?.47:1.;
           vec3 glow=diffuseColor.rgb*(.099+.062*back+.071*rim);
           vec3 transmitted=sqrt(diffuseColor.rgb)*diffuseColor.rgb*vec3(1.05,.738,.488);
           glow+=transmitted*(.054+.41*back+.288*rim)*mix(.45,1.61,gilt)*warm;
           ${canopyLight}
           if(auburn){
             float along=max(.0,vWeave.y);
             float fibre=smoothstep(.007,.062,abs(fract(vWeave.x)-.5));
             float aperture=smoothstep(3.,13.,length(vViewPosition));
             float bud=1.-smoothstep(.0,.189,along);
             glow+=sqrt(diffuseColor.rgb)*vec3(.067,.046,.034)*
               (.189+.359*back+.463*gilt+.32*rim+.342*aperture)*(.6+.4*fibre);
             glow+=vec3(.0091,.0058,.0039)*bud;
           }
           totalEmissiveRadiance+=glow*visible;
        }
    `)
    .replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        float freeSky=clamp(vSheen.a,.0,1.);
        reflectedLight.indirectDiffuse*=mix(.022,.23,freeSky);
        reflectedLight.indirectSpecular*=mix(.27,1.,freeSky);
        reflectedLight.directDiffuse*=mix(.1,.65,freeSky);
        reflectedLight.indirectDiffuse+=material.diffuseContribution*(vRad.rgb+vec3(.067,.048,.034)*cliff);
        if(cambium){
          // Warm light transmitted by the thin inner bark under the scales.
          float edge=1.-abs(dot(normal,normalize(vViewPosition)));
          float shelter=.573+.427*freeSky;
          float farwood=smoothstep(4.,12.,length(vViewPosition));
          reflectedLight.indirectDiffuse+=vec3(.019,.013,.008)*(.248+.448*farwood+.331*edge)*shelter;
        }
    `+contribute+`
        // The leaves intercept both the bright sky and the narrow reflected
        // light on wet limestone. The mask follows each pier in world space.
        reflectedLight.directDiffuse*=1.-.938*ivyContact;
        reflectedLight.directSpecular*=1.-.987*ivyContact;
        reflectedLight.indirectDiffuse*=1.-vec3(.762,.721,.686)*ivyContact;
        reflectedLight.indirectSpecular*=(1.-.908*ivyContact)*(1.-.27*ivySkin);
        ${fired?carbon:''}
        if(ticking||velour||layer==52.||layer==26.||(layer==7.&&vSheen.x>.813&&vSheen.x<.841)){
            float grazing=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
            vec3 fibre=sqrt(max(diffuseColor.rgb,vec3(.003)));
            float pileLight=.025+.715*pow(grazing,2.877);
            float strain=.95+1.562*packNap+.16*sin(dot(vWeave,vec2(7.15,-4.39)))+.113*cos(vWeave.y*39.+vWeave.x*5.);
            vec3 bounce=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse;
            if(ticking){
                reflectedLight.indirectDiffuse*=.877+.13*clamp(vSheen.a,.05,1.);
                reflectedLight.directSpecular*=.79;
                pileLight*=.391;
            }
            vec3 back=bounce/max(diffuseColor.rgb,vec3(.034))+.07*vRad.rgb;
            reflectedLight.indirectSpecular+=min(back,vec3(1.44))*(fibre*.877+.045)*pileLight*strain*(velour?1.:.48);
        }
    `);
    placeSun(s);
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
        #include <opaque_fragment>
        // Reserve values greater than one for coverage of canopy wood
        // or a dry leaf. Wetness occupies zero to one in the same attachment.
        if(cambium||(layer==40.&&vWeave.x< -24.)||auburn)gl_FragColor.a=2.;
    `);
 };
 // Keep the firebox procedures out of the garden and unheated rooms.
 // These two programs use the same atlas, also during a streaming upgrade.
 mat.onBeforeCompile=s=>prepare(s,false);
 const fired=mat.firebox=mat.clone();
 fired.customProgramCacheKey=()=> 'tracery.4.firebox';
 fired.onBeforeCompile=s=>prepare(s,true);
 mat.addEventListener('dispose',()=>fired.dispose());
 let released=false;
 mat.promote=async next=>{
    const t=tile(next.surface,next.count,next.size);
    const u=tile(next.relief,10,next.small);
    try{
       await transfer(renderer,t,()=>released);
       await transfer(renderer,u,()=>released);
       if(released)throw Error('Joinery disposed');
    }catch(e){t.dispose();u.dispose();throw e}
    colour.dispose();relief.dispose();
    look.uniforms.uTracery.value=colour=t;
    engraving.value=relief=u;
 };
 mat.addEventListener('dispose',()=>{released=true;colour.dispose();relief.dispose()});
 return mat;
}
