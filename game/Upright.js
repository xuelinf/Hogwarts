// One glTF primitive, with lichen cover, quartz and bedding dip baked into
// _surface.gba. All three projections share the fallen stones' PBR samplers.
export function upright(s){
  const field='centroid varying vec3 vCleavage;\n';
  s.vertexShader=field+s.vertexShader.replace('vTrait=_surface;',
    'vTrait=vec4(_surface.r,0.,0.,0.);vCleavage=_surface.gba;');
  s.fragmentShader=field+s.fragmentShader
    .replace('#include <map_fragment>','')
    .replace('#include <normal_fragment_maps>',`{
      // Project all layers in an orthonormal bedding frame. Using the same
      // metre scale across the partings, cheeks and crown keeps open cuts
      // from stretching into streaks at either end of the cylindrical UV.
      float dip=(vCleavage.z-.5)*.93;
      vec2 cs=vec2(cos(dip),sin(dip));
      vec3 along=vec3(.92388,0.,.382683),across=vec3(-.382683,0.,.92388);
      vec3 up=vec3(0.,1.,0.);
      mat3 beds=mat3(along,cs.x*up+cs.y*across,cs.x*across-cs.y*up);
      vec3 P=(vCampus-vec3(-188.,46.,-64.))*beds*(.371+.093*vCleavage.z);
      vec3 N=(nonPerturbedNormal*mat3(viewMatrix))*beds;
      vec3 coverage=abs(N);
      coverage*=coverage;
      coverage=coverage*coverage*coverage;
      coverage/=dot(coverage,vec3(1.));
      vec2 ux=vec2(P.z,-P.y)+vec2(.612,.319);
      vec2 uy=vec2(P.x,-P.z)+vec2(.026,.724);
      vec2 uz=vec2(P.x,-P.y)+vec2(.417,.906);
      vec3 scan=texture2D(map,ux).rgb*coverage.x+texture2D(map,uy).rgb*coverage.y
               +texture2D(map,uz).rgb*coverage.z;
      float luminanceStone=dot(scan,vec3(.291,.596,.113));
      float moss=smoothstep(.14,.75,vCleavage.x+.44*(scan.g-scan.b));
      float quartz=smoothstep(.27,.87,vCleavage.y+.53*(luminanceStone-.16));
      // Keep the dark fissures and the fine mineral flecks of the scan.
      // Restrict the saturated lichen colour to older, sheltered surfaces.
      vec3 dry=vec3(luminanceStone)*vec3(1.027,1.,.983);
      vec3 colour=mix(dry,scan*vec3(1.,1.013,1.092),.12+.844*moss);
      colour+=quartz*vec3(.209,.20,.171)*(.414+3.23*luminanceStone);
      diffuseColor.rgb*=colour*1.13;
      #ifdef USE_ROUGHNESSMAP
        float pores=texture2D(roughnessMap,ux).g*coverage.x+texture2D(roughnessMap,uy).g*coverage.y
                   +texture2D(roughnessMap,uz).g*coverage.z;
        roughnessFactor=clamp(vTrait.r+.78*(pores-uScales.x)-.087*quartz,.427,.966);
      #endif
      #ifdef USE_NORMALMAP_TANGENTSPACE
        // The measured map's green slope points up the image, opposite V.
        vec2 X=texture2D(normalMap,ux).rg*2.-1.;
        vec2 Y=texture2D(normalMap,uy).rg*2.-1.;
        vec2 Z=texture2D(normalMap,uz).rg*2.-1.;
        vec3 grain=vec3(0.,X.y,X.x)*coverage.x+vec3(Y.x,0.,Y.y)*coverage.y
                  +vec3(Z.x,Z.y,0.)*coverage.z;
        vec3 rockSlope=grain-N*dot(N,grain);
        normal=normalize(nonPerturbedNormal+mat3(viewMatrix)*beds*rockSlope*3.7);
      #endif
    }`);
}
