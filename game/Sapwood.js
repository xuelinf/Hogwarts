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
  s.fragmentShader='uniform sampler2D uGrain; uniform highp sampler2DArray uTracery; uniform float uSpecimen;\n'+s.fragmentShader
   .replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      float span=clamp((vCampus.x+165.)/78.,0.,1.);
      float above=vCampus.y-46.-8.*sin(span*1.570796327)+.195*sin(span*12.5663706)*sin(span*3.14159);
      float bank=abs(vCampus.z+64.+.5*sin(span*3.141593)+.242*sin(span*6.2831853));
      vec3 nWorld=normal*mat3(viewMatrix);
      float faceRail=smoothstep(.922,1.124,above)*(1.-smoothstep(1.181,1.289,above))*(1.-smoothstep(.093,.17,abs(bank-1.91)));
      // C06 was re-sawn on individual face islands with V along the wood.
      // Follow that cut even on diagonal braces, never the camera axes.
      vec2 fibre=vMapUv;
      vec4 deck=texture2D(uGrain,vec2(vCampus.x+.534*vCampus.z,vCampus.y-.384*vCampus.z)*.328);
      vec2 course=vec2(vCampus.x*.289+vCampus.z*.268,vCampus.y*.566-vCampus.z*.207);
      vec4 stain=texture2D(uGrain,course+.203);
      vec4 pock=texture2D(uGrain,course*vec2(2.437,.592)+.193*stain.rg);
      vec2 saw=vec2(fibre.x*3.63,fibre.y*2.293);
      vec2 seed=floor(saw);
      vec3 rnd=fract(seed.xyx*vec3(.1031,.103,.0973));
      rnd+=dot(rnd,rnd.yxz+33.33);
      rnd=fract((rnd.xxy+rnd.yzz)*rnd.zyx);
      vec2 eye=(fract(saw)-.5-.53*(rnd.rg-.5))*vec2(1.,2.03);
      float nearCut=1.-smoothstep(.023,.146,length(fwidth(saw)));
      float knotFade=smoothstep(.58,.88,rnd.b)*nearCut;
      float knotDist=length(eye);
      float knot=knotFade*(1.-smoothstep(.028,.078,knotDist));
      fibre.x+=eye.x*.258*knotFade*(1.-smoothstep(.0,.222,knotDist));
      fibre+=vec2(.012,.019)*(stain.rg-.49)+.0031*(pock.gb-.51);
      vec4 pit=texture2D(uGrain,fibre*vec2(2.341,.274)+.178);
      vec4 flood=texture2D(uGrain,fibre*vec2(.82,.117)+vec2(.249,.876));
      vec3 tear=texture(uTracery,vec3(fibre.yx*vec2(.537,.767),0.)).rgb;
      vec3 cut=texture(uTracery,vec3(fibre.yx*vec2(1.71,1.53),2.)).rgb;
      float scars=clamp(.69*tear.g+.31*cut.r,.0,1.);
      // Deep splits, softer growth rings and the roughness break should
      // stay registered on the actual plank, including at an angled brace.
      float pores=.0;
      vec2 crossCut=fibre*vec2(1.589,.951)+.763;
      vec2 stepX=dFdx(crossCut),stepY=dFdy(crossCut);
      if(uSpecimen>.5&&dot(vViewPosition,vViewPosition)<784.){
          vec3 growth=textureGrad(uTracery,vec3(crossCut,45.),stepX,stepY).rgb;
          pores=clamp(dot(growth-vec3(.431,.288,.171),vec3(1.02,1.836,.593)),-.655,.594);
          pores*=1.-smoothstep(7.,28.,length(vViewPosition));
          scars=clamp(scars+.211*pores,.106,.862);
      }
      float rot=smoothstep(.317,.726,.58*deck.r+.21*pit.g+.21*flood.r);
      float board=(1.-smoothstep(.034,.077,abs(above)))*smoothstep(.62,.92,nWorld.y);
      float plankNumber=(vCampus.x+165.)*(12./3.25);
      float plankFade=1.-smoothstep(.095,.77,fwidth(plankNumber));
      float acrossBoard=abs(fract(plankNumber)-.5);
      float edgeDistance=.5-acrossBoard;
      float arris=(1.-smoothstep(.009,.056,edgeDistance))*plankFade;
      float nail=length(vec2((fract(plankNumber*.5)*2.-.5015)*.270833,bank-1.59));
      float bleed=(1.-smoothstep(.024,.067,nail*(.83+.38*pit.r)))*plankFade;
      float worn=board*(1.-smoothstep(.394,1.67,bank+.48*(pock.b-.5)));
      float joint=abs(fract((vCampus.x+165.)/3.25+.5)-.5)*3.25;
      float abut=(1.-smoothstep(.115,.293,joint))*smoothstep(1.54,1.89,bank);
      float rain=board*smoothstep(.41,1.47,bank)*smoothstep(.326,.701,.57*stain.g+.43*deck.r);
      float line=clamp(1.-abs(above-1.035)*3.37,0.,1.);
      float polish=line*smoothstep(1.31,1.6,bank);
      float weather=.37*rot+.39*smoothstep(.73,2.33,bank)+.13*max(0.,nWorld.y);
      float shade=.22+.64*deck.r+.19*pit.b;
      float desiccate=.39+.36*weather;
      float lightness=dot(diffuseColor.rgb,vec3(.329,.566,.105));
      vec3 old=mix(diffuseColor.rgb,lightness*vec3(1.12,1.024,.986),desiccate);
      float dapple=clamp(.89+2.04*(scars-.47)+.78*(cut.g-.485)+.19*shade+.294*(stain.g-.49),.224,1.648);
      float mask=smoothstep(1.9,2.76,above);
      float crust=clamp(.633+.828*(stain.g-.435)+.532*(pock.r-.422),.293,1.262);
      vec3 rings=vec3(.152,.092,.062)*(crust+.52*pit.g)*(.718+.945*scars);
      old=mix(old,rings,.226*mask+.352*faceRail+.12);
      old*=.551+.568*crust;
      old*=mix(vec3(1.),vec3(.874,.971,.716),rot*weather);
      float wear=clamp(.143+.55*weather+.193*pit.r-.36*polish,.0,1.);
      diffuseColor.rgb=(old+vec3(.028,.026,.022)*(scars+.176)*weather)*dapple;
      diffuseColor.rgb*=1.-knot*.624-.25*abut;
      diffuseColor.rgb*=1.+board*(.15-.362*bleed-.44*arris)-.286*rain;
      diffuseColor.rgb+=vec3(.022,.019,.016)*worn*(.35+scars);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.402,.368,.334)*(.671+.763*pit.g),faceRail);
      roughnessFactor=clamp(roughnessFactor+.18*wear-.102*polish-.139*worn-.32*rain,.24,.933);
      vec3 chipN=mat3(viewMatrix)*vec3(pit.b-.5,pock.a-.5,pit.g-.5);
      vec3 grainEdge=mat3(viewMatrix)*vec3(sign(fract(plankNumber)-.5),0.,0.);
      vec3 xp=dFdx(-vViewPosition),yp=dFdy(-vViewPosition);
      vec3 ss=cross(yp,normal),tt=cross(normal,xp);
      float detT=dot(xp,ss);
      vec3 grainN=(dFdx(pores)*ss+dFdy(pores)*tt)*sign(detT);
      roughnessFactor=clamp(roughnessFactor-.144*pores,.186,.95);
      normal=normalize(normal+.192*(chipN-dot(normal,chipN)*normal)+grainEdge*.481*board*arris
                       -.000624*grainN/(abs(detT)+.0000011));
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
      vec3 bounce=vec3(1.,.56,.268)*lamp*mix(.34,1.,free)*1.981;
      outgoingLight=woodLight+diffuseColor.rgb*(ambient*leak*leak+bounce);
      outgoingLight+=vec3(.054,.021,.007)*lamp;
      outgoingLight*=1.-.193*board*bleed;
      #include <opaque_fragment>
   `);
}
