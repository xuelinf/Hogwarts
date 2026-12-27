// All projected layers use metres. Individual block UVs carry the grain;
// runoff and the height of the tide line cross the joints continuously.
export const stoneAge=`
uniform sampler2D uGrain;
struct Aging{vec3 coat;vec3 stain;float soak;float oxide;float pit;};
Aging yearsAt(vec3 w,vec3 up,float contact,float metal,float isRock){
  Aging a;
  a.oxide=0.;a.coat=vec3(1.);a.pit=1.;a.stain=vec3(1.);a.soak=0.;
  bool well=all(lessThan(abs(w-vec3(-41.62,56.27,34.46)),vec3(5.62,2.45,5.394)));
  bool bank=w.y>52.34&&w.y<65.7;
  if(!bank||metal<.287&&isRock<.1)return a;
  vec3 d=abs(up);float vertical=1.-d.y;
  vec2 u=vec2(w.x*.897+w.z*1.211,w.y-.269*w.z+.317*w.x);
  vec2 plane=w.xz+vec2(.142,.212)*w.y;
  vec2 side=vec2(w.x*.873+w.z*.779,w.y);
  vec2 uv=mix(side,plane,d.y);
  vec4 earth=texture2D(uGrain,uv*vec2(.264,.353)+.413);
  vec2 form=texture2D(uGrain,u*.134-.517).rg;
  vec2 cap=texture2D(uGrain,uv*vec2(1.264,.063)+.641).rg;
  vec4 flake=texture2D(uGrain,u*1.614+.156);
  float m=earth.g*.421+cap.y*.237+form.x*.274+form.y*.068;
  float wet=mix(.756,.482,smoothstep(.0,.656,contact));
  float chip=clamp(.44*flake.r+.24*earth.b+.185*earth.a+.135*flake.b,0.,1.);
  float foot=1.-smoothstep(-.018,.417,w.y-54.);
  float tide=0.;
  if(well){
     float radial=length(w.xz-vec2(-41.62,34.46));
     float stem=(1.-smoothstep(2.117,2.363,radial));
     float b=w.y-54.683+(earth.r-.5)*.173;
     tide=(1.-smoothstep(-.021,.193,b))*stem;
     wet+=stem*(1.-smoothstep(.73,1.279,w.y-54.))* .193;
     wet+=stem*(1.-smoothstep(1.45,2.173,abs(radial-1.455)))*.087;
     wet+=smoothstep(.581,.831,earth.r)*.153;
  }
  float run=cap.x*.295+cap.y*.417+earth.r*.288;
  float grey=smoothstep(.428,.697,run+.26*vertical*(m-.42))*.81;
  float shade=clamp((1.-contact)*.523,0.,.42)+.224*foot;
  float built=clamp((chip-.44)*1.628+(m-.53)*1.383+.631*shade,.0,1.);
  float moss=smoothstep(.593,.77,.74*m+.16*flake.g+.1*cap.x+.071*foot+.126*tide+.133*shade)*.919;
  float lichen=smoothstep(.68,.739,.71*form.y+.194*cap.y+.096*flake.a);
  a.soak=smoothstep(.51,1.083,wet+.164*tide+.192*foot+.177*grey+.082*vertical)*.88;
  a.oxide=smoothstep(.56,.68,.51*chip+.49*m+.19*shade)*metal;
  a.stain=mix(vec3(1.),vec3(.661,.481,.369),built*.68+grey*.417);
  a.stain*=mix(vec3(1.),vec3(.26,.338,.234),clamp(.7*foot+.62*tide+.143*grey,0.,1.));
  a.stain=mix(a.stain,vec3(.173,.234,.095)*(.49+1.09*flake.g),moss);
  a.stain=mix(a.stain,vec3(.879,.88,.73),lichen*.372);
  a.stain*=vec3(1.,.937,.831)*mix(1.,.497,a.soak);
  float feather=smoothstep(52.34,53.91,w.y)*(1.-smoothstep(63.2,65.7,w.y));
  a.stain=mix(vec3(1.),a.stain,feather);a.pit=mix(1.,.797+chip*.477,feather);a.oxide*=feather;a.soak*=feather;
  return a;
}
`;
export const rock=`
  float cliff=step(2.51,layer)*step(layer,4.49);
  Aging wear=yearsAt(vCampus,normalize(vNormal*mat3(viewMatrix)),vSheen.a,vSheen.y,cliff);
  if(cliff>.5)diffuseColor.rgb*=wear.pit*wear.stain;
  if(wear.oxide>.0)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.053,.113,.102),wear.oxide);
`;


export const winds=`
    // Crown sway is continuous at every branch joint. A weaker, quicker
    // torsion grows along each leaf blade from the anchored petiole.
    float layer=floor(aPigment.w*255.+.5);
    bool autumn=layer==36.,bark=layer==40.;
    bool leafy=layer==35.||autumn;
    if(bark||leafy){
        vec3 p=position;
        float wind=sin(dot(p.xz,vec2(.379,.211))+uTime*1.712);
        float eddy=.53*cos(p.x*.79+p.y*.41+uTime*2.81)+.21*sin(p.z*1.183+uTime*3.07);
        float gust=.77+.3*sin(uTime*.467+p.z*.08);
        bool tree=(autumn||bark)&&((p.x< -21.&&p.x> -71.&&p.z>21.&&p.z<45.)||(p.x>83.&&p.x<105.&&abs(p.z)<6.));
        float exposed=tree?smoothstep(54.91,64.7,p.y):0.;
        transformed.xz+=exposed*vec2(.063,-.026)*(wind+eddy)*gust;
        if(leafy){
           float flutter=sin(uTime*6.8+p.x*4.1+p.y*6.47+p.z*4.61);
           float bladeLength=uv.y;
           if(layer==35.&&uv.x>10.&&uv.x<14.){
              float y=uv.x<11.?536.:uv.x<12.?493.:uv.x<13.?1119.:1123.;
              float apex=uv.x<11.?19.:uv.x<12.?26.:uv.x<13.?628.:614.;
              bladeLength=clamp((y+(uv.y-1.)*1254.)/(y-apex),-.099,1.);
           }
           float tip=bladeLength*(layer==35.&&p.y>29.&&p.y<48.?1.:smoothstep(54.052,54.7,p.y));
           float small=autumn?.019:.011;
           transformed+=tip*vec3(.444*wind+.67*flutter,.76*eddy+.33*flutter,.63*wind-.382*flutter)*small*gust;
        }
    }
`;
