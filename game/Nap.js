// The original upholstery has seams in its UV layout at the crown of each
// wing. Use a metric warp field that is continuous across those seams and
// independently mip filtered on each axis. Layer 41 is also used by settees.
export function napShader(s,rug,m){
  const tint=m.name.includes('velvet')?[.439,.039,.059]:m.name.includes('claret')?[.253,.0031,.012]:[1,1,1];
  s.uniforms.uTone={value:tint};
  if(!rug)s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>','diffuseColor.rgb*=uTone;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`
    #include <common>
    uniform vec3 uTone;
    uniform sampler2DArray uTracery;
    uniform sampler2D uGrain;
    vec4 pileSample(vec3 p,vec3 norm,out vec3 tilt){
       vec3 axis=pow(abs(norm),vec3(4.));
       axis/=max(.0001,axis.x+axis.y+axis.z);
       vec4 d=texture(uTracery,vec3(p.zy,41.));
       vec4 e=texture(uTracery,vec3(p.xz,41.));
       vec4 f=texture(uTracery,vec3(p.xy,41.));
       vec2 a=d.gb*2.-1.,b=e.gb*2.-1.,c=f.gb*2.-1.;
       tilt=axis.x*vec3(0.,a.y,a.x)+axis.y*vec3(b.x,0.,b.y)+axis.z*vec3(c,0.);
       return axis.x*d+axis.y*e+axis.z*f;
    }
  `).replace('#include <color_fragment>',`
    #include <color_fragment>
    vec3 weaveNormal=normalize(inverseTransformDirection(normalize(vNormal),viewMatrix));
    vec3 fibreTilt;
    vec2 loom=vec2(dot(vCampus,vec3(.843,.346,.591)),dot(vCampus,vec3(-.492,.85,.539)));
    vec4 strain=texture2D(uGrain,loom*1.132);
    vec4 dyed=texture2D(uGrain,loom*.419);
    vec4 stitch=pileSample(vCampus*1.642+.016*strain.gbr,weaveNormal,fibreTilt);
    float rubbed=clamp(stitch.a-.537,-.158,.162)*step(stitch.a,.964);
    float cut=${rug?'.46':'1.'}*1.000;
    float streak=clamp(rubbed*cut,-.142,.182);
    float crush=clamp((strain.g-.48)*.60+(dyed.r-.53)*.38,-.23,.183)*cut;
    float rip=(strain.b-.50)*.169+(dyed.g-.50)*.26;
    float drag=clamp(.85+.71*(stitch.r-.584)+rip+streak*1.89+.41*crush,.358,1.477);
    float age=clamp(.569*strain.r+.431*dyed.g,0.,1.);
    float av=dot(diffuseColor.rgb,vec3(.264,.642,.094));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(av),.041+.103*age)*drag;
    diffuseColor.rgb*=vec3(.93+age*.111,.842+age*.334,.82+age*.276);
    diffuseColor.rgb*=vec3(1.-.24*streak,1.+.47*streak,1.+.214*streak);
  `).replace('#include <normal_fragment_maps>',`
    normal=normalize(normal+mat3(viewMatrix)*fibreTilt*(.48+.119*cut));
    roughnessFactor=clamp(.762+.149*(strain.b-.55)+.108*drag-.69*streak+.194*crush,.552,.974);
  `).replace('outgoingLight=max(',`
    vec3 incidentFabric=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse;
    vec3 pileBack=min(vec3(1.48),incidentFabric/max(diffuseColor.rgb,vec3(.037))+.104*lightAtPoint);
    float edge=1.-max(.0,dot(normal,normalize(vViewPosition)));
    vec3 lineOfSight=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
    vec3 course=vec3(.777,.227,-.413);
    vec3 crossWeft=course-weaveNormal*dot(course,weaveNormal);
    float rake=dot(lineOfSight,crossWeft);
    float rising=2.31*streak+crush+rake*(3.12*streak-.27*crush);
    float rebound=(.05+.614*pow(edge,2.622))*(.562+.519*drag-.143*rip)*clamp(1.+rising,.31,1.88);
    vec3 glint=(.84*sqrt(max(diffuseColor.rgb,vec3(.0019)))+.079)*pileBack*rebound;
    outgoingLight+=glint*${rug?'.46':'1.'};
    outgoingLight=max(`);
}
export function textile(m){
  if(!/^Folio • (velvet|claret|felt|ochre|tweed|arras)($| \|)/.test(m.name))return '';
  // Keep the pigment of print and carpet. Only replace the old stretched nap
  // on deep upholstery; its replacement is lit by the same local lights.
  const rug=/ (arras|tweed)($| \|)/.test(m.name);
  return rug?'rug':'nap';
}
