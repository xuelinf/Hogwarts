// Advect a single low deck with multi-scale shear under the measured sky.
// World space in metres. The mirror camera, wet stone basin, and glass
// over the Great Hall see the same weather at the same time.
export const strataSky=`
uniform highp sampler3D uFlue;
uniform float uWeather;
float bankAt(vec3 d, vec3 observer){
  // Shorten the lower-horizon column continuously in distant haze.
  float slope=max(.012,d.y);
  float inv=inversesqrt(.0064+slope*slope);
  vec3 v=d*inv;
  vec3 p=observer+v*max(140.,546.-observer.y);
  float t=uWeather;
  vec3 a=vec3(.000133,.000873,.000179)*(p+vec3(1.32,0.,-.62)*t);
  vec2 broad=texture(uFlue,a+vec3(.325,.338,.264)).rg-.5;
  vec3 curl=vec3(broad.r*.115,.026*broad.g,.036*broad.r);
  vec3 b=mat3(.76,.0,.65,.0,1.,.0,-.65,.0,.76)*(a+curl);
  vec2 strata=texture(uFlue,b*vec3(3.916,1.676,3.51)+.547+vec3(0.,0.,t*.00015)).rg-.5;
  vec3 r=a*vec3(11.93,3.36,13.51)+.082*vec3(strata.y,strata.x,broad.g);
  vec2 rag=texture(uFlue,r+t*vec3(.000096,-.00028,.00018)).rg-.5;
  float heave=dot(broad,vec2(.643,.303))+dot(strata,vec2(.307,.231));
  float detail=dot(rag,vec2(.118,.068))*smoothstep(.025,.19,slope);
  return clamp(.48+1.239*(heave+detail),0.,1.);
}
vec3 phaseSky(vec3 v,float blanket){
  vec3 d=normalize(v);
  vec2 uv=angular(d);
  vec3 sky=mix(textureLod(uWest,uv,0.).rgb,textureLod(uDuskSky,uv,0.).rgb,uTwilight);
  vec3 sun=vec3(-.36388078,.14139253,-.92065136);
  float cosA=clamp(dot(d,sun),.0,1.);
  float fringe=exp(-57.*(1.-cosA));
  float glow=exp(-9.*(1.-cosA));
  float depth=exp(-max(.0,d.y)*6.2);
  float height=smoothstep(.012,.166,d.y);
  float window=1.-smoothstep(.265,.654,blanket);
  float evening=1.-uTwilight*.809;
  // Attenuate the skylight behind the wettest part of the layer.
  float density=(.41-blanket)*(.26+.74*height);
  sky*=clamp(1.+density*.61,.471,1.56);
  sky+=vec3(.028,.038,.058)*(.5+blanket)*(.31+.69*(1.-height));
  // Keep the sun itself fixed at the measured angle. Local shafts move
  // with the lower veil. Warm light stays near the horizon.
  vec3 honey=vec3(.89,.452,.181)*evening;
  float grazing=(.36+.64*window)*(.23+.77*depth);
  sky+=honey*(glow*.278+fringe*.691)*grazing*.674;
  sky+=vec3(.057,.034,.017)*depth*(.73+.47*window)*evening;
  return max(vec3(0.),sky);
}
vec3 daylight(vec3 v) {
  vec3 d=normalize(v);
  return phaseSky(d,bankAt(d,cameraPosition));
}
`;
