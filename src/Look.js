/** Optional renderer for the supplied vertex lighting. Core asset loader stays independent. */
import * as T from 'three';
import {study,distillery} from '../game/Phials.js';
import {deskShade} from '../game/Inkstone.js';
import {streaming} from '../game/Resources.js';
import {lastLight,placeSun} from '../game/Breaklight.js';
import {transfer} from '../game/Transfer.js';
import {createSkylights} from '../game/Skylights.js';
import {createFields} from '../game/Fields.js';
import {chipStone} from '../game/Cartway.js';
import {porchLight,porchRole,finishPorch} from '../game/Porch.js';
import {finishAt,finishSurface} from '../game/JoineryLight.js';
import {spanTimber} from '../game/Sapwood.js';
import {citrus} from '../game/Citrus.js';
import {library} from '../game/ReadingLight.js';
import {register,width as stoneWidth} from '../game/Grainline.js';
import {rubble} from '../game/Rubble.js';
import {seep,steps} from '../game/Seep.js';
import {lanternLight} from '../game/Radiance.js';
import {setOut,inGlass,quarries} from '../game/Lancets.js';
import {well} from '../game/FourWinds.js';
import {exposure,applyBed} from '../game/Equinox.js';
import {candleUniforms,declarations,contribute} from '../game/Footlights.js';
import { loadLights, localLighting } from './Lights.js';
import {libraryLight} from '../game/Scriptorium.js';
import { Mist } from './Mist.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import {glasswork,optic,glaze} from '../game/Optics.js';
import {dryLead} from '../game/Quarries.js';
import {watchPane,watchGlass} from '../game/NightWatch.js';
import {strata,shoreBed,track,upright} from '../game/Strata.js';
import {textile,napShader} from '../game/Nap.js';
import {embers,burning} from '../game/Embers.js';
import {cinder,scorch} from '../game/Hearthwork.js';
import {foreshore} from '../game/Foreshore.js';
import {reservoir} from '../game/Loch.js';
import {makeVolume, noise } from './Weather.js';

