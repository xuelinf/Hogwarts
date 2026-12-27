/** Discrete volume domains from weather.py, coire.py and combustion.py.
 * Only their local density is integrated here. The uniform height haze stays in the surface shaders.
 * All ray distances stop at the actual z-buffer. Noise is sampled in metres, in world space.
 */
import * as T from 'three';
import {volume} from '../game/Radiance.js';
const U=value=>({value});
// Zone id, density per metre, texture axes, 60 s wind vector and luminosity.
const banks=[
 ['M2612',.0079,[.0145,.173,.0211],[-27.36,0,8.51],1.0],
 ['M2613',.00382,[.0145,.173,.0211],[-17.01,0,5.292],.73],
 ['M2614',.00261,[.0052,.036,.0091],[-65,-3.31,19],.698],
 ['M2615',.00163,[.0041,.0411,.0099],[-70,-4.12,27],.792],
 ['M2616',.00221,[.0072,.061,.0131],[-48,-.81,19],.716],
 ['M2617',.00209,[.0041,.042,.0083],[-54,-3.1,22],.886],
 ['M0324',.00177,[.153,.19,.167],[-.8,-6.26,2.9],.65]
];
function field(){
  const n=64,vol=new Uint8Array(n**3);
  let seed=319413;
  for(let i=0;i<vol.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    vol[i]=seed>>>24;
  }
  const t=new T.Data3DTexture(vol,n,n,n);
  t.format=T.RedFormat;t.minFilter=t.magFilter=T.LinearFilter;
  t.wrapR=t.wrapT=t.wrapS=T.RepeatWrapping;t.needsUpdate=true;
  return t;
}
const vs=`varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;
const fs=`
 varying vec2 vUv;
 uniform sampler2D zMap;
 uniform highp sampler3D grid;
 uniform mat4 invProjection,eyeToWorld;
 uniform mat4 boxes[7];
 uniform vec4 rates[7],offsets[7];
 uniform float on[7];
 uniform float uTwilight,uTime,gain;
 uniform vec2 clip;
 uniform int maxSteps;
 ${volume}
 float density(vec3 p){
   vec3 uv=fract(p);
   p=floor(p)+uv*uv*(3.-2.*uv)+.5;
   return texture(grid,p*(1./64.)).r;
 }
 float eddies(vec3 p){
   float a=density(p);
   float b=density(p*2.19+vec3(.31,.17,.68)+.23*a);
   return .566*a+.289*b+.145*density(p*4.46+.21*b);
 }
 void main(){
   vec4 camera=invProjection*vec4(2.*vUv-1.,1.,1.);
   vec3 view=normalize(camera.xyz);
   vec3 ray=mat3(eyeToWorld)*view;
   vec3 eye=eyeToWorld[3].xyz;
   float z=texture2D(zMap,vUv).x;
   float limit=clip.x/(1.-z*(1.-clip.x/clip.y))/max(.00001,-view.z);
   vec3 light=vec3(0.);
   float mass=0.;
   float shift=clamp(uTime/60.,0.,1.);
   float golden=pow(max(0.,dot(ray,normalize(vec3(-.36,.09,-.92)))),7.);
   vec3 incident=mix(vec3(.192,.227,.278)+vec3(.139,.079,.038)*golden,vec3(.061,.089,.142),uTwilight);
   float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))));
   for(int j=0;j<7;j++){
     if(on[j]<.5)continue;
     vec3 ro=(boxes[j]*vec4(eye,1.)).xyz,rd=mat3(boxes[j])*ray;
     vec3 inv=1./mix(rd,vec3(1.e-10),lessThan(abs(rd),vec3(1.e-10)));
     vec3 a=(-.5-ro)*inv,b=(.5-ro)*inv;
     vec3 i0=min(a,b),i1=max(a,b);
     float lo=max(0.,max(i0.x,max(i0.y,i0.z)));
     float hi=min(limit,min(i1.x,min(i1.y,i1.z)));
     if(hi<=lo)continue;
     float count=clamp(ceil((hi-lo)*(j<=1?.31:.125)),6.,float(maxSteps));
     float stepSize=(hi-lo)/count;
     float t=lo+stepSize*(.204+.592*jitter);
     vec3 p=(eye+ray*t+offsets[j].xyz*shift)*rates[j].xyz;
     vec3 q=ro+t*rd;
     vec3 dp=ray*stepSize*rates[j].xyz,dq=rd*stepSize;
     float scatter=0.;
     for(int n=0;n<48;++n){
       if(float(n)>=count)break;
       float h=q.y+.5;
       float edge=1.-smoothstep(.36,.5,max(abs(q.x),abs(q.z)));
       if(j==6) {
         scatter+=(.16+.8*smoothstep(.08,.91,h))*edge*(.68+.64*density(p));
       }else{
         float gradient=smoothstep(.005,.32,h)*(1.-smoothstep(.35,.925,h));
         float n0=eddies(p);
         float cloud=j<2?smoothstep(.488,.758,n0):smoothstep(.416,.708,n0);
         scatter+=edge*gradient*cloud;
       }
       p+=dp;q+=dq;
     }
     float w=scatter*stepSize*rates[j].w*gain;
     vec3 tint=j==6?vec3(.175,.113,.063):incident;
     if(j>=2&&j<=5)tint+=vec3(.065,.042,.029)*(1.-uTwilight);
     light+=w*tint*offsets[j].w;
     mass+=w;
   }
   veil(eye,ray,limit,jitter,golden,light,mass);
   float opacity=1.-exp(-mass);
   gl_FragColor=vec4(light*(opacity/max(.00001,mass)),opacity);
 }
