import {westScarp} from './WestScarp.js';
import {bridgefoot} from './Bridgefoot.js';
// The three strata of the hill share a dense measured ENU triangulation.
// Do not repeat the hard material boundary where peat gives way to rock.
export function strata(mats){
  const crag=Array.from(mats).find(m=>m.name.startsWith('Loch · Graphite,'));
  const soil=Array.from(mats).find(m=>m.name.startsWith('Loch · Pine duff,'));
  if(!crag||!soil)return null;
  const U=value=>({value});
  // The wet peat and rock shader below computes roughness in survey space.
  // The two spare ORM bindings would otherwise allocate fragment samplers.
  for(const m of [crag,soil]){ m.roughnessMap=null; m.metalnessMap=null; m.metalness=0; }
  return {crag,soil,samplers:{uStriae:U(crag.map),uStriaeN:U(crag.normalMap),
            uLitter:U(soil.map),uLitterN:U(soil.normalMap)}};
}
const params=`
uniform sampler2D uGrain,uStriae,uStriaeN,uLitter,uLitterN;
centroid varying vec4 vDye,vSlope;
`;
const patch=`
  vec3 ph=vec3(vCampus.x,-vCampus.z,vCampus.y);
  vec3 worldN=nonPerturbedNormal*mat3(viewMatrix);
  vec3 sourceN=vec3(worldN.x,-worldN.z,worldN.y);
  vec3 axis=pow(abs(sourceN),vec3(4.));
  axis/=max(.00001,axis.x+axis.y+axis.z);
  // Project in survey space. The same oriented ledge can be followed over
  // UV seams, walkable flats, the steep scarps and the lip of the lake.
  vec2 u=vec2(dot(ph,vec3(.651,.739,.161)),dot(ph,vec3(-.739,.651,.396)));
  vec4 belt=texture2D(uGrain,u*.077);
  vec4 flakes=texture2D(uGrain,u*.384+vec2(.237,.711));
  vec4 gravel=texture2D(uGrain,u*1.234-vec2(.53,.71));
  vec3 strike=(ph*vec3(1.,1.,1.103))/6.327;
  vec2 sx=strike.yz+vec2(.341,-.793);
  vec2 sy=strike.xz-vec2(.586,.238);
  vec2 sz=strike.xy+vec2(.864,.19);
  vec3 stria=texture2D(uStriae,sx).rgb*axis.x+texture2D(uStriae,sy).rgb*axis.y+texture2D(uStriae,sz).rgb*axis.z;
  vec2 dx=texture2D(uStriaeN,sx).rg-.5;
  vec2 dy=texture2D(uStriaeN,sy).rg-.5;
  vec2 dz=texture2D(uStriaeN,sz).rg-.5;
  vec3 rocks=vec3(0.,dx.x,dx.y)*axis.x+vec3(dy.x,0.,dy.y)*axis.y+vec3(dz,0.)*axis.z;
  vec2 at=ph.xy*.698+vec2(.347,-.257)*ph.z;
  vec2 turn=vec2(.556*at.x+.831*at.y,.831*at.x-.556*at.y)*.49;
  float secondary=.44*smoothstep(.229,.762,flakes.g);
  vec3 peat=mix(texture2D(uLitter,at).rgb,texture2D(uLitter,turn).rgb,secondary);
  vec2 leafA=texture2D(uLitterN,at).rg-.5;
  vec2 leafB=texture2D(uLitterN,turn).rg-.5;
  vec2 soilBump=mix(leafA,vec2(.556*leafB.x+.831*leafB.y,.831*leafB.x-.556*leafB.y),secondary);
  vec3 mulch=vec3(soilBump,dot(soilBump,vec2(.483,-.383)));
  float ash=dot(peat,vec3(.413,.55,.037));
  float weather=.62*(flakes.r-.5)+.443*(gravel.g-.5)+.31*(belt.g-.5);
  float damp=.72*vSlope.r+.33*flakes.g+.09*gravel.r;
  float edge=weather+.157*clamp((ash-.1)*3.,-.31,.59)+.177*clamp((.27-stria.g)*4.,-.51,.64);
  float duff=smoothstep(.196,.759,vDye.a+edge);
  float moss=smoothstep(.324,.747,.322*vSlope.g+.51*damp+.284*(flakes.r-.3)+.325*(gravel.g-.5))*(1.-duff*.692);
  vec3 patched=vDye.rgb*vDye.rgb;
  vec3 gneiss=clamp(stria*vec3(3.19,3.56,4.09),vec3(.107),vec3(2.83));
  vec3 mud=clamp(peat*vec3(7.41,10.22,27.4),vec3(.077),vec3(2.44));
  vec3 albedo=patched*mix(gneiss,mud,duff);
  albedo*=mix(vec3(.96,1.,1.),vec3(.728,.733,.627),duff);
  albedo=mix(albedo,(vec3(.112,.116,.032)*mud+patched*gneiss*.543)*.795,moss*.653);
  albedo*=clamp(.956+.227*(gravel.r-.413)+.442*(flakes.g-.449)+.24*(vSlope.a-.5),.596,1.314);
  diffuseColor.rgb=albedo*(.981-.248*damp);
  roughnessFactor=clamp(.731+.137*duff-.247*damp+.173*weather+ash*.126,.376,.967);
  vec3 rn=mix(rocks*2.27,mulch*2.46,duff);
  rn.xy+=(gravel.ba-.5)*.198;
  ${westScarp}
  ${bridgefoot}
  vec3 bankN=normalize(sourceN+rn-sourceN*dot(rn,sourceN));
  normal=normalize(mat3(viewMatrix)*vec3(bankN.x,bankN.z,-bankN.y));
`;
export function shoreBed(s,field){
  Object.assign(s.uniforms,field.samplers);
  s.vertexShader='attribute vec4 drainage,shelter; centroid varying vec4 vDye,vSlope;\n'+
    s.vertexShader.replace('vTrait=_surface;','vTrait=_surface;vDye=drainage;vSlope=shelter;');
  s.fragmentShader=params+s.fragmentShader
    .replace('#include <normal_fragment_maps>',patch).replace('#include <map_fragment>','');
}

