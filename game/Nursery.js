import * as T from 'three';
import {autumnSkin} from './Deciduous.js';

// The clay coordinates turn with the vessel. Use a continuous radial
// frame across the wrap and reserve world space for splashes from the soil.
const fired=`
    float glazeSeed=vNursery.z;
    vec2 radial=vNursery.xy;
    float angle=atan(radial.y,radial.x)*.159154943;
    float height=vNursery.w;
    vec2 wheel=vec2(angle,height);
    vec4 kiln=texture2D(uGrain,wheel*vec2(3.,.726)+glazeSeed);
    vec4 grit=texture2D(uGrain,wheel*vec2(12.,3.763)+glazeSeed);
    vec4 silt=texture2D(uGrain,vCampus.xz*1.513+vec2(.278,-.386)*vCampus.y);
    vec3 flecks=texture(uTracery,vec3(wheel*vec2(2.,.711)+glazeSeed,44.)).rgb;
    float dampLine=.184+.133*glazeSeed+.216*(silt.r-.5)+.168*(kiln.r-.5);
    float damp=1.-smoothstep(-.11,.134,height-dampLine);
    float deposit=1.-smoothstep(.013,.163,abs(height-dampLine-.03+.019*(grit.b-.5)));
    float lime=smoothstep(.544,.782,.42*grit.g+.58*kiln.r)*(.187+.796*deposit);
    float tooth=clamp(dot(flecks,vec3(.51,1.18,.292))-1.172,-.438,.513)*uSpecimen;
    float slip=sin(height*352.41+4.74*kiln.r+1.7*glazeSeed)*(1.-smoothstep(.004,.018,fwidth(height)));
    float edge=(1.-smoothstep(.011,.046,abs(height-.970)))*(.408+.411*grit.b);
    float freckles=smoothstep(.574,.767,grit.a*.59+grit.g*.41);
    float apron=1.-smoothstep(.009,.069,abs(height-.713+.019*(silt.a-.5)));
    float gritLine=smoothstep(.547,.723,kiln.g+.248*(grit.b-.5))*apron;
    float patina=.767+.391*kiln.g+.333*grit.r+.054*slip+.732*tooth;
    diffuseColor.rgb*=patina*mix(.967,1.226,glazeSeed)*mix(1.,.657,damp);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.635,.831,.483),damp*smoothstep(.434,.724,silt.b));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.403,.274,.163),.36*lime+.147*edge+.221*freckles);
    diffuseColor.rgb*=1.-.143*apron;
    diffuseColor.rgb+=vec3(.027,.016,.007)*(.45*grit.g+gritLine+.97*edge);
    roughnessFactor=clamp(.793-.247*damp+.114*grit.a-.076*edge,.398,.911);
    nurseryHeight=.000763*tooth+.000428*(grit.r-.5)+.000363*lime+.000087*slip;
`;

