import * as T from 'three';
// The water in the upper basin and the four iron spouts share one head of
// pressure. The same measured strike points launch the propagating ripples.
const spouts=`
float headLoss(vec2 d){
   return .958+.043*d.y-.089*d.x+.052*d.x*d.y;
}
float discharge(vec2 d,float pressure){
   return (.34+.66*sqrt(max(.0,pressure)))*headLoss(d);
}
`;
export const disturbance=`${spouts}`+`
uniform sampler2D wetGrain;
uniform float poolTime,sluice,afterglow;
const vec3 cistern=vec3(-41.62,54.662,34.46);
vec3 slopeBasin(vec2 p){
    float t=poolTime;
    vec2 seed=texture2D(wetGrain,p*.616-vec2(.043,.01)*t).ba-.5;
    vec2 echo=texture2D(wetGrain,p*.363+vec2(.011,.02)*t).ba-.5;
    vec2 wind=seed*.043+echo*.039;
    vec2 r=abs(p)-vec2(.707107*(.629+.786*discharge(sign(p)*.70710678,sluice)));
    float d=max(.002,length(r));
    float arrival=t-.62*d-.39*dot(sign(p),vec2(.73,.11));
    float wave=(sin(d*29.-arrival*15.2-.49*sin(arrival*3.21))+sin(d*48.-arrival*21.6)*.33)*(.0117/(.151+d*d));
    wave*=.89+.14*sin(4.6*arrival+11.*seed.r);
    float boil=smoothstep(.213,.025,d)*afterglow;
    wind+=((r/d*sign(p))*wave*afterglow+seed*.92*boil);
    return vec3(wind,boil);
}
`.replace('smoothstep(.213,.025,d)','(1.-smoothstep(.025,.213,d))');
function bright(uniforms,sky){
   const frag=sky+disturbance+`
varying vec3 samplePos;
float vein(vec2 p,float freq){
    return .236*texture2D(wetGrain,p*freq*.326-.121).r+.764*texture2D(wetGrain,p*freq).g;
}
void main(){
    vec2 local=samplePos.xz-cistern.xz;
    vec3 a=slopeBasin(local);
    vec3 n=normalize(vec3(a.x,1.,a.y));
    vec3 v=normalize(samplePos-cameraPosition);
    vec3 r=reflect(v,n);
    float costheta=clamp(dot(n,-v),0.,1.);
    float fresnel=.022+.956*pow(1.-costheta,4.8);
    vec3 q=refract(v,n,1./1.333);
    vec2 bed=local-.319*q.xz/min(-.3,q.y);
    // The basin is a dodecagon. Work from its nearest side, not the radius
    // of a circle through its corners. The lower step is a sixteen-sided drum.
    vec2 xy=abs(local);
    vec2 f=vec2(max(xy.x,xy.y),min(xy.x,xy.y));
    float face=max(dot(f,vec2(.965925826,.258819045)),.70710678*(f.x+f.y));
    float post=max(f.x,max(dot(f,vec2(.92387953,.38268343)),.70710678*(f.x+f.y)));
    float margin=min(2.010-face,post-.609);
    float haze=smoothstep(-.051,.302,margin);
    // Refracted grout bands are partly silted up on the bed. Erosion stays
    // fixed in physical space as the viewer walks around the bowl.
    vec2 silt=texture2D(wetGrain,bed*1.233).rg;
    vec2 gauge=bed+.011*(silt-.5);
    vec2 plane=(floor(gauge/.36)+.5)*.36;
    vec2 t=abs(plane-gauge)/.36;
    float softened=dot(silt,vec2(.46,.54));
    float split=1.-smoothstep(.461,.501,max(t.x,t.y)+.031*(silt.r-.5));
    float grouted=mix(.82,split,smoothstep(.346,.624,softened));
    float age=vein(bed,.262)+.163*vein(bed,1.69);
    float ray=pow(clamp(dot(r,normalize(vec3(-.444,.181,-.878))),0.,1.),107.);
    float stain=.69+.44*smoothstep(.32,.68,vein(plane,.911));
    float water=.13+.87*haze;
    vec3 stone=vec3(.046,.044,.032)*(.414+1.73*age)*(.55+.45*grouted)*stain;
    float bank=1.-smoothstep(-.03,.374,margin+.138*(silt.r-.5));
    vec3 lake=stone*mix(vec3(.61,.773,.783),vec3(.85,.817,.555),bank)+vec3(.001,.007,.009);
    lake*=.677+.54*softened;
    lake*=mix(vec3(1.),vec3(.539,.746,.594),bank);
    vec3 lit=min(vec3(.924,.833,.813),daylight(vec3(r.x,max(.03,r.y),r.z)));
    // Bank occlusion suppresses the sky where a real cut stone blocks it.
    float head=clamp(r.y*1.67+.19,0.,1.);
    lit*=mix(vec3(.164,.141,.109),vec3(.871,.911,1.),head);
    vec3 net=mix(lake,lit,.043+.523*fresnel)*(.19+.81*water);
    float fleck=smoothstep(.523,.784,vein(local*.612+a.xy*.011+vec2(.0,poolTime*.034),2.91));
    net+=vec3(.477,.412,.327)*a.z*(.029+fleck*.483)+vec3(.67,.297,.068)*ray;
    float contact=1.-smoothstep(-.003,.064,margin+.022*(silt.g-.5));
    net*=1.-.392*contact;
    gl_FragColor=vec4(net,.051);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}`;
   return new T.ShaderMaterial({name:'Four Winds / water · 20 °C',uniforms,vertexShader:`
      varying vec3 samplePos;
      void main(){
          vec4 pp=modelMatrix*vec4(position,1.);
          pp.y=min(pp.y,54.662);
          if(pp.y>54.563)pp.y=54.662;
          samplePos=pp.xyz;
          gl_Position=projectionMatrix*viewMatrix*pp;
      }`,fragmentShader:frag,side:T.DoubleSide});
}
function columns(u,sky){
   const N=14,M=91,buffer=[],curves=[],indices=[];
   for(let j=0;j<4;j++){
      const k=(j+.5)*Math.PI/2;
      for(let i=0;i<=M;i++){
         for(let a=0;a<=N;a++){
            const th=a/N*Math.PI*2;
            buffer.push(i/M,Math.cos(th),Math.sin(th));
            curves.push(Math.sin(k),Math.cos(k),k);
            const id=buffer.length/3-1;
            if(a<N&&i<M)indices.push(id,id+1,id+N+1,id+1,id+N+2,id+N+1);
         }
      }
   }
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(buffer,3));
   g.setAttribute('flowDir',new T.Float32BufferAttribute(curves,3));
   g.setIndex(indices);
   const mat=new T.ShaderMaterial({name:'Winds / free jets',uniforms:u,transparent:true,depthWrite:false,side:T.DoubleSide,
     vertexShader:`
${spouts}
attribute vec3 flowDir;
uniform float poolTime,sluice;
varying vec3 surface,world;
varying float gap,phase;
void main(){
    float t=position.x*.4892;
    vec3 dir=vec3(flowDir.x,0.,flowDir.y);
    float speed=1.624*discharge(dir.xz,sluice);
    float lay=poolTime-t;
    float flick=lay*54.2+flowDir.z*3.72;
    float drift=(sin(flick*.37)+.291*sin(flick*1.703)+.52*sin(flick*1.26))*.0127;
    float R=(.629+speed*t)+drift*position.x;
    R+=.023*position.x*position.x*sin(flick*.19+flowDir.z);
    float H=55.809-4.905*t*t;
    vec3 p=vec3(-41.62,H,34.46)+dir*R;
    vec3 side=vec3(dir.z,0.,-dir.x);
    p+=side*(sin(flick*.79+7.31)*.008+.0031*sin(flick*3.53))*position.x;
    vec3 axis=normalize(speed*dir+vec3(0.,-9.81*t,0.));
    surface=normalize(side*position.y+cross(axis,side)*position.z);
    float width=(.030+.0034*cos(flowDir.z*3.))*sqrt(speed/(.005+length(vec2(speed,9.81*t))));
    width*=1.+sin(flick)*.058+(.29*sin(flick*1.27)+.154*sin(flick*2.743))*position.x;
    width*=1.+position.x*position.x*(.249*position.z*sin(flick+.222)+.16*position.y*cos(2.203*flick));
    p+=vec3(.026,0.,-.023)*position.x*position.x;
    gap=sluice;
    world=p+surface*(width*(.43+.57*sluice));
    phase=flick;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`,
     fragmentShader:sky+`
varying vec3 surface,world;
varying float gap,phase;
uniform vec2 uThrough;
uniform sampler2D uPrior;
uniform float uPane;
void main(){
   if(world.y<54.644||gap<.006)discard;
   float fall=sqrt(clamp((55.809-world.y)/1.15,.0,1.));
   float vein=sin(phase*3.9+surface.z*5.8+surface.x*3.4);
   vec3 n=normalize(surface+vec3(.19*sin(phase*.8221),.163*cos(phase*2.14),.186*sin(phase*1.543))*(.61+fall)+vec3(.08,.119,.13)*vein);
   vec3 eye=normalize(world-cameraPosition);
   float front=abs(dot(n,eye));
   vec3 R=reflect(eye,n);
   float fresnel=.026+.93*pow(1.-min(1.,front),3.82);
   vec3 c=daylight(vec3(R.x,abs(R.y),R.z))*(.049+max(0.,R.y));
   c+=vec3(.146,.16,.18)*(.21+.531*max(.0,n.y));
   vec3 lamp=normalize(vec3(-46.06,56.51,27.94)-world);
   c+=vec3(4.3,2.,.91)*pow(max(.0,dot(R,lamp)),27.);
   float nearField=uPane*(1.-smoothstep(3.5,6.95,length(world-cameraPosition)));
   float spray=smoothstep(.56,.997,fall)*smoothstep(.46,.99,abs(vein));
   float visibility=.106+.507*fresnel+.119*abs(R.y);
   vec2 bend=(mat3(viewMatrix)*n).xy;
   vec3 background=texture2D(uPrior,gl_FragCoord.xy*uThrough-bend*vec2(.022,.038)*(1.+fall*.434)).rgb;
   vec3 film=mix(background*vec3(.895,.938,.978),c,fresnel+.12);
   c=mix(c,film,nearField);
   c+=vec3(.213,.226,.231)*spray;
   gl_FragColor=vec4(c,clamp(mix(visibility,.79,nearField)*gap,0.,1.));
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
}`});
   mat.forceSinglePass=true;
   const jets=new T.Mesh(g,mat);
   jets.frustumCulled=false;jets.renderOrder=4;
   return jets;
}

