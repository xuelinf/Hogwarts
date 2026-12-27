import {canvas} from './Selvedge.js';
import {chimney,standard} from './GlasshouseOil.js';
// Reconstruct local spill from the existing oil lamps, in world metres.
// The numeric receivers are in the same Y-up frame as the original GLB.
export function finishAt(zone,m){
  if((zone==='C09'||zone==='dC09')&&m.name==='Glen • flagstone')return '.winder';
  if((zone==='L18'||zone==='dL18')&&m.name.startsWith('Pitch · ')&&/ · (warp|weft)$/.test(m.name))return '.woven';
  if((zone==='C10'||zone==='dC10')&&m.name.startsWith('Glen • stone_old'))return '.archives';
  if((zone==='L16'||zone==='dL16')&&m.name.startsWith('Loch · Oil globe'))return '.oilShade';
  if((zone==='L16'||zone==='dL16')&&/^Glen • (iron|copper|brass)$/.test(m.name))return '.castOil';
  if((zone==='L16'||zone==='dL16')&&/^Glen • (stone|stone_old|trim|iron|copper|brass)($| \|)/.test(m.name))return '.birdWalk';
  if((zone==='L04'||zone==='dL04')&&m.map&&/^Glen • (wood|oak)$/.test(m.name))return '.slipway';
  return '';
}

// Window reveals are fully sampled by the original bake. On the outer wall
// itself a lone upper-jamb vertex used to throw a vertical streak up a
// 2.2-metre triangle to the belt course. Sample the same finite sources
// across the plane of the wall instead, on both sides of every stone seam.
const archive=`
  {
    vec2 axis=vec2(.99907564,-.04298675);
    vec2 d=vec2(vCampus.x-25.863,-vCampus.z-67.123);
    vec2 bay=vec2(dot(d,axis),dot(d,vec2(-axis.y,axis.x)));
    vec3 shellNormal=nonPerturbedNormal*mat3(viewMatrix);
    vec2 sideNormal=vec2(shellNormal.x,-shellNormal.z);
    bool east=abs(abs(bay.x)-4.765)<.012&&abs(bay.y)<8.225&&abs(dot(sideNormal,axis))>.998;
    bool end=abs(bay.y-8.2105)<.012&&abs(bay.x)<4.78&&abs(dot(sideNormal,vec2(-axis.y,axis.x)))>.998;
    if((east||end)&&vCampus.y<81.&&vCampus.y>=53.99){
       // Lamp room 028, 029, 033, 034, 042, 083, 092, 096 and 178.
       const vec4 ore[9]=vec4[9](
         vec4(30.84459,57.97456,-61.42993,183.259),
         vec4(31.31518,71.19106,-72.36715,96.459),
         vec4(20.39821,71.17676,-61.19456,101.197),
         vec4(20.88497,77.82248,-73.50076,177.880),
         vec4(20.57469,57.96027,-65.29602,100.608),
         vec4(20.70850,77.82248,-69.39931,214.924),
         vec4(30.84459,64.58280,-61.42993,98.698),
         vec4(30.88959,77.84047,-61.42799,223.180),
         vec4(26.23558,64.58280,-75.78220,97.197)
       );
       vec3 wash=vec3(.0);
       float change=.0;
       for(int lampIndex=0;lampIndex<9;lampIndex++){
          vec3 delta=ore[lampIndex].xyz-vCampus;
          float r2=dot(delta,delta);
          float h=dot(delta,shellNormal);
          if(r2>15.21||h<.2||h>.71)continue;
          vec3 oil=lampIndex==3?vec3(1.,.593,.294):
            (lampIndex==0||lampIndex==5||lampIndex==7)?vec3(1.,.387,.135):vec3(1.,.315,.104);
          float cone=1.-smoothstep(4.1,15.21,r2);
          float apertureRadius=lampIndex==3||lampIndex==5?.975:lampIndex==7?1.007:lampIndex==2||lampIndex==4?.905:.933;
          float inv=inversesqrt(r2+.68*apertureRadius*apertureRadius);
          float lux=.0438*ore[lampIndex].w*h*inv*inv*inv*cone;
          wash+=oil*lux;
          change=max(change,cone);
       }
       vec3 ambient=vec3(.045,.04,.044)*(.69+.411*incident.a);
       incident.rgb=mix(incident.rgb,ambient+wash,change);
    }
  }
`;