// Register the midrib of the old seedling to the veins on the real green
// and copper specimens already packed in the greenhouse texture array.
const cuticle=`
    float crosswise=(vNursery.x-.5)/.497;
    float side=abs(crosswise);
    float t=vNursery.y;
    float seed=vNursery.z;
    float mature=step(.73,vNursery.w);
    float narrow=1.-step(.078,abs(vNursery.w-.56));
    float young=1.-step(.136,vNursery.w);
    float view=1.-smoothstep(3.74,11.8,length(vViewPosition));
    float tissue=view*uSpecimen;
    vec2 point=vec2(.5+crosswise*.5,t);
    vec4 r=texture2D(uGrain,point*vec2(.323,.946)+seed);
    vec4 pores=texture2D(uGrain,point*vec2(1.475,3.284)+seed);
    float mottling=.572*r.g+.337*pores.r+.091*pores.b;
    float tip=smoothstep(.757,.984,t)*smoothstep(.417,.749,seed);
    float flank=smoothstep(.72,.983,side);
    float ribWidth=.008+.026*(1.-t)+.513*fwidth(crosswise);
    float rib=1.-smoothstep(.003,ribWidth,side);
    float height=.076+.819*t;
    float spread=(1.356+.082*(.36-height))*height*(1.-height);
    spread*=1.-.274*smoothstep(.704,.928,height);
    vec2 st=vec2(.495+crosswise*spread,height);
    vec3 pressed=texture(uTracery,vec3(st,48.),-.417).rgb;
    float bloom=clamp((pressed.g-.361)*7.826,-.421,1.451);
    float grain=clamp(.714+.412*r.g+.122*pores.a,.571,1.287);
    float ripple=t-.169*side-.078*side*side+.028*(r.r-.5);
    float turn=ripple*(7.661+2.716*seed)+.151*seed+.121*crosswise;
    float line=(1.-smoothstep(.004,.031+.427*fwidth(turn),abs(fract(turn)-.5)));
    line*=(1.-smoothstep(.081,.494,fwidth(turn)))*(1.-smoothstep(.514,.887,side));
    float relief=bloom;
    vec3 veins=vec3(1.+.97*bloom);
    if(mature>.5){
      // Two naturally weathered leaves. Follow their projected width so
      // the cutout and transparent surround cannot paint the live margin.
      float h=.119+.743*t;
      float s=.401*sqrt(max(.0,1.-4.*(h-.5)*(h-.5)))*(1.159-.357*h);
      vec2 blade=vec2(.5+crosswise*s,h);
      vec4 stain=lateOctober(seed>.457?2.:0.,blade,dFdx(blade)*.883,dFdy(blade)*.883);
      vec3 aged=clamp(stain.rgb,vec3(.313,.294,.173),vec3(1.758,1.653,1.549));
      float interior=smoothstep(.083,.726,stain.a);
      float micro=dot(aged,vec3(.413,.49,.097))-1.;
      veins=mix(veins,vec3(1.)+1.261*(aged-1.),interior*.876);
      veins=max(vec3(.368),veins);
      relief=mix(bloom,1.38*micro,interior);
      // Twinned lateral veins depart obliquely, fading at the margin.
      float drift=.023*sin(7.2*t+seed*6.21)+.031*sin(13.6*t-1.7*side+seed);
      float paths=(t-.146*side-.067*side*side+drift)*(8.67+3.27*seed)+.162*crosswise;
      float distanceToLine=abs(fract(paths)-.5);
      float bg=max(.0001,fwidth(paths));
      float ribs=1.-smoothstep(.004,.031+bg*.73,distanceToLine);
      ribs*=1.-smoothstep(.117,.439,bg);
      ribs*=(1.-smoothstep(.507,.932,side))*smoothstep(.084,.19,t)*(1.-smoothstep(.769,.989,t));
      line=mix(line,ribs,.87);
      vec3 hydrated=mix(vec3(.578,.711,.256),vec3(1.047,.769,.393),
                    .52+.418*sin(7.149*seed+2.81*t));
      float curl=smoothstep(.612,.977,side);
      float age=smoothstep(.123,.848,.499*r.g+.306*side+.478*seed+.154*t-.139);
      vec3 sap=mix(vec3(.421,1.242,.863),vec3(1.19,.669,.462),age);
      veins*=mix(vec3(1.),hydrated,.12+.19*curl)*sap;
      veins*=1.+.31*ribs+.089*relief+.14*(pores.g-.5);
      relief+=.227*ribs;
    }
    float petiole=smoothstep(.089,.436,relief);
    float tracks=.21*line+.752*rib+.26*petiole;
    float pale=clamp(.482*flank+.614*tip+.247*smoothstep(.514,.673,mottling),0.,1.);
    float freckles=smoothstep(.579,.74,.485*pores.r+.328*pores.b+.187*r.r);
    diffuseColor.rgb*=mix(vec3(1.),veins,tissue)*grain*(.802+.217*t+.159*seed);
    // Copper shoots keep a living green shoulder as dry pigment moves
    // in from the edge. Slender leaves have long, near-parallel fibres.
    float copper=smoothstep(.111,.846,r.g*.47+side*.379+t*.371+.17*(seed-.5));
    vec3 red=mix(vec3(.982,1.059,.731),vec3(1.217,.737,.569),copper);
    diffuseColor.rgb*=mix(vec3(1.),red,mature);
    float strand=crosswise+.039*sin(6.713*t+seed)+.027*(pores.a-.5);
    float fibre=cos(strand*(47.+29.*seed))*(1.-smoothstep(.009,.087,fwidth(strand)));
    diffuseColor.rgb*=1.+.091*narrow*fibre;
    diffuseColor.rgb+=vec3(.028,.023,.007)*(.477*mature+.757*petiole)*tissue;
    vec3 amber=vec3(.397,.234,.068),green=vec3(.173,.261,.037);
    vec3 ink=mix(green,amber,mature);
    diffuseColor.rgb=mix(diffuseColor.rgb,ink,.393*tracks+.057*pale);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.129,.032,.009),freckles*(.392+.188*flank));
    diffuseColor.rgb*=mix(vec3(1.),vec3(1.17,.77,.461),tip*.618+flank*.273);
    roughnessFactor=clamp(.697-.091*tracks+.151*(pores.a-.5)-.011*mature,.38,.853);
    float ribHeight=(.000351+.000407*mature)*tracks*(1.-.73*t)+.000221*relief*tissue+.000059*narrow*fibre;
    nurseryHeight=(ribHeight+.000079*(pores.g-.5))*(1.-.68*young);
    nurseryPass=(.096+.148*pale+.077*flank+.132*mature*tissue)*(1.-.716*rib);
`;

