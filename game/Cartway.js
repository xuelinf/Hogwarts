import * as T from 'three';
import {asset,gpuPack,streaming} from './Resources.js';

// Four layers, one sampler. Photometric albedo + cavity and roughness alternate
// with tangent normals and the measured height of stone and peat.
async function readLayers(small,packed){
  const read=async path=>{
    const res=await fetch(asset(path));
    if(!res.ok)throw Error('缺少土层材质 '+path);
    return res;
  };
  if(!small&&gpuPack&&packed){
    const bytes=await (await read('craft/bptc/packsaddle.bin')).arrayBuffer();
    const [id,n,layers,levels]=new Uint32Array(bytes,0,4);
    if(id!==0x53544f4e||layers!==4||n!==2048||levels!==12)throw Error('碎石材质格式不符');
    let p=16;
    const mips=[];
    for(let j=0;j<levels;j++){
      const size=Math.max(1,n>>j),length=64*Math.ceil(size/4)**2;
      mips.push({width:size,height:size,depth:layers,data:new Uint8Array(bytes,p,length)});
      p+=length;
    }
    if(p!==bytes.byteLength)throw Error('表面材质长度有误');
    return new T.CompressedArrayTexture(mips,n,n,layers,T.RGBA_BPTC_Format,T.UnsignedByteType);
  }
  const size=small?384:1536,layer=size*size*4;
  const a=new Uint8Array(layer*4);
  const canvas=new OffscreenCanvas(size,size);
  const paint=canvas.getContext('2d',{willReadFrequently:true});paint.globalCompositeOperation='copy';
  await Promise.all([0,1,2,3].map(async j=>{
     const file='stream/road/'+(small?'s':'l')+j+'.webp';
     const bitmap=await createImageBitmap(await (await read(file)).blob(),{colorSpaceConversion:'none'});
     if(bitmap.width!==size||bitmap.height!==size)throw Error('土层尺寸不符');
     paint.drawImage(bitmap,0,0);bitmap.close();
     a.set(paint.getImageData(0,0,size,size).data,layer*j);
  }));
  const texture=new T.DataArrayTexture(a,size,size,4);
  texture.generateMipmaps=true;
  return texture;
}
export async function cartway(campus){
  const packed=!!campus.maps.fast;
  const get=async small=>{
    const t=await readLayers(small,packed).catch(e=>{
        if(small||!packed)throw e;
        return readLayers(false,false);
    });
    t.name=small?'Soils • horizon':'Soils • near';
    t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;
    t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=6;
    t.needsUpdate=true;return t;
  };
  const uniform={value:await get(streaming)};
  if(streaming){
    let upgrading;
    campus.highGround=()=>upgrading??=get(false).then(t=>{
       const p=uniform.value;uniform.value=t;p.dispose();
    }).catch(e=>{upgrading=null;throw e});
  }
  return uniform;
}

