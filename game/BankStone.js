// Extra surface response on the static blocks of Four Winds. Geometry, controls,
// moving bronze and water keep their original programs and registration.
const weather=`
{
  vec3 p=vCampus-vec3(-41.62,53.986,34.46);
  vec2 at=abs(p.xz);
  float r=max(at.x,at.y);
  float proximity=1.-smoothstep(11.,33.,length(vViewPosition));
  float rockHere=step(3.9,layer)*step(layer,4.1)*proximity;
  vec3 N=nonPerturbedNormal*mat3(viewMatrix);
  float face=smoothstep(.16,.96,N.y);
  // Continuous stone grain over each chamfer, at a different scale to the
  // limestone texture. BA is a signed slope on the existing grain plate.
  vec2 uv=p.xz+vec2(.373,.552)*p.y;
  vec2 fall=vec2(p.x*.76+p.z*.879,p.y);
  vec4 pores=texture2D(uGrain,(uv+fall*.71)*2.557);
  vec2 ledge=texture2D(uGrain,uv*.494+fall*.311).rg;
  vec2 streak=texture2D(uGrain,fall*vec2(1.336,.119)).rg;
  float coarse=ledge.r*.47+pores.r*.19+streak.g*.34;
  float pits=smoothstep(.59,.78,.43*ledge.g+.57*pores.g);
  float dark=1.-smoothstep(.028,.243,p.y+.168*(ledge.g-.5));
  float humid=dark*.64;
  float polished=0.,copper=0.,joint=0.;
  float plane=1.;
  vec3 tone=vec3(1.);
  if(r>3.){
    // Seats share a profile. The third one faces north. The middle strip
    // stays worn and clean and runoff develops just under each bronze shoe.
    bool across=p.z>3.;
    vec2 seat=across?p.xz-vec2(-.50,4.83):p.zx-vec2(.14,p.x<.0?-4.68:5.13);
    vec2 ds=abs(seat);
    float outer=smoothstep(.186,.331,ds.y+.034*(pores.r-.5));
    float ends=smoothstep(.963,1.518,ds.x+.211*(ledge.g-.5));
    float slab=smoothstep(.411,.457,p.y);
    float crown=smoothstep(.488,.548,p.y);
    float side=smoothstep(.181,.346,ds.y);
    float shoe=abs(ds.x-1.387+.017*(pores.r-.5));
    copper=(1.-smoothstep(.007,.087,shoe))*(.462+.49*streak.r)*side;
    copper*=smoothstep(.305,.395,p.y)*(1.-smoothstep(.512,.552,p.y));
    float lip=1.-smoothstep(.003,.027,abs(p.y-.431+.007*(ledge.r-.5)));
    joint=(.261*lip+.164*(1.-slab))*side;
    float strip=1.-smoothstep(.043,.287,abs(seat.y+.049)+.086*(ledge.g-.5));
    polished=strip*(1.-ends*.833)*face*crown;
    float exposed=slab*(.197+.628*outer+.332*ends);
    float bleed=smoothstep(.483,.713,coarse+streak.r*.16-.04);
    humid+=exposed*bleed+.22*(1.-slab)*streak.g;
    tone=mix(across?vec3(.938,.871,.819):(p.x<0.?vec3(.913,.926,.934):vec3(.979,.915,.813)),
             vec3(1.138,1.115,1.087),polished);
    tone*=1.-.193*outer*ends;
    plane+=.691*(coarse-.5)+.432*(pores.g-.5);
  }else{
    // Distances to the nearest face and joint of the twelve-sided lower bowl.
    // Copper strips bridge two dressed blocks, tangent to the coping.
    vec2 f=vec2(max(at.x,at.y),min(at.x,at.y));
    bool diagonal=f.y>.57735027*f.x;
    float axial=diagonal?.70710678*(f.x+f.y):.965925826*f.x+.258819045*f.y;
    float along=diagonal?.70710678*(f.x-f.y):abs(.965925826*f.y-.258819045*f.x);
    float margin=min(2.344-axial,axial-2.00);
    float edge=1.-smoothstep(.024,.151,margin);
    float tie=length(max(vec2(along-.084,abs(axial-2.214)-.027),0.));
    float ring=smoothstep(1.9,2.,axial);
    float top=smoothstep(.634,.725,p.y);
    float lip=ring*top;
    float washed=1.-smoothstep(.683,.827,p.y+.084*(coarse-.523));
    float inland=1.-smoothstep(2.035,2.207,axial+.054*(ledge.r-.5));
    float film=lip*inland*(.21+.731*washed+.441*ledge.g);
    float wetRim=smoothstep(.465,.701,coarse+.077*streak.g);
    float salts=smoothstep(.472,.724,pores.g*.63+ledge.g*.37);
    float rim=ring*top*(1.-smoothstep(.846,1.,p.y));
    float pedestal=1.-smoothstep(.664,.887,axial);
    float neck=pedestal*(1.-smoothstep(.668,1.047,p.y+.14*(ledge.g-.53)));
    humid+=film+rim*.67*wetRim+.49*neck;
    polished=face*rim*(1.-edge)*(.81-.32*wetRim);
    copper=lip*(1.-smoothstep(.002,.074,tie+.082*(pores.g-.5)))*(.21+1.144*ledge.r);
    joint=lip*.558*(1.-smoothstep(.0,.028,tie));
    joint+=.224*ring*(1.-smoothstep(.51,.68,p.y))*(1.-smoothstep(.01,.083,abs(p.y-.615)));
    float flutes=smoothstep(1.982,2.188,p.y)*(1.-smoothstep(2.453,2.602,p.y));
    plane+=.661*(coarse-.5)+.341*(pores.g-.5);
    plane+=.178*(flutes+.45*rim)*salts;
    tone=mix(vec3(1.),vec3(.733,.861,.743),clamp(.69*film+.423*neck,0.,1.));
    tone*=1.-.184*edge*rim;
    tone*=1.-.211*flutes*(1.-face)*streak.g;
  }
  humid=clamp(humid,0.,1.);
  tone*=plane*(1.-.337*humid)*(1.-.351*pits)*(1.-joint);
  tone*=mix(vec3(1.),vec3(.434,.603,.499),clamp(copper*(.152+.759*coarse+.167*pores.r),0.,.747));
  diffuseColor.rgb*=mix(vec3(1.),tone,rockHere);
  float rough=mix(roughnessFactor,.377+.141*pores.r,polished);
  rough=mix(rough,.223+.133*ledge.r,humid*.841);
  roughnessFactor=mix(roughnessFactor,clamp(rough+pits*.136,.21,.88),rockHere);
  vec3 grain=vec3(pores.b-.5,pores.g-.5,pores.a-.5);
  normal=normalize(normal+mat3(viewMatrix)*grain*rockHere*(.218+.171*pits-.109*polished));
}
`;

export function bankStone(material){
  const m=material.clone();
  m.name='Four Winds / seats and basin';
  m.customProgramCacheKey=()=> 'tracery.bank.1';
  m.onBeforeCompile=(s,r)=>{
    material.onBeforeCompile(s,r);
    s.fragmentShader=s.fragmentShader.replace('#include <lights_physical_fragment>',weather+'\n#include <lights_physical_fragment>');
  };
  material.addEventListener('dispose',()=>m.dispose());
  return m;
}