`;
export const mistResolve=`
 uniform sampler2D mistTex;
 uniform vec2 invMist;
 uniform bool useMist;
 vec4 scatterAt(vec2 uv,float z,float leafCover) {
    vec2 p=(floor(uv/invMist-.5)+.5)*invMist;
    vec4 c=vec4(0.);float weight=0.;
    for(int k=0;k<4;++k){
       vec2 off=vec2(float(k%2),float(k/2));
       vec2 j=p+off*invMist;
       vec2 blend=max(vec2(.0),1.-abs((uv-j)/invMist));
       float m=distAt(j);
       float w=blend.x*blend.y*exp2(-abs(m-z)*24./max(z,.03));
       c+=w*texture2D(mistTex,j);weight+=w;
    }
    // A thin twig can fall between all four lower resolution depth
    // samples. Recover the local air colour only within its own coverage.
    if(leafCover>.01&&weight<.216){
      vec4 backdrop=texture2D(mistTex,uv);
      float path=clamp(z*.053,.173,.814);
      float occupancy=clamp(leafCover,0.,1.);
      float confidence=.491*(1.-smoothstep(.007,.216,weight));
      c+=backdrop*(confidence*mix(1.,path,occupancy));
      weight+=confidence;
    }
    return c/(.0004+weight);
 }
`;
export class Mist {
  constructor(campus,shared){
    this.campus=campus;this.gain=1;
    this.target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
    this.shader=new T.ShaderMaterial({
      uniforms:{...shared,zMap:U(null),grid:U(field()),invProjection:U(new T.Matrix4()),eyeToWorld:U(new T.Matrix4()),
        boxes:U(banks.map(()=>new T.Matrix4())),rates:U(banks.map(b=>new T.Vector4(...b[2],b[1]))),
        offsets:U(banks.map(b=>new T.Vector4(...b[3],b[4]))),on:U(new Float32Array(banks.length)),
        gain:U(1),clip:U(new T.Vector2()),maxSteps:U(24)},
      vertexShader:vs,fragmentShader:fs,depthTest:false,depthWrite:false,blending:T.NoBlending,toneMapped:false
    });
    this.f=new T.Frustum();this.p=new T.Matrix4();this.extent=new T.Vector3();this.box=new T.Box3();
  }
  project(camera,main,resolve,render){
    resolve.useMist.value=false;
    if(this.gain<=0)return;
    const u=this.shader.uniforms;
    this.p.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    this.f.setFromProjectionMatrix(this.p);
    u.on.value.fill(0);
    let n=0;
    for(let i=0;i<banks.length;i++){
      const o=this.campus.get(banks[i][0]);
      if(!o||!o.geometry||!o.parent.visible)continue;
      if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
      const g=o.geometry.boundingBox;
      this.box.copy(g).applyMatrix4(o.matrixWorld);
      if(!this.f.intersectsBox(this.box))continue;
      g.getSize(this.extent);
      const a=this.extent;
      u.boxes.value[i].makeScale(1/a.x,1/a.y,1/a.z).multiply(this.p.copy(o.matrixWorld).invert());
      u.on.value[i]=1;n++;
    }
    if(!n&&u.uMoisture.value<.01)return;
    const quality=main.width>=2800;
    const divisor=quality?2.5:3.55;
    this.target.setSize(Math.ceil(main.width/divisor),Math.ceil(main.height/divisor));
    u.clip.value.set(camera.near,camera.far);
    u.gain.value=this.gain;
    u.invProjection.value.copy(camera.projectionMatrixInverse);u.eyeToWorld.value.copy(camera.matrixWorld);
    u.zMap.value=main.depthTexture;u.maxSteps.value=quality?46:23;
    render(this.shader,this.target);
    resolve.useMist.value=true;resolve.invMist.value.set(1/this.target.width,1/this.target.height);
    resolve.mistTex.value=this.target.texture;
  }
  dispose(){this.shader.uniforms.grid.value.dispose();this.shader.uniforms.uVapour.value.dispose();this.target.dispose();this.shader.dispose()}
}