// The kiln identifier is constant per vessel. The fractional height and
// circumferential repeats stay continuous even at the two UV seams.
export const conservatorySurface=`
  if(vWeave.x>63.99&&vWeave.x<74.&&layer==4.&&abs(vCampus.x-115.)<5.32&&abs(vCampus.z+55.)<5.32&&vCampus.y<55.){
    float batch=floor((vWeave.y+.033)*.5);
    float age=batch/12.;
    float height=vWeave.y-2.*batch;
    vec2 wheel=vec2(vWeave.x-64.,height);
    vec4 clay=texture2D(uGrain,wheel*vec2(2.,2.67));
    vec4 pores=texture2D(uGrain,wheel*vec2(9.,7.83));
    vec4 run=texture2D(uGrain,wheel*vec2(4.,.513)+age);
    vec3 grain=texture(uTracery,vec3(wheel*vec2(1.,.72)+age,44.)).rgb;
    float grit=clamp(dot(grain,vec3(.39,1.17,.268))-.984,-.349,.388);
    float damp=age*(1.-smoothstep(.016,.34,height-.234*(run.g-.5)));
    float salts=age*smoothstep(.54,.76,run.r*.59+pores.b*.41);
    float flakes=smoothstep(.597,.776,pores.b*.51+pores.a*.36+clay.g*.13);
    float tool=sin(271.74*height+3.73*clay.r+4.*age)*(1.-smoothstep(.002,.013,fwidth(height)));
    vec3 biscuit=pow(clamp(vStone.rgb,vec3(.001),vec3(.98)),vec3(2.16));
    float speckle=.74+.311*clay.r+.215*pores.g+.024*tool+grit*.671*uSpecimen;
    diffuseColor.rgb=biscuit*speckle*mix(vec3(1.),vec3(.622,.72,.638),damp);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.54,.39,.261),.31*salts+.29*flakes);
    engrave=vec4(.5+.226*(pores.gb-.5)+vec2(0.,.024*tool),1.,.532-.182*damp);
    pocket=-grit;
    tooling=.38*closeWork*uSpecimen;
    wear.soak=.39*damp;
  }
  if(layer==4.&&vWeave.x>73.99&&vWeave.x<78.01&&abs(vCampus.x-115.)<5.34&&abs(vCampus.z+55.)<5.34&&vCampus.y<55.){
    // Runs in the fired glaze follow the turned flutes. The two outer
    // collars catch copper dust where the glaze thins over a raised edge.
    vec2 turn=vec2(vWeave.x-74.,vWeave.y);
    vec4 glaze=texture2D(uGrain,turn*vec2(2.,1.31));
    vec4 salt=texture2D(uGrain,turn*vec2(9.,2.3)+.014*glaze.rg);
    vec3 kiln=texture(uTracery,vec3(turn*vec2(1.,.81),44.)).rgb;
    float tooth=clamp(dot(kiln,vec3(.44,1.31,.39))-1.16,-.49,.449);
    float run=smoothstep(.376,.692,.63*glaze.b+.37*salt.r);
    float lip=1.-smoothstep(.003,.017,abs(turn.y-.883+.011*(glaze.g-.5)));
    float weather=smoothstep(.41,.693,salt.g*.53+glaze.r*.47);
    vec3 glazeDye=pow(vStone.rgb,vec3(2.16));
    diffuseColor.rgb=glazeDye*(.704+.34*glaze.g+.194*salt.r+.332*run+.492*tooth);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.371,.244,.114),.271*lip+.189*weather);
    // A worn stamped band under the bronze lip.
    float mouth=abs(turn.y-.913+.004*(glaze.g-.5));
    float egg=abs(fract(7.*turn.x+.03*(glaze.g-.5))-.5);
    float arc=abs(length(vec2(egg*2.6,mouth*31.))-.83);
    float stamp=(1.-smoothstep(.094,.18+fwidth(arc)*.462,arc))*(1.-smoothstep(.013,.049,fwidth(turn.y)));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.254,.134,.039),stamp*(.477+.29*salt.g));
    engrave=vec4(.5+.282*(salt.gb-.5),1.,.593-.123*run);
    tooling=.39*closeWork*uSpecimen;
    pocket=-tooth;
    wear.soak=.296*run;
  }
  bool houseBlade=layer==35.&&vWeave.x>80.&&vWeave.x<87.&&abs(vCampus.x-115.)<5.61&&abs(vCampus.z+55.)<5.61;
  float veinHeight=0.,leafEdge=0.,leafRib=0.,petal=0.;
  if(houseBlade){
    float across=2.*fract(vWeave.x)-1.;
    float along=vWeave.y;
    float side=abs(across);
    vec3 tissue=pow(clamp(vStone.rgb,vec3(.001),vec3(.98)),vec3(2.16));
    if(vWeave.x>86.){
      // The gradient on the sepal is part of the geometry. A series of
      // fine sugar guides follows its folds toward the nectar chamber.
      vec4 silk=texture2D(uGrain,vec2(across*.529,along*1.931));
      float strand=across*(6.38+9.16*along)+.836*(silk.r-.5)+.073*sin(17.*across);
      float pin=1.-smoothstep(.037,.099+.481*fwidth(strand),abs(fract(strand)-.5));
      pin*=1.-smoothstep(.174,.913,fwidth(strand));
      float freckle=smoothstep(.54,.75,silk.g*.717+silk.b*.283);
      petal=1.;
      leafEdge=clamp(.72*smoothstep(.674,.96,side)+.81*smoothstep(.281,.333,along),.0,1.);
      leafEdge*=smoothstep(54.04,54.3,vCampus.y);
      diffuseColor.rgb=tissue*(.666+.427*silk.a+.163*silk.b-.204*pin);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.606,.215,.209),.717*freckle);
      diffuseColor.rgb*=mix(vec3(1.096,.919,.846),vec3(1.),smoothstep(54.04,54.3,vCampus.y));
      veinHeight=.201*silk.g+.273*pin;
    }else if(vWeave.x>85.){
      // Exact specimen registration. The gaps are in the geometry, so
      // both the five holes and split margins cast light onto lower shoots.
      vec2 uvBlade=vec2(fract(vWeave.x),along);
      vec4 plate=texture(uTracery,vec3(uvBlade,50.),-.529);
      float tissueLight=clamp(plate.g+.182*(1.-plate.a),.107,.945);
      float sap=smoothstep(.369,.756,tissueLight);
      float chlorophyll=clamp(.861+5.71*(tissueLight-.293),.354,2.038);
      float rib=1.-smoothstep(.004,.008+.56*fwidth(across),side);
      float lift=smoothstep(.346,.615,plate.r);
      leafEdge=1.-smoothstep(.441,.996,plate.a);
      leafRib=max(sap,rib*.756);
      veinHeight=(tissueLight*2.61-.775+.229*leafRib)*uSpecimen;
      diffuseColor.rgb=tissue*vec3(.84,.992,.947)*mix(1.,chlorophyll,uSpecimen);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.462,.539,.072),(.588*leafRib+.128*lift)*uSpecimen);
      diffuseColor.rgb*=mix(vec3(1.),vec3(1.623,1.07,.631),leafEdge*.582);
    }else if(vWeave.x<82.){
      float v=.107+.763*along;
      float w=1.239*v*(1.-v)*(1.082-.171*v)*(1.-.254*smoothstep(.69,.89,v));
      vec3 specimen=texture(uTracery,vec3(.497+across*w,v,48.),-.687).rgb;
      float micro=clamp((specimen.g-.36)*7.811,-.412,1.223);
      float rib=1.-smoothstep(.008,.023+.68*fwidth(across),side);
      float vein=smoothstep(.077,1.,micro);
      leafEdge=smoothstep(.743,.941,side);
      leafRib=max(vein,rib*.821);
      float maturity=.681+.234*along+.082*side;
      veinHeight=(micro*.973+.396*vein+.168*rib)*uSpecimen;
      diffuseColor.rgb=tissue*maturity*(1.+micro*uSpecimen);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.391,.452,.069),.166*leafRib);
      float flecks=smoothstep(.044,.17,dye.r-dye.g);
      diffuseColor.rgb*=mix(vec3(1.),vec3(1.224,.569,.417),flecks*.719);
    }else if(vWeave.x>84.){
      // The pinnae of a fern have alternating veins and, on older
      // growth, two rows of fine burnt-ochre spore clusters.
      vec4 fleck=texture2D(uGrain,vec2(.272*across,along*1.313));
      float branches=6.82*(along-.113*side-.072*side*side+.076*(fleck.a-.5));
      float pitch=fwidth(branches);
      float distanceToVein=abs(fract(branches)-.5);
      float veins=(1.-smoothstep(.008,.046+.409*pitch,distanceToVein))*(1.-smoothstep(.134,.693,pitch));
      float inside=1.-smoothstep(.418,.849,side);
      float rib=1.-smoothstep(.026,.056+.524*fwidth(across),side);
      float spot=smoothstep(.565,.733,fleck.b)*veins*(1.-smoothstep(.014,.13,abs(side-.331)));
      leafRib=max(.379*veins*inside,.746*rib);
      leafEdge=smoothstep(.753,.973,side);
      veinHeight=.167*fleck.r+.469*leafRib+.193*spot;
      diffuseColor.rgb=tissue*(.693+.351*along+.594*(fleck.g-.53)+.197*leafRib);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.313,.124,.052),.793*spot);
    }else{
      // Longitudinal fibres, vein and sun-scorched shoulders. Filter the
      // stripes independently so the rib survives at a two-pixel width.
      float rib=1.-smoothstep(.009,.043+.639*fwidth(across),side);
      float strand=across+.029*sin(5.71*along);
      float fine=sin(48.13*strand)*(1.-smoothstep(.014,.091,fwidth(strand)));
      float seed=texture2D(uGrain,vec2(across*.163,along*2.851)).g;
      float gain=vWeave.x<83.?.604:.761;
      float faded=smoothstep(.914,.998,along)*smoothstep(.419,.634,seed);
      leafRib=rib*.874;
      leafEdge=smoothstep(.759,.962,side);
      diffuseColor.rgb=tissue*(gain+.199*rib+.078*fine+.479*(seed-.5))*(.728+.374*along);
      diffuseColor.rgb*=mix(vec3(1.),vec3(1.691,.821,.597),faded);
      veinHeight=.453*rib+.109*fine+.224*(seed-.5);
    }
  }
`;

