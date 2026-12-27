import * as T from 'three';
import {asset} from './Resources.js';

// Five octahedral depth fields per gate, followed by the two ambient
// visibility planes of the entrances. The switched lights stay live.
export async function gateOil(){
 const response=await fetch(asset('craft/grass/gate-oil.deflate'));
 if(!response.ok)throw Error('Gate illumination is missing');
 const bits=await new Response(response.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
 if(bits.byteLength!==288*288*12*2)throw Error('Gate illumination has the wrong size');
 const t=new T.DataArrayTexture(new Uint16Array(bits),288,288,12);
 t.format=T.RedFormat;t.type=T.HalfFloatType;
 t.minFilter=t.magFilter=T.LinearFilter;t.needsUpdate=true;
 return t;
}

const illumination=`
 {
   vec2 g=vCampus.xz-vec2(226.,-274.);
   float side=sign(g.x);
   float row=side<0.?0.:1.;
   vec2 foot=vec2(g.x-side*37.78,-g.y);
   if(abs(foot.x)<7.49&&abs(foot.y)<4.&&abs(vCampus.y-45.33)<2.52){
     vec3 nW=normalize(normal*mat3(viewMatrix));
     vec3 nF=normalize(nonPerturbedNormal*mat3(viewMatrix));
     vec3 view=normalize(cameraPosition-vCampus);
     float zH=vCampus.y-43.;
     float window=1.-smoothstep(6.74,7.47,abs(foot.x));
     window*=1.-smoothstep(3.22,3.96,abs(foot.y));
     window*=1.-smoothstep(4.127,4.72,zH);
     float roomPower=uRoomCount<1?0.:uEntry.w*(1.-step(.05,abs(uEntry.y-43.)))
                      *(1.-step(.16,abs(uEntry.x-(226.+36.2*side))));
     vec3 bounce=vec3(0.);
     float edge=(side<0.?1.:.669);
     for(int k=0;k<5;k++){
        float a=k<2?31.741:40.744;
        vec3 wick=vec3(226.+a*side,45.997,-274.+(k%2==0?2.623:-2.623));
        if(k==4)wick=vec3(226.+38.67*side,45.617,-274.063);
        vec3 delta=vCampus-wick;
        float d2=dot(delta,delta);
        float radius=k==4?4.441443:4.32;
        if(d2>radius*radius||d2<.0001)continue;
        float d=sqrt(d2);
        vec3 l=-delta/d;
        float plane=max(.0,dot(nF,l));
        float facing=max(.0,dot(normalize(mix(nF,nW,.69)),l));
        float ang=mix(plane,facing,.71);
        vec3 bulb=k==4?vec3(1.,.5857,.2494):vec3(1.,.359,.118);
        float power=k==4?11.1218*(1.-roomPower):10.88*edge;
        float fall=max(0.,1.-d2/(radius*radius));
        float cone=power*fall*fall/(d2+.178);
        if(k<4)cone*=.58+.30*smoothstep(.5,1.42,d);
        vec2 uv=octUv(delta);
        float layer=5.*row+float(k);
        float bias=.011+(.91+3.86*(1.-plane))*d/288.;
        float fuzz=.008+.0088*d;
        vec2 ds=vec2(.0026,.0012);
        float v=texture(uGateDepth,vec3(uv,layer)).r;
        vec4 sampleDepth=vec4(texture(uGateDepth,vec3(uv+ds,layer)).r,
          texture(uGateDepth,vec3(uv-ds,layer)).r,
          texture(uGateDepth,vec3(uv+vec2(-ds.y,ds.x),layer)).r,
          texture(uGateDepth,vec3(uv-vec2(-ds.y,ds.x),layer)).r);
        float direct=smoothstep(-fuzz,fuzz,v-d+bias)*.376;
        direct+=.156*dot(vec4(1.),smoothstep(vec4(-fuzz),vec4(fuzz),sampleDepth-d+bias));
        // A cage and cap are only centimetres from the flame. Trace a
        // finite source over the receiver tangent plane to soften the
        // shadows of those two parts across the adjacent diagonal knee.
        float nearZ=min(v,min(min(sampleDepth.x,sampleDepth.y),min(sampleDepth.z,sampleDepth.w)));
        float coneSize=min(.254,.096*max(0.,d-nearZ)/(d*max(.19,nearZ)));
        if(coneSize>.008&&ang>.006){
           vec3 xT=normalize(cross(l,abs(l.y)<.92?vec3(0.,1.,0.):vec3(0.,0.,1.)));
           vec3 yT=cross(l,xT);
           vec2 disk=vec2(.817,.573);
           float lit=0.;
           for(int j=0;j<13;j++){
              vec3 ray=normalize(-l+coneSize*sqrt((float(j)+.43)/13.)*(xT*disk.x+yT*disk.y));
              float trace=texture(uGateDepth,vec3(octUv(ray),layer)).r;
              float hit=d*plane/max(.065,-dot(ray,nF));
              lit+=smoothstep(-fuzz,fuzz,trace-clamp(hit,.69*d,1.31*d)+bias);
              disk=mat2(-.7373689,.6754903,-.6754903,-.7373689)*disk;
           }
           direct=mix(direct,lit/13.,smoothstep(.008,.022,coneSize)*.918);
        }
        float w=direct*(1.-smoothstep(.511,.968,abs(l.y))*.527);
        float glow=ang*mix(.034,.318309886,w);
        float indirect=(.019+.022*clamp(.49+.51*nF.y,.0,1.))*(.426+.574*direct);
        bounce+=bulb*cone*(glow+indirect);
        // Diffuse return from the pale limestone and trodden ground
        // underneath the oil baskets. It reaches the upright faces just
        // above the footings, even where the metal base hides the wick.
        // Use world-space incidence. Reflections alone depend on the eye.
        if(k<4){
           float rangeXZ=dot(delta.xz,delta.xz);
           float toward=dot(nF.xz,-delta.xz)*inversesqrt(.04+rangeXZ);
           float returnArea=1.-smoothstep(.23,2.84,rangeXZ);
           returnArea*=(1.-smoothstep(1.32,2.533,zH))*smoothstep(.05,.592,zH);
           returnArea*=max(0.,1.-abs(nF.y))*(.38+.62*max(.0,toward));
           bounce+=vec3(.201,.133,.083)*returnArea*edge;
        }
        vec3 bisect=normalize(l+view);
        float gleam=pow(max(0.,dot(nW,bisect)),mix(79.,10.,roughnessFactor));
        reflectedLight.directSpecular+=bulb*min(1.89,cone)*gleam*(.024+.099*metalnessFactor)*ang*w*window;
     }
     // Keep the incoming skylight, and extinguish grazing light where
     // cotters, feet, door leaves and the newel bear on the floor.
     vec3 floorLight=vec3(.053,.042,.034)*(.72+.28*nF.y);
     incident.rgb+=window*(bounce+floorLight*(1.-smoothstep(.015,.12,incident.r)));
     if(zH<.073&&nF.y>.5){
        vec2 texcoord=foot/vec2(15.,8.)+.5;
        float openness=texture(uGateDepth,vec3(texcoord,10.+row)).r;
        float joint=window*(1.-smoothstep(.52,1.,openness))*(1.-smoothstep(.04,.074,zH));
        float diffuse=1.-joint*.773;
        incident.rgb*=diffuse;
        incident.a*=1.-joint*.71;
        reflectedLight.directDiffuse*=diffuse;
        reflectedLight.directSpecular*=diffuse;
        reflectedLight.indirectSpecular*=diffuse;
     }
   }
 }
`;
const heartwood=`
 #ifdef USE_MAP
   vec2 gateUV=vMapUv;
   vec2 q=vec2(vCampus.x-.659*vCampus.z,vCampus.y+.811*vCampus.z);
   vec4 cloud=texture2D(uGrain,q*.596+vec2(.493,.352));
   vec4 sand=texture2D(uGrain,gateUV*vec2(.878,3.674)+vec2(.391,.610));
   vec2 turn=gateUV+vec2(.018,.012)*(cloud.ba-.5)+vec2(.002,.003)*(sand.rg-.5);
   float nearby=1.-smoothstep(11.,24.,length(vViewPosition));
   vec3 cut=texture(uTracery,vec3(turn.yx*vec2(.846,1.348),2.)).rgb;
   vec3 oak=texture(uTracery,vec3(turn*vec2(1.241,1.079),45.)).rgb;
   float veins=clamp(dot(oak-vec3(.431,.288,.171),vec3(.653,1.42,.507)),-.51,.52);
   float grain=.794*(cut.g-.5)+.652*veins*uSpecimen+.28*(sand.r-.46);
   float smoke=clamp(.4*cloud.r+.67*cloud.g+.17*(sand.r-.57),0.,1.);
   float damp=1.-smoothstep(.5,1.027,vCampus.y-43.+.134*cloud.g);
   float lane=1.-smoothstep(6.8,9.,abs(abs(vCampus.x-226.)-36.2));
   float use=nearby*lane;
   float grey=dot(diffuseColor.rgb,vec3(.231,.661,.108));
   diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb,vec3(grey),.052+.15*smoke)
     *vec3(1.074,1.159,1.219)*clamp(1.02+grain+.21*(smoke-.49)-.21*damp,.443,1.733),use);
   roughnessFactor=mix(roughnessFactor,clamp(.37+.511*roughnessFactor+.14*smoke-.162*grain-.10*damp,.487,.936),use);
 #endif
`;
const fibres=`
 #ifdef USE_MAP
    vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
    vec3 left=cross(dy,normal),edge=cross(normal,dx);
    float det=dot(dx,left);
    float relief=.0021*grain+.0008*smoke;
    vec3 slopeOak=sign(det)*(left*dFdx(relief)+edge*dFdy(relief))/max(1.e-8,abs(det));
    normal=normalize(normal-use*slopeOak);
 #endif
`;
export function floodgate(m,texture){
 const name=m.name;
 const wood=m.map&&/^Glen • (wood|oak)$/.test(name);
 if(!wood&&!/^Glen • (brass|copper|iron|bark|leather)$/.test(name)
    &&name!=='Loch · Leaf litter on beaten gravel'&&name!=='Pitch · folded grass and worn turf')return;
 const previous=m.onBeforeCompile.bind(m),key=m.customProgramCacheKey();
 m.customProgramCacheKey=()=>key+(wood?'.tunnelOak':'.tunnelOil');
 m.onBeforeCompile=(shader,r)=>{
   previous(shader,r);
   shader.uniforms.uGateDepth={value:texture};
   let source='uniform highp sampler2DArray uGateDepth;\n'+shader.fragmentShader;
   if(wood)source='uniform sampler2D uGrain; uniform highp sampler2DArray uTracery; uniform float uSpecimen;\n'+source
       .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n'+heartwood)
       .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+fibres);
   shader.fragmentShader=source.replace('float aperture=clamp(incident.a,0.,1.);',illumination+'\nfloat aperture=clamp(incident.a,0.,1.);');
 };
 m.needsUpdate=true;
}
