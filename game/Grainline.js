// Layouts read from the source materials. World flag, XYZ repeat, XYZ origin.
const layout={
  "Clock • Lime with grit":[0,1.25999999,1.30999994,1.49699998,0.0,0.0,0.0],
  "Clock • Mixed rubble":[0,1.25999999,1.30999994,1.49699998,0.0,0.0,0.0],
  "Glen • bark":[0,0.5847953,0.5847953,0.5847953,0.0,0.0,0.0],
  "Glen • flagstone":[0,0.40983605,0.40983605,0.40983605,0.0,0.0,0.0],
  "Glen • oak":[0,0.54054052,0.54054052,0.54054052,0.0,0.0,0.0],
  "Glen • slate":[0,0.37133309,0.37133309,0.37133309,0.0,0.0,0.0],
  "Glen • slate_old":[0,0.36523008,0.36523008,0.36523008,0.0,0.0,0.0],
  "Glen • stone":[0,0.31645569,0.31645569,0.31645569,0.0,0.0,0.0],
  "Glen • stone_old":[0,0.32786885,0.32786885,0.32786885,0.0,0.0,0.0],
  "Glen • table":[0,0.35932446,0.35932446,0.35932446,0.0,0.0,0.0],
  "Glen • trim":[0,0.56497175,0.56497175,0.56497175,0.0,0.0,0.0],
  "Glen • wood":[0,0.60606062,0.60606062,0.60606062,0.0,0.0,0.0],
  "Keep | Freestone, pinning stones and recent slate repairs":[1,0.54400003,0.54400003,0.54400003,0.0,0.0,0.0],
  "Range • Grain of the old stair hall":[0,1.25999999,1.30999994,1.49699998,0.0,0.0,0.0],
};

// Use the original chart for every intact face. Only falls back when an
// index from another chart was pulled into a simplified triangle.
export function width(m){
    return m.map&&!m.isShaderMaterial&&layout[m.name]||null;
}
const field=`
    vec3 dp0=dFdx(vSite);
    vec3 dp1=dFdy(vSite);
    vec2 ds0=dFdx(vMapUv);
    vec2 ds1=dFdy(vMapUv);
    vec3 wedge=cross(dp0,dp1);
    // Trace of J^t J in the surface metric, independent of camera grazing.
    float g00=dot(dp0,dp0),g01=dot(dp0,dp1),g11=dot(dp1,dp1);
    float chartStrain=g00*dot(ds1,ds1)+g11*dot(ds0,ds0)-2.*g01*dot(ds0,ds1);
    float detG=max(dot(wedge,wedge),1.e-25);
    bool shrink=chartStrain>46.*detG*uRepeat.w;
    vec2 chart=vMapUv;
    vec3 bx=vec3(1.,0.,0.),by=vec3(0.,1.,0.);
    if(shrink){
        vec3 geometric=wedge*(gl_FrontFacing?1.:-1.);
        vec3 plane=abs(geometric);
        if(plane.y>max(plane.x,plane.z)){
            bx.x=sign(geometric.y);
            by=vec3(0.,0.,1.);
        }else{
            bx=plane.z>=plane.x?vec3(sign(geometric.z),0.,0.):vec3(0.,0.,-sign(geometric.x));
            by=vec3(0.,-1.,0.);
        }
        vec3 atlas=vSite*uRepeat.xyz+uDatum;
        chart=vec2(dot(bx,atlas),dot(by,atlas));
    }
    #define vMapUv chart
    #define vRoughnessMapUv chart
    #define vNormalMapUv chart
    #define vMetalnessMapUv chart
`;
const basis=`
    vec3 dw0=dFdx(-vViewPosition),dw1=dFdy(-vViewPosition);
    if(shrink){
       vec3 faceN=normalize(cross(dw0,dw1));
       float repairN=1.-smoothstep(.08,.656,dot(normal,faceN));
       normal=normalize(mix(normal,faceN,repairN));
       nonPerturbedNormal=normal;
       #if defined(USE_NORMALMAP_TANGENTSPACE)
          vec3 tangentU=dw0*dot(dp1,by)-dw1*dot(dp0,by);
          float flipU=sign(dot(wedge,cross(bx,by)));
          vec3 tu=normalize(tangentU-normal*dot(normal,tangentU))*flipU;
          tbn=mat3(tu,cross(normal,tu)*flipU,normal);
       #endif
    }
`;
export function register(shader,params){
    const [world,sx,sy,sz,tx,ty,tz]=params;
    shader.uniforms.uRepeat={value:[sx,sz,sy,Math.max(sx,sy,sz)**2]};
    shader.uniforms.uDatum={value:[tx,tz,-ty]};
    const varying='varying highp vec3 vSite;\n';
    shader.vertexShader=varying+'uniform float uWorld;\n'+shader.vertexShader
        .replace('vCampus=(modelMatrix*campusPos).xyz;','$&\n vSite=mix(position,vCampus,uWorld);');
    shader.uniforms.uWorld={value:world};
    shader.fragmentShader=varying+'uniform vec4 uRepeat;uniform vec3 uDatum;\n'+shader.fragmentShader
        .replace('#include <map_fragment>',field+'\n#include <map_fragment>')
        .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>'+basis);
}