function splash(u){
    let seed=487233;
    const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const a=[],b=[];
    for(let j=0;j<4;j++){
      const theta=(j+.5)*Math.PI/2;
      for(let k=0;k<228;k++){
        let ang=rng()*6.283;
        const v=rng()*.683;
        a.push(Math.sin(theta),Math.cos(theta),rng());
        b.push(Math.sin(ang)*v,Math.cos(ang)*v,.25+Math.pow(rng(),1.87)*1.26,rng());
      }
    }
    const geom=new T.BufferGeometry();
    geom.setAttribute('position',new T.Float32BufferAttribute(a,3));
    geom.setAttribute('body',new T.Float32BufferAttribute(b,4));
    const mat=new T.ShaderMaterial({uniforms:u,name:'Winds / spindrift',transparent:true,depthWrite:false,
      vertexShader:`
${spouts}
attribute vec4 body;
uniform float poolTime,afterglow,sluice;
varying float amp,lit;
void main(){
   float duration=.204*body.z;
   float age=fract(poolTime/duration+position.z);
   float t=duration*age;
   vec2 start=vec2(-41.62,34.46)+position.xy*(.629+.786*discharge(position.xy,sluice))+vec2(.026,-.023);
   vec2 offset=body.xy*(t+.049);
   vec2 xy=start+offset+vec2(.083,-.045)*t;
   float h=54.665+body.z*t-4.905*t*t+.009*body.w;
   vec4 eye=viewMatrix*vec4(xy.x,h,xy.y,1.);
   gl_Position=projectionMatrix*eye;
   gl_PointSize=clamp((2.315+pow(body.w,3.)*4.76)*projectionMatrix[1][1]/max(-eye.z,.1),1.,6.3);
   amp=afterglow*(1.-smoothstep(.6,.98,age))*.691;
   lit=.133+pow(body.w,7.)*.98;
}`,
      fragmentShader:`
varying float amp,lit;
void main(){
   vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);
   if(r>1.)discard;
   float rim=smoothstep(.5,.95,r);
   float flash=exp(-9.*dot(p-vec2(.19,-.38),p-vec2(.19,-.38)));
   gl_FragColor=vec4(vec3(.689,.647,.601)*lit*(.67+.41*rim+1.6*flash),amp*(1.-smoothstep(.64,1.,r)));
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
}`});
    const drops=new T.Points(geom,mat);drops.frustumCulled=false;drops.renderOrder=5;
    return drops;
}
export function well(scene,look,sky,optics){
    const u={...look,wetGrain:look.uGrain,poolTime:{value:0},sluice:{value:1},afterglow:{value:1}};
    const reel=new T.Group();
    reel.name='四风泉 · 四道水流';
    const flow=columns(u,sky);flow.onBeforeRender=optics.take;
    scene.add(reel);reel.add(flow,splash(u));reel.visible=false;
    const pond=bright(u,sky);
    return {pond,u,reel,
      update(p,rooms,t,dt){
        const item=rooms.live.get('yard-well');
        const dist=Math.hypot(p.x+41.62,p.z-34.46,p.y-55.81);
        const head=1.-(item?.gizmos[0]?.amount??0);
        u.poolTime.value=t;
        u.sluice.value=(dt>.001&&dist<37)?T.MathUtils.damp(u.sluice.value,head,8,dt):head;
        u.afterglow.value=T.MathUtils.damp(u.afterglow.value,u.sluice.value,3.911,dt);
        reel.visible=dist<39&&!!item&&u.afterglow.value>.004;
      }
    };
}
