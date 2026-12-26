// Local conditions on the covered span. Damp rises at the bottom rail.
// At the eaves the open north and south bays provide very different fill.
export function spanTimber(s,face){
  if(face==='spikes'){
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
       float span=clamp((vCampus.x+165.)/78.,0.,1.);
       float bank=abs(vCampus.z+64.+.5*sin(span*3.141593)+.242*sin(span*6.2831853));
       float pin=1.-smoothstep(.086,.202,abs(bank-1.59));
       float patina=fract(23.174*sin(dot(floor(vCampus.xz*vec2(1.82,1.)),vec2(.75,.39))));
       vec3 spike=vec3(.022,.016,.014)*(.372+.718*patina);
       vec3 wn=normal*mat3(viewMatrix);
       spike*=.614+.54*max(0.,wn.y);
       outgoingLight=mix(outgoingLight+.009*vec3(1.,.789,.678),spike+.276*outgoingLight,.913*pin);
       #include <opaque_fragment>
    `);return;
  }
  if(face==='lamp'){
    s.fragmentShader='uniform sampler2D uGrain;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
       vec2 lead=vec2(vCampus.x*.77+vCampus.z*.69,vCampus.y);
       vec4 drops=texture2D(uGrain,lead*vec2(2.347,.996));
       vec4 soot=texture2D(uGrain,lead*vec2(7.31,2.44));
       float film=clamp(.144+.64*drops.g+.41*soot.r,.25,1.2);
       float glaze=mix(.326,1.03,film);
       outgoingLight=outgoingLight/(1.+outgoingLight*vec3(.14,.269,.499));
       outgoingLight=outgoingLight*vec3(1.084,.835,.462)*glaze+vec3(.111,.052,.016)*film;
       #include <opaque_fragment>
    `);return;
  }
  s.fragmentShader='uniform sampler2D uGrain; uniform highp sampler2DArray uTracery;\n'+s.fragmentShader
   .replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      float span=clamp((vCampus.x+165.)/78.,0.,1.);
      float above=vCampus.y-46.-8.*sin(span*1.570796327)+.195*sin(span*12.5663706)*sin(span*3.14159);
      float bank=abs(vCampus.z+64.+.5*sin(span*3.141593)+.242*sin(span*6.2831853));
      vec3 nWorld=normal*mat3(viewMatrix);
      float faceRail=smoothstep(.922,1.124,above)*(1.-smoothstep(1.181,1.289,above))*(1.-smoothstep(.093,.17,abs(bank-1.91)));
      vec2 longCut=vec2((vCampus.y+vCampus.z*.064)*3.927,vCampus.x*.238);
      vec2 fibre=mix(vMapUv*vec2(.743,2.143),longCut,faceRail);
      vec4 deck=texture2D(uGrain,vec2(vCampus.x+.534*vCampus.z,vCampus.y-.384*vCampus.z)*.328);
      // Bend the split around knots. Broad tannin runs and sub-centimetre
      // end grain respond separately, without a new texture binding.
      vec2 course=vec2(vCampus.x*.289+vCampus.z*.268,vCampus.y*.566-vCampus.z*.207);
      vec4 stain=texture2D(uGrain,course+.203);
      vec4 pock=texture2D(uGrain,course*vec2(2.437,.592)+.193*stain.rg);
      fibre+=vec2(.079,.053)*(stain.rg-.49)+.042*(pock.gb-.51);
      vec4 pit=texture2D(uGrain,fibre*vec2(2.341,.274)+.178);
      vec4 flood=texture2D(uGrain,fibre*vec2(.15,.123)+vec2(.249,.876));
      vec3 tear=texture(uTracery,vec3(fibre*vec2(.669,.553),1.)).rgb;
      vec3 cut=texture(uTracery,vec3(fibre.yx*vec2(.74,.49),2.)).rgb;
      float scars=clamp(.486*dot(tear,vec3(.34,.43,.23))+.371*cut.r+.143*pit.r,.0,1.);
      float rot=smoothstep(.317,.726,.62*deck.r+.31*pit.g+.07*flood.r);
      float line=clamp(1.-abs(above-1.035)*3.37,0.,1.);
      float polish=line*smoothstep(1.31,1.6,bank);
      float weather=.37*rot+.39*smoothstep(.73,2.33,bank)+.13*max(0.,nWorld.y);
      float shade=.22+.64*deck.r+.19*pit.b;
      float desiccate=.39+.36*weather;
      float lightness=dot(diffuseColor.rgb,vec3(.329,.566,.105));
      vec3 old=mix(diffuseColor.rgb,lightness*vec3(1.12,1.024,.986),desiccate);
      float dapple=clamp(.267+.862*scars+.19*shade+.294*stain.g,.301,1.312);
      float mask=smoothstep(1.9,2.76,above);
      float crust=clamp(.633+.828*(stain.g-.435)+.532*(pock.r-.422),.293,1.262);
      vec3 rings=vec3(.152,.092,.062)*(crust+.52*pit.g)*(.718+.945*scars);
      old=mix(old,rings,.226*mask+.352*faceRail+.12);
      old*=.618+.479*crust;
      old*=mix(vec3(1.),vec3(.874,.971,.716),rot*weather);
      float wear=clamp(.143+.55*weather+.193*pit.r-.36*polish,.0,1.);
      diffuseColor.rgb=(old+vec3(.028,.026,.022)*(scars+.176)*weather)*dapple;
      diffuseColor.rgb*=mix(vec3(1.),vec3(.402,.368,.334)*(.671+.763*pit.g),faceRail);
      roughnessFactor=clamp(roughnessFactor+.18*wear-.102*polish,.29,.933);
      vec3 chipN=mat3(viewMatrix)*vec3(pit.b-.5,pock.a-.5,pit.g-.5);
      normal=normalize(normal+.192*(chipN-dot(normal,chipN)*normal));
   `).replace('#include <opaque_fragment>',`
      // Indirect sky and board bounce remains in shadow. Retain dark recesses
      // at scarfs, feet, and the shoulders of tenons.
      float free=clamp(vGi.a*.68+.23,.17,.93);
      vec3 woodLight=outgoingLight/(1.+outgoingLight*vec3(1.933,1.194,.84));
      float saturation=dot(woodLight,vec3(.32,.549,.131));
      woodLight=mix(woodLight,vec3(saturation)*vec3(1.117,.996,.934),.269);
      vec3 ambient=vec3(.153,.155,.188)*(.67+.61*mask);
      ambient+=vec3(.239,.138,.071)*(.33+.624*deck.r)*mask;
      float leak=.384+.64*free;
      // The glass centre of every oil lamp, in the survey's world space.
      // Only the nearest pair can contribute through a single timber bay.
      const vec3 lamps[8]=vec3[8](vec3(-160.531,49.394,-65.66),vec3(-153.219,50.543,-62.94),vec3(-141.031,52.465,-66.123),vec3(-130.469,53.993,-63.092),vec3(-124.781,54.435,-65.961),vec3(-111.781,55.619,-62.715),vec3(-102.031,56.46,-65.543),vec3(-94.719,56.608,-62.527));
      float lamp=0.;
      int nearest=int(clamp(floor((vCampus.x+160.5)/9.75),0.,6.));
      for(int j=0;j<2;j++){
         vec3 ray=lamps[nearest+j]-vCampus;
         float len2=.272+dot(ray,ray);
         float incidence=max(0.,dot(nWorld,ray)*inversesqrt(len2));
         float ring=1.-smoothstep(3.62,19.64,len2);
         lamp+=(incidence+.116)*(.887+.084*sin(uTime*4.82+float(nearest+j)))*ring*ring/len2;
      }
      vec3 bounce=vec3(1.,.56,.268)*lamp*mix(.34,1.,free)*1.421;
      outgoingLight=woodLight+diffuseColor.rgb*(ambient*leak*leak+bounce);
      outgoingLight+=vec3(.069,.031,.011)*lamp;
      #include <opaque_fragment>
   `);
}