export const bedUniform='uniform highp sampler2DArray uGravel;\n';
export const wheelTracks=`
  // The west approach bends into the circle. The north lane forks further
  // into the forest. Draw the wheel marks along the surveyed clay crown.
  vec2 follow=bend*vec2(.485,.485);
  vec2 peatUV=vec2(-.632*district.y+.775*district.x,.775*district.y+.632*district.x)*.416+vec2(.143,-.013);
  vec2 soilQ=dFdx(follow),soilT=dFdy(follow),peatQ=dFdx(peatUV),peatT=dFdy(peatUV);
  // Both sides of the western burn: scattered pine litter above, wet
  // schist in the steep cuts, green silt collecting between the ledges.
  // Use physical metres through the bank, including the steep north face.
  vec2 glen=(district-vec2(-230.,63.))*vec2(.013,.031);
  float westBank=(1.-smoothstep(.56,1.04,dot(glen,glen)))*(1.-halo);
  vec2 rockUV=vec2(.78*district.x-.6*district.y,.6*district.x+.78*district.y-.71*vCampus.y);
  vec2 rockX=dFdx(rockUV),rockY=dFdy(rockUV);
  // North of the gate the peat gives way to shallow slate. The damp
  // breaks around hummocks instead of reflecting the sunset up the hill.
  vec2 moor=(district-vec2(74.1,92.8))*vec2(.036,.047);
  float beechwood=(1.-smoothstep(.31,1.05,dot(moor,moor)))*(1.-halo);
  // Just past the bend the forest path enters a sheltered hollow. Oak
  // litter accumulates on gentle slopes, away from the wheel marks.
  vec2 covert=(district-vec2(-276.,110.))*vec2(.024,.0192);
  float duffBed=(1.-smoothstep(.376,1.13,dot(covert,covert)))*(1.-halo);
  float bank=max(max(westBank,beechwood),duffBed);
  if(bank>.001) {
      vec3 grade=nonPerturbedNormal*mat3(viewMatrix);
      float scarp=1.-smoothstep(.56,.938,grade.y);
      vec4 tangle=textureGrad(uGrain,rockUV*.062,rockX*.062,rockY*.062);
      vec4 trackbed=textureGrad(uGrain,rockUV*.307,rockX*.307,rockY*.307);
      vec4 turf=textureGrad(uGravel,vec3(peatUV,2.),peatQ,peatT);
      vec3 fibrous=textureGrad(uGravel,vec3(peatUV,3.),peatQ,peatT).rgb;
      if(duffBed>.001){
          // A second scan orientation breaks up recognisable leaves.
          // Rotate the measured normal along with the colour.
          mat2 turn=mat2(-.6,.8,-.8,-.6);
          vec2 t=turn*peatUV*.804+vec2(.41,.716);
          vec2 px=turn*peatQ*.804,py=turn*peatT*.804;
          vec4 other=textureGrad(uGravel,vec3(t,2.),px,py);
          vec3 slope=textureGrad(uGravel,vec3(t,3.),px,py).rgb;
          float ridge=smoothstep(.392,.572,.574*tangle.b+.41*trackbed.r+.176*(slope.b-fibrous.b));
          slope.xy=transpose(turn)*(slope.xy-.5)+.5;
          turf=mix(turf,other,ridge);
          fibrous=mix(fibrous,slope,ridge);
      }
      vec3 chipFace=textureGrad(uGravel,vec3(rockUV*.151,0.),rockX*.151,rockY*.151).rgb;
      vec3 chipSlope=textureGrad(uGravel,vec3(rockUV*.151,1.),rockX*.151,rockY*.151).rgb;
      float scar=tangle.r-.48, fissure=trackbed.g-.46;
      float bed=chipSlope.b-.49, forest=fibrous.b-.5;
      float carpet=smoothstep(.408,.679,tangle.g+.25*scar+.49*fissure+.77*forest+.16*bed);
      float loam=clamp(.89+1.2*scar+.69*fissure+.51*forest,.41,1.57);
      vec3 earth=pow(turf.rgb,vec3(2.2))*vec3(1.63,1.97,2.21);
      vec3 sod=mix(earth,vec3(.104,.105,.033)*(.94+1.8*forest+1.48*fissure),carpet*.71);
      vec3 deepRock=pow(chipFace,vec3(2.2))*vec3(.539,.506,.467);
      deepRock=mix(deepRock,vec3(.068,.069,.028)*(.87+bed),.66*carpet);
      // Exposed flakes are much larger than gravel on the cartway.
      // Let the same joints break the edge of wet turf above the burn.
      if(scarp>.01) {
          vec2 seamUV=rockUV*vec2(.063,.093);
          vec2 ex=rockX*vec2(.063,.093),ey=rockY*vec2(.063,.093);
          vec3 schist=textureGrad(uGrit,seamUV,ex,ey).rgb;
          vec2 nick=textureGrad(uGritN,seamUV,ex,ey).rg-.5;
          float lode=clamp(.633+2.31*(schist.r-.134)+.78*bed,.237,1.62);
          deepRock=mix(deepRock,schist*vec3(.51,.49,.482),.253)*lode;
          chipSlope.rg+=nick*.982;
      }
      vec3 bedColour=mix(sod,deepRock,scarp);
      float stain=smoothstep(.3,.61,tangle.b+.28*fissure-.33*bed);
      float wet=clamp(.394+.37*scarp+.28*scar+.27*fissure+.127*stain,.24,.98);
      float thickness=mix(.632,.786,scarp);
      vec3 oldSoil=diffuseColor.rgb;
      vec3 drift=mix(oldSoil,bedColour,thickness)*loam*(1.-.153*wet);
      float humock=smoothstep(.39,.704,.274*tangle.b+.326*tangle.g+.351*trackbed.g+.265*forest+.113*scar);
      float brow=1.-smoothstep(.866,.993,grade.y);
      vec3 litter=sod*mix(vec3(1.03,.916,.827),vec3(.591,.683,.419),humock);
      float seam=min(1.,.127+.39*brow+.65*scarp+.37*bed+.147*fissure);
      vec3 fell=mix(litter,deepRock*1.18,clamp(seam,0.,1.));
      vec3 windfall=mix(oldSoil,fell,.68)*loam*mix(.864,1.131,humock);
      diffuseColor.rgb=mix(mix(oldSoil,drift,westBank),windfall,beechwood);
      if(duffBed>.001){
          vec3 mould=mix(earth*vec3(.729,.945,1.07),litter,.361+.412*humock);
          vec3 deep=mix(mould,deepRock*.87,scarp)*clamp(.886+.84*scar+.49*fissure+.37*forest,.4,1.47);
          diffuseColor.rgb=mix(diffuseColor.rgb,deep,duffBed*.89);
          roughnessFactor=mix(roughnessFactor,clamp(turf.a-.236*wet,.379,.883),duffBed*.687);
      }
      vec2 grooves=mix(fibrous.rg,chipSlope.rg,scarp)-.5;
      vec3 rake=mat3(viewMatrix)*vec3(.78*grooves.x+.60*grooves.y,-.71*scarp*grooves.y,.6*grooves.x-.78*grooves.y);
      normal=normalize(normal+bank*1.815*(rake-normal*dot(normal,rake)));
      roughnessFactor=mix(roughnessFactor,clamp(turf.a-.39*wet+.084*fissure,.382,.89),westBank*.79);
      float fibres=clamp(.736+.145*brow+.166*forest+.279*humock-.313*wet+.218*fissure,.461,.967);
      roughnessFactor=mix(roughnessFactor,max(roughnessFactor,fibres),beechwood);
  }
  if(halo>.0001){
      vec4 pattern=textureGrad(uGrain,sand,rq*.276,rt*.276);
      vec4 grit=textureGrad(uGrain,chip,bq*1.21,bt*1.21);
      vec4 crust=textureGrad(uGravel,vec3(follow,0.),soilQ,soilT);
      vec3 skarn=textureGrad(uGravel,vec3(follow,1.),soilQ,soilT).rgb;
      vec4 brash=textureGrad(uGravel,vec3(peatUV,2.),peatQ,peatT);
      vec3 mulchN=textureGrad(uGravel,vec3(peatUV,3.),peatQ,peatT).rgb;
      vec3 gravel=textureGrad(uGrit,shingle,bq*.348,bt*.348).rgb;
      vec2 stones=textureGrad(uGritN,shingle,bq*.348,bt*.348).rg-.5;
      float fault=pattern.r-.47;
      float crack=grit.r-.5;
      float shelf=skarn.b-.462;
      float humus=mulchN.b-.53;
      float rub=oldWay.r+fault*.207+.162*crack+.207*shelf;
      float edge=smoothstep(.387,.727,rub);
      float line=1.-smoothstep(.049,.249,abs(rub-.74));
      float west=smoothstep(145.,156.,-district.x)*(1.-smoothstep(207.,232.,-district.x));
      west*=1.-smoothstep(2.33,3.23,abs(district.y-64.));
      float north=smoothstep(76.67,80.31,district.y)*(1.-smoothstep(109.,122.,district.y))*(1.-smoothstep(2.68,4.54,abs(district.x-80.)));
      float wornAxis=clamp(west+north,0.,1.);
      float entry=district.x-80.-.162*sin(.294*district.y+1.9)-.078*sin(.75*district.y)-max(0.,district.y-104.)*.311;
      float ridge=district.y-64.-.135*sin(.31*district.x+.22)-.074*sin(.79*district.x+1.34);
      float side=mix(ridge,entry,north)+.166*fault+.059*crack+.083*humus;
      float offset=mix(district.x,district.y,north);
      // Both wheels share one axle, but only the downhill furrow fills.
      float wobble=.051*sin(1.171*offset+.512)+.023*sin(offset*3.773);
      float spoke=abs(side+wobble)-mix(.743+.034*sin(offset*.71),.807,north);
      float groove=abs(spoke)+.097*shelf+.043*crack;
      float rut=mix(line,1.-smoothstep(.063,.378,groove),wornAxis);
      float cart=mix(.46*line,1.-smoothstep(.038,.149,groove),wornAxis);
      float shoulder=mix(1.-edge,smoothstep(1.13,1.83,abs(side)+.25*fault+.51*humus-.2*shelf),wornAxis);
      float spine=wornAxis*(1.-smoothstep(.079,.584,abs(side)+.173*fault+.17*crack));
      float shale=smoothstep(.38,.67,grit.r*.4+pattern.b*.26+skarn.b*.34-.062*cart);
      float blanket=clamp(shoulder+.192*spine+.205*(pattern.g-.36),0.,1.);
      float gouge=clamp(.21+fault*.72+.16*crack+.36*shale-.13*humus+.32*blanket-.23*spine,.019,.77);
      float soak=smoothstep(.21,.414,.183*pattern.b+.146*pattern.g+.17*grit.g-.474*shelf+.158*rut+.089*cart);
      vec2 courseUv=vec2(offset*.169+crack*.092+3.24,side*.553+1.69+humus*.21);
      vec2 uvq=mix(rq,rq.yx,north)*vec2(.169,.553),uvt=mix(rt,rt.yx,north)*vec2(.169,.553);
      vec2 pool=textureGrad(uGrain,courseUv,uvq,uvt).gb;
      float camber=dot(nonPerturbedNormal,mat3(viewMatrix)*vec3(0.,1.,0.));
      float still=smoothstep(.973,.998,camber);
      float trapped=smoothstep(.37,.619,.71*pool.r+.32*pool.g+.194*crack-.256*shelf-.071*humus);
      float shallow=trapped*(.571+.429*still);
      soak*=mix(1.,.196+.804*shallow,wornAxis);
      float seam=smoothstep(.18,.92,blanket-.34*shelf+.24*humus+.093*fault);
      vec3 clip=pow(max(vec3(.001),crust.rgb),vec3(2.2))*vec3(.932,.947,.925);
      vec3 duff=pow(max(vec3(.001),brash.rgb),vec3(2.2))*vec3(1.276,1.48,1.83);
      vec3 rubble=gravel*vec3(.462,.503,.543);
      vec3 muddy=mix(clip,rubble,gouge*.73);
      // Wet grit shines at grazing angles. Keep the cold sky colour in the
      // specular lobe, so the earth itself remains umber rather than violet.
      muddy=mix(muddy,duff,clamp(.79*seam+.173*spine+.114*cart,.0,.93));
      muddy*=clamp(1.073+.385*fault+.285*crack+.829*humus*.4-.117*spine-.191*rut-.279*soak-.132*cart,.33,1.59);
      muddy*=mix(vec3(1.),vec3(1.19,1.071,.886),rut);
      diffuseColor.rgb=mix(diffuseColor.rgb,muddy,halo);
      vec2 gravelN=mix(skarn.rg-.5,stones,gouge*.76);
      vec2 furrows=vec2(.775*gravelN.x+.632*gravelN.y,.775*gravelN.y-.632*gravelN.x);
      vec2 clods=mulchN.rg-.5;
      clods=vec2(.775*clods.x+.632*clods.y,.775*clods.y-.632*clods.x);
      vec2 slopes=mix(furrows,clods,seam*.891)*(2.64-.99*soak);
      vec2 windrow=mix(vec2(0.,1.),vec2(1.,0.),north);
      slopes-=windrow*.14*sign(side)*sign(spoke)*sin(3.14159*rut)*wornAxis;
      normal=normalize(mix(normal,normalize(nonPerturbedNormal+mat3(viewMatrix)*vec3(slopes.x,.0,-slopes.y)),halo));
      float wetness=mix(crust.a,brash.a,seam)-.155*rut-.303*soak-.113*cart+.085*crack;
      wetness+=wornAxis*(.136*(1.-shallow)+.142*(1.-still)+.068*humus);
      float minimum=mix(.18,.392-.185*shallow,wornAxis);
      roughnessFactor=mix(roughnessFactor,clamp(wetness,minimum,.936),halo);
  }
`;
export function chipStone(s){
  s.fragmentShader=bedUniform+s.fragmentShader.replace('#include <emissivemap_fragment>',`
      vec3 axle=vCampus*vec3(.563,.417,.539);
      vec2 fracture=vec2(axle.x+.65*axle.y,-axle.z+.37*axle.y);
      vec4 schist=texture(uGravel,vec3(fracture,0.));
      vec3 hammer=texture(uGravel,vec3(fracture,1.)).rgb;
      float ochre=smoothstep(.343,.72,schist.r+.39*(hammer.b-.42));
      vec3 peaty=pow(schist.rgb,vec3(2.2))*vec3(.912,1.015,1.215);
      float dull=clamp(.424+.763*(hammer.b-.412),.12,.78);
      diffuseColor.rgb=mix(diffuseColor.rgb,peaty,dull)*(.656+.79*(schist.g-.291)+.513*ochre);
      roughnessFactor=clamp(.332+.412*hammer.b+.15*(schist.g-.46),.25,.759);
      vec2 broom=hammer.rg-.5;
      vec3 flint=mat3(viewMatrix)*vec3(broom.x,.452*broom.x+.722*broom.y,-broom.y);
      normal=normalize(normal+1.55*(flint-normal*dot(normal,flint)));
      #include <emissivemap_fragment>
  `);
}
