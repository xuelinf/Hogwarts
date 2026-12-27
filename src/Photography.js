/** Linear HDR pipeline. Camera-space contact shading supplements baked visibility on moving details. */
import * as T from 'three';
import {Temporal,integration} from '../game/Temporal.js';
import {sheen} from '../game/Equinox.js';
import {mistResolve} from './Mist.js';

const U=value=>({value});
const vertexShader=`varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;
function screen(fragmentShader,uniforms,toneMapped=false) {
  return new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,depthTest:false,depthWrite:false,toneMapped,blending:T.NoBlending});
}
const reduce=`
  varying vec2 vUv;
  uniform sampler2D src;
  uniform vec2 unit;
  uniform float threshold;
  vec3 tap(vec2 o){
    vec3 c=max(vec3(0.),texture2D(src,vUv+o*unit).rgb);
    float l=max(c.r,max(c.g,c.b));
    if(threshold>0.) c*=smoothstep(threshold*.21,threshold*1.22,l)*min(1.,5./max(1.,l));
    return c;
  }
  void main(){
    vec3 a=tap(vec2(-1.,-1.))+tap(vec2(1.,-1.))+tap(vec2(-1.,1.))+tap(vec2(1.,1.));
    vec3 b=tap(vec2(-2.,0.))+tap(vec2(2.,0.))+tap(vec2(0.,2.))+tap(vec2(0.,-2.));
    vec3 c=tap(vec2(-2.,-2.))+tap(vec2(2.,-2.))+tap(vec2(2.,2.))+tap(vec2(-2.,2.));
    gl_FragColor=vec4(a*.125+b*.0625+c*.03125+tap(vec2(0.))*.125,1.);
  }
`;
const reconstruct=`
 varying vec2 vUv;
 uniform sampler2D depth;
 uniform vec2 ndc;
 uniform vec2 clip;
 uniform vec2 unit;
 float distAt(vec2 tc){
    float z=texture2D(depth,tc).x;
    return clip.x/(1.-z*(1.-clip.x/clip.y));
 }
 vec3 pointAt(vec2 tc){
    float d=distAt(tc);
    return vec3((tc*2.-1.)*ndc,-1.)*d;
 }
`;
const occlusion=reconstruct+`
 uniform float pixels;
 uniform float quality;
 uniform vec2 invRes;
 uniform float strength;
 void main(){
    vec2 texel=(floor(vUv/unit)+.5)*unit;
    vec3 P=pointAt(texel);
    float z=-P.z;
    if(z>720.||z<.07){gl_FragColor=vec4(1.,0.,0.,1.);return;}
    vec2 dx=vec2(unit.x,0.),dy=vec2(0.,unit.y);
    vec3 r=pointAt(texel+dx)-P,l=P-pointAt(texel-dx);
    vec3 t=pointAt(texel+dy)-P,b=P-pointAt(texel-dy);
    vec3 N=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
    float R=clamp(.068+.033*z,.084,8.2);
    float pix=clamp(R*pixels/z,4.,64.*quality);
    float seed=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    float rot=seed*6.283185;
    vec2 v=vec2(cos(rot),sin(rot));
    mat2 golden=mat2(-.737369,.675490,-.675490,-.737369);
    float sum=0.;
    float bias=max(.00025,z*.00019);
    for(int j=0;j<16;j++){
       float k=(float(j)+seed)*.0625;
       float radius=1.4+pix*k*k;
       vec2 tc=texel+unit*floor(v*radius+.5);
       vec3 delta=pointAt(tc)-P;
       float d2=max(dot(delta,delta),.00000001);
       float val=max(0.,(dot(delta,N)-bias)*inversesqrt(d2)-.036);
       sum+=val*max(0.,1.-d2/(R*R));
       v=golden*v;
    }
    float amb=exp(-strength*sum*.159);
    gl_FragColor=vec4(amb,0.,0.,1.);
 }