export {upright} from './Upright.js';

import {bedUniform,wheelTracks} from './Cartway.js';
import {contactGLSL} from './Contact.js';
const ruts=`
  vec2 district=vec2(vCampus.x,-vCampus.z);
  vec2 atRoad=(district+vec2(320.,0.))/vec2(512.,286.72);
  vec4 oldWay=texture2D(uVerge,atRoad);
  float halo=smoothstep(.086,.387,oldWay.r);
  vec2 bend=vec2(.775*district.x-.632*district.y,.632*district.x+.775*district.y);
  vec2 shingle=bend*.348;
  vec2 sand=district*.276;
  vec2 chip=bend*1.21;
  vec2 rq=dFdx(district),rt=dFdy(district);
  vec2 bq=dFdx(bend),bt=dFdy(bend);
  ${wheelTracks}

  // Under the western stand the bed is loose, not a puddle. Use the
  // unshaded grade to keep the rock faces and the worn road unchanged.
  vec2 hollow=(district-vec2(-189.2,66.3));
  float screenBed=(1.-smoothstep(100.,576.,dot(hollow,hollow)))*(1.-halo);
  screenBed*=smoothstep(.51,.921,(nonPerturbedNormal*mat3(viewMatrix)).y);
  // Return to the original receiver before the surveyed cart lamp.
  screenBed*=1.-smoothstep(-185.75,-177.,district.x);
  if(screenBed>.001){
      // Diffuse return from a layer of settled needles below the green
      // moss. Preserve both the measured grain and the footprint map.
      float tone=dot(diffuseColor.rgb,vec3(.298,.587,.115));
      float fibre=1.-smoothstep(.012,.115,tone);
      vec3 under=vec3(.096,.079,.056)*(.62+sqrt(max(.001,tone))*.99);
      diffuseColor.rgb+=under*(0.357*screenBed*fibre);
      float loosen=screenBed*(.49+.51*fibre);
      normal=normalize(mix(normal,nonPerturbedNormal,0.548*loosen));
      roughnessFactor=mix(roughnessFactor,max(roughnessFactor,.81+.073*fibre),screenBed*.914);
  }
  float footprint=trailContact(district);
  diffuseColor.rgb*=footprint;
`;
export function track(s,trail){
  const same=trail?'uniform sampler2D uGrain;\n#define uLitter map\n#define uLitterN normalMap\n':'';
  s.fragmentShader=contactGLSL+bedUniform+'uniform sampler2D uGrit,uGritN,uVerge;\n'+same+s.fragmentShader
     .replace('#include <emissivemap_fragment>',ruts+'\n#include <emissivemap_fragment>')
     .replace('vec4 incident=vGi;',`
        vec4 incident=vGi;
        vec3 roadside=(exp2(oldWay.gba*9.5)-1.)*.025;
        float contact=clamp(vGi.a+.52,.64,1.);
        float edgeSky=.049*(1.-smoothstep(68.,127.,abs(district.y-68.)))*smoothstep(145.,172.,-district.x);
        incident.rgb=mix(vGi.rgb,roadside*contact,halo)+edgeSky*vec3(.879,.982,1.192)*(.4+.6*contact);
        incident.a=mix(vGi.a,contact*.936,halo);
        // Broad sky seen between the tree crowns. A dense understory,
        // tree feet and contact shadows retain their occlusion.
        float canopy=screenBed*(.58+.42*incident.a);
        incident.rgb+=vec3(.874,.947,1.068)*(0.123*canopy);
        reflectedLight.directSpecular*=1.-0.645*screenBed;
        reflectedLight.indirectSpecular*=1.-0.398*screenBed;

        // The wagon stands at the west end of the wooden bridge. The
        // original trail remains continuous in R. A spare region in GBA
        // carries receiver occlusion, lamp irradiance and a visibility cone.
        vec2 lane=district-vec2(-177.,62.25);
        if(all(lessThan(abs(lane-vec2(3.)),vec2(3.)))){
            vec2 span=vec2(64.)/vec2(3200.,1792.);
            vec2 index=(vec2(32.,1376.)+64.*lane)/vec2(3200.,1792.);
            vec3 transfer=textureGrad(uVerge,index,rq*span,rt*span).gba;
            float shade=1.-transfer.r*.866;
            incident.rgb*=shade;
            incident.a*=shade;
            vec3 offset=vec3(-173.39165,47.18008,-65.16817)-vCampus;
            vec3 towards=mat3(viewMatrix)*normalize(offset);
            vec3 halfDir=normalize(towards+normalize(vViewPosition));
            float exponent=mix(138.,18.,smoothstep(.102,.69,roughnessFactor));
            float gloss=pow(max(0.,dot(halfDir,normal)),exponent);
            vec3 flame=vec3(1.,.513,.166)*(1.+.037*wavering);
            incident.rgb+=flame*(1.83*transfer.g*transfer.g);
            float lobe=transfer.b*gloss*(.0047*exponent)/(1.11+dot(offset,offset));
            reflectedLight.directSpecular+=flame*lobe;
        }
     `);
}