const U = value => ({ value });
const rgb = (r,g,b) => new T.Color().setRGB(r,g,b);
import {strataSky} from '../game/Cloudbreak.js';
const SKY=`
vec2 angular(vec3 d) {
  vec3 v=normalize(d);
  return vec2(atan(v.x,-v.z)*0.159154943+.5,asin(clamp(v.y,-1.,1.))*.318309886+.5);
}
uniform sampler2D uWest, uDuskSky;
uniform float uTwilight;
`+strataSky;
import {air as HAZE,restoreGlen} from '../game/Glen.js';
function installStandard(m, shared, em, role, surface=null, field=null, zone=null) {
  const shading = m.userData;
  const art=m.name.startsWith('Picture rail | Met ')||m.name==='Folio • oils';
  const windowPane = role==='window', glass = role==='glass', flame = role==='flame';
  const vault = m.name==='Sky | Mirrored in the rafters';
  const gain = shading.heat ?? [1,1,1];
  const thermal = rgb(...gain);
  if (windowPane && thermal.b>.7) thermal.setRGB(1,.475,.159);
  if (flame) thermal.setRGB(1,.476,.153);
  const warm = /lamp|candle|wick|opal chimney|ember|glint|honey|oil|lumin|pendant|warm|burner|hearth|flame|alabaster/i.test(m.name);
  if (warm && thermal.b>.9) thermal.setRGB(1,.447,.162);
  if (/^C • Opal chimney /.test(m.name)) thermal.multiplyScalar(.17);
  const leaded=/^H • (Apse enamel|Crown glass|Exterior light)/.test(m.name);
  const overGlass=/^Glen • (darkpane|window[23]?)($| \|)/.test(m.name)||role==='window'&&m.name.includes('crown');
  if(overGlass){m.transparent=true;m.side=T.DoubleSide;m.forceSinglePass=true;m.depthWrite=true;}
  const court=!surface&&/^Glen • (floor|flagstone)($| \|)/.test(m.name);
  const upland=m.name.startsWith('Loch · Highland heather and receding scree');
  const fabric=textile(m);
  const trail=m.name.startsWith('Loch · Slate, wheel ruts');
  const optical=optic(m);
  const leadStrip=m.name==='Glen • lead'&&/^(I03|I04|I11)$/.test(zone);
  const writing=m.name==='Folio • laid writing paper';
  const billet=cinder(m.name,zone);
  const charcoal=/Char and spalling \| Hot|Copper burner \| Crazed charcoal/.test(m.name);
  const dressed=/^Glen • (stone|stone_old|trim)($| \|)/.test(m.name);
  const timber=shading.footbridge;
  const finish=finishAt(zone,m),porch=porchRole(zone,m);
  const stack=zone==='I07'&&/^(?:Folio • (?:walnut|bronze)|Range • brass)$/.test(m.name);
  const course=/^(?:d?C01|d?C05|L17)$/.test(zone)?stoneWidth(m):null;
  const rubbleStone=/^Clock • (Mixed rubble|Lime with grit)($| \|)/.test(m.name);
  const flint=m.name.startsWith('Roads · loose slate');
  const wornStair=m.name.startsWith('Water stair | ');
  const bay=zone==='L12'&&/^Glen • (wood|table|lead)$/.test(m.name)?m.name.substring(7):null;
  const variant = bay?'horticulture.'+bay:rubbleStone?'rubble':wornStair?'waterStair':watchPane(m)?'watchPane':flint?'chipStone':m.name==='Loch · Weathered uprights'?'upright':timber?'bridge.'+timber:dressed?'dress':billet?'banked':charcoal?'charcoal':writing?'script':optical?optical:trail?'ruts':field?'peat':fabric?fabric:upland?'moor':court?'paving':overGlass?'dayglass.'+role:art?'picture':leaded?'leaded':vault?'vault':flame?'flame':glass?'glass':windowPane?'window':'pbr';
  const scalar = U(1), bias = U(0);
  const flags = new T.Vector4(Math.max(.07,shading.roughMean||1),shading.orm?1:0,warm?1:0,0);
  if (m.transparent) { m.forceSinglePass=true; m.depthWrite = (glass&&finish!=='.oilShade') || windowPane; }
  if (windowPane) m.opacity=.86;
  if (leaded) {m.transparent=false;m.opacity=1;m.depthWrite=true;}
  if (flame) {m.blending=T.AdditiveBlending;m.depthWrite=false;m.opacity=1;}
  if (glass) m.opacity=Math.min(.92,m.opacity*1.12);
  if(optical){
     m.forceSinglePass=true;m.depthWrite=true;
     m.transparent=optical!=='fluid';m.opacity=1.;
     if(optical==='reading'||optical==='bottle')m.side=T.FrontSide;
  }
  m.customProgramCacheKey=()=> 'campus.03.'+variant+finish+porch+(leadStrip?'.fret':'')+(stack?'.stack':'')+(course?'.registered':'')+(surface?'_receiver':'');
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,shared,{ uHeat:U(thermal), uScales:U(flags),uEmitGain:scalar,uEmitFloor:bias });
    if(surface) Object.assign(shader.uniforms,surface);
    shader.vertexShader=`
      attribute vec4 _light;
      attribute vec4 _surface;
      centroid varying vec4 vGi;
      centroid varying vec4 vTrait;
      centroid varying vec3 vCampus;
    `+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec4 campusPos=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        campusPos=instanceMatrix*campusPos;
      #endif
      vCampus=(modelMatrix*campusPos).xyz;
      vGi=vec4((exp2(_light.xyz*9.5)-1.)*.025,_light.w);
      vTrait=_surface;
    `);
    shader.fragmentShader=`
      centroid varying vec4 vGi;
      centroid varying vec4 vTrait;
      centroid varying vec3 vCampus;
      uniform vec3 uHeat;
      uniform vec4 uScales;
      uniform float uEmitGain,uEmitFloor,uLuminance;
      uniform float uTime;
    `+HAZE+declarations+(leaded?noise:'')+(vault?'uniform sampler2D uVault;uniform float uVespers;\n'+SKY.replace('uniform float uTwilight;',''):'')+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        diffuseColor.rgb=clamp(diffuseColor.rgb,vec3(0.),vec3(1.))*exp2(clamp(vTrait.b,0.,1.)*4.);
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=vTrait.r;
        #ifdef USE_ROUGHNESSMAP
          roughnessFactor=mix(vTrait.r*texelRoughness.g/uScales.x,texelRoughness.g,uScales.y);
        #endif
        float minGloss=mix(.088,.398,smoothstep(27.,275.,length(vViewPosition)));
        roughnessFactor=clamp(roughnessFactor,minGloss,.987);
      `)
      .replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        metalnessFactor=clamp(vTrait.g,0.,1.);
        #ifdef USE_METALNESSMAP
         metalnessFactor=mix(vTrait.g,texelMetalness.b,uScales.y);
        #endif
      `)
      .replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        float radiant=(exp2(7.*clamp(vTrait.w,0.,1.))-1.)*uEmitGain;
        float wavering=sin(uTime*6.3+dot(vCampus,vec3(.6,.51,.33)))+.6*sin(uTime*12.6+vCampus.y*.31);
        float fluctuation=1.+.033*wavering*uScales.z;
        totalEmissiveRadiance=uHeat*max(radiant,uEmitFloor)*fluctuation;
      `+(flame?`
        float sourceLum=dot(totalEmissiveRadiance,vec3(.281,.575,.144));
        totalEmissiveRadiance*=min(1.44,2.97/max(.001,sourceLum))*(1.09+.133*wavering);
      `:windowPane?`
        totalEmissiveRadiance*=1.25;
      `:''))
      .replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        vec4 incident=vGi;
        // RECEIVER
        float aperture=clamp(incident.a,0.,1.);
        vec3 lightAtPoint=clamp(incident.rgb,vec3(0.),vec3(12.));
        vec3 sunRay=normalize(mat3(viewMatrix)*normalize(vec3(-.46,.36,-.81)));
        float slope=dot(normal,sunRay)-dot(nonPerturbedNormal,sunRay);
        float surfaceDetail=clamp(1.+slope*.70,.46,1.61);
        float localDark=mix(.49,1.,aperture);
        vec3 cold=mix(vec3(1.),vec3(.29,.357,.525),uOpenAir*uTwilight);
        float warmth=smoothstep(.019,.21,lightAtPoint.r-lightAtPoint.b);
        vec3 scale=mix(cold,vec3(1.),warmth);
        lightAtPoint*=scale*surfaceDetail*mix(.69,1.,aperture)*uLuminance;
        lightAtPoint*=vec3(1.+.015*warmth*wavering);
        reflectedLight.indirectDiffuse*=localDark*mix(.27,.43,uOpenAir)*(.64+.36*aperture);
        reflectedLight.indirectSpecular*=localDark*mix(.4,1.22,aperture);
        reflectedLight.directDiffuse*=mix(.32,.75,aperture);
        reflectedLight.indirectDiffuse+=material.diffuseContribution*lightAtPoint;
        ${contribute}
      `)
      .replace('#include <opaque_fragment>',(vault?`
        vec3 viewing=normalize(vCampus-cameraPosition);
        float wave=uVespers-(18.73-vCampus.z)*.084;
        float opened=smoothstep(.0,1.92,wave)*(1.-smoothstep(8.4,14.1,wave));
        vec3 above=viewing;
        above.xz+=vec2(.014,.007)*sin(uTime*.031)+vec2(.054,-.023)*opened;
        vec3 night=texture2D(uVault,angular(above)).rgb;
        vec2 skyPt=above.xz/(above.y+.631)*82.;
        vec2 footprint=fwidth(skyPt);
        float glints=0.;
        for(int j=0;j<2;j++){
           vec2 lattice=floor(skyPt);
           vec3 seed=fract(vec3(lattice.xyx)*vec3(.1031,.1178,.0973));
           seed+=dot(seed,seed.yzx+33.33);
           vec3 h=fract((seed.xxy+seed.yzz)*seed.zyx);
           vec2 d=(fract(skyPt)-mix(vec2(.17),vec2(.83),h.xy));
           float rad=.022+.31*max(footprint.x,footprint.y);
           float point=exp(-dot(d,d)/(rad*rad));
           glints+=point*pow(h.z,8.)*(2.53+.72*sin(uTime*1.581+h.x*6.283))*(.043/max(.027,rad));
           skyPt=skyPt*1.69+vec2(13.7,6.5);
        }
        outgoingLight=night*(.877-.052*uTwilight)+glints*vec3(.71,.83,1.)*(.196+.39*uTwilight+2.44*opened);
        // Let the intervening cloudbank soften stars to match the lake.
        float blanket=bankAt(normalize(viewing),cameraPosition);
        outgoingLight*=1.12-.51*blanket+.17*opened*blanket;
        outgoingLight+=vec3(.023,.048,.116)*opened+vec3(.021,.031,.052)*blanket;
      `:leaded?`
        vec2 rel=(vCampus.xz-vec2(-57.,-1.54))/vec2(8.31,21.38);
        vec2 axis=abs(rel.x)>abs(rel.y)?vec2(sign(rel.x),0.):vec2(0.,sign(rel.y));
        float rear=dot((cameraPosition-vCampus).xz,axis);
        float glassNoise=fbm(vCampus*vec3(4.1,4.83,4.1));
        float ridges=n3(vCampus*24.);
        float quarries=.52+glassNoise*.65+ridges*.21;
        float lum=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
        vec3 fired=mix(vec3(lum),diffuseColor.rgb,1.09);
        float fade=mix(1.,.73,uTwilight);
        vec3 colourInside=max(vec3(.004),fired)*vec3(.446,.56,.748)*quarries*fade;
        vec3 colourOutside=uHeat*max(.04,radiant)*quarries*.63;
        outgoingLight=mix(colourInside,colourOutside,smoothstep(-.16,.14,rear));
        outgoingLight+=reflectedLight.directSpecular*.21;
        outgoingLight=aerial(outgoingLight,vCampus);
      `:`
        outgoingLight=max(vec3(0.),min(outgoingLight,vec3(.92)+abs(totalEmissiveRadiance)+vec3(4.)*(1.-smoothstep(25.,210.,length(vViewPosition)))));
        outgoingLight=aerial(outgoingLight,vCampus);
        ${overGlass?inGlass:''}
      `)+'\n#include <opaque_fragment>');
    if(overGlass){
        shader.vertexShader='attribute vec4 lancet;attribute float lampPhase;centroid varying vec4 vLightBox;varying float vHearth;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n vLightBox=lancet;vHearth=lampPhase;');
        shader.fragmentShader=quarries+shader.fragmentShader;
    }
    if(timber)spanTimber(shader,timber);
    if(dressed)seep(shader);
    if(finish)finishSurface(shader,finish);
    if(porch)finishPorch(shader,porch);
    if(rubbleStone)rubble(shader);
    if(writing){
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
          // Ink covers subpixel areas. Recover its optical density separately
          // from the much coarser rag and avoid shifting the tint of the fibres.
          vec4 stock=texture2D(map,vMapUv,-.49);
          float density=dot(stock.rgb,vec3(.37,.58,.05));
          vec3 base=texture2D(map,vMapUv,2.75).rgb;
          float field=dot(base,vec3(.37,.58,.05));
          float stroke=smoothstep(.003,.19,field-density);
          float mark=(1.-smoothstep(.23,.44,density))*.76;
          diffuseColor.rgb*=stock.rgb*mix(1.,.255,max(mark,stroke));
      `);
    }
    if(billet)scorch(shader,billet);
    if(charcoal){
      shader.fragmentShader='uniform highp sampler3D uFlue;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        // Spalled charcoal: only thin exposed veins retain an orange core.
        vec2 cells=texture(uFlue,vCampus*vec3(.72,1.36,.92)).rg;
        vec2 micro=texture(uFlue,vCampus*vec3(1.273,2.264,2.128)).rg;
        float crack=abs((cells.r-.47)+.31*(micro.g-.5));
        float fireline=1.-smoothstep(.014,.073,crack);
        float live=mix(.13,1.,smoothstep(.211,.576,cells.g+.22*(micro.r-.5)));
        float pulse=.786+.179*sin(uTime*2.73+cells.g*17.2)+.079*cos(micro.x*7.1-uTime*3.2);
        float core=live*pulse*(.081+fireline*.815+.186*micro.x);
        vec3 hot=mix(vec3(.412,.016,.0012),vec3(3.07,.759,.082),smoothstep(.0,.926,core));
        vec3 charBed=min(outgoingLight,vec3(.17,.082,.041))*(.29+micro.x*.692);
        outgoingLight=charBed+hot*core;
        #include <opaque_fragment>
      `);
    }
    if(optical)glaze(shader,optical);
    if(leadStrip)dryLead(shader);
    if(stack)library(shader);
    if(course)register(shader,course);
    if(bay)citrus(shader,bay);
    if(watchPane(m))watchGlass(shader);
    if(field)shoreBed(shader,field);
    if(variant==='upright')upright(shader);
    if(field||trail)track(shader,trail);
    if(flint)chipStone(shader);
    if(wornStair)steps(shader);
    if(fabric)napShader(shader,fabric==='rug',m);
    if(court){
      // The towers share the flagstone library. These paving stones still
      // receive doorway and window light but do not collect standing rain.
      if(/^(?:I04|I05|I11|H07)$/.test(zone))shader.uniforms.uPaving=U(-1.);
      applyBed(shader);
    }
    if(upland)restoreGlen(shader);
    for (const name of ['color_pars','normal_pars','uv_pars']) {
      for (const side of ['vertex','fragment']) {
        const chunk=name+'_'+side;
        const key=side+'Shader';
        if(T.ShaderChunk[chunk]) shader[key]=shader[key].replace('#include <'+chunk+'>',T.ShaderChunk[chunk].replaceAll('varying ','centroid varying '));
      }
    }
    if(art) {
      shader.vertexShader='attribute vec2 _gallery; centroid varying vec2 vGallery;\n'+shader.vertexShader.replace('vTrait=_surface;', 'vTrait=_surface;vGallery=_gallery;');
      shader.fragmentShader='uniform sampler2D uArtwork; centroid varying vec2 vGallery;\n'+shader.fragmentShader.replace('// RECEIVER',`
        vec4 sampled=texture2D(uArtwork,vGallery);
        incident=vec4((exp2(9.5*sampled.rgb)-1.)*.025,sampled.a);
      `);
    }
    if (surface) shader.fragmentShader='uniform sampler2D uPatch; uniform vec4 uFootprint;uniform vec2 uHeight;uniform float uWall;\n'+shader.fragmentShader.replace('// RECEIVER',`
      vec2 texcoord=(mix(vCampus.xz,vCampus.yz,uWall)-uFootprint.xy)*uFootprint.zw;
      vec3 faceN=nonPerturbedNormal*mat3(viewMatrix);
      float elevation=mix(vCampus.y,-abs(vCampus.x+57.),uWall);
      float ground=step(mix(.76,.42,uWall),abs(mix(faceN.y,faceN.x,uWall)))*step(uHeight.x,elevation)*step(elevation,uHeight.y);
      ground*=step(0.,min(texcoord.x,texcoord.y))*step(max(texcoord.x,texcoord.y),1.);
      if(uWall>.5)texcoord.x=.5*texcoord.x+.5*step(-57.,vCampus.x);
      vec4 baked=texture2D(uPatch,texcoord);
      vec3 light=(exp2(9.5*baked.rgb)-1.)*.025;
      incident=mix(vGi,vec4(light,baked.a),ground);
    `);
    if(!optical&&!glass&&!windowPane&&!overGlass&&!leaded&&!vault&&!flame)placeSun(shader);
  };
  const j=em.byName.get(m.name);
  const rec={scalar,bias,windowPane,role,j,base:1,warm};
  if (j!==undefined) rec.base=em.f[j*1440+1197];
  return rec;
}

export function approximateDusk(frame) {
  return T.MathUtils.smoothstep(frame,100,1250);
}

export async function createLook(scene, campus, renderer) {
  const hd = new HDRLoader();
  const stage=(t,stop)=>transfer(renderer,t,stop);
  const lights=createSkylights(campus,T,hd,{stage,compact:streaming,dusk:streaming?.46:null});
  const read=lights.read,fields=createFields({stage});
  // Convolve the environment before the first surface uses it. Building a
  // PMREM from inside setProgram() on a doorway crossing nests a render pass
  // while the parent material's sampler unit allocator is already active.
  const filtered=new Map();
  const baker=renderer?new T.PMREMGenerator(renderer):null;
  function environment(original){
    const image=lights.resolve(original);
    if(!baker||image.mapping===T.CubeUVReflectionMapping)return image;
    if(!filtered.has(image)){
       const target=baker.fromEquirectangular(image);
       filtered.set(image,target);
       const clear=()=>{
         image.removeEventListener('dispose',clear);
         target.dispose();filtered.delete(image);
       };
       image.addEventListener('dispose',clear);
    }
    return filtered.get(image).texture;
  }
  const [sunset,west,dusk,vault,em,rain,glen,early,late,portico]=await Promise.all([lastLight(campus,renderer,streaming),read('west'),read('dusk'),read('vault'),campus.data('emission'),exposure(campus,fields),fields.lantern(lanternLight),read('west-radiance'),read('dusk-radiance'),porchLight(campus)]);
  em.f=await campus.floats('data/'+em.path);
  em.byName=new Map(em.curves.map((n,j)=>[n,j]));
  const art=await campus.data('artwork');
  const artwork=await new T.TextureLoader().loadAsync(campus.url(streaming?'stream/motion/artwork.webp':art.file));
  artwork.flipY=false;artwork.anisotropy=8;artwork.needsUpdate=true;
  const uniforms={uPortico:U(portico),uCitrus:U(null),...sunset.values,uFlue:await fields.uniform('fire',embers),...glen,...rain,...candleUniforms(),uArtwork:U(artwork),uWest:U(west),uDuskSky:U(dusk),uVault:U(vault),uVespers:U(1.e5),uTime:U(0),uWeather:U(0),uTwilight:U(.28),uTemp:U(1),uLuminance:U(1),uOpenAir:U(1) };
  const sky=new T.Mesh(new T.BoxGeometry(2,2,2),new T.ShaderMaterial({
    name:'Weather / measured sky',uniforms,side:T.BackSide,depthWrite:false,depthTest:true,
    vertexShader:`varying vec3 vDir;
      void main(){ vDir=position; vec4 c=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=c.xyww; }`,
    fragmentShader:SKY+`varying vec3 vDir;void main(){
      vec3 d=normalize(vDir);
      vec3 skycolor=daylight(d);
      gl_FragColor=vec4(skycolor,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  }));
  sky.frustumCulled=false; sky.renderOrder=1e6;
  const previousSky=scene.environment, previousGain=scene.environmentIntensity;
  const lightGroup=new T.Group();
  const key=new T.DirectionalLight(rgb(.948,.668,.426),.175);
  key.position.copy(sunset.position);
  const rim=new T.DirectionalLight(rgb(.491,.688,1.),.12);
  rim.position.set(.82,.59,.26);
  const fill=new T.HemisphereLight(rgb(.582,.706,1.),rgb(.41,.283,.197),.08);
  lightGroup.add(key,rim,fill);
  const points=Array.from({length:4},()=>new T.PointLight(0xffffff,.01,7,2));
  for (const p of points)lightGroup.add(p);
  scene.add(sky,lightGroup);
  const patches=await campus.data('receivers');
  const optics=glasswork(renderer,uniforms);
  const shore=await foreshore(scene,uniforms);
  const map=new Map(), water=await reservoir(scene,renderer,uniforms,SKY,campus,fields),fountain=well(scene,uniforms,SKY,optics);
  let gain=1, day=null, outdoors=1, room=null;
  const probes=new Map();
  const prepared=new WeakMap();
  function coat(z){
    const recs=[], extra=[];
    const field=z.id==='L01'?strata(z.materials):null;
    for (const m of z.materials) {
      const role=m.userData.surface;
      if((z.id==='C06'||z.id==='dC06')&&/^Glen • (wood|oak|slate|slate_old)$/.test(m.name)&&m.map)m.userData.footbridge='oak';
      if((z.id==='C06'||z.id==='dC06')&&m.name==='Glen • iron')m.userData.footbridge='spikes';
      if(/Covered bridge \| horn|C • Lantern • (amber|cloudy)/.test(m.name))m.userData.footbridge='lamp';
      if (role==='water'||role==='volume')continue;
      recs.push(installStandard(m,uniforms,em,role,null,(m===field?.crag||m===field?.soil)?field:null,z.id));
      if(z.id==='I11'&&m.name==='Range • table')extra.push(deskShade(m));
    }
    z.group.traverse(o=>{
      if(!o.isMesh)return;
      if(optic(o.material))extra.push(optics.attach(o));
      if(/^Glen • (darkpane|window[23]?)($| \|)/.test(o.material.name)||o.material.userData.surface==='window'&&o.material.name.includes('crown'))setOut(o.geometry);
      if(o.material.name.startsWith('C • Rainwater in the garth')){
        const prior=o.material;o.material=fountain.pond;extra.push(()=>o.material=prior);return;
      }
      const type=o.material.userData.surface;
      if(/^Folio • hearth(gas|lick)$/.test(o.material.name)){
         const prev=o.visible;o.visible=false;extra.push(()=>o.visible=prev);return;
      }
      if(z.id==='L13'&&o.material.name==='Glen • flame'&&o.geometry.attributes.position.count<184){
         extra.push(burning(o,uniforms,true));return;
      }
      if(type==='volume'&&/brazier|oak|air -?\d|Heated gas|pitch/.test(o.material.name)){
         extra.push(burning(o,uniforms));return;
      }
      if(o.material.name.startsWith('Picture rail | Met ')||o.material.name==='Folio • oils'){
        let root=o;while(root&&!root.userData.uid)root=root.parent;
        const uv=art.uv[root?.userData.uid]?.[o.material.name];
        if(!uv||uv.length!==o.geometry.attributes.position.count*2)throw Error('Artwork mapping mismatch: '+o.material.name);
        const g=o.geometry;g.setAttribute('_gallery',new T.Float32BufferAttribute(uv,2));
        extra.push(()=>g.deleteAttribute('_gallery'));
      }
      if(type==='volume'){
        const reset=makeVolume(o,uniforms);
        if (reset)extra.push(reset);
      }
      if(type==='water'){const v=o.visible;o.visible=false;extra.push(()=>o.visible=v);}
    });
    return {recs,extra,patches:[]};
  }
  // Prepare a replacement while the camera can still see its predecessor.
  function dress(z){
    if(!prepared.has(z))prepared.set(z,coat(z));
  }
  function forget(z){
    const q=prepared.get(z);
    if(q)for(const fn of q.extra)fn();
    prepared.delete(z);
  }
  function added(e) {
    const z=e.zone;
    map.set(z.id,prepared.get(z)??coat(z));
    prepared.delete(z);
    animate(campus.frame);
  }
  async function setPatches() {
    const jobs=[];
    for (const desc of patches) {
      const object=campus.get(desc.uid), rec=map.get(desc.zone);
      if(!object||!rec||rec.patches.includes(desc.uid))continue;
      rec.patches.push(desc.uid);
      jobs.push((async()=>{
        const [t,shadow]=await Promise.all([campus.maps.full(campus.url(desc.file)),desc.uid==='M1909'?study():null]);
        const valid=()=>campus.get(desc.uid)===object;
        if (!valid()) {t.dispose();t.image?.close?.();return;}
        t.flipY=false;t.anisotropy=8;t.needsUpdate=true;
        campus.rehearsal?.accept(t,valid);
        const [xmin,xmax,zmin,zmax,low,high]=desc.bounds;
        const s={uPatch:U(t),uWall:U(desc.axis==='x'?1:0),uFootprint:U(new T.Vector4(xmin,zmin,1/(xmax-xmin),1/(zmax-zmin))),uHeight:U(new T.Vector2(low,high))};
        const override=[];
        object.traverse(o=>{
          if(!o.isMesh || o.material.userData.surface!=='solid')return;
          const original=o.material,m=original.clone();
          rec.recs.push(installStandard(m,uniforms,em,m.userData.surface,s));
          if(shadow&&m.name==='Range • table')distillery(m,shadow);
          override.push([o,original,m]);
          o.material=m;
        });
        rec.extra.push(()=>{for(const [o,prior,m]of override){o.material=prior;m.dispose();}t.dispose();t.image?.close?.();});
      })());
    }
    await Promise.all(jobs);
  }
  function removed(e) {
    const zone=map.get(e.zone.id);
    for (const fn of zone?.extra??[])fn();
    map.delete(e.zone.id);
  }
  function animate(frame) {
    const t=day??approximateDusk(frame);
    sunset.update(outdoors,t);
    uniforms.uTwilight.value=t;
    uniforms.uTime.value=frame/24;
    uniforms.uOpenAir.value=outdoors;
    uniforms.uLuminance.value=gain;
    scene.environment=environment(room || (outdoors && t<.74 ? early : late));
    scene.environmentIntensity=room?1.05:outdoors ? (.147-.07*t) : .075;
    key.intensity=outdoors?.31*(1-t)+.018:.007;
    rim.intensity=outdoors?.187*(1-.42*t):.014;
    fill.intensity=outdoors?.054:.011;
    const i=Math.floor(frame)-1, frac=frame-i-1;
    for(const zone of map.values())for(const r of zone.recs) {
      if (r.j===undefined) continue;
      const ix=r.j*1440+i;
      const v=T.MathUtils.lerp(em.f[ix],em.f[ix+(i<1439?1:0)],frac);
      r.scalar.value=r.base>.0001?Math.min(9.,v/r.base):1;
      if (r.windowPane) r.bias.value=v*.52;
    }
  }
  const sync=e=>animate(e.frame);
  campus.addEventListener('load',added);campus.addEventListener('unload',removed);campus.addEventListener('frame',sync);
  for(const zone of campus.zones.values())added({zone});
  animate(campus.frame);
  const lightRig=await loadLights(campus);
  libraryLight(lightRig);
  const nearest=localLighting(lightRig,points);
  function update(camera,time,force) {
    uniforms.uTime.value=time;
    uniforms.uWeather.value=time;
    nearest(camera,campus.frame);
  }
  const mist=new Mist(campus,uniforms);
  return {uniforms,water,fountain,sky,points,lightRig,update,mist,optics,dress,forget,
    async upgradeArt(){
      if(!streaming||uniforms.uArtwork.value!==artwork)return;
      const t=await new T.TextureLoader().loadAsync(campus.url(art.file));
      t.flipY=false;t.anisotropy=8;t.needsUpdate=true;
      if(campus.closed||uniforms.uArtwork.value!==artwork){t.dispose();return}
      uniforms.uArtwork.value=t;artwork.dispose();
    },
    async upgradeSky(key){
      const changed=await lights.upgrade(key,uniforms,scene);
      if(changed)animate(campus.frame);
      return changed;
    },
    async prepareRoom(name){
      if(!campus.manifest.reflections[name])return;
      const globe=await read(name);
      probes.set(name,globe);
      environment(globe);
    },
    upgradeField:fields.upgrade,upgradeSun:sunset.promote,
    async setRoom(name) {
      const patching=setPatches();
      if(streaming)patching.catch(e=>console.warn('Direct lighting remains active',e));
      else await patching;
      if (campus.manifest.reflections[name]) {
        if (!probes.has(name)) {
          const globe=await read(name);
          probes.set(name,globe);
        }
        room=probes.get(name);
      } else room=null;
      animate(campus.frame);
    },
    tune({outside=true,dusk=null,light=1}={}) {
      outdoors=outside?1:0;day=dusk;gain=light;
      animate(campus.frame);
    },
    dispose(){
      campus.removeEventListener('load',added);campus.removeEventListener('unload',removed);campus.removeEventListener('frame',sync);
      for(const zone of campus.zones.values())removed({zone});
      for(const zone of campus.zones.values())for(const m of zone.materials){
        delete m.onBeforeCompile;delete m.customProgramCacheKey;m.needsUpdate=true;
      }
      uniforms.uFlue.value.dispose();mist.dispose();optics.dispose();shore.dispose();uniforms.uArtwork.value.dispose();water.dispose();sky.removeFromParent();sky.geometry.dispose();sky.material.dispose();lightGroup.removeFromParent();
      scene.environment=previousSky;scene.environmentIntensity=previousGain;
      portico.dispose();rain.uCourt.value.dispose();rain.uGrain.value.dispose();uniforms.uCitrus.value?.dispose();
      for(const {value:t}of [rain.uVerge,rain.uGrit,rain.uGritN,rain.uContact,rain.uGravel]){t.dispose();t.image?.close?.();}
      sunset.dispose();fields.dispose();lights.dispose();probes.clear();baker?.dispose();
    }
  };
}
