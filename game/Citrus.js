// Measured at the tops of the seedling tables, after fitting the 12 new
// species meshes and label boards. One UV footprint per physical range.
import * as T from 'three';
import {asset} from './Resources.js';
import {unpackPlane,transfer} from './Transfer.js';
export async function soak(rehearsal,uniform){
    const w=rehearsal?.world;
    const q=await unpackPlane(asset('craft/citrus.ray').href,false);
    const raw=q.raw??q;
    if(raw.byteLength!==4096*2144*2)throw Error('Wrong size for range light');
    const t=new T.DataTexture(new Uint8Array(raw),4096,2144,T.RGFormat);
    t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;
    t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;
    try{
        if(w&&!w.campus.closed)await transfer(w.renderer,t,()=>w.campus.closed);
        if(w?.campus.closed)t.dispose();
        else uniform.value=t;
    }catch(e){t.dispose();throw e}
    return t;
}

export function citrus(s,kind){
    const tabletop=kind==='table';
    const cap=kind==='lead';
    // Project at the vertices. Coordinates are affine within each entire
    // plank, including the arrises and the return over the end grain.
    if(tabletop)s.vertexShader='centroid varying vec2 vPorcelain;\n'+s.vertexShader
       .replace('vTrait=_surface;',`
           vTrait=_surface;
           if(vCampus.z>0.){
              vPorcelain=vec2(1.,752./2144.)*((vCampus.xz-vec2(87.4,56.2))/vec2(46.5,8.35)+.5);
           }else{
              float column=step(98.63,vCampus.x)+step(109.58,vCampus.x);
              float row=step(vCampus.z,-45.);
              float center=column>1.5?115.014:(column>.5?104.079:93.336);
              vec2 local=(vCampus.xz-vec2(center,-35.12-20.46*row))/vec2(9.18,15.48)+.5;
              vPorcelain=(vec2(816.*(column+3.*row),768.)+vec2(816.,1376.)*local)/vec2(4096.,2144.);
           }
       `);
    const patch=tabletop?'uniform sampler2D uCitrus;centroid varying vec2 vPorcelain;\n':'';
    const structure=cap?'':'uniform highp sampler2DArray uTracery;uniform float uSpecimen;\n';
    s.fragmentShader=patch+structure+'uniform sampler2D uGrain;\n'+s.fragmentShader
      .replace('#include <normal_fragment_maps>',`
         #include <normal_fragment_maps>
         vec2 bedCourse=vec2(vCampus.x+.81*vCampus.z,vCampus.y+.153*vCampus.z);
         vec4 humus=texture2D(uGrain,bedCourse*vec2(.491,.768));
         vec4 dew=texture2D(uGrain,vCampus.xz*vec2(.96,1.27)+vCampus.y*.832);
         float rimHeight=vCampus.y-(vCampus.z>0.?52.20:54.);
         float splash=1.-smoothstep(.078,.381,rimHeight+.087*(humus.x-.58));
         float lime=smoothstep(.312,.673,.671*humus.r+.329*dew.g);
         `);
    if(cap){
      s.fragmentShader=s.fragmentShader.replace('         float lime=',`
         vec4 blemish=texture2D(uGrain,bedCourse*vec2(7.1,4.15)+dew.gb*.047);
         float flaked=smoothstep(.417,.754,blemish.g*.766+.149*humus.a+.175*dew.g);
         diffuseColor.rgb=mix(diffuseColor.rgb*vec3(1.34,1.262,1.06),vec3(.155,.121,.091)*(.519+dew.g),flaked*.675);
         roughnessFactor=clamp(roughnessFactor+.17*flaked-.13*dew.g,.245,.89);
         vec3 scab=mat3(viewMatrix)*(blemish.rgb-.48);
         normal=normalize(normal+.142*(scab-normal*dot(scab,normal)));
         float lime=`);
      return;
    }
    const moisture=tabletop?`
         vec2 uptake=texture2D(uCitrus,vPorcelain).rg;
         float rising=smoothstep(.06,.73,(normal*mat3(viewMatrix)).y)*smoothstep(.801,.815,rimHeight);
         float saltLevel=clamp(uptake.r+.033*(dew.g-.45),0.,1.);
         float moist=smoothstep(.023,.261,saltLevel)*rising;
         float calc=(smoothstep(.019,.063,saltLevel)-smoothstep(.072,.183,saltLevel))*rising*lime;
         // Dissolved compost soaks inwards. A narrower pale ring is left
         // as water evaporates. Use the actual foot of the pot.
         diffuseColor.rgb*=mix(vec3(1.),vec3(.617,.726,.513),moist);
         diffuseColor.rgb+=vec3(.055,.047,.033)*calc;
         roughnessFactor=clamp(roughnessFactor-.204*moist+.09*calc,.274,.929);
       `:'';
    const cover=tabletop?`
         float crowd=1.-pow(max(1.-uptake.r,.0),2.591);
         vec3 shade=vec3(1.)-crowd*vec3(.921,.906,.887);
         shade*=1.-uptake.g*vec3(.447,.381,.256);
         outgoingLight*=mix(vec3(1.),shade,rising);
    `:'';
    s.fragmentShader=s.fragmentShader.replace('float lime=smoothstep(.312,.673,.671*humus.r+.329*dew.g);',`
         float lime=smoothstep(.312,.673,.671*humus.r+.329*dew.g);
         vec2 stock=`+(tabletop?'vMapUv.yx':'vMapUv')+`;
         vec2 radial=stock*vec2(1.931,1.457);
         vec2 jx=dFdx(radial),jy=dFdy(radial);
         vec3 old=textureGrad(uTracery,vec3(radial,45.),jx,jy).rgb;
         vec3 fresh=texture(uTracery,vec3(stock.yx*vec2(.953,1.273),2.)).rgb;
         vec4 fibre=texture2D(uGrain,stock*vec2(3.12,.473)+vec2(.937,.312));
         float pore=clamp(dot(old-vec3(.431,.288,.171),vec3(.811,1.783,.453)),-.712,.626);
         float glow=uSpecimen*pore;
         float cut=.58*glow+.41*(fresh.r-.384)+.41*(fibre.r-.49);
         float lightness=dot(diffuseColor.rgb,vec3(.262,.612,.126));
         float chalk=.145*lime+.096*humus.b;
         diffuseColor.rgb=mix(diffuseColor.rgb,lightness*vec3(1.17,1.034,.86),.423+chalk);
         diffuseColor.rgb*=clamp(.96+1.18*cut+.39*(dew.g-.46),.309,1.83);
         diffuseColor.rgb*=mix(vec3(1.),vec3(.66,.73,.643),splash*lime);
         diffuseColor.rgb+=vec3(.014,.012,.008)*lime*humus.r;
         roughnessFactor=clamp(roughnessFactor+.085-.166*cut-.139*splash,.234,.93);
         vec3 x0=dFdx(-vViewPosition),y0=dFdy(-vViewPosition);
         vec3 r0=cross(y0,normal),r1=cross(normal,x0);
         float inv=dot(r0,x0);
         vec3 score=(dFdx(cut)*r0+dFdy(cut)*r1)*sign(inv);
         normal=normalize(normal-.000718*score/(abs(inv)+.00000063));
         `+moisture).replace('#include <opaque_fragment>',cover+'\n#include <opaque_fragment>');
}
