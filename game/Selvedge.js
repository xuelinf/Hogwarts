// Tangent frames of land_pitch.tower in viewer coordinates. The hanging
// side walls breathe with their existing keys. A tied edge has no motion.
const frame=`
  centroid varying vec4 vShelter;
  centroid varying vec2 vBearing;
`;
const canopy=`
  const vec4 bases[14]=vec4[14](
    vec4(267.979252,-297.811235,-1.4444703,59.557260),
    vec4(260.507631,-329.850771,-1.2231250,59.567170),
    vec4(245.461990,-356.133282,-0.8137092,61.363080),
    vec4(226.000000,-365.856000,0.0000000,58.962280),
    vec4(206.538010,-356.133282,0.8137092,59.982970),
    vec4(191.492369,-329.850771,1.2231250,62.096160),
    vec4(184.020748,-297.811235,1.4444703,59.434060),
    vec4(184.020748,-250.188765,1.6971223,59.299290),
    vec4(191.492369,-218.149229,1.9184677,61.419770),
    vec4(206.538010,-191.866718,2.3278835,60.356080),
    vec4(226.000000,-182.144000,-3.1415927,58.999950),
    vec4(245.461990,-191.866718,-2.3278835,61.618340),
    vec4(260.507631,-218.149229,-1.9184677,60.400160),
    vec4(267.979252,-250.188765,-1.6971223,59.647220)
  );
  vec4 site=bases[0];
  float best=1.e7;
  for(int i=0;i<14;i++){
     vec2 lag=vCampus.xz-bases[i].xy;
     float distSq=dot(lag,lag);
     if(distSq<best){best=distSq;site=bases[i];}
  }
  vec2 inward=vec2(cos(site.z),-sin(site.z));
  vec2 plan=vCampus.xz-site.xy;
  vBearing=inward;
  vShelter=vec4(dot(inward,plan),dot(vec2(inward.y,-inward.x),plan),vCampus.y-site.w,site.w);
`;