// A thin lamina transmits skylight through the margin but intercepts it at
// the veins. Preserve this contrast after the window and lamp bakes blend.
export const canopyLight=`
  if(houseBlade){
    vec3 skyDir=mat3(viewMatrix)*normalize(vec3(-.444,.629,-.881));
    float skyBack=clamp(-dot(normal,skyDir),0.,1.);
    float skyFace=abs(dot(normal,skyDir));
    float exposure=clamp(dot(vRad.rgb,vec3(.323,.59,.087)),.046,1.38);
    vec3 throughLeaf=diffuseColor.rgb*mix(vec3(1.362,1.159,.411),vec3(1.116,.742,.518),petal);
    vec3 edgeDye=mix(vec3(.174,.203,.031),vec3(.264,.077,.043),petal);
    float clear=.16+.816*exposure;
    float scatter=(.051+.366*skyBack+.216*rim+.228*gilt);
    glow*=.171;
    glow+=throughLeaf*clear*scatter*(1.-.469*leafRib);
    glow+=edgeDye*clear*(.211+.591*skyFace+.177*rim+.298*gilt)*leafEdge;
    glow+=vec3(.079,.071,.014)*leafRib*clear;
    // Short-wavelength undulations break the broad plastic highlight.
    vec3 bump=vp*dFdx(veinHeight)+up*dFdy(veinHeight);
    float invArea=1./max(1.e-10,abs(dot(u,vp)));
    normal=normalize(normal-clamp(bump*(.000684*invArea),vec3(-.184),vec3(.184)));
    roughnessFactor=.619+.132*petal-.114*leafRib;
  }
`;

