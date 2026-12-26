/** Volumes use the original emitter meshes. Lake captures mirror the current scene at the current eye. */
import * as T from 'three';
const U=value=>({value});
export const noise=`
float hash31(vec3 p3){
 p3=fract(p3*.1031); p3+=dot(p3,p3.zyx+31.32);
 return fract((p3.x+p3.y)*p3.z);
}
float n3(vec3 p){
 vec3 i=floor(p); vec3 f=fract(p); f=f*f*(3.-2.*f);
 vec2 u=vec2(0.,1.);
 float a=mix(mix(hash31(i+u.xxx),hash31(i+u.yxx),f.x),mix(hash31(i+u.xyx),hash31(i+u.yyx),f.x),f.y);
 float b=mix(mix(hash31(i+u.xxy),hash31(i+u.yxy),f.x),mix(hash31(i+u.xyy),hash31(i+u.yyy),f.x),f.y);
 return mix(a,b,f.z);
}
float fbm(vec3 p){return n3(p)*.584+n3(p*2.28+.63)*.278+n3(p*4.64-5.4)*.138;}
`;
export function makeVolume(o,shared) {
  const m=o.material, name=m.name;
  const smoke=/woodsmoke|vapour/.test(name);
  const fire=/brazier|oak|air -?\d|Heated gas|pitch/.test(name);
  if(!smoke&&!fire) return null;
  if (!o.geometry.boundingBox)o.geometry.computeBoundingBox();
  const b=o.geometry.boundingBox,c=b.getCenter(new T.Vector3()),s=b.getSize(new T.Vector3());
  const mix=/oak/.test(name)?.34:.15;
  const boiler=/Heated gas/.test(name);
  const jet=/vapour/.test(name);
  const original=o.visible;
  const material=new T.ShaderMaterial({
    uniforms:{uTime:shared.uTime,centre:U(c),extent:U(s),uWidth:U(mix),uCool:U(boiler?.65:0),uSteam:U(jet?1:0)},
    name:'Atmosphere · '+name,side:T.FrontSide,transparent:true,depthWrite:false,
    blending:smoke?T.NormalBlending:T.AdditiveBlending,
    vertexShader:`
     uniform vec3 centre,extent;varying vec3 vLocal;varying vec3 vEye;varying float vSeed;
     void main(){
       vLocal=(position-centre)/extent;
       vEye=((inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz-centre)/extent;
       vSeed=dot(modelMatrix[3].xyz,vec3(.832,.613,.14));
       gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
     }`,
    fragmentShader:noise+`
     uniform float uTime,uWidth,uCool,uSteam;
     varying vec3 vLocal;varying vec3 vEye;varying float vSeed;
     void main(){
       vec3 d=normalize(vLocal-vEye);
       vec3 exitT=(sign(d)*.5-vLocal)/d;
       float lengthT=max(0.,min(exitT.x,min(exitT.y,exitT.z)));
       float tick=uTime*1.25+vSeed;
       float stepL=lengthT/24.;
       float phase=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))));
       vec3 accum=vec3(0.);float density=0.;
       for(int i=0;i<24;i++){
         vec3 p=vLocal+d*((float(i)+phase)*stepL);
         float h=clamp(p.y+.5,0.,1.);
    `+(smoke?`
         float t=tick*.22;
         vec3 q=p;
         q.x+=.067*sin(10.*h-t*2.)+.096*sin(7.*h-t*2.5)*h;
         q.z+=.052*sin(h*9.7-t*2.4);
         vec3 flow=vec3(q.x*4.7,q.y*3.4-t,q.z*4.7);
         vec2 eddy=vec2(n3(flow+vec3(.5,.61,1.6)),n3(flow.zyx-.77))-.5;
         q.xz+=eddy*.24;
         float width=mix(.124,.31,h);
         float r0=length(q.xz);
         float r1=length(q.xz+vec2(.129,-.063));
         float r2=length(q.xz+vec2(-.133,.104));
         float profile=min(r0,min(r1*1.5,r2*1.23));
         float plume=1.-smoothstep(.012,width,profile);
         float turb=fbm(q*vec3(9.,5.,9.)+vec3(.5,-t*1.45,1.43));
         float gate=(1.-smoothstep(.21,.886,h))*smoothstep(.02,.135,h);
         float gas=smoothstep(.349,.706,turb)*plume*gate;
         density+=gas*stepL*mix(.71,1.13,uSteam);
       }
       gl_FragColor=vec4(mix(vec3(.146,.172,.22),vec3(.21,.225,.21),uSteam),clamp(density,0.,.55));
    `:`
         vec3 q=p*vec3(4.6,2.5,4.6)+vec3(2.12,-tick*1.48,.2);
         float v=fbm(q*1.85+vec3(.23,0.,vSeed));
         float folds=fbm(q*vec3(3.2,1.74,3.83)+v*4.);
         p.x+=h*(v-.5)*.46;
         p.z+=h*.077*sin(tick*4.+p.y*12.);
         float r=length(vec2(p.x,(abs(p.z)>.036?sign(p.z)*max(0.,abs(p.z)-uWidth*.55):0.)));
         float shape=(1.-h)*(.190+uWidth*.38)-r-(v-.439)*.39+(folds-.48)*.32;
         float fall=smoothstep(.006,.072,h)*(1.-smoothstep(.71,.975,h));
         float a=smoothstep(.003,.064,shape)*fall*(.06+v*.68+folds*.56)*smoothstep(.26,.62,folds);
         vec3 base=mix(vec3(.91,.253,.068),vec3(3.18,1.32,.43),smoothstep(.054,.18,shape));
         base=mix(base,vec3(4.,2.54,1.32),smoothstep(.16,.31,shape));
         accum+=base*a*stepL*5.0;
       }
       gl_FragColor=vec4(mix(accum,accum.bgr,uCool),1.);
    `)+`
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
     }`
  });
  o.visible=true;o.material=material;
  return ()=>{o.visible=original;o.material=m;material.dispose();};
}

