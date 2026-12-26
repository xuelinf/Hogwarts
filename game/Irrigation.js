// Each jet is a cloud of analytic droplets. Emit from actual brass sprayers
// in metres, integrate gravity, taper pressure as the stopcock shuts.
import * as T from 'three';
function drops(points,amount=283){
 let u=713;
 const rand=()=>((u=Math.imul(1664525,u)+1013904223|0)>>>0)/4294967296;
 const pos=[],seq=[];
 for(const pt of points)for(let j=0;j<amount;j++){
    pos.push(...pt);seq.push(rand(),rand(),rand(),rand());
 }
 const q=new T.BufferGeometry();
 q.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 q.setAttribute('particle',new T.Float32BufferAttribute(seq,4));
 q.computeBoundingSphere();q.boundingSphere.radius+=2.2;
 const mat=new T.ShaderMaterial({
   uniforms:{clock:{value:0},flow:{value:0}},
   transparent:true,depthTest:true,depthWrite:false,toneMapped:false,
   vertexShader:`attribute vec4 particle;
   uniform float clock,flow;
   varying vec2 axis;
   varying float fog,softness,shine;
   void main(){
     float angle=6.2831853*particle.x;
     float speed=1.+1.41*particle.z;
     float d=.46+.137*particle.x;
     float t=fract(clock/d+particle.y)*d;
     float pressure=smoothstep(.01,.84,flow+(.27-t)*.18);
     float radius=(.22+.8*sqrt(particle.w));
     vec3 v=vec3(cos(angle)*radius*.84,-speed,sin(angle)*radius)*pressure;
     vec3 q=position+t*v;q.y-=4.905*t*t;
     vec4 view=modelViewMatrix*vec4(q,1.);
     vec2 axis2=(mat3(modelViewMatrix)*(v-vec3(0.,9.81*t,0.))).xy;
     axis=normalize(axis2+vec2(.0003));
     gl_Position=projectionMatrix*view;
     gl_PointSize=clamp((12.+19.*particle.y)/max(.7,-view.z),1.,11.);
     fog=(1.-smoothstep(6.,22.,-view.z))*(1.-smoothstep(1.27,1.762,position.y-q.y))*smoothstep(.0,.31,pressure);
     softness=mix(.67,.173,smoothstep(1.,5.,gl_PointSize));
     shine=.55+.47*particle.y+.28*cos(61.*t+particle.w*41.);
   }`,
   fragmentShader:`varying vec2 axis;
     varying float fog,softness,shine;
     void main(){
       vec2 p=gl_PointCoord*2.-1.;p.y*=-1.;
       vec2 q=vec2(dot(p,axis),dot(p,vec2(-axis.y,axis.x))/softness);
       float a=(1.-smoothstep(.071,1.,dot(q,q)))*fog;
       gl_FragColor=vec4(vec3(1.33,1.26,1.11)*shine,.39*a);
     }`
 });
 const m=new T.Points(q,mat);m.name='Greenhouse | rain line';
 m.renderOrder=62;m.visible=false;
 return m;
}
export function installJets(item){
 for(const g of item.gizmos){
   if(g.kind!=='valve'||!g.extra?.nozzles)continue;
   const m=drops(g.extra.nozzles);
   g.spray=m;
   item.group.add(m);
 }
}
export function flow(item,t){
 for(const g of item.gizmos){
   if(!g.spray)continue;
   const m=g.spray;
   m.visible=g.amount>.002&&item.row.distance<21;
   if(!m.visible)continue;
   m.material.uniforms.clock.value=t;
   m.material.uniforms.flow.value=g.amount;
 }
}