// Seedling leaf surfaces are regular grids split into triangle pairs.
// Recover the rows independently of the diagonal used by the glTF exporter.
// Shafts, bell stems, roots, sepals and the compost have other topologies.
function mapBlades(g,key,deck,uid,name){
  if(g.attributes.aBlade||!g.index)return;
  const ix=g.index.array,from=g.attributes,source=from.position;
  const plants=[],longCount=198;
  let extra=0;
  for(let i=0;i<ix.length;){
    const start=i;
    let lo=ix[i],hi=ix[i];
    do{
      lo=Math.min(lo,ix[i],ix[i+1],ix[i+2]);
      hi=Math.max(hi,ix[i],ix[i+1],ix[i+2]);
      i+=3;
    }while(i<ix.length&&Math.min(ix[i],ix[i+1],ix[i+2])<=hi);
    const count=hi-lo+1;
    const long=count===longCount&&i-start===1008,small=count===45&&i-start===192;
    if(!long&&!small)continue;
    const width=long?8:4,height=long?21:8,cols=width+1;
    const grid=new Int32Array(count).fill(-1);
    let valid=true;
    function mark(j,k){
      if(grid[j]!==-1&&grid[j]!==k)valid=false;
      grid[j]=k;
    }
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const k=start+6*(y*width+x),j=cols*y+x;
      mark(j,ix[k]);mark(j+cols,ix[k+1]);
      mark(j+cols+1,ix[k]===ix[k+3]?ix[k+2]:ix[k+4]);
      mark(j+1,ix[k+5]);
    }
    if(!valid||grid.includes(-1))continue;
    plants.push({lo,start,count,grid,long,width,height,cols});
    if(long)extra+=count;
  }
  // Preserve the numbered upper vertices, the original root at the
  // petiole, and the index streams of the distant benches.
  const count=source.count+extra,attrs={},under=[];
  for(const [key,a]of Object.entries(from)){
    const size=a.itemSize;
    const out=new T.BufferAttribute(new a.array.constructor(count*size),size,a.normalized);
    if(!a.isInterleavedBufferAttribute)out.array.set(a.array);
    else for(let i=0,j=a.offset;i<a.count;i++,j+=a.data.stride){
      for(let k=0;k<size;k++)out.array[size*i+k]=a.data.array[j+k];
    }
    attrs[key]=out;
  }
  const uv=new T.Uint16BufferAttribute(new Uint16Array(4*count),4,true);
  const p=attrs.position,n=attrs.normal,plain=Object.values(attrs);
  const vec=(a,i)=>new T.Vector3().fromBufferAttribute(a,i);
  const clamp=t=>Math.min(1.,Math.max(0.,t));
  const bronze=name.startsWith('Loch · Herbage 2.');
  const slim=uid==='P366'||uid==='P367'||uid==='P368';
  let first=source.count;
  for(const {lo,start,count,grid,long,width,height,cols}of plants){
    const h=width/2;
    const head=grid[0];
    const jitter=lo*.34671+19.71*source.getX(head)+17.68*source.getY(head);
    const seed=jitter-Math.floor(jitter),phase=seed*6.2831853;
    const cultivar=bronze?.85:slim?.56:long?.3:.071;
    const axis=y=>vec(source,grid[Math.min(height,Math.max(0,y))*cols+h]);
    const side=new T.Vector3(),normal=new T.Vector3(),tangent=new T.Vector3();
    for(let y=0;y<=height;y++){
      const j=y*cols,t=y/height,opening=Math.sin(t*Math.PI);
      const center=axis(y);
      tangent.subVectors(axis(y+1),axis(y-1)).normalize();
      side.subVectors(vec(source,grid[j+width]),vec(source,grid[j]));
      const span=.5*side.length();
      normal.crossVectors(tangent,side).normalize();
      side.crossVectors(normal,tangent).normalize();
      const turn=.143*Math.sin(phase+3.1*t)+.184*(seed-.5)*t;
      const fold=.124+.151*Math.sin(phase+4.71*t)+.111*t;
      for(let x=0;x<=width;x++){
        const k=grid[j+x],u=(x-h)/h,a=Math.abs(u);
        const pt=vec(source,k);
        if(long&&y&&y<height&&x!==h){
          // Keep the missing bite on a dry margin, smooth out exporter
          // chatter between its shoulders, and preserve the stalk junction.
          const before=vec(source,grid[j+x-cols]),after=vec(source,grid[j+x+cols]);
          pt.lerp(before.lerp(after,.5),.546*a*a);
        }
        const base=pt.sub(center);
        const along=base.dot(tangent),across=base.dot(side);
        const smooth=clamp(7.9*t)*clamp(9.47*(1.-t));
        // A continuous central vein carries each half. The margins hang,
        // occasionally turn up, and twist as a long blade loses water.
        const ridge=(1.-Math.pow(a,.62))*(.024+.012*(1.-t));
        const furrow=(1.-Math.exp(-24.*a*a))*(.071+.039*Math.sin(6.*t+phase));
        const curl=a*a*(.123*Math.sin(12.15*t+phase+1.117*u)-fold);
        const rim=a**4*(.049*Math.cos(18.4*t+phase+u)+.024*Math.sin(31.8*t+u*phase));
        const blade=(ridge+furrow+curl+rim+turn*u)*span;
        const depth=(long?.789:.571)*smooth;
        const lift=base.dot(normal)*(1.-depth)+depth*blade+span*t*t*.346*Math.sin(phase-.872);
        const swell=1.+.044*Math.sin(phase+6.59*t+u*1.33)+.029*Math.sin(20.*t+phase*u);
        const widthwise=across+(span*u*swell-across)*depth*.652;
        const slip=along+(.074*u*Math.cos(t*7.18+phase)-.059*u*u)*span*opening;
        const next=center.clone().addScaledVector(side,widthwise).addScaledVector(normal,lift)
          .addScaledVector(tangent,slip);
        p.setXYZ(k,next.x,next.y,next.z);
        uv.setXYZW(k,.5+.497*u,t,seed,cultivar);
      }
    }
    if(bronze&&long){
      // Smooth the organ itself. Preserve the same attachment point on
      // the stalk and the same indexed rows in the far LOD buffers.
      const old=[],vein=[],widths=[],vectors=[];
      for(let y=0;y<=height;y++){
        old.push(axis(y));
        const i=cols*y;
        const across=vec(source,grid[i+width]).sub(vec(source,grid[i]));
        widths.push(across.length()*.5);
        vectors.push(across.normalize());
      }
      const extent=old[height].distanceTo(old[0]);
      const top=vectors[9].clone();
      const drop=old[height].clone().sub(old[Math.max(0,height-5)]).normalize();
      const droop=Math.min(.048,extent*.098)*(.75+.36*Math.cos(phase-.72));
      // Flexion remains smooth through the terminal taper and the petiole.
      for(let y=0;y<=height;y++){
        const t=y/height;
        const j=Math.max(0,y-1),k=Math.min(height,y+1);
        const base=old[y].clone();
        if(y&&y<height)base.lerp(old[j].clone().lerp(old[k],.5),.56);
        base.y-=droop*t**3.26;
        base.addScaledVector(top,extent*.028*Math.sin(t*3.8+phase)*t*t);
        base.addScaledVector(drop,extent*.022*(1.-t)*t);
        vein.push(base);
      }
      const smooth=widths.slice();
      for(let pass=0;pass<5;pass++){
        const keep=smooth.slice();
        for(let y=1;y<height;y++)smooth[y]=.436*keep[y]+.282*(keep[y-1]+keep[y+1]);
      }
      for(let y=0;y<=height;y++){
        const j=y*cols,t=y/height;
        const a=Math.max(0,y-1),b=Math.min(height,y+1);
        tangent.subVectors(vein[b],vein[a]).normalize();
        const sample=Math.max(2,Math.min(height-2,y));
        side.copy(vectors[sample]).multiplyScalar(.484)
          .addScaledVector(vectors[sample-1],.183).addScaledVector(vectors[sample+1],.183)
          .addScaledVector(vectors[sample-2],.075).addScaledVector(vectors[sample+2],.075);
        normal.crossVectors(tangent,side).normalize();
        side.crossVectors(normal,tangent).normalize();
        const ease=Math.sin(Math.PI*t);
        const radius=Math.max(.00065,smooth[y])*(1.+.067*ease);
        const phi=(.153+.256*seed)*Math.sin(3.84*t+phase)*ease+
          .435*(seed-.41)*t*t+.168*Math.sin(phase*.81)*t;
        const bowl=.139+.071*Math.sin(3.48*t+phase)+.028*Math.cos(7.4*t+phase);
        const opening=Math.min(1.,Math.max(0.,7.8*t),12.1*(1.-t));
        const hand=seed>.514?1.:-1.;
        const curl=opening*(.34+.196*Math.sin(phase+.64)+.492*Math.exp(-((t-.668)*(t-.668))/.087));
        for(let x=0;x<=width;x++){
          const k=grid[j+x],u=(x-h)/h,w=Math.abs(u);
          const outer=w*w;
          const widthScale=1.+.068*u*Math.sin(phase+4.15*t)*ease+.027*outer*Math.cos(12.*t+u*.73+phase);
          // The edge follows an arc. The tangent at the fold transitions
          // continuously from the broad lamina to a slight rolled rim.
          const turn=curl*(1.+hand*.47*u);
          const bendAngle=turn*u;
          const lateral=turn>.0001?Math.sin(bendAngle)/turn:u;
          const recession=turn>.0001?(1.-Math.cos(bendAngle))/turn:0.;
          const arch=(.192-.139*t)*(1.-Math.exp(-8.92*outer))-bowl*outer;
          const flick=(.049*Math.sin(12.83*t+phase+1.81*u)+.023*Math.cos(16.71*t-u*1.81))*w**3;
          const across=radius*lateral*widthScale;
          const lift=radius*(opening*(arch+flick)-.704*recession);
          const slip=radius*opening*(.061*u*Math.sin(3.4*t+phase)-.071*outer);
          const q=vein[y].clone()
            .addScaledVector(side,across*Math.cos(phi)-lift*Math.sin(phi))
            .addScaledVector(normal,lift*Math.cos(phi)+across*Math.sin(phi))
            .addScaledVector(tangent,slip);
          if(!y)q.copy(vec(source,k));
          p.setXYZ(k,q.x,q.y,q.z);
        }
      }
      // Preserve the base, tip and central arch while sharing curvature
      // among neighbouring samples. This runs once per source prototype.
      const curve=new Float32Array(grid.length*3);
      const previous=new Float32Array(curve.length);
      for(let j=0;j<grid.length;j++){
        const k=grid[j],i=j*3;
        curve[i]=p.getX(k);curve[i+1]=p.getY(k);curve[i+2]=p.getZ(k);
      }
      const stride=cols*3;
      for(let pass=0;pass<5;pass++){
        previous.set(curve);
        for(let y=1;y<height;y++)for(let x=0;x<=width;x++){
          const j=3*(y*cols+x);
          const amount=.072+.219*Math.abs((x-h)/h);
          for(let i=j;i<j+3;i++)
            curve[i]+=amount*(previous[i-stride]+previous[i+stride]-2*previous[i]);
        }
      }
      for(let j=cols;j<height*cols;j++){
        const i=3*j;
        p.setXYZ(grid[j],curve[i],curve[i+1],curve[i+2]);
      }
    }
    // The export presses several leaves around the pot rim. Relax any
    // fold which turns backwards along its own vein above the clay.
    if(long){
      for(let pass=0;pass<5;pass++){
        const fix=[];
        for(let y=1;y<height;y++){
          const row=y*cols;
          const d=vec(p,grid[row+h+cols]).sub(vec(p,grid[row+h-cols])).normalize();
          for(let x=0;x<=width;x++){
            if(x===h)continue;
            const j=row+x,k=grid[j],v=vec(p,k);
            const a=vec(p,grid[j-cols]),b=vec(p,grid[j+cols]);
            const l=d.dot(v.clone().sub(a)),r=d.dot(b.clone().sub(v));
            if(Math.min(l,r)>.0013)continue;
            const q=v.lerp(a.lerp(b,.5),.662);
            fix.push([k,q]);
          }
        }
        if(!fix.length)break;
        for(const [k,q]of fix)p.setXYZ(k,q.x,q.y,q.z);
      }
      for(const y of [0,height]){
        const j=cols*y,f=j+(y?-cols:cols);
        const center=vec(p,grid[j+h]);
        const axis=vec(p,grid[f+width]).sub(vec(p,grid[f])).normalize();
        const span=Math.max(.000647,vec(p,grid[j+width]).distanceTo(vec(p,grid[j]))*.5);
        for(let x=0;x<=width;x++){
          const q=center.clone().addScaledVector(axis,span*(x-h)/h);
          p.setXYZ(grid[j+x],q.x,q.y,q.z);
        }
      }
    }
    // Surface tangents follow the new fold. At the two very narrow
    // ends carry the original normal through the junction with the stem.
    for(let y=0;y<=height;y++)for(let x=0;x<=width;x++){
      const j=y*cols+x,k=grid[j],t=y/height,u=(x-h)/h;
      const at=vec(p,k);
      tangent.subVectors(vec(p,grid[y<height?j+cols:j]),vec(p,grid[y?j-cols:j]));
      side.subVectors(vec(p,grid[x<width?j+1:j]),vec(p,grid[x?j-1:j]));
      normal.crossVectors(tangent,side).normalize();
      const old=vec(from.normal,k);
      if(normal.dot(old)>.0)normal.lerp(old,y&&y<height?(bronze ? .013 : .098):.833).normalize();
      if(long&&(!y||y===height)){
        const a=y*cols,f=a+(y?-cols:cols);
        tangent.subVectors(vec(p,grid[y?a+h:f+h]),vec(p,grid[y?f+h:a+h]));
        side.subVectors(vec(p,grid[f+width]),vec(p,grid[f]));
        normal.crossVectors(tangent,side).normalize();
      }
      n.setXYZ(k,normal.x,normal.y,normal.z);
      if(!long)continue;
      const back=first+k-lo;
      for(const a of plain){
        const s=a.itemSize,out=a.array;
        for(let c=0;c<s;c++)out[back*s+c]=out[k*s+c];
      }
      const keel=(1.-Math.abs(u))**3.1*(1.-t)**1.61;
      const thick=.000239+(.000305-.000211*u*u+.001087*keel)*Math.sin(Math.PI*t);
      at.addScaledVector(normal,-thick);
      p.setXYZ(back,at.x,at.y,at.z);
      n.setXYZ(back,-normal.x,-normal.y,-normal.z);
      uv.setXYZW(back,.5+.497*u,t,seed,cultivar);
    }
    if(!long)continue;
    // At arm's length give broad leaves a second epidermis and a closed
    // lip. Both surfaces draw from the same anchored UV on the midrib.
    const shift=first-lo;
    for(let k=start;k<start+1008;k+=3)under.push(ix[k]+shift,ix[k+2]+shift,ix[k+1]+shift);
    function edge(a,b){
      const u=grid[a],v=grid[b];
      under.push(u,u+shift,v+shift,u,v+shift,v);
    }
    for(let y=0;y<height;y++){
      edge(y*cols,(y+1)*cols);
      edge((y+1)*cols+width,y*cols+width);
    }
    for(let x=0;x<width;x++){
      edge(height*cols+x,height*cols+x+1);
      edge(x+1,x);
    }
    first+=count;
  }
  for(const [name,a]of Object.entries(attrs))g.setAttribute(name,a);
  g.setAttribute('aBlade',uv);
  if(under.length){
    const row=deck.all.get(key)??{kind:'plants',len:g.index.count/3,change:{}};
    if(!(1 in row.change))row.change[1]=g.index;
    const near=new Uint32Array(ix.length+under.length);
    near.set(ix);near.set(under,ix.length);
    row.change[0]=new T.BufferAttribute(near,1);
    deck.all.set(key,row);
  }
  g.computeBoundingBox();g.computeBoundingSphere();
}

