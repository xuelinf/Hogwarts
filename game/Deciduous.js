// Measure from each stalk to its tip. RGB is relative to its own
// specimen, so old green leaves never turn the colour of fresh copper.
export const autumnSkin=`
vec4 lateOctober(float k,vec2 blade,vec2 px,vec2 py){
  vec4 bounds=k<.5?vec4(337.,580.,443.,578.):k<1.5?vec4(901.,583.,476.,576.):
              k<2.5?vec4(321.,1204.,461.,580.):vec4(910.,1182.,577.,558.);
  vec3 average=k<.5?vec3(174.,87.,20.):k<1.5?vec3(133.,62.,27.):
               k<2.5?vec3(131.,91.,29.):vec3(188.,87.,20.);
  vec2 st=blade-vec2(.5,0.);
  st.x+=k<.5?.021*blade.y:k<1.5?-.004*blade.y:k<2.5?-.017*blade.y:.031*blade.y;
  vec2 size=bounds.zw/1254.;
  vec2 specimen=vec2(bounds.x,1254.-bounds.y)/1254.+size*st;
  vec4 leaf=textureGrad(uTracery,vec3(specimen,47.),px*size,py*size);
  vec3 age=(leaf.rgb*255.+vec3(13.,21.,58.))/(average+vec3(13.,21.,58.));
  return vec4(clamp(age,vec3(.308),vec3(1.97)),leaf.a);
}
`;
export const peatStain=`
   if(layer==36.&&vWeave.x>18.&&vWeave.x<22.){
      vec2 blade=vec2(fract(vWeave.x),vWeave.y);
      float seed=floor(vWeave.x)-18.;
      vec4 tissue=lateOctober(seed,blade,dFdx(vWeave),dFdy(vWeave));
      float fade=smoothstep(.052,.286,fwidth(vWeave.y)+fwidth(vWeave.x));
      if(tissue.w<mix(.354,.205,fade))discard;
      dye=mix(vec3(.837,.759,.621)*tissue.rgb,vec3(.79,.734,.582),.163+.611*fade);
      tooling=.078*(1.-fade);pocket=1.-tissue.g;
   }
`;
