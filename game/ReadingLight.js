// The library probe was exposed from the ground-floor reading table.
// Reproject reflected views to the surveyed stone envelope. Recover the
// angular size of each nearby wheel of candles, lost at the probe's mip scale.
import { ShaderChunk } from 'three';
const bounce=`
    vec3 from=vCampus;
    vec3 lower=vec3(-42.68,53.95,-46.48), upper=vec3(-30.30,68.32,-8.27);
    vec3 side=mix(lower,upper,step(vec3(.0),reflectVec));
    vec3 travel=(side-from)*sign(reflectVec)/max(abs(reflectVec),vec3(1.e-5));
    float dist=max(0.,min(min(travel.x,travel.z),travel.y));
    vec3 ray=from+dist*reflectVec-vec3(-36.4,55.57,-26.22);
    vec3 inside=min(upper-from,from-lower);
    float valid=smoothstep(.0,.327,min(min(inside.x,inside.z),inside.y));
    float weight=(1.-smoothstep(.31,.81,roughness))*valid;
    vec3 parallax=normalize(mix(reflectVec,normalize(ray),.848*weight));
    vec4 envMapColor=textureLod(envMap,envMapRotation*parallax,roughnessToMip(roughness));
    float flame=0.;
    for(int k=0;k<6;k++){
        if(k==3)continue;
        float radius=k==0||k==2||k==4?1.044:.856;
        float z=k==0?-12.016:k==1?-18.947:k==2?-25.613:k==4?-39.294:-44.181;
        vec3 light=vec3(-36.5, radius>1.?59.889:60.834,z)-from;
        float d2=dot(light,light),along=dot(light,reflectVec);
        float size=radius*radius+.864*roughness*roughness*roughness*d2;
        float spot=size/(size+max(d2-along*along,0.));
        flame+=spot*spot*step(0.,along)*(.857/size)*(1.-smoothstep(42.,106.,d2));
    }
    vec3 shine=vec3(1.,.447,.181)*flame*.852;
    return (envMapColor.rgb*(1.+weight*.163)+shine*weight)*envMapIntensity;
`;
const local=ShaderChunk.envmap_physical_pars_fragment.replace(
    /vec4 envMapColor\s*=\s*textureLod\( envMap, envMapRotation \* reflectVec,[^;]+;\s*return envMapColor.rgb \* envMapIntensity;/,
    bounce);

// Pinned bronze, walnut and hammered brass. The raised ridges are hand
// polished. Oxides remain in sheltered mouldings and under the saddle.
export function library(shader){
   shader.fragmentShader='uniform sampler2D uGrain;\n'+shader.fragmentShader
      .replace('#include <envmap_physical_pars_fragment>',local)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec3 upr=vCampus-vec3(-36.5,58.501,-8.);
        float eye=length(vViewPosition);
        float fineMetal=1.-smoothstep(5.6,11.4,eye);
        #ifndef USE_MAP
          {
            vec2 lap=vec2(upr.x-upr.z*.717,upr.y+.356*upr.x+.413*upr.z);
            vec2 contour=vec2(upr.x*.46+upr.z,upr.y+.158*upr.x);
            vec4 pit=texture2D(uGrain,lap*2.75);
            vec4 thread=texture2D(uGrain,contour*vec2(.571,9.44));
            vec4 varnish=texture2D(uGrain,contour*.868);
            float metal=smoothstep(.35,.7,metalnessFactor);
            float hand=smoothstep(.56,.84,vGi.a);
            float oxide=smoothstep(.58,.752,.415*pit.r+.21*thread.g+.375*varnish.g-.091*hand);
            float grain=.726*(pit.g-.5)+.43*(thread.g-.5);
            roughnessFactor=clamp(roughnessFactor+fineMetal*(.71*grain+.179*oxide-.048*hand),.231,.712);
            diffuseColor.rgb*=1.+fineMetal*(grain*.843+.51*(varnish.r-.5));
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.041,.058,.037),oxide*.83*metal*fineMetal);
            metalnessFactor*=1.-oxide*.612*fineMetal;
            vec3 worldN=normal*mat3(viewMatrix);
            vec3 scrape=vec3(pit.z-.5,thread.a-.5,pit.w-.5);
            scrape-=dot(scrape,worldN)*worldN;
            normal=normalize(normal+mat3(viewMatrix)*scrape*mix(.127,.282,metal)*fineMetal);
          }
        #endif
      `);
}