function finish(m,kind){
  if(m.userData.plantHouse)return;
  m.userData.plantHouse=kind;
  const prior=m.onBeforeCompile,base=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>base+'.seedling.2.'+kind;
  m.onBeforeCompile=(s,renderer)=>{
    prior.call(m,s,renderer);
    const header='centroid varying vec4 vNursery;\n';
    s.vertexShader='attribute vec4 aBlade;\n'+header+s.vertexShader
      .replace('vTrait=_surface;',`
        vTrait=_surface;
        vNursery=aBlade;
        #ifdef USE_INSTANCING
          vNursery.z=fract(aBlade.z+dot(instanceMatrix[3].xz,vec2(.2867,.11831)));
        #endif
      `);
    const noise=s.fragmentShader.includes('sampler2D uGrain')?'':'uniform sampler2D uGrain;\n';
    const atlas=s.fragmentShader.includes('sampler2DArray uTracery')?'':'uniform highp sampler2DArray uTracery; uniform float uSpecimen;\n';
    const pattern=kind==='leaf'?autumnSkin:'';
    s.fragmentShader=header+noise+atlas+pattern+s.fragmentShader
      .replace('#include <normal_fragment_begin>',`
        float plantRange=1.-smoothstep(11.,20.,length(vViewPosition));
        float nurseryHeight=0.,nurseryPass=0.;
        if(plantRange>0.${kind==='leaf'?'&&vNursery.x>.001':''}){
          vec3 previousDye=diffuseColor.rgb;
          float previousGrain=roughnessFactor;
          ${kind==='clay'?fired:cuticle}
          diffuseColor.rgb=mix(previousDye,diffuseColor.rgb,plantRange);
          roughnessFactor=mix(previousGrain,roughnessFactor,plantRange);
        }
        #include <normal_fragment_begin>
      `).replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
        vec3 xgrad=cross(dy,normal),ygrad=cross(normal,dx);
        float det=dot(dx,xgrad);
        vec3 raised=xgrad*dFdx(nurseryHeight)+ygrad*dFdy(nurseryHeight);
        float margin=1.-smoothstep(2.18,5.78,length(vViewPosition));
        vec3 crease=raised*sign(det)/max(1.e-10,abs(det));
        normal=normalize(normal-clamp(crease,vec3(-.198),vec3(.198))*margin);
      `).replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        float back=clamp(-dot(normal,mat3(viewMatrix)*normalize(vec3(-.461,.362,-.812))),0.,1.);
        float glow=(.416+.746*back)*(.48+.52*vGi.w)*nurseryPass*plantRange;
        reflectedLight.indirectDiffuse+=material.diffuseContribution*vec3(1.212,1.,.549)*glow*uLuminance;
      `);
  };
  m.needsUpdate=true;
}

