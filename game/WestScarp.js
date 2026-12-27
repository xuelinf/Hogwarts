import {air} from './Glen.js';

// Atmosphere is a property of the scenery packet. Reuse the joinery atlas,
// irradiance, normal map, direct light and the lake's integral of haze.
import {bedrock} from './Feldspar.js';
export function openGround(source,renderer){
  const quarry=bedrock(source,renderer);
  const m=source.clone();
  m.name='Landscape / outdoor fixtures';
  m.customProgramCacheKey=()=>source.customProgramCacheKey()+'.landscape.1';
  m.onBeforeCompile=(s,r)=>{
    source.onBeforeCompile(s,r);
    s.uniforms.uBankScans=quarry.entry;
    s.fragmentShader='uniform highp sampler2DArray uBankScans;\n'+s.fragmentShader;
    s.fragmentShader=air+s.fragmentShader
      .replace('#include <opaque_fragment>',`
        outgoingLight=aerial(outgoingLight,vCampus);
        #include <opaque_fragment>
      `)
      .replace('diffuseColor.rgb=pow(clamp(vStone.rgb*dye',`
        if(layer==42.){
          // The scan includes an older moss mat. Exposed stone remains
          // silver-grey, olive on the wet sky-facing shelves.
          // Tie the broken ends of each scanned outcrop to common bedding.
          // The two non-parallel joint sets are evaluated in survey metres.
          vec2 bank=vec2(vCampus.x+240.,27.-vCampus.z);
          float strike=dot(bank,vec2(.8,.6)),dip=dot(bank,vec2(.6,-.8));
          vec2 bed=vec2(strike+.184*dip,vCampus.y-.143*strike-.354*dip);
          vec2 scale=vec2(.0582,.0941);
          vec2 q=bed*scale;
          vec3 run=texture(uTracery,vec3(q*.521+vec2(.638,.0),42.)).rgb;
          vec3 fleck=texture(uTracery,vec3(q*vec2(.78,.95)+vec2(.064,-.163)*(run.r-.41),53.)).rgb;
          vec3 mineral=texture(uTracery,vec3(q*vec2(2.652,2.106)+.038*(fleck.gb-.51),42.)).rgb;
          float chip=dot(fleck-.472,vec3(.269,.436,.295));
          float seam=bed.y*.662+1.041*(run.b-.42)+.913*chip+.232*(mineral.r-.41);
          float spread=clamp(fwidth(seam),.022,.54);
          float letter=fract(seam+.5)-.5;
          float cleft=1.-smoothstep(.013,.042+spread,abs(letter));
          float rim=1.-smoothstep(.011,.038+spread,abs(letter-.094));
          float shear=.119*strike-.077*dip+.027*vCampus.y+.347*(run.g-.386)+.06*chip;
          float joint=1.-smoothstep(.006,.019+min(.36,fwidth(shear)),abs(fract(shear+.5)-.5));
          float definition=1.-smoothstep(.09,.393,spread);
          float bite=definition*smoothstep(.23,.629,mineral.g)*(.273*rim-.692*cleft);
          float wetLeaf=smoothstep(.011,.116,mineral.g-mineral.r+.092*(run.r-.5));
          bool archive=vWeave.x>128.&&vWeave.x<140.;
          float bedResidual=0.;
          if(archive){
             float slice=floor(.5*(vWeave.x-128.));
             vec2 cornerUV=vWeave-vec2(128.+slice*2.,0.);
             float sampleValue=texture(uBankScans,vec3(cornerUV,slice),-.214).r;
             bedResidual=clamp((sampleValue-.501961)*5.93,-1.92,1.74);
             dye=mineral;
             engrave=texture(uEngraving,vec3(q*vec2(2.652,2.106),9.));
          }
          float greyBed=dot(dye,vec3(.292,.593,.115));
          float ledge=clamp((normalize(vNormal)*mat3(viewMatrix)).y*1.17-.133,0.,1.);
          dye=mix(vec3(.087+.933*greyBed)*vec3(1.118,1.039,.928),dye,.057+.27*ledge);
          float aaShade=smoothstep(1.5,14.,length(vViewPosition));
          float slopeValue=clamp(.11+1.23*chip+.58*(mineral.r-.42)+.584*(run.g-.431)+bite-.328*joint*definition,-.57,.586);
          vec3 highRock=dye*vec3(1.034,1.017,1.013)*(1.+slopeValue*.683);
          vec3 coverRock=highRock*vec3(.842,1.028,.693);
          dye=mix(dye,mix(highRock,coverRock,wetLeaf*ledge),aaShade);
          if(archive){
            dye=mix(dye,vec3(.452,.441,.409),.469);
            dye*=clamp(1.+bedResidual*.184,.514,1.482);
            engrave.xy+=clamp(vec2(dFdx(bedResidual),dFdy(bedResidual))*.034,vec2(-.067),vec2(.067));
          }
          engrave.xy+=vec2(.16*chip,.31*bite+.049*chip-.056*joint);
        }
        diffuseColor.rgb=pow(clamp(vStone.rgb*dye`);
  };
  m.warmBank=quarry.warm;
  m.bankSize=()=>quarry.entry.value.image.width;
  source.addEventListener('dispose',()=>m.dispose());
  return m;
}

