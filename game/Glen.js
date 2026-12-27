// Material fields are sampled on the surveyed triangulation, before glTF
// splits its vertices for tangents, UV seams and different strata.
import * as T from 'three';
export async function exposureFields(campus){
 const [r,crest]=await Promise.all(['corrie','catchment'].map(name=>fetch(campus.url('craft/'+name+'.ray'))));
 const high=new Response(crest.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
 if(!r.ok)throw Error('山脊光照数据缺失');
 const raw=await r.arrayBuffer(),doc=new DataView(raw);
 const result=[];
 for(let k=0,i=0;i<3;i++){
   const n=doc.getUint32(k,true),len=doc.getUint32(k+4,true);
   const source=new Blob([new Uint8Array(raw,k+8,len)]);
   k+=8+len;
   const d=await new Response(source.stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
   if(n*8!==d.byteLength)throw Error('山地角点数据不匹配');
   const data=new T.InterleavedBuffer(new Uint8Array(d),8);
   result.push({first:new T.InterleavedBufferAttribute(data,4,0,true),next:new T.InterleavedBufferAttribute(data,4,4,true)});
 }
 result[1].strath=new T.BufferAttribute(new Uint8Array(await high),4,true);
 return result;
}
export const air=`
uniform float uOpenAir;
uniform float uTwilight;
uniform float uTemp;
float verticalIntegral(float h1,float h2,float k){
   float p=k*max(0.,h1),q=k*max(0.,h2);
   float d=abs(q-p);
   return exp(-min(p,q))*(d<.0001?1.:(1.-exp(-d))/d);
}
vec3 inAir(vec3 rgb0,vec3 p,float bank,float rag){
  vec3 v=p-cameraPosition;
  float d=length(v);
  vec3 dir=v/max(.0001,d);
  // Integrate the thin maritime veil and the denser layer contained in the glen.
  float h=max(.0,cameraPosition.y);
  float fog0=verticalIntegral(h,p.y,.00134);
  float fog1=verticalIntegral(h,p.y,.00912);
  float fog2=verticalIntegral(h,p.y,.0418);
  float beam=dot(dir,normalize(vec3(-.428,.072,-.901)));
  float gold=pow(max(beam,.0),6.6);
  float lowSun=smoothstep(.23,1.,beam);
  float height=max(.0,p.y);
  float low=1.-smoothstep(.0,403.,height);
  float close=max(0.,d-12.);
  float near=1.-exp(-.003*max(0.,d-9.));
  float deep=1.-exp(-.00044*d);
  float air0=.000157*close*fog0;
  float air1=(.000194+.00032*bank)*close*fog1;
  float air2=(.000091+.000159*rag)*min(1370.,close)*fog2;
  float depth=air0+air1+air2+.124*low*near;
  // Low clouds brighten the valleys. Preserve the silhouette of the exposed crests.
  vec3 rayleigh=mix(vec3(.099,.139,.198),vec3(.032,.053,.093),uTwilight);
  vec3 scatter=mix(vec3(.183,.198,.213),vec3(.076,.091,.121),uTwilight);
  vec3 sunset=mix(vec3(.187,.085,.023),vec3(.052,.022,.011),uTwilight);
  vec3 fog=mix(rayleigh,scatter,.14+.55*low*bank+.1*rag)+sunset*(.83*gold+.136*lowSun);
  fog*=mix(1.032,.792,deep)*(1.-.078*smoothstep(202.,681.,height));
  float extinction=1.-exp(-min(12.,depth));
  float lightFog=1.-exp(-pow(d*.00263,1.45));
  // An observer inside a chapel still sees the outdoor column of air
  // through the doorway. Do not let the room haze erase an entire mountain.
  float clearAir=max(uOpenAir,max(smoothstep(25.,82.,p.z),smoothstep(88.,192.,d)));
  return mix(rgb0,mix(vec3(.113,.128,.166),fog,clearAir),mix(lightFog,extinction,clearAir));
}
vec3 aerial(vec3 c,vec3 p){return inAir(c,p,.51,.476);}
`;
const topography=`
uniform highp sampler2DArray uTracery;
uniform float uSpecimen;
uniform sampler2D uGrain;
centroid varying vec4 vGround,vRock;
centroid varying vec3 vFold;
vec3 uplands(vec3 c,vec3 p,vec3 normalW){
  // World-space grain remains metrically aligned as the eye travels by boat,
  // crosses the courts or climbs a bell tower. Sample below the fragment Nyquist band.
  vec2 q=vec2(p.x,-p.z);
  vec2 folded=vec2(.748*q.x+.663*q.y,-.663*q.x+.748*q.y);
  vec2 valley=vec2(.996*q.x-.087*q.y,.087*q.x+.996*q.y);
  vec2 w=vec2(folded.x+.125*p.y,folded.y-.86*p.y);
  vec4 broad=texture2D(uGrain,w/1624.73);
  vec4 shelf=texture2D(uGrain,(w+34.*broad.xy)/vec2(158.,342.)+.241);
  vec2 outcrops=texture2D(uGrain,(folded+vec2(4.35,.531)*p.y*.035+3.21*shelf.rg)/vec2(61.,83.)+.726).rg;
  vec2 turn=normalize(vec2(.678,.452)+1.41*(broad.ga-.5)+.486*vFold.xy);
  vec2 drain=normalize(vFold.xy*2.-1.+vec2(.002));
  // Vary the exposed joints with the direction of local drainage. Warp by
  // finite offsets rather than multiplying the absolute coordinates by a field.
  vec2 vein=vec2(dot(vec2(.884,-.468),q),dot(vec2(.468,.884),q));
  vec2 crag=vein*.023+vec2(p.y*.017,-.007*p.y)+.337*shelf.rr+.197*broad.gb;
  vec4 ripple=texture2D(uGrain,crag+.233*vFold.z*turn);
  vec2 mottle=texture2D(uGrain,valley/vec2(173.66,267.21)+vec2(.166,.057)).rg;
  float grey=smoothstep(.36,.813,vGround.x+.44*(shelf.g-.5)+.36*(ripple.g-.5));
  float grass=1.-smoothstep(.29,.674,vGround.x-.28*vGround.z+.416*(mottle.g-.5));
  vec2 axis=vFold.xy*2.-1.;
  float up=sqrt(max(.0,1.-dot(axis,axis)));
  vec3 mass=normalize(vec3(axis.x,up,axis.y));
  float relevant=smoothstep(398.,799.,length(q));
  float steep=1.-clamp(mix(normalW.y,up,relevant),.0,1.);
  float gutter=smoothstep(.24,.88,vGround.y+.223*(outcrops.r-.42)+.152*(mottle.g-.52));
  float gully=clamp(1.-vRock.r,.0,1.);
  float corrie=max(0.,1.-2.*vRock.a);
  float ridge=max(0.,2.*vRock.a-1.);
  float soilLum=clamp((vRock.b-.284)*3.43,-.528,.646);
  float thin=smoothstep(214.,423.,p.y+(mottle.g-.5)*41.);
  float split=clamp(1.23*vRock.g+.574*gutter+.705*corrie+.173*(ripple.y-.5),.0,1.);
  float paint=.26*(shelf.r-.5)+.33*(mottle.g-.5)+.28*(outcrops.g-.5)+.316*(broad.g-.5);
  float trees=(1.-thin)*grass*smoothstep(.219,.65,broad.r*.56+shelf.r*.37+outcrops.g*.31-.142+.262*gutter);
  vec3 peat=mix(vec3(.123,.085,.046),vec3(.155,.099,.048),smoothstep(.13,.61,broad.r));
  vec3 bare=mix(vec3(.09,.085,.081),vec3(.173,.169,.151),.65*grey+.35*shelf.r);
  vec3 base=mix(peat,bare,grey);
  base=mix(base,vec3(.027,.034,.026),.94*trees);
  base*=mix(vec3(1.),vec3(.454,.567,.561),split);
  // Patchy first frost in the shaded bowls, nowhere on the lower shoulders.
  float frost=smoothstep(693.,805.,p.y+121.*(shelf.g-.5)+116.*(broad.r-.5)-154.*steep+85.*(ripple.r-.5));
  base=mix(base,vec3(.284,.298,.313),frost*.829);
  float red=clamp(.5+paint,0.,1.);
  vec3 N=normalize(mix(normalW,mass,relevant*.884)+vec3(shelf.b-.5,.0,shelf.a-.5)*.719+vec3(outcrops.r-.5,.0,outcrops.g-.5)*.407);
  float slope=max(.0,dot(N,normalize(vec3(-.434,.129,-.898))));
  float sunset=vGround.a*slope;
  vec3 diffuse=base*mix(vec3(.254,.313,.413),vec3(.084,.139,.264),uTwilight);
  diffuse*=mix(.37,1.,max(.0,N.y))*(1.-.726*gully);
  diffuse+=base*(.21+.79*shelf.g)*vec3(1.36,.677,.32)*(1.-uTwilight*.84)*sunset;
  diffuse*=mix(.29,1.49,red);
  // Windward ridges catch the last direct light. Concave folds retain
  // cooler damp colluvium and the measured darker tones of the glen floor.
  vec3 highland=mix(c*(.617+paint*.83),diffuse,.866);
  highland*=clamp(.96+.46*soilLum+.493*ridge-.63*corrie+.364*(ripple.r-.5)+.391*(outcrops.g-.493),.274,1.937);
  highland+=ridge*max(.0,soilLum+.26)*base*vec3(.316,.245,.206)*(.607+sunset)*(1.-uTwilight*.721);
  // Branching discharge paths come from the signed height differences and
  // catchment areas on the original triangulation. Bedding planes are oblique
  // to those paths. Fracture spacing scales with the angle of the escarpment.
  float melt=smoothstep(.14,.714,vFold.z+.183*(shelf.g-.53));
  vec2 ridgeUv=vec2(dot(q,vec2(.727,.688)),p.y+.237*q.x+.171*q.y)+vec2(25.,19.)*(shelf.rg-.5)+11.*drain;
  vec4 strat=texture2D(uGrain,ridgeUv/vec2(79.,59.)+vec2(.017*paint,.031*paint));
  vec4 fault=texture2D(uGrain,(vec2(q.x-.517*q.y-.226*p.y,p.y+.116*q.y)+ripple.gb*3.)/vec2(59.,144.));
  float talus=clamp(.33*strat.g+.17*ripple.r+.24*fault.g+.26*outcrops.r,0.,1.);
  float cliffs=smoothstep(.066,.26,steep+.162*(talus-.49)+.045*(ripple.g-.39));
  float humid=smoothstep(.43,.712,.33*talus+.29*shelf.g+.24*mottle.g+.18*vFold.z);
  float timber=(1.-smoothstep(93.,239.,p.y+147.*(broad.r-.53)))*(1.-cliffs*.91);
  float streak=smoothstep(.457,.72,.27*shelf.g+.208*fault.g+.28*strat.r+.25*ripple.r+.055*outcrops.g);
  vec2 thrust=texture2D(uGrain,(q+vec2(p.y*.346,p.y*.524))/vec2(26.,21.5)+.42*mottle.rg+.266*shelf.br).rg;
  float scree=clamp(.278+1.293*(thrust.g-.326)+.713*(outcrops.r-.5),.0,1.);
  float mineral=.64*cliffs+.36*smoothstep(.362,.843,streak+.27*(thrust.r-.47));
  vec3 sedge=mix(vec3(.104,.069,.034),vec3(.134,.103,.067),humid);
  vec3 bed=mix(vec3(.106,.088,.078),vec3(.174,.176,.166),streak);
  vec3 stone=mix(sedge,bed,min(1.,mineral+.19*scree));
  stone*=.797+.362*scree+.252*(thrust.r-.437);
  stone=mix(stone,vec3(.021,.028,.023),timber*clamp(.068+.91*humid+trees*.646,.0,1.));
  vec3 caress=vec3(.303,.379,.511)*(.39+.61*up)*mix(1.,.42,uTwilight);
  vec3 lowSun=vec3(.95,.46,.202)*(1.-.81*uTwilight);
  // No broad, padded highlights on the whole hillside.
  float grazing=max(0.,dot(normalize(mass+.28*vec3(strat.b-.5,.0,fault.a-.5)),normalize(vec3(-.441,.134,-.886))));
  vec3 plate=stone*(caress+lowSun*grazing*(.27+.56*vGround.w)*(.416+.89*streak));
  plate*=clamp(.559+.7*talus+.247*streak+.374*(ripple.r-.53)+.316*(mottle.y-.461)-.563*melt,.219,1.47);
  plate*=1.-.292*corrie-.181*gully;
  plate*=.923+.284*clamp(1.-thrust.g,.12,.76)-.281*vFold.z*humid;
  float shelfStone=clamp(.46+.21*cliffs+.16*ridge-.18*melt,.0,1.);
  highland=mix(highland,plate*(.71+.49*shelfStone)+.079*highland,relevant*(.89-.38*frost));
  // Three independent metric projections of the wet heath. Warp their
  // origins across a geological fold; never stretch the UV by camera depth.
  vec2 spur=vec2(dot(q,vec2(.917,.398)),dot(q,vec2(-.398,.917)));
  vec2 shelfPlane=vec2(spur.x+.658*p.y,spur.y-.242*p.y);
  vec2 veinPlane=vec2(q.x-.493*p.y,q.y+.671*p.y);
  vec2 tiltPlane=vec2(vein.x-.116*p.y,vein.y+.721*p.y);
  vec2 crestFlow=1.76*(shelf.rg-.5)+.723*(ripple.br-.5)+.26*(strat.rb-.5);
  vec3 quartz=texture(uTracery,vec3(shelfPlane/146.35+crestFlow*.072,49.),-.21).rgb;
  vec3 gorse=texture(uTracery,vec3(veinPlane/62.23-crestFlow.yx*.14+.39,49.),-.24).rgb;
  vec3 broken=texture(uTracery,vec3(tiltPlane/233.67+.248*broad.rg,49.),-.14).rgb;
  vec3 furrow=mix(gorse,quartz,smoothstep(.293,.562,.64*shelf.r+.36*ripple.g));
  furrow=mix(furrow,broken,.169+.531*smoothstep(.373,.647,.57*mottle.g+.43*ripple.r));
  vec3 variation=furrow/vec3(.3545,.2947,.2247);
  float brackish=clamp(dot(variation,vec3(.32,.51,.17)),.48,2.14);
  float growth=smoothstep(.455,.751,.61*strat.g+.39*fault.r)-.5;
  float seam=smoothstep(.374,.556,.35*furrow.b+.34*furrow.g+.31*furrow.r);
  vec3 mottling=mix(vec3(brackish),variation,.471);
  float shadowed=clamp(.51+.613*growth+.246*(strat.g-.553)+.16*(mottle.x-.538),.133,.916);
  float porphyry=smoothstep(.412,.716,.493*furrow.b+.268*quartz.b+.239*broken.b+.237*mineral);
  vec3 colour=highland*clamp((mottling-.995)*1.937+1.,vec3(.242),vec3(2.606));
  colour*=mix(vec3(.757,.735,.676),vec3(1.11,1.024,.87),growth+.5);
  colour+=vec3(.038,.035,.032)*seam*(.592+.78*sunset)*(.446+.64*shadowed);
  colour+=vec3(.024,.021,.017)*porphyry*(.452+.591*melt);
  float grit=clamp(.41*strat.r+.41*fault.r+.18*thrust.y,.0,1.);
  colour*=mix(vec3(.521,.622,.654),vec3(1.246,1.187,1.099),smoothstep(.254,.631,grit));
  colour=mix(colour,colour*vec3(1.281,1.123,1.064),up*grass);
  highland=mix(highland,colour,clamp(.891*relevant*(1.-frost*.767),0.,1.)*uSpecimen);
  // Damp, broken rocky strand gives the open water an actual point of contact.
  float shore=1.-smoothstep(.267,7.632,p.y+1.82*paint);
  highland*=mix(vec3(1.),vec3(.58,.647,.768),shore);
  float bankNoise=.77*texture2D(uGrain,(q-uTime*vec2(-.526,.88))/641.21+vec2(.531,.267)).r+.23*broad.r;
  float bank=smoothstep(.294,.75,bankNoise)*(1.-smoothstep(51.,263.,p.y+117.*(broad.g-.5)));
  float rag=smoothstep(.257,.634,.467*mottle.x+.533*broad.y);
  return inAir(highland,p,.179+.729*bank,.354+.475*rag);
}
`;
export function restoreGlen(s){
  s.vertexShader=`
attribute vec4 drainage,shelter,strath;
centroid varying vec4 vGround,vRock;
centroid varying vec3 vFold;
`+s.vertexShader.replace('vTrait=_surface;','vTrait=_surface;vGround=drainage;vRock=shelter;vFold=strath.xyz;');
  s.fragmentShader=s.fragmentShader
    .replace('#define STANDARD',topography+'\n#define STANDARD')
    .replace('outgoingLight=aerial(outgoingLight,vCampus);','outgoingLight=uplands(outgoingLight,vCampus,nonPerturbedNormal*mat3(viewMatrix));');
}
