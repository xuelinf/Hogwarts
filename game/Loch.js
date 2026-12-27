import {asset} from './Resources.js';
import {unpackPlane} from './Transfer.js';
/* Distances are metres. Grid, swell direction, dispersion and phases use
 * the same world coordinates as the seven dinghies and weather.py.
 * There is exactly one manifold, including across the harbour boundary.
 */
import * as T from 'three';
const U=value=>({value});
function surface(){
  const axis=(origin,half,n,extra,limit)=>{
    const r=[];
    for(let i=-n-extra;i<=n+extra;i++){
      const t=Math.abs(i),q=Math.sign(i);
      const edge=q<0?origin+limit:limit-origin;
      const a=t>n?(t-n)/extra:0;
      r.push(origin+(t<=n?half*i/n:q*(half+(edge-half)*Math.expm1(a*7.25)/Math.expm1(7.25))));
    }
    return r;
  };
  const e=axis(-84,54,105,124,11200),s=axis(88,39,82,117,11200);
  const nx=e.length,nz=s.length,p=new Float32Array(nx*nz*3);
  const ix=new Uint32Array(6*(nx-1)*(nz-1));
  for(let j=0,t=0,k=0;j<nz;j++)for(let i=0;i<nx;i++,t++){
    p[3*t]=e[i];p[3*t+2]=s[j];
    if(i&&j){
      ix[k++]=t-nx-1;ix[k++]=t-1;ix[k++]=t;
      ix[k++]=t;ix[k++]=t-nx;ix[k++]=t-nx-1;
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(p,3));g.setIndex(new T.BufferAttribute(ix,1));
  g.computeBoundingSphere();g.boundingSphere.radius+=1;
  // Indices refer to the original, watertight grid. Only the submission
  // list changes. No re-tessellation, seams or camera-relative wave phase.
  const runs=[],stride=24;
  let start=0;
  for(let j=0;j<nz-1;j+=stride)for(let i=0;i<nx-1;i+=stride){
    const u=Math.min(i+stride,nx-1),v=Math.min(j+stride,nz-1);
    const count=6*(u-i)*(v-j);
    const x=(e[i]+e[u])*.5,z=(s[j]+s[v])*.5;
    const r=Math.hypot(e[u]-x,s[v]-z)+.047;
    const box=new T.Box3(new T.Vector3(e[i]-.02,-.18,s[j]-.02),new T.Vector3(e[u]+.02,.18,s[v]+.02));
    runs.push({start,count,box,x,z,r,draw:true});
    start+=count;
  }
  const order=new Uint32Array(ix.length);
  start=0;
  for(let j=0;j<nz-1;j+=stride)for(let i=0;i<nx-1;i+=stride){
    const u=Math.min(i+stride,nx-1),v=Math.min(j+stride,nz-1);
    for(let t=j;t<v;t++){
      const a=6*(t*(nx-1)+i);
      order.set(ix.subarray(a,a+6*(u-i)),start);
      start+=6*(u-i);
    }
  }
  ix.set(order);
  g.index.setUsage(T.DynamicDrawUsage);
  g.userData.trim=(detail,active=true)=>{
    const clip=detail.clip,skyline=detail.ridge&&detail.horizon;
    const walls=detail.masonry?.active&&detail.masonry;
    let changed=false;
    for(const t of runs){
      // Horizon takes a horizontal enclosing radius and a top elevation.
      // The five swells sum to at most 95 mm, including at the shoreline.
      const draw=!active||(clip.intersectsBox(t.box)&&
         !(skyline&&skyline.blocked(t.x,.18-t.r,t.z,t.r))&&
         !(walls&&walls.box(t.box)));
      if(draw!==t.draw){t.draw=draw;changed=true}
    }
    if(!changed)return;
    let k=0;
    for(const run of runs)if(run.draw){
      ix.set(order.subarray(run.start,run.start+run.count),k);
      k+=run.count;
    }
    g.setDrawRange(0,k);
    if(k>0){
      g.index.clearUpdateRanges();g.index.addUpdateRange(0,k);g.index.needsUpdate=true;
    }
  };
  return g;
}
async function waves(){
  const r=await fetch(asset('craft/fetch.ray'));
  if(!r.ok)throw Error('缺少黑湖波谱');
  const raw=await r.arrayBuffer();
  const [w,h,n]=new Uint32Array(raw,0,3);
  if(w*h*n*4+12!==raw.byteLength)throw Error('黑湖波谱长度异常');
  const t=new T.DataArrayTexture(new Uint8Array(raw,12),w,h,n);
  t.wrapS=t.wrapT=T.RepeatWrapping;
  t.minFilter=T.LinearMipMapLinearFilter;t.magFilter=T.LinearFilter;
  t.generateMipmaps=true;t.needsUpdate=true;t.anisotropy=2;
  return t;
}
const swells=`
 uniform float uLag;
 uniform float uTime;
 varying vec3 vPoint;
 varying vec2 vSlope;
 varying float vCove;
 void wave(vec2 xy,float d,float phase,float lengthM,float height,float t,inout vec3 a){
    float k=6.2831853/lengthM;
    vec2 axis=vec2(cos(d),sin(d));
    float angle=dot(xy,axis)*k+phase-sqrt(9.81*k)*t;
    a+=vec3(sin(angle),k*cos(angle)*axis)*height;
 }
 void main(){
    vec2 pt=vec2(position.x,-position.z);
    float t=uLag;
    vec3 z=vec3(0.);
    wave(pt,1.08,1.45,13.8,.039,t,z);
    wave(pt,.64,2.34,8.91,.025,t,z);
    wave(pt,1.75,3.88,5.72,.014,t,z);
    wave(pt,1.26,1.004,4.87,.011,t,z);
    wave(pt,2.25,2.7,3.82,.006,t,z);
    vec2 rel=position.xz-vec2(-84.,88.);
    // Longer waves refract gently into the lee of the stone slip.
    float bay=(1.-smoothstep(2.7,8.6,abs(rel.x)))*(1.-smoothstep(.13,13.8,rel.y));
    vCove=bay;
    float nyquist=1.-smoothstep(95.,235.,length(rel));
    vPoint=position+vec3(0.,z.x*nyquist,0.);
    vSlope=z.yz*nyquist;
    gl_Position=projectionMatrix*viewMatrix*vec4(vPoint,1.);
 }
`;
const glints=`
 precision highp sampler2DArray;
 uniform sampler2DArray uWaves;
 uniform sampler2D uGrain;
 uniform float uTime;
 uniform vec3 uHull[7];
 uniform sampler2D uMirror;
 uniform sampler2D uLandfall;
 uniform mat4 uReflect;
 uniform float uReflecting;
 varying vec3 vPoint;
 varying vec2 vSlope;
 varying float vCove;
 vec4 wind(vec2 q,float t){
    float z=fract(t)*48.;
    float i=floor(z);
    vec4 a=texture(uWaves,vec3(q,i));
    vec4 b=texture(uWaves,vec3(q,mod(i+1.,48.)));
    return (mix(a,b,fract(z))-.50196)*.208;
 }
 void main(){
    vec3 v=cameraPosition-vPoint;
    float d=max(.001,length(v));
    v/=d;
    vec2 p=vec2(vPoint.x,-vPoint.z);
    vec2 fx=dFdx(p),fy=dFdy(p);
    float footprint=max(length(fx),length(fy));
    vec2 bend=texture2D(uGrain,p*.01137-uTime*vec2(.00074,.00132)).rg-.5;
    vec2 bath=p+.61*bend;
    const mat2 spin=mat2(.936,.352,-.352,.936);
    vec2 rolls=wind((bath-uTime*.011)*.0784929,uTime/6.34).rg;
    vec2 capillary=wind(((spin*bath)+uTime*vec2(.006,.019))*.275406,uTime/3.63).ba*spin;
    vec2 drift=texture2D(uGrain,(p+uTime*vec2(-.338,-.62))*.00262).rg;
    vec4 surge=wind((p-vec2(.12,.41)*uTime)*.009666+.71,(uTime*.513+1.6)/6.34);
    vec2 swell=surge.rg;
    vec4 longWind=wind((p-vec2(.14,.63)*uTime)*.00193-.074,(uTime*.146)/6.34);
    vec2 ripples=longWind.rg;
    float energy=.44+.72*smoothstep(.216,.74,drift.r+.235*bend.y+.103*drift.g);
    // A second wind direction breaks the long regular cross-lake bands.
    // Its derivative footprint suppresses high frequencies on the horizon.
    const mat2 alternate=mat2(.646,.763,-.763,.646);
    vec4 crossSea=wind((alternate*(p+1.02*bend)+uTime*vec2(.115,.276))*.017093,uTime*.079);
    vec2 mixedSea=crossSea.rg*alternate;
    float spread=.22+.48*smoothstep(.129,.641,drift.g+.14*bend.x);
    vec2 slope=vSlope*(1.-smoothstep(.61,4.,footprint))+
       energy*(1.-.491*vCove)*(rolls*.747+capillary*.699+mix(swell,mixedSea,spread)*.682+ripples*.161);
    // Keep the roughness of a gust after the smallest waves drop below
    // the pixel footprint. Each wave packet already stores a shorter,
    // independent spectrum in BA, with matching derivatives and mipmaps.
    vec2 burst=surge.ba*.721+longWind.ba*.336+crossSea.ba*alternate*.647;
    float reach=(1.-.73*vCove)*smoothstep(4.,68.,d);
    slope+=burst*reach*energy*.461;
    float driftLine=dot(.621*rolls+.314*capillary+.977*burst+.862*swell+.67*mixedSea+.437*ripples,v.xz)*reach*energy;
    float occ=0.;
    if(all(lessThan(abs(vPoint.xz-vec2(-84.,88.)),vec2(12.3,18.2)))){
      for(int k=0;k<7;k++){
        vec3 hull=uHull[k];
        vec2 pt=vPoint.xz-hull.xy;
        vec2 vec=vec2(sin(hull.z),cos(hull.z));
        pt-=vec*clamp(dot(pt,vec),-1.24,1.24);
        float r=length(pt);
        float g=(r-.617);
        float wake=.024*sin(19.76*g-uTime*13.92+cos(3.7*g+float(k)*3.13));
        wake+=.022*sin(10.37*g-uTime*10.08+float(k)*2.01);
        float damp=exp(-1.94*max(.0,g))*(1.-smoothstep(.04,.54,footprint));
        slope+=vec2(1.,-1.)*pt/max(.12,r)*wake*damp;
        occ=max(occ,damp);
      }
    }
    vec3 n=normalize(vec3(-slope.x,1.,slope.y));
    float cosine=clamp(dot(v,n),0.,1.);
    float fresnel=.021+.966*pow(1.-cosine,5.);
    vec3 ray=reflect(-v,n);
    vec3 sky=daylight(vec3(ray.x,max(ray.y,.012),ray.z));
    vec4 uv0=uReflect*vec4(vPoint.x,0.,vPoint.z,1.);
    vec2 uv=uv0.xy/max(.00001,uv0.w)*.5+.5;
    vec4 projection=uReflect*vec4(ray,0.);
    vec2 steer=(projection.xy/max(.14,projection.w)*.5+.5)-uv;
    float farR=smoothstep(78.,968.,d);
    // On a nearby bank a surface normal can only displace the image
    // over the short distance between the crest and solid material.
    vec2 bankUV=(vPoint.xz+vec2(416.,248.))/vec2(768.,576.);
    float edgeLand=texture2D(uLandfall,bankUV).r*24.;
    float sound=smoothstep(.0,.016,min(min(bankUV.x,bankUV.y),min(1.-bankUV.x,1.-bankUV.y)));
    float metres=mix(24.,edgeLand,sound);
    float offshore=smoothstep(.0,13.8,metres);
    float waveSize=mix(.446,.136,farR)*mix(.113,1.,offshore);
    uv+=clamp(steer,vec2(-.147),vec2(.147))*waveSize*mix(.33,1.,smoothstep(3.,13.,d));
    vec2 edge=min(uv,1.-uv);
    float live=smoothstep(.001,.047,min(edge.x,edge.y))*uReflecting*step(.0,uv0.w);
    // Project the pixel footprint through the actual displaced ray. A rough
    // surface integrates across several reflected texels at a grazing angle.
    vec2 mirrorPx=uv*vec2(textureSize(uMirror,0));
    vec2 major=dFdx(mirrorPx),minor=dFdy(mirrorPx);
    float area=max(dot(major,major),dot(minor,minor));
    float lod=.097+.318*log2(1.+1.31*footprint)+.613*farR;
    float disturb=clamp(.5*log2(max(1.,area*.563)),.0,3.44);
    // Accumulate the unresolved variance of the short-wave train. Keep
    // the shadow of the stone landing distinct when close to a mooring.
    float disc=mix(.062,.905,smoothstep(.003,.169,footprint))*mix(.54,1.,1.-vCove);
    float minimum=.153+disc*(.56+.332*energy)+.186*farR;
    lod=clamp(.5*log2(exp2(2.*minimum)+exp2(2.*(lod*.282+disturb*.941))),.0,3.58);
    vec2 tap=(length(major)>length(minor)?major:minor)/vec2(textureSize(uMirror,0));
    tap=clamp(.242*tap,vec2(-.009),vec2(.009));
    vec3 picture=.5*(textureLod(uMirror,clamp(uv+tap,.001,.999),lod-.214).rgb+
                   textureLod(uMirror,clamp(uv-tap,.001,.999),lod-.214).rgb);
    vec3 haze=mix(vec3(.139,.173,.232),vec3(.057,.081,.124),uTwilight);
    vec3 reflectColour=mix(mix(.46*sky,haze,.21),picture,live);
    float blue=smoothstep(.23,.77,drift.g+.244*bend.x);
    vec3 body=mix(vec3(.013,.028,.033),vec3(.022,.037,.049),blue)*(1.-.45*uTwilight);
    float sheltered=smoothstep(.021,1.26,vCove+.25*vCove*(drift.g+.58*bend.y));
    body*=mix(1.,.386,sheltered)*(.78+.255*energy);
    // Filter unresolved capillary waves without averaging away the wind
    // streaks. The surface appears darker under the lee of the headland.
    vec2 tidal=texture2D(uGrain,vec2(dot(p,vec2(.82,.572)),dot(p,vec2(-.572,.82)))/vec2(43.,12.4)+.17*bend-uTime*vec2(.0063,.0026)).rg;
    float catspaw=(tidal.r-.5)*(.544+.496*drift.r)+(tidal.g-.5)*.533;
    float gust=smoothstep(.193,.756,.67*drift.g+.33*drift.r+.159*catspaw);
    float reflectance=mix(.105+.837*fresnel,.069+.905*fresnel,sheltered);
    vec3 c=mix(body,reflectColour,reflectance)*mix(1.,.312,occ);
    float mist=1.-exp(-.00083*max(0.,d-30.)*(.93+.33*bend.r));
    // Keep the scattering term in world space and tie the sharp highlights
    // to the actual reflected elevation instead of adding a screen-space grain.
    float sheen=1.-smoothstep(.01,.21,abs(ray.y-.038));
    float rake=clamp(dot(rolls+.31*capillary+.48*mixedSea,v.xz)*14.,-.84,.84);
    float ruffle=.056*rake+.193*catspaw+.083*(gust-.61);
    c*=1.+ruffle*(1.-sheltered*.536)*(1.-.633*farR);
    c+=vec3(.021,.029,.045)*sheen*max(.0,rake+.214)*(.18+.82*gust)*(1.-.8*uTwilight);
    // Dark facets reflect the wooded bank. The longer wind streaks hide
    // the specular edge gradually at the lee of the sheltering headland.
    float brightFacet=smoothstep(-.037,.171,ray.y);
    float fresh=clamp((.324+.346*gust)*rake+26.38*driftLine,-1.,1.);
    float turns=smoothstep(7.,71.,d)*(1.-.764*farR)*(1.-.748*sheltered);
    c*=1.+((.327+.276*catspaw)*fresh+.127*(brightFacet-.625)-.062)*turns;
    c+=mix(vec3(.022,.037,.053),reflectColour,.167)*(.015+.293*max(.0,fresh))*sheen*turns;
    float shelter=exp(-metres*.453);
    c*=1.-shelter*(.221+.048*bend.r);
    c=mix(c,haze*.904,min(.58,.61*mist));
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
 }
`;

export async function reservoir(scene,renderer,shared,sky,campus,fields){
  const [packet,bank]=await Promise.all([fields.uniform('fetch',waves),unpackPlane(asset('craft/soundings.ray'))]);
  const land=new T.DataTexture(new Uint8Array(bank.raw),bank.width,bank.height,T.RedFormat);
  land.name='Shoreline / distance in metres';
  land.magFilter=land.minFilter=T.LinearFilter;land.needsUpdate=true;
  // Match the scene's MSAA and colour formats on the first turn towards
  // the lake. This also gives moving silhouettes real subpixel coverage
  // before the reflection is filtered into ripples. Depth is for the pass
  // only. No viewer samples it, so only the colour needs resolving.
  const samples=Math.min(4,renderer.capabilities.maxSamples);
  const target=new T.WebGLRenderTarget(768,432,{type:T.HalfFloatType,samples,depthBuffer:true,
     resolveDepthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipMapLinearFilter});
  target.texture.name='Loch · live reflection';
  const mirror=new T.PerspectiveCamera(),projection=new T.Matrix4(),active=U(0),lag=U(0);
  let ready=false;
  const boats=[[-90.14,98.04],[-90.34,92.52],[-77.91,98.49],[-77.79,92.83],[-85.59,84.69],[-82.39,80.14],[-85.61,77.66]].map(([x,z])=>new T.Vector3(x,z,0));
  const mat=new T.ShaderMaterial({uniforms:{...shared,uLandfall:U(land),uWaves:packet,uHull:U(boats),uLag:lag,uReflecting:active,uMirror:U(target.texture),uReflect:U(projection)},
    name:'Loch · deep water / wind packets',vertexShader:swells,fragmentShader:sky+glints,side:T.FrontSide});
  const sheet=new T.Mesh(surface(),mat);
  sheet.name='Black Lake · continuous fetch';sheet.matrixAutoUpdate=false;
  sheet.renderOrder=1700;sheet.frustumCulled=false;scene.add(sheet);
  const objs=new Set([sheet]);
  // Test the actual surface, late in the opaque pass, without a readback
  // stall. Keep the previous reflection around for short breaks in sight.
  const gl=renderer.getContext();
  let query=null,checking=false,hits=4,skip=0;
  sheet.onBeforeRender=()=>{
    if(!query){
      if(skip>0){skip--;return}
      query=gl.createQuery();
      if(!query)return;
      gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE,query);checking=true;
    }
  };
  sheet.onAfterRender=()=>{
    if(checking){gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE);checking=false;}
  };
  function exposed(){
    if(query&&!checking&&gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE)){
       const seen=gl.getQueryParameter(query,gl.QUERY_RESULT);
       gl.deleteQuery(query);query=null;
       hits=seen?4:Math.max(0,hits-1);
       skip=hits?4:0;
    }
    return hits>0;
  }
  const centre=new T.Vector3(),axis=new T.Vector3();
  function setSea(live){
    sheet.visible=live;
    lag.value=(campus.frame-1)/24;
    if(live)for(let j=0;j<boats.length;j++){
       const hull=campus.get('M'+(2453+j*2));if(!hull)continue;
       hull.updateWorldMatrix(true,false);
       centre.setFromMatrixPosition(hull.matrixWorld);
       if(Math.abs(centre.x-boats[j].x)<1&&Math.abs(centre.z-boats[j].y)<1){
         axis.setFromMatrixColumn(hull.matrixWorld,1);
         boats[j].set(centre.x,centre.z,Math.atan2(axis.x,axis.z));
       }
    }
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
      const fac=culler?.factor;
      if(culler)culler.factor=Math.max(1.54,fac);
      culler?.update(mirror,height,culler?.coastMirror===false?null:camera);
      if(culler)culler.factor=fac;
      // The level selector also updates visibility. The mirror must never sample its own render target.
      for (const o of objs)o.visible=false;
      renderer.setRenderTarget(target);renderer.clear();renderer.render(scene,mirror);
      ready=true;active.value=1;
    } finally {
      renderer.setRenderTarget(prev);renderer.xr.enabled=xr;
      let i=0;for(const o of objs)o.visible=visibility[i++];
    }
  }

  return {capture,setSea,exposed,trim(detail,active=true){if(sheet.visible)sheet.geometry.userData.trim(detail,active)},enabled(value){active.value=value&&ready?1:0;},get present(){return sheet.visible},
   dispose(){if(query)gl.deleteQuery(query);sheet.removeFromParent();sheet.geometry.dispose();mat.dispose();packet.value.dispose();land.dispose();target.dispose()}};
}