// Each of the four iron lanterns has a 326 mm wide raised burner shield.
// Its underside is 0.24 m below the centre of the oil flame. Keep the
// shadow directly under the socket, softening it over the luminous glass.
const lanterns=`
  {
    const vec3 centres[4]=vec3[4](vec3(-303.34201,69.00735,-13.89809),
       vec3(-297.19171,72.23959,-9.08081),vec3(-301.63016,75.64194,-2.25300),
       vec3(-307.36191,77.17300,-4.01525));
    vec3 roughNormal=normalize(normal*mat3(viewMatrix));
    vec3 planeN=nonPerturbedNormal*mat3(viewMatrix);
    vec3 bulb=vec3(1.,.32,.093);
    for(int i=0;i<4;i++){
       vec3 toLight=centres[i]-vCampus;
       float d2=dot(toLight,toLight);
       if(d2>3.8025||toLight.y<-.47)continue;
       float reach=1.-smoothstep(1.297,3.8025,d2);
       float radial=length(toLight.xz);
       float facing=clamp(dot(mix(planeN,roughNormal,.61),toLight)*inversesqrt(.032+d2),0.,1.);
       float rim=toLight.y*.647;
       float shade=smoothstep(rim-.208,rim+.259,radial);
       float clear=smoothstep(.046,.279,radial);
       float stem=1.-smoothstep(.344,.641,toLight.y);
       float floorBounce=clamp(.153+.46*planeN.y,0.,1.);
       float flux=1.89*reach*smoothstep(-.272,-.109,toLight.y)/(.087+d2);
       float diffuse=facing*(shade*.86+.04)+(.112+.13*floorBounce)*(.48+.52*clear);
       incident.rgb+=bulb*flux*diffuse*clamp(.27+incident.a,.34,1.);
       // Grazing reflections on the turned metal collar.
       vec3 halfDir=normalize(normalize(toLight)+normalize(cameraPosition-vCampus));
       float gloss=pow(max(.0,dot(roughNormal,halfDir)),17.);
       reflectedLight.directSpecular+=bulb*(.021*gloss+.007*stem)*min(2.,flux)*clamp(facing+.28,.0,1.)*shade;
    }
  }
`;
export function finishSurface(s,key){
  if(key==='.woven'){canvas(s);return}
  if(key==='.oilShade'){chimney(s);return}
  if(key==='.castOil'||key==='.birdWalk')standard(s,key==='.castOil');
  if(key==='.winder'){winder(s);return;}
  if(key==='.slipway'){slipway(s);return;}
  s.fragmentShader=s.fragmentShader.replace('vec4 incident=vGi;', 'vec4 incident=vGi;\n'+(key==='.archives'?archive:lanterns));
}
// The boathouse's V coordinates follow each member, including the raking
// braces. The quarter-sawn oak sample is shared with the covered bridge.
function slipway(s){
  s.fragmentShader='uniform sampler2D uGrain; uniform highp sampler2DArray uTracery; uniform float uSpecimen;\n'+s.fragmentShader
  .replace('roughnessFactor=clamp(roughnessFactor,minGloss,.987);',`
    roughnessFactor=clamp(roughnessFactor,minGloss,.987);
    #ifdef USE_MAP
    vec2 face=vMapUv;
    vec2 canvas=vec2(vCampus.x+.421*vCampus.z,vCampus.y-.552*vCampus.z);
    vec4 damp=texture2D(uGrain,canvas*.461+vec2(.119,.953));
    vec4 pore=texture2D(uGrain,face*vec2(2.133,.641)+vec2(.926,.147));
    float ageing=clamp(.763*damp.r+.278*damp.g+.144*(pore.r-.5),0.,1.);
    // Knots pull adjacent fibres towards their shoulders. They are placed
    // in the original saw cut with an independent offset for each face.
    vec2 cuts=face*vec2(3.417,2.376);
    vec2 tile=floor(cuts);
    vec3 chip=fract(tile.xyy*vec3(.1071,.1037,.1379));
    chip+=dot(chip,chip.zxy+31.7);
    chip=fract((chip.xxy+chip.yzz)*chip.yzx);
    vec2 pin=(fract(cuts)-.5-.512*(chip.xy-.5))*vec2(1.,1.706);
    float grainIn=1.-smoothstep(.037,.251,length(fwidth(cuts)));
    float knot=smoothstep(.653,.91,chip.z)*grainIn;
    float nearPin=length(pin)+.017*(pore.g-.5);
    float eye=knot*(1.-smoothstep(.04,.107,nearPin));
    vec2 fibre=face+vec2(.011,.042)*(damp.rg-.5)+vec2(.003,.018)*(pore.ba-.5);
    fibre.x+=pin.x*.364*knot*(1.-smoothstep(.063,.218,nearPin));
    vec2 grainUV=fibre*vec2(1.241,1.079)+.421;
    vec2 du=dFdx(grainUV),dv=dFdy(grainUV);
    vec3 cut=texture(uTracery,vec3(fibre.yx*vec2(.844,1.691),0.)).rgb;
    vec3 flecks=texture(uTracery,vec3(fibre.yx*vec2(1.133,2.487),2.)).rgb;
    float woods=.72*cut.g+.28*flecks.g-.5;
    float rings=.0;
    float localOak=1.-smoothstep(12.,33.,length(vViewPosition));
    if(uSpecimen>.5&&localOak>.0){
       vec3 natural=textureGrad(uTracery,vec3(grainUV,45.),du,dv).rgb;
       rings=localOak*clamp(dot(natural-vec3(.431,.288,.171),vec3(.93,1.613,.516)),-.64,.62);
    }
    float reliefOak=.61*woods+.48*rings+.136*(pore.g-.48)-.388*eye;
    float saw=clamp(.991+1.192*woods+1.043*rings+.393*(ageing-.53)+.202*(pore.r-.47)-.563*eye,.313,1.774);
    vec3 streak=vec3(.957,1.116,1.204)*saw;
    diffuseColor.rgb*=mix(vec3(.922,1.03,1.097),streak,localOak);
    float greyOak=dot(diffuseColor.rgb,vec3(.233,.622,.145));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(greyOak),.091+.106*ageing);
    roughnessFactor=clamp(.343+.649*roughnessFactor+.082*ageing-.176*reliefOak,.539,.91);
    #endif
  `)
  .replace('vec4 incident=vGi;',`
    vec4 incident=vGi;
    incident.rgb+=vec3(.027,.021,.016)*incident.w*(1.-smoothstep(.037,.18,incident.r));
  `)
  .replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    #ifdef USE_MAP
    vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
    vec3 sideOak=cross(dy,normal),endOak=cross(normal,dx);
    float det=dot(dx,sideOak);
    vec2 gradOak=vec2(dFdx(reliefOak),dFdy(reliefOak));
    vec3 oakSlope=sign(det)*(sideOak*gradOak.x+endOak*gradOak.y)/max(1.e-9,abs(det));
    normal=normalize(normal-.0028*localOak*oakSlope);
    #endif
  `);
}

// Solid stone winders. Keep glass, barrel and exterior paving separate.
function winder(s){
  // The tower's stair is offset from the cylindrical wall. The 140 hewn
  // treads end at three radii. Adjacent gallery floors use another ring.
  s.vertexShader='centroid varying float vWinder;\n'+s.vertexShader.replace('vTrait=_surface;',`
    vTrait=_surface;
    float riserRadius=length(vCampus.xz-vec2(75.922337,-41.599575));
    vec3 edge=abs(vec3(riserRadius)-vec3(.215,1.246,1.421));
    vWinder=step(min(edge.x,min(edge.y,edge.z)),.004)*step(53.82,vCampus.y)*step(vCampus.y,79.39);
  `);
  s.fragmentShader='centroid varying float vWinder; uniform highp sampler2DArray uTracery; uniform float uSpecimen;\n'+s.fragmentShader
  .replace('#include <map_fragment>',`
    #include <map_fragment>
    float tooling=0.;
    float reliefTread=0.;
    if(vWinder>.999&&uSpecimen>0.&&textureSize(uTracery,0).z>44){
      vec2 face=vMapUv*2.44+vec2(.432,.185);
      vec3 cut=texture(uTracery,vec3(face*1.083,44.)).rgb;
      float val=dot(cut,vec3(.297,.57,.133))/.552;
      vec3 ratio=clamp(cut/vec3(.621,.541,.425),vec3(.37),vec3(1.55));
      diffuseColor.rgb=vec3(.147,.139,.132)*mix(vec3(val),ratio,.418);
      reliefTread=1.-val;
      tooling=1.;
    }
  `)
  .replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    vec3 tx=dFdx(-vViewPosition),ty=dFdy(-vViewPosition);
    vec3 nx=cross(ty,nonPerturbedNormal),ny=cross(nonPerturbedNormal,tx);
    float area0=dot(tx,nx);
    vec3 slope0=(dFdx(reliefTread)*nx+dFdy(reliefTread)*ny)*sign(area0);
    vec3 worn=normalize(nonPerturbedNormal+slope0*.00125/(abs(area0)+.0000013));
    normal=normalize(mix(normal,worn,tooling));
    roughnessFactor=mix(roughnessFactor,clamp(.718+.34*reliefTread,.49,.894),tooling);
  `);
}