// Use the same ENU strike as the measured beds below the owl tower.
// The transition extends under the inserted scans and over the shoulder.
// The road shader still runs last and resolves the actual wheel tracks.
export const westScarp=`
  vec2 foldOrigin=ph.xy+vec2(240.,27.);
  float scarpU=dot(foldOrigin,vec2(.8,.6));
  float scarpV=dot(foldOrigin,vec2(.6,-.8));
  float scarpH=ph.z-.143*scarpU;
  float bankCover=smoothstep(-114.,-87.,ph.y)*(1.-smoothstep(19.,37.,ph.y))
                 *smoothstep(-402.,-318.,ph.x)
                 *(1.-smoothstep(-186.,-156.,ph.x))*smoothstep(-4.,.0,ph.z);
  // Two unequal orientations retain the coarse slate and disrupt the old
  // six-metre repeats. Mip gradients are valid along the envelope boundary.
  vec2 lamina=vec2(scarpU+.132*scarpV,scarpH-.381*scarpV);
  vec2 chipUV=lamina*vec2(.0381,.0482);
  vec2 chipDX=dFdx(chipUV),chipDY=dFdy(chipUV);
  vec2 rootScale=vec2(8./4096.,6./3840.);
  vec2 rootX=dFdx(ph.xy)*rootScale,rootY=dFdy(ph.xy)*rootScale;
  if(bankCover>.001){
      vec4 weatherBed=textureGrad(uGrain,chipUV*.53,chipDX*.53,chipDY*.53);
      vec4 gritBed=textureGrad(uGrain,chipUV*1.58,chipDX*1.58,chipDY*1.58);
      float shear=weatherBed.r-.5,flaws=gritBed.g-.5;
      vec2 cutUV=chipUV+vec2(.167*shear,-.238*shear+.064*flaws);
      vec3 ledge=textureGrad(uStriae,cutUV,chipDX,chipDY).rgb;
      vec2 chisel=textureGrad(uStriaeN,cutUV,chipDX,chipDY).rg-.5;
      float fracture=smoothstep(.149,.497,ledge.g+.061*flaws);
      float hummock=clamp(.179+1.21*sourceN.z+.766*shear+.53*flaws-.42*fracture,.0,1.);
      float cliffPeat=smoothstep(.426,.969,.44*duff+.76*hummock+.428*shear+.297*flaws);
      float rain=smoothstep(.513,.837,gritBed.r+.15*shear+.28*flaws);
      vec3 mineral=mix(vec3(.038,.036,.037),vec3(.161,.149,.135),fracture);
      mineral*=clamp(.934+.82*shear+.427*flaws+.38*(flakes.g-.5),.64,1.39);
      vec3 turf=vec3(.077,.068,.032)*(.643+1.17*weatherBed.r+.93*flaws);
      turf=mix(turf,turf*vec3(.74,1.,.917),rain);
      vec3 lowerBed=mix(mineral,turf,cliffPeat);
      float foamLine=1.-smoothstep(.4,3.16,ph.z+2.44*shear+.48*flaws);
      lowerBed*=1.-.426*foamLine;
      float scarpBlend=bankCover*(1.-smoothstep(47.,69.,ph.z+7.4*shear)*.843);
      diffuseColor.rgb=mix(diffuseColor.rgb,lowerBed,scarpBlend*(.861-.334*duff));
      // Contact is read on the original soil, including its accessible
      // grass shoulders. Keep the pre-existing path rectangles isolated.
      vec2 shelf=ph.xy+vec2(360.,44.);
      if(all(greaterThan(shelf,vec2(.96)))&&all(lessThan(shelf,vec2(207.04,63.04)))){
          vec2 uv=vec2(38./64.,54./60.)+shelf*rootScale;
          float feet=textureGrad(uContact,uv,rootX,rootY).r;
          diffuseColor.rgb*=1.-bankCover*feet;
      }
      roughnessFactor=mix(roughnessFactor,.743+.104*cliffPeat-.212*rain-.164*foamLine,scarpBlend);
      vec3 lip=chisel.x*vec3(.879,.494,.0)+chisel.y*vec3(-.343,.219,1.);
      rn=mix(rn,lip*3.11+vec3(weatherBed.ba-.5,flaws)*.26,scarpBlend*.77);
  }
`;