export function makeWater(renderer,shared,sky) {
  let ready=false;
  const target=new T.WebGLRenderTarget(768,432,{type:T.HalfFloatType,depthBuffer:true,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
  target.texture.name='Loch · reflected geometry';
  const mirror=new T.PerspectiveCamera();
  const projection=new T.Matrix4();
  const objs=new Set();
  const active=U(0);
  const fragment=sky+noise+`
   varying vec3 vPoint;
   varying vec3 vSlope;
   uniform sampler2D uMirror;
   uniform mat4 uReflect;
   uniform float uTime,uReflecting;
   vec2 comb(vec2 x,float t) {
     vec2 wind=vec2(.819,.574);
     vec2 v=vec2(dot(wind,x),dot(vec2(-wind.y,wind.x),x));
     float fall=length(fwidth(v));
     float a=n3(vec3(v*vec2(.68,1.78)-vec2(t*.14,0.),t*.081));
     float b=n3(vec3(v*vec2(2.34,5.45)+a-vec2(0.,t*.3),t*.17));
     float c=n3(vec3(v*vec2(6.51,21.9)+b+vec2(0.,t*.43),t*.24));
     float cut=1.-smoothstep(.025,.48,fall);
     return vec2((a-.5)*.061+(b-.5)*.081*cut,(a-.5)*.102+(b-.5)*.096+(c-.5)*.114*cut);
   }
   void main(){
     vec3 v=cameraPosition-vPoint;
     float dist=length(v);
     v/=max(.0001,dist);
     vec2 slopes=comb(vPoint.xz,uTime);
     float radius=smoothstep(180.,920.,dist);
     vec3 n=normalize(vec3(slopes.x,1.,slopes.y)+vSlope*.42);
     float fresnel=.039+.917*pow(1.-clamp(dot(v,n),0.,1.),4.84);
     vec3 ray=reflect(-v,n);
     vec3 farSky=daylight(vec3(ray.x,max(ray.y,.002),ray.z));
     vec4 uv0=uReflect*vec4(vPoint.x,0.,vPoint.z,1.);
     vec2 uv=uv0.xy/max(.00001,uv0.w)*.5+.5;
     uv+=vec2(n.x*.24,n.z*.46)*clamp(dist*.043,.19,1.);
     vec2 edge=min(uv,1.-uv);
     float valid=smoothstep(.001,.038,min(edge.x,edge.y))*uReflecting;
     vec3 refl=texture2DLodEXT(uMirror,clamp(uv,.001,.999),.19+radius*1.45).rgb;
     refl=mix(farSky,refl,valid);
     vec3 peat=mix(vec3(.018,.033,.043),vec3(.005,.012,.019),uTwilight);
     vec3 outC=mix(peat,refl,clamp(.144+fresnel*.73,0.,1.));
     float vapor=n3(vec3(vPoint.xz*.014-uTime*.0023,13.27))*.7+.3;
     vec3 haze=mix(vec3(.256,.283,.35),vec3(.074,.093,.155),uTwilight);
     outC=mix(outC,haze,clamp((1.-exp(-dist*.00112))*vapor*.68+.075*radius,0.,.68));
     gl_FragColor=vec4(outC,1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
   }`;
  function attach(o) {
    const prior=o.material;
    const mat=new T.ShaderMaterial({
     uniforms:{...shared,uMirror:U(target.texture),uReflect:U(projection),uReflecting:active},
     vertexShader:`
      #include <common>
      #include <morphtarget_pars_vertex>
      varying vec3 vPoint;varying vec3 vSlope;
      void main(){
        #include <begin_vertex>
        #include <morphtarget_vertex>
        vPoint=(modelMatrix*vec4(transformed,1.)).xyz;
        vSlope=mat3(modelMatrix)*normal;
        gl_Position=projectionMatrix*viewMatrix*vec4(vPoint,1.);
      }`,fragmentShader:fragment,side:T.DoubleSide,name:prior.name
    });
    objs.add(o);o.material=mat;
    return ()=>{o.material=prior;objs.delete(o);mat.dispose();};
  }
  function capture(scene,camera,width=960,height=540,culler=null) {
    if(!objs.size||camera.position.y<0)return;
    const prev=renderer.getRenderTarget();
    const d=camera.getWorldDirection(new T.Vector3());
    mirror.position.copy(camera.position);mirror.position.y*=-1;
    const up=new T.Vector3(0,1,0).applyQuaternion(camera.quaternion);
    up.y*=-1; d.y*=-1;
    mirror.up.copy(up);
    mirror.lookAt(d.add(mirror.position));
    mirror.near=camera.near;mirror.far=camera.far;
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    // Overscan the planar capture so ripples at the edges never sample the border.
    const E=mirror.projectionMatrix.elements;
    E[0]*=.81; E[5]*=.81;
    mirror.updateMatrixWorld(true);
    // An oblique near plane rejects the lake bed, preserving the true water/stone intersection.
    const plane=new T.Plane(new T.Vector3(0,1,0),.022).applyMatrix4(mirror.matrixWorldInverse);
    const clip=new T.Vector4(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
    const q=new T.Vector4((Math.sign(clip.x)+E[8])/E[0],(Math.sign(clip.y)+E[9])/E[5],-1,(1+E[10])/E[14]);
    if (clip.dot(q)>.0001) {
      clip.multiplyScalar(2/clip.dot(q));
      E[2]=clip.x; E[6]=clip.y; E[10]=clip.z+1; E[14]=clip.w;
    }
    mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
    projection.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    const visibility=[];
    for(const o of objs){visibility.push(o.visible);o.visible=false;}
    const xr=renderer.xr.enabled;
    try {
      renderer.xr.enabled=false;
      target.setSize(width,height);
      culler?.update(mirror,height);
      // The level selector also updates visibility. The mirror must never sample its own render target.
      for (const o of objs)o.visible=false;
      renderer.setRenderTarget(target);renderer.clear();renderer.render(scene,mirror);
      ready=true;active.value=1;
    } finally {
      renderer.setRenderTarget(prev);renderer.xr.enabled=xr;
      let i=0;for(const o of objs)o.visible=visibility[i++];
    }
  }
  return { attach,capture,enabled(value){active.value=value&&ready?1:0;},get present(){return objs.size>0;},dispose:()=>target.dispose() };
}
