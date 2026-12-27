// The four surveyed iron standards in M2554, in viewer metres. The top
// two square newels are 191 mm above the sloping coping. The first and
// last sockets therefore use an offset cast bracket.
const survey=`
  vec3 pivotAt(float height){
    if(height<70.61)return vec3(-303.34201,69.00735,-13.89809);
    if(height<73.95)return vec3(-297.19171,72.23959,-9.08081);
    if(height<76.41)return vec3(-301.63016,75.64194,-2.25300);
    return vec3(-307.36191,77.17300,-4.01525);
  }
`;
export function chimney(s){
  s.fragmentShader='uniform sampler2D uGrain;\n'+survey+s.fragmentShader
    .replace('outgoingLight=max(',`
      vec3 centre=pivotAt(vCampus.y);
      vec3 glass=vCampus-centre;
      float zone=length(glass.xz);
      if(zone<.112&&abs(glass.y)<.186){
        if(!gl_FrontFacing)discard;
        vec2 surface=vec2(atan(glass.z,glass.x)*.15915494,glass.y*1.913);
        vec4 film=texture2D(uGrain,surface+centre.xy*.073);
        vec4 fume=texture2D(uGrain,surface*vec2(4.,1.27)+vec2(.241,.51));
        float vertical=glass.y+.095;
        float wick=1.-smoothstep(.041,.052,zone);
        float heart=smoothstep(.032,.058,vertical)*(1.-smoothstep(.065,.118,vertical));
        float fogged=smoothstep(.219,.86,film.r*.67+fume.g*.33);
        float gleam=1.-clamp(dot(normal,normalize(vViewPosition)),.0,1.);
        float drop=smoothstep(.636,.799,.52*fume.g+.48*film.r);
        float soot=smoothstep(.02,.16,glass.y+.039*(fume.g-.54))+.15*drop;
        float fuel=pow(max(radiant,uEmitFloor),.67)*(.97+.025*wavering);
        float plume=(1.-smoothstep(.037,.129,vertical))*(1.-.621*gleam);
        float blue=(1.-smoothstep(.002,.027,vertical))*.661;
        vec3 ember=mix(vec3(1.,.193,.024),vec3(1.,.522,.109),heart*(1.-gleam));
        ember=mix(ember,vec3(.313,.41,.621),blue);
        vec3 flare=ember*(.258+.439*heart+.131*plume)*fuel*(.97+.082*wavering);
        vec3 shade=vec3(.514,.164,.036)*(.782+.423*fogged-.292*soot);
        float halo=exp(-124.*pow(glass.y+.045,2.))*(1.-.497*gleam);
        vec3 oil=fuel*shade*(.385+.603*halo+.208*film.g+.135*fume.r);
        oil+=vec3(.42,.244,.089)*(.23+.57*gleam)*fuel*.227;
        oil+=reflectedLight.indirectSpecular*.49+reflectedLight.directSpecular*.65;
        outgoingLight=mix(oil,flare,wick)+diffuseColor.rgb*.124;
        diffuseColor.a=mix(.228+.136*fogged+.26*gleam+.15*soot,.96-.24*gleam,wick);
      }
      outgoingLight=max(`);
}
export function standard(s,metal){
  if(!s.fragmentShader.includes('sampler2D uGrain'))s.fragmentShader='uniform sampler2D uGrain;\n'+s.fragmentShader;
  if(metal){
    s.fragmentShader=survey+s.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 here=vCampus-pivotAt(vCampus.y);
      if(dot(here,here)<.673){
        vec2 lane=vec2(here.x+.49*here.z+.18*here.y,here.y+.51*here.z);
        vec4 beaten=texture2D(uGrain,lane*vec2(4.71,4.29)+.271);
        vec4 pits=texture2D(uGrain,lane*vec2(16.27,21.27)+.83);
        float coarse=smoothstep(.32,.78,.57*beaten.g+.43*pits.r);
        float oxide=smoothstep(.573,.839,.33*beaten.b+.411*beaten.r+.259*pits.g);
        float cap=smoothstep(.113,.194,here.y);
        float along=sin(286.8*here.y+1.13*beaten.g+.86*beaten.r);
        float lathe=(1.-smoothstep(.006,.012,fwidth(here.y)))*.06*along;
        float salt=smoothstep(.73,.85,pits.r)*.56+oxide*.41;
        vec3 mottled=vec3(.969,.928,.845)*(.805+coarse*.47+.274*(beaten.b-.5)+lathe);
        diffuseColor.rgb*=mottled*mix(vec3(1.),vec3(.417,.93,.887),salt);
        roughnessFactor=clamp(roughnessFactor+.094*coarse+.22*oxide-.041*along,.26,.77);
        metalnessFactor*=1.-salt*.613;
        vec3 hill=vec3(beaten.b-.51,pits.r-.53,pits.g-.48);
        normal=normalize(normal+mat3(viewMatrix)*hill*(.118+.071*cap));
      }
    `);
  }else{
    s.fragmentShader=s.fragmentShader.replace('outgoingLight=max(',`
      // A short contact penumbra where the turned flange bears on stone.
      const vec3 feet[4]=vec3[4](vec3(-303.206238,68.31235,-13.90596),
        vec3(-297.19171,71.73559,-9.08081),vec3(-301.63016,75.13794,-2.25300),
        vec3(-307.43961,76.475,-4.12847));
      for(int j=0;j<4;j++){
        vec3 gap=vCampus-feet[j];
        if(abs(gap.y)>.14||dot(gap.xz,gap.xz)>.101)continue;
        float radius=length(gap.xz);
        float support=1.-smoothstep(.002,.091,abs(gap.y));
        float shoulder=1.-smoothstep(.09,.165,radius);
        float hair=1.-smoothstep(.092,.114,radius);
        float rust=smoothstep(.104,.116,radius)*(1.-smoothstep(.117,.19,radius));
        float neck=1.-smoothstep(.099,.246,radius);
        outgoingLight*=1.-support*clamp(.221*neck+.49*shoulder+.196*hair,.0,.937);
        outgoingLight*=mix(vec3(1.),vec3(.886,.758,.58),rust*support*.584);
      }
      outgoingLight=max(`);
  }
}
