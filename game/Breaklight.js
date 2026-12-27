import * as T from 'three';
import {transfer,unpackPlane} from './Transfer.js';

// Measured maximum of west.hdr in the campus basis, not a screen-space flare.
// Orthographic distances baked through the stone shell and all the courtyards.
const ray=new T.Vector3(-.36388078,.14139253,-.92065136);
const heading=new T.Vector3(-.444,.31,-.878);
const glsl=`
uniform highp sampler2DShadow uLastSun;
uniform vec3 uSunRay;
uniform vec2 uSunScale;
float seenSun(vec2 uv,float r){
  return texture(uLastSun,vec3(uv,clamp((r+240.)*(128./65535.),0.,1.)));
}
float lastSun(vec3 p,vec3 N){
  float fade=uSunScale.y;
  if(fade<.002||p.y< -3.)return 1.;
  float angle=dot(N,uSunRay);
  if(angle<-.13)return 1.;
  vec3 east=vec3(.92999445,0.,-.36757356),up=vec3(.05197216,.98995361,.13149427);
  float texel=324.*uSunScale.x;
  vec3 pt=p+N*texel*(.87-.7*max(0.,angle));
  vec2 st=vec2(dot(east,pt)-11.,dot(up,pt)-90.)/vec2(324.,216.);
  float at=dot(uSunRay,pt);
  float influence=(1.-smoothstep(.421,.496,max(abs(st.x),abs(st.y))))*(1.-smoothstep(158.,216.,abs(at)));
  if(influence<=.001)return 1.;
  vec2 uv=st+.5;
  vec2 slope=vec2(dot(east,N),dot(up,N))/max(.21,angle);
  float bias=.012+texel*(.23+.41*(1.-angle));
  float front=at+bias;
  float v=seenSun(uv,front);
  // Estimate blocker separation with three hardware depth comparisons.
  // Every tap is bilinearly filtered *after* comparison, never before it.
  float nearGap=seenSun(uv,front+.385),midGap=seenSun(uv,front+2.88),farGap=seenSun(uv,front+11.);
  float width=1.03+(1.-nearGap)*.52+(1.-midGap)*.79+(1.-farGap)*1.04;
  vec2 arm=vec2(.834,.552);
  float sum=v*1.25;
  for(int j=0;j<8;j++){
    vec2 offset=arm*width*sqrt((float(j)+.43)/8.);
    float corr=clamp(texel*dot(slope,offset),-.243,.243);
    sum+=seenSun(uv+offset*uSunScale.x*vec2(1.,1.5),front-corr);
    arm=mat2(-.737369,.67549,-.67549,-.737369)*arm;
  }
  v=sum*(1./9.25);
  float tint=mix(.18,4.32,v);
  return mix(1.,tint,fade*influence);
}
`;
const token='getDirectionalLightInfo( directionalLight, directLight );';
const lightSource=T.ShaderChunk.lights_fragment_begin;
const angular=lightSource.replace(token,token+`
  if(dot(directLight.direction,mat3(viewMatrix)*uSunRay)>.984){
    directLight.color*=lastSun(vCampus,nonPerturbedNormal*mat3(viewMatrix));
  }
`);
export function placeSun(s){
  if(!s.uniforms.uLastSun||angular===lightSource)return;
  s.fragmentShader=glsl+s.fragmentShader.replace('#include <lights_fragment_begin>',angular);
}
export async function lastLight(campus,renderer,streaming){
  let closed=false;
  const enabled=renderer.capabilities.maxTextures>=15;
  const full=renderer.capabilities.maxTextureSize>=6144;
  async function read(hd){
    const {raw}=await unpackPlane(campus.url('lighting/breaklight'+(hd?'':'-half')+'.ray'),false);
    const w=hd?6144:3072,h=w*2/3;
    if(raw.byteLength!==w*h*2)throw Error('Truncated sunlight atlas');
    const t=new T.DataTexture(new Uint16Array(raw),w,h,T.DepthFormat,T.UnsignedShortType);
    t.internalFormat='DEPTH_COMPONENT16';
    t.compareFunction=T.GreaterEqualCompare;
    t.generateMipmaps=false;t.magFilter=t.minFilter=T.LinearFilter;
    t.name='Sunset occlusion';t.needsUpdate=true;
    if(streaming&&hd){
      try{await transfer(renderer,t,()=>closed)}
      catch(e){t.dispose();throw e}
    }else renderer.initTexture(t);
    return t;
  }
  const active=enabled&&!(new URL(location.href).searchParams.has('audit')&&new URL(location.href).searchParams.has('flatSun'));
  const sky=active?await read(!streaming&&full):null;
  const values=sky?{uLastSun:{value:sky},uSunRay:{value:ray},uSunScale:{value:new T.Vector2(1/sky.image.width,1)}}:{};
  return {
    values,position:active?ray:heading,
    update(outdoors,dusk){
      if(active)values.uSunScale.value.y=outdoors*(1.-T.MathUtils.smoothstep(dusk,.43,.923));
    },
    async promote(){
      if(!active||!full||values.uLastSun.value.image.width===6144)return;
      const t=await read(true),old=values.uLastSun.value;
      values.uLastSun.value=t;values.uSunScale.value.x=1/t.image.width;old.dispose();
    },
    dispose(){closed=true;values.uLastSun?.value.dispose()}
  };
}
