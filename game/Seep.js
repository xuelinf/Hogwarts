// The darkened stone under a coping follows the rain, across disconnected
// blocks. Two metres of warm brick need not age like a sheltered limestone rib.
export function seep(shader){
 shader.fragmentShader='uniform sampler2D uGrain;\n'+shader.fragmentShader
 .replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   vec3 facing=nonPerturbedNormal*mat3(viewMatrix);
   float slopeFall=1.-abs(facing.y);
   vec2 course=vec2(dot(vCampus.xz,vec2(.937,.871)),vCampus.y);
   vec2 floorUv=vCampus.xz+vCampus.y*vec2(.437,.63);
   vec2 laid=mix(floorUv,course,smoothstep(.12,.53,slopeFall));
   float zlen=length(vViewPosition);
   vec4 speck=texture2D(uGrain,laid*vec2(1.833,1.551)+.427);
   vec4 dune=texture2D(uGrain,laid*vec2(.136,.176)-.071);
   vec4 lines=texture2D(uGrain,laid*vec2(.793,.058)+.774);
   float ledge=1.-smoothstep(.213,.934,vGi.a);
   float base=(1.-smoothstep(.085,.947,vCampus.y-53.98+.255*(dune.y-.46)))
                *smoothstep(53.33,54.,vCampus.y);
   float dark=smoothstep(.383,.817,.73*lines.r+.16*speck.g+.11*dune.r);
   float stain=clamp(.29*ledge+.54*base+.667*dark*(.431+.57*slopeFall),0.,1.);
   float lichen=smoothstep(.532,.746,speck.r*.316+lines.g*.29+.394*dune.g)*(.41*ledge+.78*base+.13);
   float wet=stain*(.76+.218*dune.a);
   float local=1.-smoothstep(14.,79.,zlen);
   diffuseColor.rgb*=mix(vec3(1.037,1.03,1.018),vec3(.493,.498,.427),wet);
   diffuseColor.rgb*=mix(vec3(1.),vec3(.554,.692,.386),lichen);
   diffuseColor.rgb*=clamp(.793+.332*dune.r+.129*local*(speck.r-.381)+.102*lines.g,.674,1.26);
   vec3 tooth=vec3(speck.b-.5,speck.a-.5,speck.g-.5);
   vec3 grain=mat3(viewMatrix)*tooth;
   normal=normalize(normal+grain*local*(.127+.077*ledge));
   roughnessFactor=clamp(roughnessFactor-.172*wet+local*.056*(speck.r-.46),.274,.988);
 `);
}


// The six flights have different bearings. Fit the walking line in the
// surveyed coordinates of each run. A worn bowl catches a film of rain,
// whereas the vertical returns and the unreached ends carry mineral stains.
export function steps(s){
  s.vertexShader='centroid varying float vTread;\n'+s.vertexShader
    .replace('vTrait=_surface;',`vTrait=_surface;
      vec2 u=vCampus.xz;
      if(vCampus.y>50.087) vTread=u.x+65.;
      else if(vCampus.y>30.523) vTread=dot(u-vec2(-63.256,54.145),vec2(.083045,-.996546));
      else if(vCampus.y>27.856) vTread=dot(u-vec2(-28.386,58.639),vec2(.936329,-.351123));
      else if(vCampus.y>12.738) vTread=dot(u-vec2(-28.254,65.233),vec2(.10291,.994691));
      else if(vCampus.y>10.604) vTread=dot(u-vec2(-55.971,69.456),vec2(.832050,.5547));
      else vTread=u.y-74.;
    `);
  s.fragmentShader='centroid varying float vTread; uniform sampler2D uGrain;\n'+s.fragmentShader
   .replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    vec3 worldUpright=nonPerturbedNormal*mat3(viewMatrix);
    float shelfTop=smoothstep(.32,.91,worldUpright.y);
    float across=vTread;
    vec2 aprons=vec2(across,vCampus.y*1.438+dot(vCampus.xz,vec2(.532,.381))*shelfTop);
    vec4 depthMarks=texture2D(uGrain,vCampus.xz*vec2(.315,.572)+vCampus.y*.091);
    vec4 ribs=texture2D(uGrain,aprons*mix(vec2(1.677,.163),vec2(1.126,.917),shelfTop)+.129*depthMarks.xy);
    ribs=mix(ribs,.623*depthMarks+.377*ribs,shelfTop*.786);
    vec4 crust=texture2D(uGrain,aprons*vec2(3.62,2.71)+.477*ribs.xy);
    vec4 pitting=texture2D(uGrain,vec2(.883*across+.416*vCampus.y,.733*vCampus.y-.463*across)*9.28+.813);
    float burnish=smoothstep(.168,.833,depthMarks.r+.191*ribs.g);
    float margin=smoothstep(.768,1.333,abs(across)+.391*(ribs.r-.5)+.186*(crust.a-.5));
    float closeToLake=1.-smoothstep(1.3,9.6,vCampus.y);
    float upright=smoothstep(.226,.812,.782*ribs.r+.218*crust.r);
    float deposit=clamp(.681*margin+.157*closeToLake+.233*(1.-vGi.a)+.307*upright,0.,1.);
    float grit=.553*ribs.r+.23*crust.r+.22*pitting.a;
    float algae=smoothstep(.68,.922,.479*deposit+.813*grit+.085*depthMarks.g);
    float oxalate=smoothstep(.66,.85,crust.g*.49+ribs.y*.21+pitting.r*.30);
    float track=1.-smoothstep(.127,.637,abs(across+.216-.386*sin(vCampus.y*.781)));
    float sheen=shelfTop*clamp(.822*track+.271*closeToLake+.763*burnish-.453*margin,0.,1.);
    vec3 masonry=diffuseColor.rgb;
    float milled=clamp((crust.r-.52)*.733+(pitting.r-.508)*.482,-.368,.347);
    masonry*=vec3(1.213,1.258,1.237)*(1.+milled)*mix(1.,.537,deposit);
    masonry*=mix(vec3(1.),vec3(.816,.693,.647),upright*(1.-.48*shelfTop));
    masonry=mix(masonry,vec3(.043,.059,.021)*(.86+.731*crust.x),algae*.891);
    masonry=mix(masonry,vec3(.289,.302,.218),.285*oxalate*(1.-track));
    diffuseColor.rgb=masonry*mix(1.,.732,sheen);
    roughnessFactor=clamp(mix(roughnessFactor,.153+.139*crust.g,sheen*.91)+algae*.214+milled*.176,.115,.823);
   `)
   .replace('        // RECEIVER',`        // RECEIVER
        // Broken grazing reflections on damp, polished nosings.
        float grazing=1.-abs(dot(normal,normalize(vViewPosition)));
        reflectedLight.indirectSpecular*=1.+sheen*(.31+grazing*.69);
   `);
}