// Opening a greenhouse used to build every lamina and midrib in one
// synchronous pass. Work on the incoming meshes alone while walking.
// Their instance buffers and the original far indices stay untouched.
export async function unfold(zone,deck){
  if(zone.id!=='L12'||deck.shell)return;
  const pending=[];
  for(const node of zone.group.children){
    const uid=node.userData.uid;
    if(!/^P3(?:6[4-9]|7[0-5])$/.test(uid??''))continue;
    let slot=0;
    node.traverse(o=>{
      if(!o.isMesh)return;
      const key=deck.nodes[uid]+':'+slot++;
      if(o.material.name.startsWith('Loch · Herbage '))pending.push([o.geometry,key,uid,o.material.name]);
    });
  }
  let next=performance.now()+1.65;
  for(const [g,key,uid,name] of pending){
    mapBlades(g,key,deck,uid,name);
    if(performance.now()>next){
      await new Promise(requestAnimationFrame);
      next=performance.now()+1.65;
    }
  }
}

export function nursery(zone,deck){
  const materials=new Map();
  for(const node of zone.group.children){
    const uid=node.userData.uid;
    if(!/^P3(?:6[4-9]|7[0-5])$/.test(uid??''))continue;
    let slot=0;
    node.traverse(o=>{
      if(!o.isMesh)return;
      const m=o.material,g=o.geometry,key=deck.nodes[uid]+':'+slot++;
      if(m.name.startsWith('Loch · Clay ')){
        if(!g.attributes.aBlade){
          const p=g.attributes.position,points=new T.Float32BufferAttribute(new Float32Array(p.count*4),4);
          let high=.01;
          for(let i=0;i<p.count;i++)high=Math.max(high,p.getY(i));
          for(let i=0;i<p.count;i++)points.setXYZW(i,p.getX(i),p.getZ(i),0.,p.getY(i)/high);
          g.setAttribute('aBlade',points);
        }
        materials.set(m,'clay');
      }
      if(m.name.startsWith('Loch · Herbage ')){
        mapBlades(g,key,deck,uid,m.name);
        materials.set(m,'leaf');
      }
    });
  }
  for(const [m,kind]of materials)finish(m,kind);
}

export {finish as housePlant};