`;
const colourGrade=`
    #include <tonemapping_fragment>
    vec3 col=gl_FragColor.rgb;
    float lum=dot(col,vec3(.2126,.7152,.0722));
    col=mix(vec3(lum),col,saturation);
    col=.18*pow(max(col/.18,vec3(.00001)),vec3(contrast));
    gl_FragColor=vec4(clamp(col,0.,1.),1.);
    #include <colorspace_fragment>
    #include <dithering_fragment>
`;
const display=`
 varying vec2 vUv;
 #include <common>
 #include <dithering_pars_fragment>
 uniform sampler2D image;
 uniform float saturation,contrast;
 void main(){
    gl_FragColor=vec4(texture2D(image,vUv).rgb,1.);
    ${colourGrade}
 }
`;
const finish=reconstruct+mistResolve+`
 #include <common>
 #include <dithering_pars_fragment>
 uniform sampler2D image;
 uniform sampler2D m0,m1,m2,m3,m4;
 uniform sampler2D ambient;
 uniform vec2 invAO;
 uniform float halation,contrast,saturation,corner;
 uniform vec3 balance;
 uniform float focus,aperture,sensor;
 uniform bool lens,linearPass;
 ${integration}
 ${sheen}
 float normBlur(vec2 tc) {
    float d=distAt(tc);
    return min(.018,abs(d-focus)*aperture/max(.0001,d));
 }
 vec3 sampleLens(vec2 tc) {
    vec3 centre=texture2D(image,tc).rgb;
    float blur=normBlur(tc);
    if(blur<unit.x*1.23)return centre;
    vec2 a=vec2(1.,0.);
    mat2 spin=mat2(-.737369,.675490,-.675490,-.737369);
    float w=1.;
    for(int i=0;i<28;i++){
       float f=sqrt((float(i)+.5)/28.);
       vec2 q=tc+a*vec2(1.,unit.y/unit.x)*blur*f*.52;
       float b=normBlur(q);
       float v=smoothstep(blur*f*.5,blur*f,b+unit.x);
       centre+=min(texture2D(image,q).rgb,vec3(6.))*v;
       w+=v;
       a=spin*a;
    }
    return centre/w;
 }
 float softAO(vec2 tc,float z){
    vec2 p=(floor(tc/invAO)+.5)*invAO;
    float a=0.,w=0.;
    for (int x=-1;x<=1;++x)for(int y=-1;y<=1;++y){
      vec2 j=vec2(float(x),float(y)),t=p+j*invAO;
      float d=abs(distAt(t)-z);
      vec2 off=(t-tc)/invAO;
      float q=exp2(-.83*dot(off,off)-d*114./max(.13,z));
      a+=texture2D(ambient,t).r*q;
      w+=q;
    }
    return (a+.03)/(w+.03);
 }
 void main(){
    vec2 v=vUv;
    vec4 scene=texture2D(image,v);
    vec3 c=lens?sampleLens(v):scene.rgb;
    float d=distAt(v);
    float occ=d<720.?softAO(v,d):1.;
    if(wetStrength>.01&&d<61.){
       float wet=1.-scene.a;
       if(wet>.016)c=glancing(c,v,d,min(wet,.945));
    }
    c=max(c,vec3(0.));
    c*=mix(occ,1.,smoothstep(.14,.72,max(c.r,max(c.g,c.b))));
    vec3 glow=texture2D(m0,v).rgb*.14+texture2D(m1,v).rgb*.20+texture2D(m2,v).rgb*.28+texture2D(m3,v).rgb*.264+texture2D(m4,v).rgb*.116;
    if(useMist){vec4 mist=scatterAt(v,d,scene.a-1.);c=c*(1.-mist.a)+mist.rgb;}
    c+=glow*halation;
    float falloff=dot(v-.5,v-.5);
    c*=balance*max(.61,1.-corner*falloff*falloff);
    gl_FragColor=vec4(c,1.);
    if(linearPass){
       gl_FragColor=vec4(accumulate(c,v),d);
       return;
    }
    ${colourGrade}
 }
