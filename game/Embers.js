import {asset} from './Resources.js';
import * as T from 'three';
import {seedBed,hearthVS,hearthFS,pileFS} from './Hearthwork.js';
const U=value=>({value});
export async function embers(){
  const r=await fetch(asset('craft/fire.rg'));
  if(!r.ok)throw Error('找不到燃烧体积数据');
  const data=new Uint8Array(await r.arrayBuffer());
  const t=new T.Data3DTexture(data,96,96,96);
  t.wrapS=t.wrapT=t.wrapR=T.RepeatWrapping;t.minFilter=t.magFilter=T.LinearFilter;
  t.format=T.RGFormat;t.name='Draft cells';t.needsUpdate=true;
  return t;
}
const vp=`
 uniform vec3 centre,extent;
 varying vec3 vQ,vEye;
 varying float vSeed;
 void main(){
   vQ=(position-centre)/extent;
   vEye=((inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz-centre)/extent;
   vec3 pivot=(modelMatrix*vec4(centre,1.)).xyz;
   vSeed=dot(pivot,vec3(.832,.613,.147));
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }
`;
const fs=`
 precision highp sampler3D;
 uniform sampler3D uFlue;
 uniform float uTime,uWidth,uBlue,uFlow;
 varying vec3 vQ,vEye;
 varying float vSeed;
 void main(){
    vec3 d=normalize(vQ-vEye);
    vec3 exitT=(sign(d)*.5-vQ)/(d+vec3(.0000001));
    float ray=max(.0,min(exitT.x,min(exitT.y,exitT.z)));
    if(ray<.00001)discard;
    float speed=mix(1.37,.87,uWidth);
    float clock=uTime*speed+vSeed;
    float side=uWidth*1.72+.729;
    vec3 air=vec3(.052*cos(clock*1.12),-clock*.94,.063*sin(clock*.417));
    float count=clamp(ceil(ray*(22.+14.*uWidth)),12.,43.);
    float dx=ray/count;
    vec3 a=vQ+.5*dx*d;
    vec3 sum=vec3(0.);
    float trans=1.;
    float drag=sin(clock*3.11)*.042+cos(clock*4.42)*.024;
    for(int j=0;j<43;j++){
      if(float(j)>=count||trans<.005)break;
      vec3 p=a+d*(dx*float(j));
      float h=p.y+.5;
      if(h<.019||h>.982)continue;
      float pulse=sin(clock*6.73-h*5.79+p.z*8.)*.032+drag;
      vec3 uv=p*vec3(.862,.604,side)+air;
      vec2 f=texture(uFlue,uv).rg-.5;
      vec2 w=texture(uFlue,uv*vec3(1.72,.741,1.33)+vec3(.16*f.x,.147*f.y,.23*f.y)).rg-.5;
      vec2 whirl=texture(uFlue,vec3(p.x+p.z*.128,h*.722+air.y*1.67,p.z*side)*1.77+vec3(.29*f.y,.228*f.x,.133*w.y)).rg-.5;
      vec2 xy=p.xz+(f*.449+w*.334)*(.19+h)+vec2(h*.083*cos(h*8.24-clock*3.161),.032*h*sin(clock*4.112));
      float run=h*.99+.078*sin(clock*3.1+p.z*15.)-pulse;
      float radius=.249+.076*uWidth-.259*run;
      float r=length(vec2(xy.x,max(0.,abs(xy.y)-.301*uWidth)*mix(.974,1.86,uWidth)));
      float k=radius-r+.281*f.y+.138*w.y+.131*whirl.x;
      float blend=smoothstep(.016,.118,h)*(1.-smoothstep(.664,.946,h));
      float thin=clamp(.63-1.21*h+.475*f.y+.891*w.x+.618*whirl.y,.0,1.);
      float sheet=exp(-117.3*(k-.056)*(k-.056))*(.528+1.14*thin);
      float glowing=smoothstep(-.038,.039,k)*(.39+.61*sheet)*(.157+.896*thin);
      float flicker=smoothstep(-.25,.21,.34*f.y+.32*w.x+whirl.y+.17-.32*h);
      float fine=clamp(.484+w.x*1.286+whirl.y*1.129,.0,1.);
      float edge=1.-smoothstep(.405,.499,max(abs(p.x),abs(p.z)));
      float emission=glowing*blend*edge*mix(.35,1.,flicker);
      float temp=clamp(.027+.7*thin+.22*fine+.29*sheet-.69*h,.0,1.);
      vec3 colour=mix(vec3(1.59,.097,.016),vec3(3.88,1.022,.103),smoothstep(.0,.667,temp));
      colour=mix(colour,vec3(6.18,3.63,1.17),smoothstep(.53,1.,temp));
      vec3 alcohol=mix(vec3(.069,.378,1.16),vec3(.29,1.23,2.08),temp);
      colour=mix(colour,alcohol,uBlue);
      float opacity=1.-exp(-emission*dx*(5.22-.76*uWidth));
      sum+=trans*opacity*colour;
      trans*=1.-opacity*.91;
    }
    gl_FragColor=vec4(sum*uFlow,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
 }
`;
// The reading room already has a full-size I12 firebox. The interactive
// grate supplies the positions of actual splits in its four logs. Both
// objects share one bed and one draft control, regardless of load order.
const stoves=new WeakMap();
function stove(shared){
  if(stoves.has(shared))return stoves.get(shared);
  const width=144,height=48;
  const data=new Uint8Array(width*height*4);
  const map=new T.DataTexture(data,width,height,T.RGBAFormat);
  map.name='Charred oak / ignition sites';
  map.minFilter=map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  const ends=Array.from({length:8},()=>new T.Vector4(0,0,0,0));
  const state={heat:shared.uDraft||U(1.),bed:U(map),wood:U(ends)};
  state.seed=(logs,wood=[])=>{
    wood.forEach((v,j)=>ends[j].fromArray(v));
    seedBed(data,width,height,logs,wood);
    map.needsUpdate=true;
  };
  // Before the furniture streams in, retain a small fire on the base grate.
  state.seed([[-.36,-.05,.179,.59,.129,.88],[.067,.04,.192,.43,.151,.94],[.46,-.08,.14,.33,.093,.86]]);
  // A streamed field can be promoted while the fire is visible. Follow
  // the original's lifetime instead of disposing the bed on that swap.
  function release(event){
    event.target.removeEventListener('dispose',release);
    if(event.target!==shared.uFlue.value)shared.uFlue.value.addEventListener('dispose',release);
    else map.dispose();
  }
  shared.uFlue.value.addEventListener('dispose',release);
  stoves.set(shared,state);
  return state;
}