// Locate every cut and turned edge in metres. The canopy and its skirt
// have eight strips per side. The face below the railing has ten points.
// Wall panels follow the sag of the hem at the native checker spacing.
const sewing=`
  vec3 frameN=nonPerturbedNormal*mat3(viewMatrix);
  vec2 width=vBearing;
  vec2 depth=vec2(width.y,-width.x);
  vec3 room=vShelter.xyz;
  float side=abs(dot(frameN.xz,width))>abs(dot(frameN.xz,depth))?1.:0.;
  vec2 coord=vec2(room.x+room.y*.257,room.z);
  vec2 stitch=vec2(1.);
  float trim=1.,canopyBack=.0;
  float roof=max(abs(room.x)/3.935,abs(room.y)/3.393);
  if(roof<1.04&&room.z>2.86&&room.z<6.585){
    bool end=abs(room.x)/3.935>abs(room.y)/3.393;
    float e=end?3.393:3.935;
    float f=end?room.y:room.x;
    bool curtain=abs(frameN.y)<.29;
    float s=curtain?1.:max(roof,.018);
    float u=(f/(s*e)+1.)*.5;
    float a=3.632-.151*sin(3.141593*u);
    float rise=room.z-a;
    float w=e*.25*s;
    coord=vec2(u*2.*e,rise);
    stitch=vec2(abs(fract(u*8.+.5)-.5)*w,abs(rise));
    trim=curtain?abs(rise+.417):abs(rise);
    canopyBack=curtain?.64:.91;
  }else if(room.y< -3.315&&room.y> -3.478&&abs(room.x)<3.491&&room.z>-.518&&room.z<.97){
    float panel=(room.x+3.485)/.697;
    float down=.95-room.z;
    float bottom=.703+(.293+.44*sin(3.141593*floor(panel)/9.))*(1.-abs(fract(panel)-.5)*2.);
    coord=vec2(room.x,down);
    stitch=vec2(abs(fract(panel+.5)-.5)*.697,abs(down));
    trim=abs(bottom-down)*.61;
    canopyBack=.24;
  }else if(abs(room.x)<4.075&&abs(room.y)<3.521&&room.z<.056){
    float halfSpan=mix(3.485,2.874,side);
    float along=mix(room.x,room.y,side);
    float sideBottom=side>.5?.863:room.y<.0?4.686:3.64;
    float height=vShelter.w-42.841-sideBottom;
    float count=max(6.,floor(.5+height*3./halfSpan));
    float u=(along/halfSpan+1.)*.5;
    float sag=sin(3.141593*u)*(.117+.073*cos(4.67*(1.+room.z/height)));
    float v=(room.z+sag)/height;
    coord=vec2(u*2.*halfSpan,v*height);
    stitch=abs(fract(vec2(6.*u,v*count)+.5)-.5)*vec2(halfSpan/3.,height/count);
    trim=min(abs(v*height),abs((1.+v)*height));
    canopyBack=.19+.22*smoothstep(-4.7,.1,room.z);
  }
  float pixel=max(length(dFdx(coord)),length(dFdy(coord)));
  float local=1.-smoothstep(14.,38.,length(vViewPosition));
  vec2 footing=coord+vShelter.w*vec2(2.177,-1.13);
  vec4 rain=texture2D(uGrain,footing*vec2(.847,.143));
  vec4 snag=texture2D(uGrain,footing*vec2(2.916,1.16)+.724);
  vec4 fluff=texture2D(uGrain,footing*vec2(6.177,5.73)-.31);
  vec2 cord=coord*vec2(.837,1.137)+(.0024*snag.gb-.0012);
  vec3 warp=texture(uTracery,vec3(cord,41.)).rgb;
  float widthM=max(.0006,.414*pixel);
  float d=min(stitch.x,stitch.y);
  float fold=1.-smoothstep(.011-widthM,.015+widthM,d);
  float roll=1.-smoothstep(.032-widthM,.045+widthM,trim);
  float join=max(fold,roll);
  float threadDist=stitch.x<stitch.y?coord.y:coord.x;
  float twine=abs(fract(threadDist*49.+.033*fluff.r)-.5);
  float thread=(1.-smoothstep(.248,.38+6.*pixel,twine))*
       (1.-smoothstep(.0013,.0024+widthM,abs(d-.017)))*(1.-smoothstep(.006,.019,pixel));
  float pleat=sin(coord.x*23.98+1.17*rain.g+.338*snag.a+.73*coord.y);
  float braid=sin(coord.x*67.73+1.4*rain.g+.617*snag.a+.53*coord.y);
  float rib=smoothstep(.42,.788,pleat*.324+.422*rain.b+.316*snag.a);
  float tattered=smoothstep(.336,.773,.394*rain.g+.292*snag.r+.314*rain.b);
  float downpour=.673*rain.g+.237*snag.a+.09*fluff.g;
  float warpTilt=(warp.r-.646)*.929+.337*(fluff.b-.52);
  // A pair of crossed threads is only resolvable near the spectator.
  vec2 grain=coord*vec2(63.3,71.23)+.189*snag.rg;
  float warpFibre=(1.-smoothstep(.003,.011,pixel))*
    (.065*cos(6.2831853*grain.x)+.058*cos(6.2831853*grain.y));
  float shadeTwill=(.923+.69*(downpour-.49)+.324*(snag.g-.5)+.227*(fluff.g-.5)
       +.078*pleat+.051*braid-.118*rib+.755*warpTilt+warpFibre);
  float high=dot(diffuseColor.rgb,vec3(.289,.587,.124));
  vec3 raised=mix(diffuseColor.rgb,vec3(high)*vec3(1.04,1.,.88),.034+.093*tattered);
  raised*=vec3(1.03,.97,.94)*clamp(shadeTwill,.39,1.67);
  raised*=1.-.279*join-.14*(1.-smoothstep(.037,.087,trim));
  raised+=vec3(.119,.094,.058)*thread;
  diffuseColor.rgb=mix(diffuseColor.rgb*(.897+.166*downpour),raised,local);
  roughnessFactor=mix(roughnessFactor,.804+.085*(fluff.b-.44)+.064*join-.122*downpour,local);
  // Work in the deformed surface frame so the normal follows a billow.
  vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
  vec3 east=cross(dy,normal),north=cross(normal,dx);
  float det=dot(dx,east);
  float ridge=.0031*join+.0017*warpTilt+.00132*thread+.0047*pleat+.0026*braid;
  vec3 slopeCanvas=sign(det)*(east*dFdx(ridge)+north*dFdy(ridge))/max(abs(det),1.e-9);
  vec3 nap=vec3(warp.gb-.5,fluff.g-.5);
  normal=normalize(normal+local*(.218*mat3(viewMatrix)*nap-.82*slopeCanvas));
`;
const linen=`
  float grazing=1.-clamp(dot(normal,normalize(vViewPosition)),.0,1.);
  float softEdge=smoothstep(.09,.83,grazing);
  float shear=.1+.9*pow(softEdge,2.);
  vec3 fibreLight=sqrt(max(diffuseColor.rgb,vec3(.001)));
  float veil=.56+.44*clamp(shadeTwill,.39,1.57);
  float lit=1.-.73*smoothstep(.16,.79,lightAtPoint.r);
  vec3 skyLinen=vec3(.83,.804,.761)*(.16+.84*uLuminance);
  // The broad timber deck excludes sky from the lower stair wall.
  float deck=.276+.724*smoothstep(-2.47,.108,room.z);
  float ambient=.394+.606*smoothstep(.049,.768,vGi.a);
  vec3 liftCanvas=diffuseColor.rgb*skyLinen*((.135+.173*canopyBack)*lit+.037)
       +fibreLight*vec3(1.,.916,.821)*(.011+.028*shear)*veil;
  outgoingLight+=liftCanvas*local*deck*ambient;
`;
export function canvas(s){
  s.vertexShader=frame+s.vertexShader.replace('vCampus=(modelMatrix*campusPos).xyz;','vCampus=(modelMatrix*campusPos).xyz;\n'+canopy);
  s.fragmentShader=frame+'uniform sampler2D uGrain;uniform highp sampler2DArray uTracery;\n'+s.fragmentShader
    .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+sewing)
    .replace('outgoingLight=max(',linen+'\n outgoingLight=max(');
}