`;
function buffer(type=T.HalfFloatType) {
  return new T.WebGLRenderTarget(1,1,{type,depthBuffer:false,generateMipmaps:false});
}
export class Photography {
  constructor(renderer,{samples=4}={}) {
    if(!renderer.extensions.has('EXT_color_buffer_float')) throw new Error('HDR 预览需要支持浮点颜色附件的 WebGL 2 环境。');
    this.renderer=renderer;
    this.main=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,samples:Math.min(renderer.capabilities.maxSamples,samples),depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)});
    this.maps=Array.from({length:5},()=>buffer());
    this.vis=buffer(T.UnsignedByteType);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
    const shared={
      depth:U(this.main.depthTexture),clip:U(new T.Vector2()),ndc:U(new T.Vector2()),unit:U(new T.Vector2()),
    };
    this.stats={};this.mist=null;
    this.temporal=new Temporal(renderer);
    this.blend=screen(reduce,{src:U(null),unit:U(new T.Vector2()),threshold:U(.64)});
    this.shade=screen(occlusion,{...shared,pixels:U(1),strength:U(.98),quality:U(1),invRes:U(new T.Vector2())});
    const bands=Object.fromEntries(this.maps.map((x,i)=>['m'+i,U(x.texture)]));
    this.finish=screen(finish,{...shared,...bands,
        useMist:U(false),mistTex:U(null),invMist:U(new T.Vector2()),
        image:U(this.main.texture),ambient:U(this.vis.texture),invAO:U(new T.Vector2()),
        halation:U(.178),corner:U(.86),contrast:U(1.078),saturation:U(.919),balance:U(new T.Vector3(1.008,1.,.983)),
        eyeMatrix:U(new T.Matrix4()),wetGrain:U(null),wetStrength:U(0),
        ...this.temporal.uniforms,linearPass:U(false),lens:U(false),focus:U(4.5),aperture:U(.007),sensor:U(36)
    },true);
    const {saturation,contrast}=this.finish.uniforms;
    this.display=screen(display,{image:U(null),saturation,contrast},true);
    this.finish.dithering=this.display.dithering=true;
    this.quad=new T.Mesh(g,this.finish);
    this.quad.frustumCulled=false;
    this.cam=new T.OrthographicCamera(-1,1,1,-1,0,1);
    this.setSize(1,1);
  }
  setSize(w,h) {
    w=Math.max(1,w|0);h=Math.max(1,h|0);
    this.width=w;this.height=h;
    this.main.setSize(w,h);
    const f=this.finish.uniforms;
    f.unit.value.set(1/w,1/h);
    let over=w>2400?.67:.78;
    this.vis.setSize(Math.ceil(w*over),Math.ceil(h*over));
    f.invAO.value.set(1/this.vis.width,1/this.vis.height);
    this.shade.uniforms.quality.value=T.MathUtils.clamp(w/1728,1,2.);
    for(const rt of this.maps){
      w=Math.max(1,Math.floor(w*.5));h=Math.max(1,Math.floor(h*.5));rt.setSize(w,h);
    }
  }
  lens(shot,enabled) {
    const u=this.finish.uniforms;
    u.lens.value=!!enabled;
    if(!shot)return;
    const f=shot.lens*.001,A=f/Math.max(1.,shot.fstop||5.6),d=Math.max(.1,shot.focus??6.);
    u.focus.value=d;u.aperture.value=A*f/((d-f)*.036);
  }
  /** Stratified 3x3 integration in linear HDR. The centred pass supplies depth and focus. */
  still(scene,camera,output=null) {
    const r=this.renderer;
    this.temporal.reset();
    const sum=buffer();sum.setSize(this.width,this.height);
    const add=screen(`varying vec2 vUv;uniform sampler2D src;
        void main(){gl_FragColor=texture2D(src,vUv)*(1./9.);}`,{src:U(this.main.texture)});
    Object.assign(add,{transparent:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendEquation:T.AddEquation});
    const cm=camera.projectionMatrix,inv=camera.projectionMatrixInverse,old=cm.clone(),oldInv=inv.clone();
    const auto=r.autoClear,bg=r.getClearColor(new T.Color()),alpha=r.getClearAlpha(),target=r.getRenderTarget();
    try{
      r.setRenderTarget(sum);r.setClearColor(0,0);r.clear();r.setClearColor(bg,alpha);
      const samples=[[-1,0],[0,1],[1,-1],[-1,1],[1,0],[0,-1],[-1,-1],[1,1],[0,0]];
      for(const [x,y] of samples){
        cm.elements[8]=old.elements[8]+(2*x/3)/this.width;
        cm.elements[9]=old.elements[9]+(2*y/3)/this.height;
        inv.copy(cm).invert();
        this.optics?.frame(this.main,camera);
        try {
          r.autoClear=true;r.setRenderTarget(this.main);r.render(scene,camera);
        } finally {
          this.optics?.finish();
        }
        this.stats.triangles=r.info.render.triangles;this.stats.calls=r.info.render.calls;
        r.autoClear=false;r.setRenderTarget(sum);this.quad.material=add;r.render(this.quad,this.cam);
      }
      r.autoClear=true;
      this._resolve(camera,sum,output);
    } finally {
      cm.copy(old);inv.copy(oldInv);
      r.setClearColor(bg,alpha);r.autoClear=auto;r.setRenderTarget(target);
      this.finish.uniforms.image.value=this.main.texture;this.blend.uniforms.src.value=null;
      add.dispose();sum.dispose();
    }
  }
  draw(scene,camera,output=null) {
    const r=this.renderer;
    const accumulate=this.temporal.begin(camera,this.main.width,this.main.height);
    try{
      this.optics?.frame(this.main,camera);
      r.setRenderTarget(this.main);r.clear();
      r.render(scene,camera);
    } finally {
      this.optics?.finish();
      if(accumulate)this.temporal.restore(camera);
    }
    this.stats.triangles=r.info.render.triangles;this.stats.calls=r.info.render.calls;
    if(!accumulate)return this._resolve(camera,this.main,output);
    this.finish.uniforms.linearPass.value=true;
    const image=this.temporal.advance(camera);
    try{
      this._resolve(camera,this.main,image);
    } finally {
      this.finish.uniforms.linearPass.value=false;
    }

    this.display.uniforms.image.value=image.texture;
    this.quad.material=this.display;
    r.setRenderTarget(output);r.render(this.quad,this.cam);
  }
  _resolve(camera,input,output) {
    const r=this.renderer;
    this.finish.uniforms.image.value=input.texture;
    const run=(shader,target)=>{
      this.quad.material=shader;
      r.setRenderTarget(target);
      r.render(this.quad,this.cam);
    };
    const P=camera.projectionMatrix.elements;
    const shared=this.finish.uniforms;
    shared.eyeMatrix.value.copy(camera.matrixWorld);
    shared.ndc.value.set(1/P[0],1/P[5]);
    shared.clip.value.set(camera.near,camera.far);
    this.shade.uniforms.pixels.value=this.height*P[5]*.5;
    shared.useMist.value=false;
    this.mist?.project(camera,this.main,shared,run);
    run(this.shade,this.vis);
    let prev=input;
    const q=this.blend.uniforms;
    for(const rt of this.maps) {
      q.src.value=prev.texture;
      q.unit.value.set(1/prev.width,1/prev.height);
      q.threshold.value=prev===input?.78/Math.max(.1,r.toneMappingExposure):0;
      run(this.blend,rt);prev=rt;
    }
    run(this.finish,output);
  }
  dispose() {
    this.temporal.dispose();this.display.dispose();
    this.main.dispose();this.vis.dispose();for(const rt of this.maps)rt.dispose();
    this.shade.dispose();this.blend.dispose();this.finish.dispose();this.quad.geometry.dispose();
  }
}
