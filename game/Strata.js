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

import {contactGLSL} from './Contact.js';
const ruts=`
  vec2 district=vec2(vCampus.x,-vCampus.z);
  vec2 atRoad=(district+vec2(320.,0.))/vec2(512.,286.72);
  vec4 oldWay=texture2D(uVerge,atRoad);
  float halo=smoothstep(.086,.387,oldWay.r);
  vec2 bend=vec2(.775*district.x-.632*district.y,.632*district.x+.775*district.y);
  vec2 rutUv=district*.647+vec2(.221,.117)*vCampus.y;
  vec2 shingle=bend*.348;
  vec2 flag=vec2(-bend.y,bend.x)*.997;
  vec2 sand=district*.276;
  vec2 chip=bend*1.21;
  vec2 rq=dFdx(district),rt=dFdy(district);
  vec2 bq=dFdx(bend),bt=dFdy(bend);
  vec2 uq=dFdx(rutUv),ut=dFdy(rutUv);
  if(halo>.0001){
      vec4 pattern=textureGrad(uGrain,sand,rq*.276,rt*.276);
      vec4 grit=textureGrad(uGrain,chip,bq*1.21,bt*1.21);
      float pebbles=.24+.55*smoothstep(.241,.766,pattern.g);
      vec3 gravelA=textureGrad(uGrit,shingle,bq*.348,bt*.348).rgb;
      vec3 gravelB=textureGrad(uGrit,flag,vec2(-bq.y,bq.x),vec2(-bt.y,bt.x)).rgb;
      vec2 bumpA=textureGrad(uGritN,shingle,bq*.348,bt*.348).rg-.5;
      vec2 bumpB=textureGrad(uGritN,flag,vec2(-bq.y,bq.x),vec2(-bt.y,bt.x)).rg-.5;
      vec3 leaves=textureGrad(uLitter,rutUv,uq,ut).rgb;
      vec2 slopeM=textureGrad(uLitterN,rutUv,uq,ut).rg-.5;
      float rub=oldWay.x+.224*(pattern.g-.5)+.151*(grit.r-.5);
      float line=1.-smoothstep(.038,.229,abs(rub-.73));
      float stain=clamp(.65*pattern.r+.35*grit.g,.0,1.);
      float edge=smoothstep(.377,.721,rub+.056*line);
      float roll=clamp(.43*line+.26*edge+.55*stain,.0,1.);
      float pools=smoothstep(.499,.858,stain+.117*line);
      vec3 dirt=leaves*vec3(.688,.724,1.12)*(.894+.357*grit.g);
      vec3 loose=mix(gravelA,gravelB,pebbles)*vec3(.482,.537,.621);
      vec3 muck=mix(dirt,loose,clamp(.69*edge+.34*line+.179*pattern.g,.018,.89));
      muck*=.922+.489*(pattern.g-.5)-.281*pools;
      // The forestry carts track in pairs. Retain a washed-out gravel crown
      // and a kink in the wheel beds approaching the stones after the bridge.
      float halt=smoothstep(165.1,167.67,-district.x)*(1.-smoothstep(175.4,187.7,-district.x));
      halt*=1.-smoothstep(1.98,2.21,abs(district.y-64.));
      float side=district.y-64.+.121*sin(district.x*.438)+.146*(pattern.g-.47);
      float wear=abs(side)-(.724+.118*(pattern.b-.495));
      float rut=(1.-smoothstep(.037,.256,abs(wear)+.074*(grit.r-.57)))*halt;
      float bank=halt*smoothstep(1.08,1.84,abs(side)+.28*(pattern.b-.5));
      muck*=1.-rut*(.398-.537*(pattern.g-.5))-.49*bank;
      muck*=mix(vec3(1.),vec3(1.07,.98,.746),bank+.85*rut);
      // Two ruts cut into the old straight before the north drive bends.
      // A few peat lenses cross the bed. Keep the gravel where water pools.
      float north=smoothstep(76.45,81.,district.y)*(1.-smoothstep(108.,117.,district.y))*(1.-smoothstep(2.51,4.34,abs(district.x-80.)));
      float offset=district.x-80.-.214*sin(.294*district.y+1.9)-.129*sin(.75*district.y)-max(0.,district.y-104.)*.311;
      float shelf=abs(offset+.087*(grit.r-.5)+.226*(pattern.r-.438));
      float lane=north*(1.-smoothstep(.078,.381,abs(shelf-.804)+.153*(grit.r-.49)));
      float silt=smoothstep(.446,.709,pattern.g*.59+grit.r*.24+pattern.r*.17);
      float rib=north*(1.-smoothstep(.143,.609,shelf))*(.43+.57*silt);
      float loss=north*smoothstep(1.09,1.68,shelf+.46*pattern.b);
      vec3 peatTrace=dirt*vec3(.972,1.013,.617)*(.68+1.31*grit.g);
      float coarse=clamp(.23+(gravelA.g-.15)*1.72+(gravelB.g-.18)*.87,.116,1.12);
      muck=mix(muck,mix(peatTrace*1.09,loose*vec3(1.17,1.,.872),coarse),
               clamp(rib+.794*loss+.65*north*silt,.0,.933));
      muck*=1.+north*(.91*(grit.g-.45)+.32*(pattern.b-.42))-.35*lane;
      muck+=north*smoothstep(.419,.753,gravelA.r+.21*grit.r)*vec3(.064,.041,.022);
      pools=clamp(pools+.372*rut+lane*(.276+.156*silt),0.,1.);
      diffuseColor.rgb=mix(diffuseColor.rgb,muck,halo);
      vec2 gravelN=mix(bumpA,vec2(bumpB.y,-bumpB.x),pebbles);
      vec2 prisms=vec2(.775*gravelN.x+.632*gravelN.y,.775*gravelN.y-.632*gravelN.x);
      vec2 slopes=mix(slopeM,prisms,roll)*(2.23+.61*north);
      normal=normalize(mix(normal,normalize(nonPerturbedNormal+mat3(viewMatrix)*vec3(slopes.x,.0,-slopes.y)),halo));
      roughnessFactor=mix(roughnessFactor,clamp(.798-.263*pools-.073*line+.173*(grit.g-.5),.422,.924),halo);
  }
  float footprint=trailContact(district);
  diffuseColor.rgb*=footprint;
`;
export function track(s,trail){
  const same=trail?'uniform sampler2D uGrain;\n#define uLitter map\n#define uLitterN normalMap\n':'';
  s.fragmentShader=contactGLSL+'uniform sampler2D uGrit,uGritN,uVerge;\n'+same+s.fragmentShader
     .replace('#include <emissivemap_fragment>',ruts+'\n#include <emissivemap_fragment>')
     .replace('vec4 incident=vGi;',`
        vec4 incident=vGi;
        vec3 roadside=(exp2(oldWay.gba*9.5)-1.)*.025;
        float contact=clamp(vGi.a+.52,.64,1.);
        float edgeSky=.049*(1.-smoothstep(68.,127.,abs(district.y-68.)))*smoothstep(145.,172.,-district.x);
        incident.rgb=mix(vGi.rgb,roadside*contact,halo)+edgeSky*vec3(.879,.982,1.192)*(.4+.6*contact);
        incident.a=mix(vGi.a,contact*.936,halo)*sqrt(footprint);
     `);
}
