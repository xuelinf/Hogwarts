import * as T from 'three';

// Four irradiance strips, measured over the existing south porch, M1743.
// Within each elevation the field has one receiver on the wall itself
// and another on the successive offsets of the two stepped buttresses.
export async function porchLight(campus){
  const result=await fetch(campus.url('craft/portico.ray'));
  if(!result.ok)throw Error('Missing south porch receiver');
  const raw=await new Response(result.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
  if(raw.byteLength!==96*72*4*5)throw Error('Invalid south porch receiver');
  const t=new T.DataTexture(new Uint8Array(raw),96,72*5);
  t.minFilter=t.magFilter=T.LinearFilter;
  t.name='South porch / wall and offset faces';
  t.needsUpdate=true;
  return t;
}
export function porchRole(zone,m){
  if(zone!=='I02'&&zone!=='dI02')return '';
  if(m.name==='Folio • crown')return '.clearPorch';
  if(/^Folio • crown_(pale|blue|umber)$/.test(m.name))return '.quarryPorch';
  if(/^Range • (stone(_old)?|trim)$/.test(m.name))return '.porchBearing';
  return '';
}
const illuminate=`
    {
      vec3 local=vCampus-vec3(-27.,54.,27.);
      float panel=abs(local.x),s=-local.z,h=local.y;
      float outer=step(4.899,panel)*step(-.028,s)*step(s,9.773)*step(-.031,h)*step(h,7.46);
      float nx=sign(local.x)*(nonPerturbedNormal*mat3(viewMatrix)).x;
      float stepped=smoothstep(4.99,5.157,panel);
      vec2 uv=clamp(vec2(s*.1,h/7.5),vec2(.0053,.007),vec2(.9947,.993));
      uv.y=(uv.y+2.*step(.0,local.x))*.20;
      vec4 wall=texture2D(uPortico,uv);
      vec4 buttress=texture2D(uPortico,uv+vec2(0.,.20));
      vec4 sampleAtStone=mix(wall,buttress,stepped);
      // A through jamb or the back of the vault must never pick up exterior sky.
      float exposed=outer*max(smoothstep(.52,.96,nx),stepped*.58);
      float support=max(.0,1.-smoothstep(.053,.468,h));
      float salt=texture2D(uGrain,vec2(s*.814,h*.279)+panel*.131).r;
      vec3 bed=vec3(1.251,1.103,.924)*sampleAtStone.rgb;
      bed*=1.-support*(.46+.21*salt);
      bed=max(bed,vec3(.073,.071,.066)*sampleAtStone.a);
      vec4 measured=vec4(bed,sampleAtStone.a);
      incident=mix(incident,max(incident,measured),exposed);
      // In plan the return face of each terminal buttress is perpendicular
      // to the wall. Reuse its metered elevation only outside the doorway.
      float returned=step(-.761,s)*step(s,.023)*step(3.53,panel)*step(panel,4.936);
      returned*=step(.016,h)*step(h,7.36);
      incident=mix(incident,max(incident,.712*buttress),returned);
      float revealY=step(.88,h)*step(h,5.966);
      float jamb=step(4.703,panel)*step(panel,5.098)*step(.98,s)*step(s,9.021);
      float rim=clamp(.40+.4*nx,.06,.85)*revealY*jamb;
      vec4 returnLight=vec4(vec3(.694,.626,.595)*buttress.rgb,.61*buttress.a);
      incident=mix(incident,max(returnLight,incident),rim);
    }
`;
const stone=`
    {
      vec3 site=vCampus-vec3(-27.,54.,27.);
      vec3 axis=nonPerturbedNormal*mat3(viewMatrix);
      float front=step(4.898,abs(site.x))*step(-9.804,site.z)*step(site.z,.028)*step(site.y,7.46);
      vec2 laid=vec2(site.z+.669*site.x,site.y);
      vec4 speck=texture2D(uGrain,laid*vec2(2.11,1.433)+.172);
      vec4 rain=texture2D(uGrain,laid*vec2(.93,.129)+.884);
      float damp=1.-smoothstep(.033,.81,site.y+.31*(rain.g-.467));
      float close=1.-smoothstep(7.,37.,length(vViewPosition));
      float edge=abs(axis.z)+abs(axis.x);
      float drift=.871+.39*speck.g+.31*(rain.r-.376);
      vec3 dust=mix(vec3(1.186,1.223,1.284),vec3(.622,.727,.577),damp);
      diffuseColor.rgb*=mix(vec3(1.),dust*drift,front);
      normal=normalize(normal+mat3(viewMatrix)*(speck.gba-.5)*(.142*front*close*min(edge,1.)));
      roughnessFactor=clamp(roughnessFactor-.131*damp*front,.27,.999);
    }
`;
// The axes and pitch below match int_revet.lead_span, including the roundel.
// The bars are present on both faces of the full mesh. At a distance the
// subpixel coverage of the same lead keeps the quarries from merging.
const pane=`
  {
    vec3 rel=vCampus-vec3(-27.,54.,27.);
    float u=-rel.z-(rel.z< -5.113?7.3385:2.8875);
    float v=rel.y-1.243;
    vec2 panePos=vec2(u,v);
    vec2 q=vec2(v+1.52*u,v-1.52*u)/.39;
    vec2 footprint=fwidth(q);
    vec2 dist=abs(fract(q+.5)-.5);
    vec2 seam=vec2(1.)-smoothstep(vec2(.039)-.47*footprint,vec2(.039)+.47*footprint+.0002,dist);
    float lead=max(seam.x,seam.y)*min(1.,.262/max(.013,footprint.x+footprint.y));
    float head=length(vec2(u,rel.y-4.74189));
    lead*=smoothstep(.302,.362,head);
    vec4 grit=texture2D(uGrain,panePos*vec2(.813,.651)+rel.z*.024);
    vec2 drop=texture2D(uGrain,panePos*vec2(1.972,.266)).rg;
    vec2 seed=floor(q)+vec2(floor(rel.z*.203),sign(rel.x));
    vec3 f=fract(seed.xyx*vec3(.1077,.1187,.0891));
    f+=dot(f,f.yzx+23.71);
    vec3 fired=fract((f.xxy+f.yzz)*f.zyx);
    float edge=1.-smoothstep(.008,.18,min(v,1.072-abs(u)));
    float outside=smoothstep(.025,.43,sign(rel.x)*(cameraPosition.x-vCampus.x));
    vec3 eye=normalize(cameraPosition-vCampus);
    vec3 glassN=normalize(vec3(sign(rel.x),.093*(drop.r-.481)+.033*(fired.y-.5),.051*(grit.g-.5)));
    float fall=pow(1.-clamp(abs(dot(eye,glassN)),0.,1.),4.7);
    vec3 mirror=reflect(-eye,glassN);
    float upper=smoothstep(-.29,.77,mirror.y+.23*(grit.g-.5)+.122*(fired.r-.5));
    // The last strip contains the four hemispherical visibility probes.
    // Let the overcast sky disappear behind the actual roofs and towers.
    vec2 panelDirection=vec2(atan(mirror.z,max(.001,abs(mirror.x))),asin(clamp(mirror.y,-1.,1.)))*.318309886+.5;
    vec2 probe=clamp(panelDirection,vec2(.0053,.007),vec2(.9947,.993));
    vec4 lightPath=texture2D(uPortico,vec2(probe.x,(4.+probe.y)*.2));
    vec2 westEast=rel.x<.0?lightPath.xy:lightPath.zw;
    float openSky=rel.z< -5.113?westEast.y:westEast.x;
    vec2 horizon=vec2(atan(mirror.x,-mirror.z)*.159154943+.5,panelDirection.y);
    vec3 evening=mix(textureLod(uWest,horizon,.0).rgb,textureLod(uDuskSky,horizon,.0).rgb,uTwilight);
    vec3 building=mix(vec3(.044,.036,.031),vec3(.087,.106,.131),upper);
    vec3 sky=mix(building,min(evening*.721,vec3(.749))+.021,openSky);
    sky=max(sky,vec3(.039,.048,.061));
    vec3 glass=mix(vec3(.899,.974,1.014),vec3(1.194,.862,.601),fired.g*.361);
    vec3 pigment=max(diffuseColor.rgb,vec3(.044));
    float speck=.226+.51*grit.g+.871*fired.r+.175*drop.g;
    float corner=1.-.63*edge;
    vec3 sheen=sky*glass*speck*corner*(.514+.694*fall);
    vec3 glint=min(vec3(.211),reflectedLight.directSpecular*.487+reflectedLight.indirectSpecular*.47);
    vec3 glassColour=sheen+glint+.032*pigment;
    float broad=smoothstep(4.,25.,length(vViewPosition));
    glassColour*=mix(1.,.824,broad);
    glassColour*=mix(vec3(.884,.927,1.121),vec3(1.183,1.01,.791),fired.z);
    float opacity=clamp(.168+.193*fired.b+.221*edge+.391*fall,.13,.74);
    if (PORCH_PIECE) {
      glassColour=(.142+.229*speck)*pigment*corner+.247*sheen;
      opacity=.367+.132*edge;
      lead=0.;
    }
    vec3 came=vec3(.015,.018,.021)+glint*.319;
    float weight=outside;
    outgoingLight=mix(outgoingLight,aerial(mix(glassColour,came,.902*lead),vCampus),weight);
    diffuseColor.a=mix(diffuseColor.a,mix(opacity,.962,lead),weight);
  }
`;
export function finishPorch(shader,role){
  shader.fragmentShader='uniform sampler2D uGrain;\n'+shader.fragmentShader;
  if(role==='.porchBearing'){
    shader.fragmentShader='uniform sampler2D uPortico;\n'+shader.fragmentShader
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>'+stone)
      .replace('vec4 incident=vGi;','vec4 incident=vGi;'+illuminate);
  }else{
    const q=pane.replace('PORCH_PIECE',role==='.quarryPorch'?'true':'false');
    shader.fragmentShader='uniform sampler2D uPortico,uWest,uDuskSky;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',q+'\n#include <opaque_fragment>');
  }
}
