// Stable subpixel sampling on architectural features, fine foliage and glass.
// All scene-linear shading, including distant air and wet cobbles, precedes
// the history. Its fourth component stores axial depth for disocclusion.
import * as T from 'three';
const U=value=>({value});
const phase=[[-1,0],[1,0],[1,-1],[-1,1],[0,1],[0,-1],[-1,-1],[1,1],[0,0]];
export const integration=`
uniform sampler2D past;
uniform mat4 toPrev;
uniform float retain,cameraMotion;
float luminanceY(vec3 rgb){return dot(rgb,vec3(.25,.5,.25));}
// Keep the finite neighbourhood of a candle independent of the hot wick.
vec3 encode(vec3 rgb){
  float Y=luminanceY(rgb);
  return vec3(Y,.5*(rgb.r-rgb.b),rgb.g-Y)/(1.+Y);
}
vec3 decode(vec3 yuv){
  vec3 rgb=vec3(yuv.x+yuv.y-yuv.z,yuv.x+yuv.z,yuv.x-yuv.y-yuv.z);
  return max(vec3(0.),rgb/max(.00018,1.-yuv.x));
}
vec3 frame(vec2 pos){return encode(max(texture2D(image,pos).rgb,vec3(0.)));}
vec3 accumulate(vec3 now,vec2 uv){
  now=max(now,vec3(0.));
  float d=texture2D(depth,uv).x;
  float Z=clip.x*clip.y/(clip.y*(1.-d)+d*clip.x);
  vec4 old=toPrev*vec4(uv*2.-1.,d*2.-1.,1.);
  vec2 coord=.5+.5*old.xy/max(.0001,old.w);
  vec2 motion=(coord-uv)/unit;
  // A far background often reprojects to exactly the same pixel while a
  // foreground bough crosses it. A camera-only lower bound rejects that
  // silhouette even when the depth sample returns the sky on both frames.
  float speed=max(length(motion),cameraMotion);

  if(retain<.001||old.w<.031||any(greaterThan(abs(coord-.5),.5-unit)))return now;
  vec4 history=texture2D(past,coord);
  float predicted=Z*old.w;
  float deviation=abs(history.w-predicted)/max(.1,predicted);
  float valid=1.-smoothstep(.004,.067,deviation);
  float still=1.-smoothstep(.041,.58,speed);
  // Near a static silhouette the antialiased colour covers several samples
  // even though the resolved depth represents only one. Limit history when
  // the edge moves or when something has just been uncovered.
  valid=mix(valid,max(valid,.999),still);
  if(valid<.001)return now;
  vec3 q=encode(now),a=frame(uv+vec2(unit.x,0.)),b=frame(uv-vec2(unit.x,0.));
  vec3 c=frame(uv+vec2(0.,unit.y)),f=frame(uv-vec2(0.,unit.y));
  vec3 mean=(a+b+c+f+q)*.2;
  vec3 spread=sqrt(max(vec3(0.),(q*q+a*a+b*b+c*c+f*f)*.2-mean*mean));
  vec3 envelope=vec3(1.117,.953,.94)*(1.+1.436*still);
  vec3 extent=max(vec3(.0017,.00071,.00083),spread*envelope);
  vec3 center=clamp(q,mean-extent,mean+extent);
  // Clip toward the current hue rather than clipping channels one at a time.
  vec3 h=encode(history.rgb);
  vec3 drift=abs((h-center)/(extent+.35*abs(q-mean)));
  float error=max(drift.x,max(drift.y,drift.z));
  vec3 corrected=mix(center,h,1./max(1.,error));
  float heat=smoothstep(.597,.964,max(q.x,h.x));
  float stale=smoothstep(.106,.291,abs(q.y-h.y)+.7*abs(q.z-h.z));
  heat=max(heat,stale);
  float keep=mix(.994,.387,smoothstep(.014,.861,speed))*(1.-.806*smoothstep(1.4,17.,speed));
  float shape=1.-.661*smoothstep(1.1,2.56,error);
  float detail=mix(.001,.081,smoothstep(.031,.412,speed))*smoothstep(.201,.959,keep);
  float weight=retain*keep*valid*shape*(1.-heat*.757);
  vec3 rebuilt=mix(q,corrected,weight);
  // Between stops the temporal average approaches the same linear integral
  // used for a full resolution photograph. Keep emitter energy local.
  vec3 physical=encode(mix(now,decode(corrected),weight));
  rebuilt=mix(rebuilt,physical,still*(1.-heat));
  rebuilt+=clamp(q-mean,-extent,extent)*(detail*valid*.55);
  rebuilt=clamp(rebuilt,min(q,mean-extent),max(q,mean+extent));
  return decode(rebuilt);
}
`;
function target(){return new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false,generateMipmaps:false})}
export class Temporal{
  constructor(renderer){
    this.renderer=renderer;
    this.buffers=[target(),target()];
    this.index=0;this.previous=new T.Matrix4();this.pose=new T.Vector3();
    this.orientation=new T.Quaternion();
    this.uniforms={past:U(null),
      toPrev:U(new T.Matrix4()),cameraMotion:U(0),retain:U(0)};

    this.saved=new T.Matrix4();this.inverse=new T.Matrix4();
    this.enabled=true;this.strength=.977;this.radius=.333;
    this.valid=false;this.last=0;
  }
  reset(){this.valid=false;this.index=0;this.held=0}
  begin(cam,width,height){
    const now=performance.now(),f=cam.projectionMatrix;
    if(!this.enabled||width<220||height<160){this.reset();return false}
    if(!this.valid||this.buffers[0].width!==width||this.buffers[0].height!==height||
       now-this.last>370||this.pose.distanceToSquared(cam.position)>1.4||
       Math.abs(cam.quaternion.dot(this.orientation))<.971||Math.abs(this.scale-f.elements[5])>.064){
      this.reset();
      for(const target of this.buffers)target.setSize(width,height);

    }
    this.last=now;
    this.saved.copy(f);this.inverse.copy(cam.projectionMatrixInverse);
    const dot=cam.quaternion.dot(this.orientation);
    const turn=Math.sqrt(Math.max(0,1-dot*dot))*height*this.saved.elements[5];
    const speed=turn+this.pose.distanceTo(cam.position)*height*.043;
    this.uniforms.cameraMotion.value=Math.min(speed,4.);
    this.jitter=this.valid?this.radius*(1-T.MathUtils.smoothstep(speed,.029,.52)):0;
    this.pose.copy(cam.position);this.orientation.copy(cam.quaternion);
    this.scale=f.elements[5];
    const [x,y]=phase[(this.index-1+phase.length)%phase.length];
    if(this.valid){
      f.elements[8]+=this.jitter*(2*x)/width;
      f.elements[9]+=this.jitter*(2*y)/height;
      cam.projectionMatrixInverse.copy(f).invert();
    }
    return true;
  }
  restore(cam){
    cam.projectionMatrix.copy(this.saved);cam.projectionMatrixInverse.copy(this.inverse);
  }
  advance(cam){
    const [first,second]=this.buffers,u=this.uniforms;
    const out=this.index&1?second:first;

    u.past.value=this.index&1?first.texture:second.texture;
    u.toPrev.value.copy(this.previous).multiply(cam.matrixWorld).multiply(this.inverse);

    // Don't privilege a single subpixel when the camera has just stopped.
    if(this.jitter<.85*this.radius)this.held=0;
    else this.held=(this.held||0)+1;
    const weight=this.held?Math.min(this.strength,this.held/(1+this.held)+.012):this.strength;
    u.retain.value=this.valid?weight:0;
    this.previous.copy(this.saved).multiply(cam.matrixWorldInverse);
    this.index++;this.valid=true;
    return out;
  }
  dispose(){for(const rt of this.buffers)rt.dispose();}
}
