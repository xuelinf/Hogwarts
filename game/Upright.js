// Ten stones, one draw. The same world-metre bedding frame carries the scan
// and fine weathering over the flanks, broken crowns and exposed cleavage.
export function upright(s){
  const field='centroid varying vec3 vCleavage; centroid varying vec3 vOutcrop;\n';
  s.vertexShader='attribute vec4 _coverage;\n'+field+s.vertexShader.replace('vTrait=_surface;',
    'vTrait=vec4(_surface.r,0.,0.,0.);vCleavage=_surface.gba;vOutcrop=abs(_coverage.a-.5)<.01?_coverage.xyz*2.-1.:normal;');
    const lithic=`
uniform highp sampler2DArray uTracery;
uniform float uSpecimen;
// Hide the cut at the edge of one discrete specimen. Overlap opposite
// exposures across a weathered edge using the source granite beneath.
vec4 micaSheet(vec2 uv) {
   vec2 e=abs(fract(uv)-.5);
   vec2 d=e*e; d*=d;
   float weight=1.-smoothstep(.00016,.00354,dot(d,d));
   vec3 raw=texture(uTracery,vec3(uv,53.),-.361).rgb;
   // Compare glints and holes against their own neighbourhood rather
   // than a uniform grey. Both samples are in the same mineral bed.
   vec3 wash=texture(uTracery,vec3(uv,53.),1.985).rgb;
   raw+=clamp(raw-wash,vec3(-.107),vec3(.127))*.682;
   return vec4((raw-vec3(.432,.424,.407))*weight,weight);
}
`;
  s.fragmentShader=lithic+'uniform sampler2D uGrain;\n'+field+s.fragmentShader
    .replace('#include <map_fragment>','')
    .replace('#include <normal_fragment_maps>',`float stoneGrip=0.; float stoneAngle=0.;{
      float dip=(vCleavage.z-.5)*1.33;
      vec2 cs=vec2(cos(dip),sin(dip));
      vec3 along=vec3(.92388,0.,.382683),across=vec3(-.382683,0.,.92388);
      vec3 up=vec3(0.,1.,0.);
      mat3 beds=mat3(along,cs.x*up+cs.y*across,cs.x*across-cs.y*up);
      vec3 R=(vCampus-vec3(-188.,46.,-64.))*beds;
      vec3 N=(nonPerturbedNormal*mat3(viewMatrix))*beds;
      // Diffuse moisture is continuous across the edge. The lit normals,
      // and therefore the exposed cut itself, can still break sharply.
      vec3 projection=vOutcrop*beds;
      vec3 coverage=projection*projection;
      coverage=coverage*coverage;
      coverage/=max(dot(coverage,vec3(1.)),1.e-8);
      vec3 P=R*(.222+.107*vCleavage.z);
      vec2 ux=vec2(P.z,-P.y)+vec2(.612,.319);
      vec2 uy=vec2(P.x,-P.z)+vec2(.026,.724);
      vec2 uz=vec2(P.x,-P.y)+vec2(.417,.906);
      vec3 scan=texture2D(map,ux,-.47).rgb*coverage.x+texture2D(map,uy,-.47).rgb*coverage.y
               +texture2D(map,uz,-.47).rgb*coverage.z;
      float grey=dot(scan,vec3(.291,.596,.113));
      // Traverse inclined sheets, not constant world heights. The same
      // runoff channels influence the mineral edge and growth of lichen.
      vec2 strike=vec2(R.z-.527*R.x,R.y+.238*R.x);
      vec4 flake=texture2D(uGrain,strike*vec2(.347,.647));
      vec4 grit=texture2D(uGrain,strike*vec2(1.08,2.03)+vec2(.226,.417));
      float uplift=.47*(flake.r-.5)+.224*(grit.g-.5);
      float patina=.628*(flake.g-.5)+.455*(grit.r-.5)+.77*(scan.g-scan.b);
      // A few individual joints continue across both the outer face and
      // the walls of the cuts. Resolve the two lips in world units, then
      // soften the mineral edge once it is narrower than a screen pixel.
      float tilt=strike.y+.084*R.z+.21*(flake.r-.5)+.048*(grit.g-.5);
      float split=fract(.641*tilt+.24*dip)-.5;
      float feather=clamp(fwidth(tilt)*.43,.001,.07);
      float depth=smoothstep(.227,.711,flake.g+.36*(grit.r-.5));
      float throat=.004+.011*depth;
      float line=1.-smoothstep(.0,throat+feather,abs(split));
      float apertureRock=depth*line*(throat/(throat+feather));
      float lip=1.-smoothstep(.001,.013+feather,abs(split-.012));
      vec2 runoff=vec2(.618*R.z-.435*R.x,.104*R.y+.029*R.x);
      vec4 wash=texture2D(uGrain,runoff);
      // Conform the edges of the cushions to the same drainage channels
      // across adjacent facets, including the lower lip at ground level.
      float shadowSide=dot(R,vec3(.817,.371,-.389));
      vec2 colony=vec2(shadowSide,.655*R.x+.934*R.y+.462*R.z)+.073*(flake.gb-.5);
      vec3 fibre=texture2D(uGrain,colony*vec2(.583,.787)).rgb;
      float life=.665*vCleavage.x+patina+.668*uplift+.176*apertureRock+.764*(wash.g-.5)+.09
              +.414*(fibre.g-.5)+.298*(grit.b-.5);
      float moss=smoothstep(.306,.596,life);
      float rim=smoothstep(.287,.41,life)*(1.-smoothstep(.398,.456,life));
      float quartz=smoothstep(.283,.609,vCleavage.y+uplift+.39*(grey-.16));
      vec3 rock=vec3(.037+.789*grey)*vec3(1.092,1.,.874);
      rock*=clamp(1.+.522*uplift+.38*(grit.g-.5),.583,1.43);
      rock+=(quartz+.531*lip*depth)*vec3(.173,.153,.115)*(.50+2.34*grey);
      rock*=1.-.734*apertureRock;
      vec3 lichen=mix(vec3(.107,.143,.054),scan*vec3(.887,1.042,.641),.647);
      lichen*=.741+.492*grit.b+.632*(flake.g-.5);
      vec3 colour=mix(rock,lichen,moss*.759)+rim*vec3(.028,.032,.012);

      // The long axis follows the dip of the schist. Scale is local to each
      // upright. Distort the bedding across the broken plane at a second
      // frequency, preserving a coherent strike around exterior corners.
      float reach=1.-smoothstep(8.,26.,length(vViewPosition));
      vec3 axis=R*(.863+vCleavage.z*.31)+(flake.grb-.5)*vec3(.097,.116,.156);
      axis+=vec3(.213,.884,.677)*vCleavage.z;
      vec2 ax=axis.zy+vec2(.119,.507);
      vec2 ay=axis.xz+vec2(.763,.26);
      vec2 az=axis.xy+vec2(.281,.635);

      vec3 crisp=N*N;
      crisp=crisp*crisp*crisp;
      crisp/=max(dot(crisp,vec3(1.)),1.e-8);
      vec4 crystal=micaSheet(ax)*crisp.x+micaSheet(ay)*crisp.y+micaSheet(az)*crisp.z;
      vec3 mineral=crystal.xyz;
      reach*=uSpecimen;

      float crystalDark=dot(mineral,vec3(.239,.639,.122));
      float crust=smoothstep(.043,.142,crystalDark+mineral.g-mineral.b);
      float rockDetail=clamp(crystalDark*3.29,-.74,.94);
      vec3 quartzMask=mineral-vec3(crystalDark);
      float curve=reach*(1.-.384*moss);
      colour*=max(vec3(.48),1.+curve*(vec3(.877*rockDetail)+1.608*quartzMask));
      colour+=vec3(.053,.074,.044)*crust*reach*(1.-.641*apertureRock);
      // Broken quartz continues for a few centimetres across the face.
      vec2 stratum=vec2(dot(R,vec3(-.359,.849,.45)),dot(R,vec3(.86,.233,.749)));
      vec2 gritUV=vec2(stratum.y*1.28,stratum.x*.37)+.097*(grit.ar-.5);
      vec4 glint=texture2D(uGrain,gritUV);
      float rake=dot(stratum,vec2(4.16,.113))+grit.g*.232+.195*flake.g+.112*glint.r;
      float widthRock=max(.001,fwidth(rake));
      float rift=abs(fract(rake)-.5);
      float chipping=(1.-smoothstep(.011,.033+widthRock,rift))*smoothstep(.193,.716,glint.g)*(1.-smoothstep(.041,.26,widthRock));
      float crush=smoothstep(-.261,.268,rockDetail-.143+.826*(glint.b-.5));
      float heightScale=mix(.552,1.,crush)*(1.-.52*moss);
      float fissureEdge=clamp(rockDetail*.564-.286*chipping+.123*crust,-.426,.418);
      colour*=1.+reach*heightScale*(.293*fissureEdge-.561*chipping);
      stoneGrip=reach*(fissureEdge*.24-.12*chipping);stoneAngle=reach;
      float h0=(fissureEdge*.00357-.0077*chipping+.0024*crust)*heightScale;
      vec3 dpos1=dFdx(-vViewPosition),dpos2=dFdy(-vViewPosition);
      vec3 d1=cross(dpos2,nonPerturbedNormal),d2=cross(nonPerturbedNormal,dpos1);
      float metric=dot(dpos1,d1);
      vec3 microSlope=(dFdx(h0)*d1+dFdy(h0)*d2)*sign(metric)/max(abs(metric),.00000053);
      float screenWidth=max(length(dpos1),length(dpos2));
      microSlope*=reach*(1.-smoothstep(.014,.056,screenWidth));
      microSlope/=max(1.,length(microSlope)*2.78);
      diffuseColor.rgb*=colour*1.128;

      #ifdef USE_ROUGHNESSMAP
        float pores=texture2D(roughnessMap,ux).g*coverage.x+texture2D(roughnessMap,uy).g*coverage.y
                   +texture2D(roughnessMap,uz).g*coverage.z;
        roughnessFactor=clamp(vTrait.r+.78*(pores-uScales.x)-.129*quartz+.071*moss+(.066*crust-.071*rockDetail)*reach,.397,.966);
      #endif
      #ifdef USE_NORMALMAP_TANGENTSPACE
        // Lift all slopes into the rock's tangent plane. The measured green
        // slope points up in the source image, opposite its V coordinate.
        vec2 X=texture2D(normalMap,ux,-.53).rg*2.-1.;
        vec2 Y=texture2D(normalMap,uy,-.53).rg*2.-1.;
        vec2 Z=texture2D(normalMap,uz,-.53).rg*2.-1.;
        vec3 grain=vec3(0.,X.y,X.x)*crisp.x+vec3(Y.x,0.,Y.y)*crisp.y
                  +vec3(Z.x,Z.y,0.)*crisp.z;
        vec2 scratch=(flake.ba-.5)*.612+(grit.ba-.5)*(.34+.24*moss);
        scratch.y+=sign(split)*apertureRock*.897;
        grain=grain*5.92+vec3(dot(scratch,vec2(-.527,.238)),scratch.y,scratch.x);
        vec3 rockSlope=grain-N*dot(N,grain);
        normal=normalize(nonPerturbedNormal+mat3(viewMatrix)*beds*rockSlope-microSlope);
      #endif
    }`)
    .replace('vec4 incident=vGi;',`
      vec4 incident=vGi;
      vec3 slopeN=normal*mat3(viewMatrix);
      // Reorient the buried scan's broad irradiance towards the exposed
      // planes. Keep the measured sunlight, twilight and horizon attenuation.
      float openSky=clamp(.493+.538*slopeN.y-.273*slopeN.z,0.,1.);
      float tooth=dot(slopeN,vec3(-.443,.739,-.502));
      incident.rgb*=.836+.37*openSky+stoneAngle*(.147*tooth-.033)+stoneGrip;
      incident.rgb+=vec3(.064,.083,.116)*openSky*incident.a;
    `);
}
