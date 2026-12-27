// Modulate real UVs with fine grain. The original normal and roughness maps
// continue to define each material. Colour, relief and reflected highlights
// need to follow the same fibres when a visitor moves a lamp.
export const cabinet=`
  float pocket=0.,tooling=0.,fibres=0.;
  float closeWork=1.-smoothstep(5.,19.,length(vViewPosition));
  if(uSpecimen>0. && closeWork>.0001 && (layer==4.||layer<=2.) && abs(vWeave.x)<63.9){
    bool stone=layer==4.;
    vec2 t=stone?vec2(.842*vWeave.x+.717*vWeave.y,.842*vWeave.y-.717*vWeave.x):vWeave.yx*vec2(2.481,1.887);
    // Stretch along the grain of the beam. Tangent X is its longest axis.
    t+=vec2(vStone.b*3.873-vStone.r*1.7,vStone.r*4.376+vStone.g*.41);
    vec3 trace=texture(uTracery,vec3(t,stone?44.:45.)).rgb;
    vec3 ratio=trace/(stone?vec3(.621,.541,.425):vec3(.431,.288,.171));
    float light=clamp(dot(ratio,vec3(.295,.55,.155)),.376,1.68);
    vec3 hue=clamp(ratio/max(light,.29),vec3(.764),vec3(1.355));
    float dust=stone?smoothstep(.037,.137,hue.g-hue.r):0.;
    pocket=(1.-light)*closeWork;
    tooling=mix(.541,.368,stone?.0:1.)*closeWork;
    fibres=stone?0.:closeWork;
    vec3 aged=mix(dye,vec3(.475),stone?.12:.087)*mix(vec3(light),hue*light,stone?.459:.224);
    aged*=mix(vec3(1.),vec3(.799,.873,.652),dust*.74);
    dye=mix(dye,aged,tooling);
  }
`;
export const tooth=`
  // Project small-scale height gradients onto screen-space surface
  // derivatives. Threshold by projected area to keep grazing edges stable.
  vec3 xu=dFdx(-vViewPosition),xv=dFdy(-vViewPosition);
  vec3 nx=cross(xv,normal),ny=cross(normal,xu);
  float area=dot(xu,nx);
  vec3 reliefSlope=(dFdx(pocket)*nx+dFdy(pocket)*ny)*sign(area);
  float depthMetres=.000973+.000514*fibres;
  normal=normalize(normal+reliefSlope*(tooling*depthMetres)/(abs(area)+.00000134));
  roughnessFactor=clamp(roughnessFactor+tooling*pocket*.357,.114,.981);
`;
