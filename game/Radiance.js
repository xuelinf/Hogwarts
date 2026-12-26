import {asset} from './Resources.js';
import * as T from 'three';
export async function lanternLight(){
  const url=asset('craft/lanternlight.ray');
  const f=await fetch(url);
  if(!f.ok)throw Error('缺少透光场');
  const bin=await f.arrayBuffer(),[w,h,z]=new Uint32Array(bin,0,3),step=new Float32Array(bin,12,1)[0];
  const stream=new Blob([new Uint8Array(bin,16)]).stream().pipeThrough(new DecompressionStream('deflate'));
  const a=new Uint8Array(await new Response(stream).arrayBuffer());
  if(w*h*z*4!==a.length)throw Error('透光采样数量不符');
  const t=new T.Data3DTexture(a,w,h,z);
  t.format=T.RGBAFormat;t.type=T.UnsignedByteType;
  t.minFilter=t.magFilter=T.LinearFilter;
  t.name='Space irradiance / ENU';
  t.needsUpdate=true;
  return {uVapour:{value:t},uPlot:{value:new T.Vector3(w*step,h*step,z*step)},uMoisture:{value:.516}};
}
export const volume=`
uniform highp sampler3D uVapour;
uniform vec3 uPlot;
uniform float uMoisture;
vec3 enu(vec3 v){
    return vec3(v.x,-v.z,v.y);
}
void veil(vec3 eye,vec3 ray,float limit,float jitter,float golden,inout vec3 light,inout float mass){
    if(uMoisture<.01)return;
    vec3 org=enu(eye)-vec3(-96.,-68.,50.);
    vec3 r=enu(ray);
    vec3 ri=sign(r)/max(abs(r),vec3(.00001));
    vec3 box0=-org*ri,box1=(uPlot-org)*ri;
    vec3 nearBox=min(box0,box1),farBox=max(box0,box1);
    float start=max(0.,max(nearBox.x,max(nearBox.y,nearBox.z)));
    float end=min(min(min(farBox.x,farBox.y),farBox.z),min(limit,152.));
    if(start>=end)return;
    float dist=end-start;
    float m=clamp(6.+dist*1.46,6.,min(38.,float(maxSteps)));
    float w=1./m;
    float notch=.5+.235*(jitter-.5);
    vec3 ambient=mix(vec3(.153,.231,.34),vec3(.046,.078,.165),uTwilight);
    vec3 shaft=vec3(.356,.237,.162)*(.247+1.97*golden)*(1.27-uTwilight);
    vec3 vapour=vec3(0.);
    float depth=0.;
    for(int i=0;i<38;i++){
       float t=(float(i)+notch)*w;
       if(t>=1.)break;
       float p=t*(.59+.41*t);
       vec3 local=org+r*(start+p*dist);
       vec4 a=texture(uVapour,local/uPlot);
       vec2 fire=exp2(6.*a.ba)-1.;
       float visible=a.g;
       float band=1.-smoothstep(3.,41.,local.z);
       float dn=dist*w*(.59+.82*t);
       float fresh=mix(.000916,.00268,visible)+.00101*band;
       float mu=dot(a.ba,vec2(.00147,.00163));
       float optical=dn*(fresh+mu);
       vec3 scatter=ambient*(.115+visible*.958)+shaft*a.r;
       scatter+=min(18.,fire.x)*vec3(1.,.384,.128)*.157;
       scatter+=min(19.,fire.y)*vec3(.294,.415,.612)*.198;
       vapour+=optical*scatter;
       depth+=optical;
    }
    float range=min(1.,.353/max(.001,depth));
    light+=vapour*range*uMoisture;
    mass+=depth*range*uMoisture;
}
`;
