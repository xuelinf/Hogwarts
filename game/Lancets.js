import * as T from 'three';
/** Derive a local origin at the sill of each actual connected window.
 * All LOD decks index the same vertex set. No UV drawings of fake rooms. */
export function setOut(g){
  if(g.getAttribute('lancet'))return;
  const p=g.getAttribute('position'),f=g.index.array,N=p.count;
  const attr=new Float32Array(N*4),phase=new Float32Array(N);
  const parent=new Int32Array(N);
  for(let i=0;i<N;i++)parent[i]=i;
  function find(i){
    while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}
    return i;
  }
  for(let i=0;i<f.length;i+=3){
    let a=find(f[i]);
    parent[find(f[i+1])]=a;parent[find(f[i+2])]=a;
  }
  const cells=new Map();
  for(let i=0;i<N;i++){
     const j=find(i);
     let cell=cells.get(j);
     if(!cell)cells.set(j,cell=[1e6,-1e6,1e6,-1e6,1e6,-1e6]);
     const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
     cell[0]=Math.min(cell[0],x);cell[1]=Math.max(cell[1],x);
     cell[2]=Math.min(cell[2],y);cell[3]=Math.max(cell[3],y);
     cell[4]=Math.min(cell[4],z);cell[5]=Math.max(cell[5],z);
  }
  // Some towers have narrow square-headed lights. The two top corners
  // still exist, unlike the single apex of a pointed lancet.
  for(let i=0;i<N;i++){
     const a=cells.get(find(i));
     if(p.getY(i)<a[3]-.0002)continue;
     const u=2.*p.getX(i)-a[0]-a[1],v=2.*p.getZ(i)-a[4]-a[5];
     if(u*u+v*v>.842*((a[1]-a[0])**2+(a[5]-a[4])**2))a[6]=true;
  }
  for(let i=0;i<N;i++){
     const a=cells.get(find(i)),j=4*i;
     const x=p.getX(i)-(a[0]+a[1])*.5,z=p.getZ(i)-(a[4]+a[5])*.5;
     let w=Math.hypot(a[1]-a[0],a[5]-a[4]),h=a[3]-a[2];
     if(w<.168||h<.369||w>8.28||h>14.)w=0;
     const sign=Math.sign((a[1]-a[0])>a[5]-a[4]?x:z);
     const random=Math.sin((a[0]+a[1])*5.321+(a[4]+a[5])*17.190+a[2]*57.123)*1831.221;
     phase[i]=w?random-Math.floor(random):.536;
     attr[j]=Math.hypot(x,z)*sign;attr[j+1]=p.getY(i)-a[2];
     attr[j+2]=w*.5;attr[j+3]=a[6]?-h:h;
  }
  g.setAttribute('lampPhase',new T.BufferAttribute(phase,1));
  g.setAttribute('lancet',new T.BufferAttribute(attr,4));
}
export const quarries=`
uniform sampler2D uGrain;
centroid varying vec4 vLightBox;
varying float vHearth;
float lineDensity(float value,float inner,float blur){
    return 1.-smoothstep(inner-max(blur,.001),inner+max(blur,.001),value);
}
vec3 stained(vec2 p){
   vec3 v=fract(vec3(p.xyx)*vec3(.1031,.10357,.0973));v+=dot(v,v.yzx+33.33);
   return fract((v.xxy+v.yzz)*v.zyx);
}
`;
export const inGlass=`
  // Grid of hand-blown quarries. The thicker border lead follows the
  // springing of the pointed stone arch. In the room the glass transmits.
  vec2 lateral=vec2(vCampus.x*.8803+vCampus.z*.9343,vCampus.y);
  vec2 local=vLightBox.xy;
  float width=vLightBox.z,height=abs(vLightBox.w);
  float framed=step(.014,width);
  vec2 tile=mix(lateral,local,framed);
  float stem=length(vViewPosition);
  vec2 grit=texture2D(uGrain,lateral*vec2(.652,.541)).rg;
  vec4 drips=texture2D(uGrain,lateral*vec2(.511,.0321)+.197);
  float blister=(grit.g-.5)*.014+(drips.r-.5)*.0073;
  float wobble=.031*sin(tile.x*14.7+4.32*drips.g)*sin(tile.y*21.71+sin(tile.x*9.47));
  vec2 pattern=tile*vec2(3.231,2.719);
  vec2 segment=vec2(pattern.x+pattern.y,pattern.x-pattern.y)+blister;
  vec2 distanceToSeam=abs(fract(segment)-.5);
  vec2 footprint=fwidth(segment);
  // Cames lie at n + .5. A single cast quarry has one tint all
  // the way between its four leads, including the obscured edges.
  vec3 kiln=stained(floor(segment+.5)+floor(width*2.1));
  float count=mix(1.,.0,smoothstep(.83,2.14,footprint.x+footprint.y));
  float leadRail=max(lineDensity(distanceToSeam.x,.026,footprint.x*.492),lineDensity(distanceToSeam.y,.026,footprint.y*.492));
  leadRail*=count*min(1.,.093/max(.019,footprint.x+footprint.y));
  float wy=abs(local.x)/max(.113,width);
  float zhead=max(.0,local.y-height+width*1.53)/(1.53*max(width,.111));
  float rim=(1.-length(vec2(wy,zhead)))*width;
  if(vLightBox.w<0.)rim=min(width-abs(local.x),height-local.y);
  float edge=mix(.5,min(local.y,rim),framed);
  float size=max(.002,length(fwidth(local)));
  float iron=max(lineDensity(abs(edge-.11),.015,size*.53),lineDensity(abs(edge-.055),.014,size*.53));
  float bande=1.-smoothstep(.015,.019+size,abs(fract(tile.y*.724)*1.38-.737));
  float saddle=max(iron,bande*min(1.,.137/size))*framed;
  // Diamond cames terminate on a perimeter bar, bedded in putty. A
  // diagonal must never continue below the bar and into the masonry.
  float borderRail=lineDensity(edge,.024,size*.58)*framed;
  float meshEnd=mix(1.,smoothstep(.096-size*.4,.103+size*.4,edge),framed);
  float lead=max(max(leadRail*meshEnd,saddle),borderRail);
  float border=1.-smoothstep(.106,.121+size,edge);
  float ring=exp(-pow(abs(edge-.182)*5.9,2.));
  float cool=clamp(.051+.613*border+.17*ring,0.,1.);
  vec3 fire=pow(max(uHeat,vec3(.023)),vec3(.87,.94,.934));
  float flux=max(uEmitFloor,radiant);
  float thick=clamp(.512+.726*grit.g+.13*grit.r+.27*(drips.r-.5)+wobble,.45,1.41);
  float drip=mix(.94,.431,smoothstep(.29,.819,drips.r));
  vec3 salt=mix(vec3(1.),vec3(1.08,.609,.372),smoothstep(.42,.68,grit.r));
  vec3 variation=mix(vec3(.907,.958,1.),vec3(1.096,.811,.667),kiln.r)*(.367+1.046*kiln.b);
  salt*=mix(vec3(.842,.773,.657),variation,count*meshEnd);
  // The perimeter strip is continuous beyond the last lead.
  float trimTone=mix(smoothstep(.26,.79,vHearth),step(.5,kiln.g),meshEnd);
  salt=mix(salt,mix(vec3(.116,.273,.407),vec3(.864,.113,.051),trimTone),cool);
  vec3 looking=normalize(cameraPosition-vCampus);
  vec3 N=normalize(normal*mat3(viewMatrix)+.047*vec3(drips.b-.5,grit.x-.5,drips.a-.5));
  float glint=pow(1.-clamp(abs(dot(N,looking)),.0,1.),3.61);
  float glow=(.029+.591/(1.+.647*flux))*(.178+.893*smoothstep(.11,.947,vHearth));
  fire*=mix(vec3(1.,.764,.552),vec3(.884,.993,1.09),vHearth);
  vec3 fireLit=fire*(flux*glow)*salt*thick*drip*(.467+.533*smoothstep(.002,.35,edge));
  vec3 silver=mix(vec3(.019,.031,.051),vec3(.073,.112,.161),glint)*(.711+.571*drips.r);
  float halfRound=min(distanceToSeam.x,distanceToSeam.y);
  float bevel=smoothstep(.001,.019,halfRound)*(1.-smoothstep(.017,.031+size,halfRound));
  vec3 lintel=vec3(.016,.015,.014)+min(vec3(.073),reflectedLight.directSpecular*.24);
  lintel+=vec3(.019,.021,.023)*(.233+grit.r*.713)*bevel*meshEnd*(1.-saddle);
  lintel=mix(lintel,vec3(.033,.028,.024)*(.55+.94*grit.g),borderRail);
  vec3 litPane=fireLit+silver+min(vec3(.22),.81*reflectedLight.indirectSpecular+.34*reflectedLight.directSpecular);
  vec3 roomDelta=vCampus-uEntry.xyz;
  vec2 pane=vec2(dot(roomDelta.xz,uAxis.xy),dot(roomDelta.xz,uAxis.zw));
  float reach=max(max(abs(pane.x)-uWalls.x,abs(pane.y)-uWalls.y),max(-roomDelta.y,roomDelta.y-uWalls.z));
  float inside=uRoomCount>0?uEntry.w*(1.-smoothstep(.27,1.21,reach)):0.;
  litPane=mix(litPane,silver+vec3(.098,.14,.21)*(.822+grit.r*.432)*salt+fireLit*.087,inside);
  float distant=smoothstep(24.,106.,stem);
  lead=mix(lead,.117,distant);
  litPane=mix(litPane,litPane*.79+vec3(.024,.021,.018),distant);
  outgoingLight=aerial(mix(litPane,lintel,lead*.913),vCampus);
  float visibleThrough=mix(.832,.584,glint)*(.794+border*.166);
  float opaque=mix(.462,.962,smoothstep(.03,.552,flux))*(.882+.112*visibleThrough);
  diffuseColor.a=mix(mix(opaque,.168+border*.273+wobble,inside),.959,lead);
`;