function readingFire(o,shared,c,s){
  let root=o;
  while(root&&!root.userData.uid)root=root.parent;
  if(root?.userData.uid!=='M1936'&&!/combustion[ _]above[ _]the[ _]andirons/.test(o.name))return null;
  const orig=o.material,prior=o.visible,site=stove(shared);
  const mat=new T.ShaderMaterial({name:'Embers / banked oak',
    uniforms:{uDraft:site.heat,uBed:site.bed,uWood:site.wood,uTime:shared.uTime,uFlue:shared.uFlue,centre:U(c),extent:U(s)},
    side:T.FrontSide,transparent:true,depthWrite:false,blending:T.CustomBlending,
    blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
    vertexShader:hearthVS,fragmentShader:hearthFS});
  o.material=mat;o.visible=true;
  return ()=>{o.visible=prior;o.material=orig;mat.dispose()};
}
export function burning(o,shared,forge=false,grate=null){
  const orig=o.material,prior=o.visible,src=o.geometry;
  if(!src.boundingBox)src.computeBoundingBox();
  const c=src.boundingBox.getCenter(new T.Vector3()),s=src.boundingBox.getSize(new T.Vector3());
  if(!forge&&/oak/.test(orig.name)){
    const restore=readingFire(o,shared,c,s);
    if(restore)return restore;
  }
  if(forge){
    // Each small brazier is anchored to its own animated socket. The new
    // integrator replaces the opaque flame hull, including its white corners.
    s.x*=1.38;s.y*=1.203;s.z*=1.03;c.y+=s.y*.086;
    const box=new T.BoxGeometry(s.x,s.y,s.z).translate(c.x,c.y,c.z);
    box.userData.dynamicSurface=true;o.geometry=box;
  }
  const wide=!!grate||/oak/.test(orig.name);
  const mat=new T.ShaderMaterial({name:'Embers / '+orig.name,
    uniforms:{uFlow:U(forge?.57:/Heated gas/.test(orig.name)?.344:/oak/.test(orig.name)?.685:.85),uTime:shared.uTime,uFlue:shared.uFlue,centre:U(c),extent:U(s),
      uFender:U(grate==='fender'?1.:0.),uWidth:U(forge?.46:.0),uBlue:U(/Heated gas/.test(orig.name)?.74:0.)},
    side:T.FrontSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:vp,fragmentShader:wide?pileFS:fs});
  o.material=mat;o.visible=true;
  return ()=>{o.visible=prior;o.material=orig;if(forge){o.geometry.dispose();o.geometry=src}mat.dispose()};
}
// Keep the actual lattice for picking. It carries the same handle, pivot,
// falloff lamp and mechanical stop as the original grate. Combustion is a
// continuous participating medium inside its bounding volume.
const dormant=new T.MeshBasicMaterial({visible:false});
export function grate(g,look){
 if(g.kind!=='fire'&&g.kind!=='embers')return;
 const m=g.m; m.material=dormant;
 if(g.extra==='reading'&&g.key==='hearth02'){
    const site=stove(look.uniforms);
    if(g.fuel?.length)site.seed(g.fuel,g.logs);
    g.heat=site.heat;g.bed=1.;g.heat.value=g.bed;
    return;
 }
 const coals=m.geometry.boundingBox;
 const s=coals.getSize(new T.Vector3()),c=coals.getCenter(new T.Vector3());
 const ref=g.extra==='greathearth'||g.extra==='reading'||g.extra==='cottage';
 const span=Math.max(s.x,s.z),depth=Math.max(.23,Math.min(s.x,s.z));
 const size=new T.Vector3(depth*1.38,s.y*(ref?1.03:1.211),span*1.136);
 c.y=coals.min.y+size.y*.47;
 const f=new T.Mesh(new T.BoxGeometry(size.x,size.y,size.z),dormant);
 if(s.x>s.z)f.rotation.y=Math.PI*.5;
 f.position.copy(c);f.name='Burning embers / '+g.key;
 burning(f,look.uniforms,false,ref?'fender':'grate');
 f.material.uniforms.uFlow.value=ref?.284:.947;
 g.heat=f.material.uniforms.uFlow;
 g.bed=ref?.284:.947;
 m.add(f);
 m.userData.flue=f;
}
