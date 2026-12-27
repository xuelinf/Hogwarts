// World-space limestone is continuous across the atlas seams of a single
// voussoir. Retain the relief and occlusion between the actual cut blocks.
export function rubble(shader){
  shader.fragmentShader='uniform highp sampler2DArray uTracery; uniform float uSpecimen; uniform sampler2D uGrain;\n'+
    shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 face=nonPerturbedNormal*mat3(viewMatrix);
      float nearWall=uSpecimen*(1.-smoothstep(7.,25.,length(vViewPosition)));
      if(nearWall>.001){
        vec3 p=vCampus;
        vec3 dominant=pow(abs(face),vec3(3.1));
        dominant/=max(dot(vec3(1.),dominant),.0001);
        vec2 z=vec2(.523*p.y-.649*p.x,.813*p.y+.487*p.x);
        vec2 x=vec2(.712*p.z+.243*p.y,-.283*p.z+.984*p.y);
        vec2 y=p.xz*.936;
        vec3 stain=texture(uTracery,vec3(x,44.),-.434).rgb*dominant.x+
                   texture(uTracery,vec3(y,44.),-.434).rgb*dominant.y+
                   texture(uTracery,vec3(z,44.),-.434).rgb*dominant.z;
        vec3 base=clamp(stain/vec3(.622,.541,.425),vec3(.154),vec3(1.719));
        float value=dot(base,vec3(.283,.596,.121));
        vec3 bloom=clamp(base/max(value,.161),vec3(.811),vec3(1.161));
        vec2 wash=texture2D(uGrain,vec2(p.x*.56+p.z*.83,p.y*.207)).rg;
        float moss=smoothstep(.023,.129,bloom.g-bloom.r);
        float cleft=1.-smoothstep(.27,.943,vGi.a);
        vec3 grain=mix(bloom,vec3(.847,.884,.73),moss*.86);
        vec3 bare=diffuseColor.rgb;
        bare=mix(bare,vec3(dot(bare,vec3(.277,.646,.077))),.216);
        float split=.935*(value-1.)+.53*(wash.x-.413)-.121*cleft;
        diffuseColor.rgb=mix(diffuseColor.rgb,bare*grain*clamp(1.+split,.261,1.543),nearWall);
        vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition);
        vec3 na=cross(b,normal),nb=cross(normal,a);
        float area=dot(a,na);
        vec3 slope=(dFdx(value)*na+dFdy(value)*nb)*sign(area);
        normal=normalize(normal-slope*(nearWall*.00261)/(abs(area)+.000002));
        roughnessFactor=clamp(roughnessFactor+nearWall*(.147-.13*value-.27*cleft),.413,.984);
      }
    `);
}
