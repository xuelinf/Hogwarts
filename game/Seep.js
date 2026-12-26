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
