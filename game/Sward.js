import * as T from 'three';
import {asset} from './Resources.js';
import {transfer} from './Transfer.js';
import {gateOil,floodgate} from './GateOil.js';

async function incidence(){
   const src=await fetch(asset('craft/grass/incidence.deflate'));
   if(!src.ok)throw Error('Missing turf lighting');
   const b=await new Response(src.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
   if(b.byteLength!==768*1536*4)throw Error('Field lighting size mismatch');
   const t=new T.DataTexture(new Uint8Array(b),768,1536);
   t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;
   t.generateMipmaps=t.needsUpdate=true;
   return t;
}
async function fibres(name){
   const src=asset('craft/grass/'+name);
   if(typeof createImageBitmap==='function'){
      const response=await fetch(src);
      if(!response.ok)throw Error('Missing field texture '+name);
      const blob=await response.blob();
      try{
         const data=await createImageBitmap(blob,{imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'});
         const map=new T.Texture(data);
         map.flipY=false;map.needsUpdate=true;
         return map;
      }catch(_){/* Use the image decoder below on browsers without bitmap orientation. */}
   }
   const map=await new T.TextureLoader().loadAsync(src);
   await map.image.decode?.();
   return map;
}
async function terracing(files){
   if(typeof OffscreenCanvas!=='undefined'&&typeof Worker!=='undefined'){
      let reader;
      try{
          reader=new Worker(new URL('./FibreDecoder.js',import.meta.url),{type:'module'});
          const fields=await new Promise((resolve,reject)=>{
              reader.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data);
              reader.onerror=e=>reject(Error(e.message));
              reader.postMessage(files.map(file=>asset('craft/grass/'+file).href));
          });
          return fields.map(({width,height,raw})=>{
              const t=new T.DataTexture(new Uint8Array(raw),width,height);
              t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;
              t.generateMipmaps=t.needsUpdate=true;return t;
          });
      }catch(_){/* A browser may not implement the offscreen canvas decoder. */}
      finally{reader?.terminate()}
   }
   return Promise.all(files.map(fibres));
}

export async function sward(rehearsal){
   const base=terracing(['grass_ground-2k-Diffuse.jpg','grass_ground-2k-nor_gl.jpg','grass_ground-2k-Rough.jpg','trampled.png']);
   const [textures,light,oil]=await Promise.all([base,incidence(),gateOil()]);
   for(const t of textures){
      t.wrapS=t.wrapT=T.RepeatWrapping;
      t.anisotropy=8;
   }
   textures[0].colorSpace=textures[3].colorSpace=T.SRGBColorSpace;
   const all=[...textures,light,oil];
   if(rehearsal){
      const w=rehearsal.world;
      for(const t of all){
          // Upload between frames while the distant survey still covers
          // the field. Never trigger a synchronous decode in a draw call.
          await new Promise(requestAnimationFrame);
          if(w.campus.closed)break;
          await transfer(w.renderer,t,()=>w.campus.closed);
      }
   }
   return all;
}


const definitions=`
  uniform sampler2D uSod,uRye,uGrassN,uWet,uMeasure;
  vec4 groundLight(vec2 p){
     vec4 a=texture2D(uMeasure,p*vec2(1./96.,-1./192.)+.5);
     return vec4((exp2(a.xyz*9.5)-1.)*.025,a.w);
  }
  uniform float uMix;
  float sodH(vec2 p){
     vec3 a=fract(p.xyx*vec3(.10781,.1129,.10421));
     a+=dot(a,a.yzx+19.913);
     return fract((a.x+a.y)*a.z);
  }
  float sodN(vec2 p){
     vec2 b=floor(p),u=fract(p);
     u*=u*(3.-2.*u);
     return mix(mix(sodH(b),sodH(b+vec2(1,0)),u.x),
       mix(sodH(b+vec2(0,1)),sodH(b+vec2(1)),u.x),u.y);
  }
  float groundLime(vec2 p,float grain,float traffic,float erosion){
     vec2 r=vec2(27.432,76.2),q=p/r;
     float oval=abs(length(q)-1.)/max(.008,length(q/max(length(q),.01)/r));
     float radius=length(p);
     float centres=abs(length(vec2(p.x,abs(p.y)-62.7))-7.2);
     float line=max(abs(p.y)-.054,abs(abs(p.x)-16.77)-10.55);
     float field=min(min(min(oval-.099,abs(radius-6.13)-.069),centres-.076),min(line,abs(radius-.305)-.041));
     vec2 foot=vec2(length(dFdx(p)),length(dFdy(p)));
     float edge=max(.015,.43*max(foot.x,foot.y));
     float worn=(erosion-.5)*.091+.119*(grain-.24);
     float d=field-worn;
     float outline=1.-smoothstep(-edge,edge,d);
     float glaze=.17*(1.-smoothstep(-edge,.061+edge,d));
     float cover=clamp(.19+grain*1.72-.365*traffic+.34*erosion,.044,.93);
     return min(1.,outline*.87+glaze)*cover;
  }
`;
const matter=`
   vec2 pitch=vCampus.xz-vec2(226.,-274.);
   vec2 foot=vec2(pitch.x,-pitch.y);
   vec2 rotor=mat2(.808,-.589,.589,.808)*foot;
   float belt=sodN(foot*.071+13.617);
   float temper=sodN(foot*.34+vec2(15.326,7.381));
   float detail=sodN(foot*1.84);
   float wear=sodN(foot*5.6);
   float damp=clamp(.61*belt+.54*temper+.26*detail-.117,0.,1.);
   float run=1.-smoothstep(.45,3.1,abs(pitch.y));
   float bat=1.-smoothstep(.52,5.13,length(vec2(pitch.x,abs(pitch.y)-62.7)));
   float trail=run*smoothstep(18.,36.,abs(pitch.x))+bat;
   float hollow=clamp((damp-.55)*2.36+.62*trail+.27*wear,0.,1.);
   vec2 dirt=foot/2.51;
   vec4 scan=texture2D(uSod,dirt);
   vec4 knit=texture2D(uRye,rotor/1.46);
   vec3 crimp=texture2D(uGrassN,dirt).xyz*2.-1.;
   float wetness=texture2D(uWet,dirt).r;
   float fescue=clamp(uMix+(belt-.49)*.56+(detail-.52)*.28-.35*trail,0.,1.);
   vec3 pad=scan.rgb*vec3(.715,.895,.661);
   vec3 curl=knit.rgb*vec3(.736,.9,.77);
   vec3 fibre=mix(pad,curl,fescue);
   float seed=dot(fibre,vec3(.683,1.595,.254));
   float blade=dot(curl,vec3(.77,1.38,.232));
   float fissure=smoothstep(.61,.962,detail*.193+hollow*.63+wear*.18+(.24-seed)*.631);
   vec3 colour=mix(fibre,vec3(.032,.024,.017)+pad*.131,fissure);
   float stripe=sin(.857*pitch.y+.42*belt+.113*temper);
   colour*=.752+.243*detail+.26*temper+.062*stripe+.168*wear;
   colour*=mix(vec3(.959,1.021,1.03),vec3(.82,.671,.767),hollow);
   // Worn paths and clipped leaves still break up the bed beneath
   // the moving crowns, especially when the eye skims their tips.
   vec2 finger=mat2(.93,.367,-.367,.93)*foot;
   float pile=texture2D(uGrassN,finger*.202+vec2(.207,.355)).g-.5;
   float shortN=texture2D(uWet,finger*.229+vec2(.778,.073)).r-.51;
   float spanYard=length(vViewPosition);
   float join=1.-smoothstep(36.,93.,spanYard);
   // Bent leaves share the exposure and lay of a much larger tuft.
   // Sample the same measured bed across two skew spans, long after
   // individual grass blades have dropped below the pixel footprint.
   vec2 comb=vec2(.835*finger.x+.18*finger.y,finger.y-.196*finger.x);
   vec2 lean=vec2(detail-.5,temper-.5);
   vec3 stalk=texture2D(uRye,comb*vec2(.113,.082)+lean*.063-.481,-.57).rgb;
   vec3 bentSod=texture2D(uSod,vec2(-.13*comb.y,.088*comb.x)+lean*.094,-.472).rgb;
   float drift=clamp(dot(stalk,vec3(1.19,2.86,.653))+dot(bentSod,vec3(.784,1.61,.779))-.553,-.506,.723);
   float groom=smoothstep(3.1,16.,spanYard)*(1.-smoothstep(73.,172.,spanYard));
   float lodge=clamp(1.21*detail-.52*temper+.37*wear+.214*belt-.418*trail,0.,1.);
   float mow=cos(.974*finger.y+.77*temper-.42*damp+1.294*belt);
   float flurry=groom*clamp(.135*mow*(.23+lodge)+.591*drift+.167*(lodge-.43),-.342,.39);
   colour*=vec3(1.+flurry)*(1.+groom*(.23*(fissure-.39)+.235*(temper-.49)));
   colour*=mix(vec3(1.),vec3(1.173,1.005,.916),.52*groom*(1.-lodge));
   crimp.xy+=groom*vec2((drift+.28*(wear-.5))*.218,(lodge+.71*drift-.5)*.246);
   float blades=.447*pile+.209*shortN;
   float missed=(1.-trail)*clamp(1.+blades+.189*(detail-.5),.71,1.26);
   colour*=mix(1.,missed+trail,.853*join);
   crimp.xy+=vec2(pile,shortN)*.19*join;
   float erosion=sodN(foot*26.87)*.39+wear*.42+detail*.19;
   float powder=groundLime(pitch,mix(seed,blade,.24),hollow,erosion);
   vec3 fleck=mix(vec3(.174,.148,.103),vec3(.441,.424,.318),clamp(seed*2.08+erosion*.48,0.,1.));
   diffuseColor.rgb=mix(max(colour,vec3(.003)),fleck,powder);
`;
function attach(shader,maps){
   for(const [j,k]of ['uSod','uGrassN','uWet','uRye','uMeasure'].entries())shader.uniforms[k]={value:maps[j]};
}
export function finishSward(materials,maps){
 for(const m of materials){
    if(m.name.startsWith('Pitch · rush ')){rush(m,maps);continue}
    if(m.name==='Loch · Leaf litter on beaten gravel'){edge(m,maps);continue}
    if(m.name!=='Pitch · folded grass and worn turf')continue;
    const previous=m.onBeforeCompile.bind(m),key=m.customProgramCacheKey();
    m.customProgramCacheKey=()=>key+'.playing';
    m.onBeforeCompile=(shader,r)=>{
       previous(shader,r);
       attach(shader,maps);
       shader.uniforms.uMix={value:.62};
       shader.fragmentShader=definitions+shader.fragmentShader
         .replace('#include <map_fragment>',matter)
         .replace('vec4 incident=vGi;', 'vec4 incident=groundLight(pitch);')
         .replace('#include <color_fragment>','')
         .replace('reflectedLight.indirectDiffuse+=material.diffuseContribution*lightAtPoint;',`
            // A dry blade shows diffuse backlighting, while wet soil caught
            // between the crowns can still resolve the reflection of the sky.
            float pooling=smoothstep(.594,.99,hollow)*smoothstep(.22,.695,fissure);
            float frond=mix(.296,.893,pooling)*(.895+.175*temper);
            reflectedLight.directSpecular*=frond;
            reflectedLight.indirectSpecular*=mix(.448,.916,pooling);
            reflectedLight.indirectDiffuse+=material.diffuseContribution*lightAtPoint;
         `)
         .replace('*exp2(clamp(vTrait.b,0.,1.)*4.)','')
         .replace('#include <normal_fragment_maps>',`
            vec2 bladeNormal=crimp.xy*(.39+.181*damp);
            float closeToTurf=1.-smoothstep(3.,17.,length(vViewPosition));
            vec3 lightingN=normal+mat3(viewMatrix)*vec3(bladeNormal.x,0.,-bladeNormal.y)*(.35+.65*closeToTurf);
            normal=normalize(lightingN);
            roughnessFactor=clamp(.728+.153*wetness-.126*hollow+.107*powder+.056*drift,.478,.986);
         `);
    };
    m.needsUpdate=true;
 }
 for(const m of materials)floodgate(m,maps[5]);
}
export function bindSward(zone,maps,shared){
 finishSward(zone.materials,maps);
 return plants(zone,maps,shared);
}


function rush(m,maps){
   const previous=m.onBeforeCompile.bind(m),key=m.customProgramCacheKey();
   m.customProgramCacheKey=()=>key+'.bents';
   m.onBeforeCompile=(shader,r)=>{
      previous(shader,r);
      attach(shader,maps);
      shader.fragmentShader=definitions+shader.fragmentShader
        .replace('vec4 incident=vGi;','vec4 incident=groundLight(vCampus.xz-vec2(226.,-274.));')
        .replace('#include <metalnessmap_fragment>',`
          #include <metalnessmap_fragment>
          float tip=smoothstep(43.,43.059,vCampus.y);
          float mixed=sodH(floor(vCampus.xz*15.));
          diffuseColor.rgb=mix(vec3(.051,.063,.016),diffuseColor.rgb,.37)*(.78+tip*(.62+.4*mixed));
          roughnessFactor=.81;
          metalnessFactor=0.;
        `);
      shader.vertexShader='uniform float uTime;\n'+shader.vertexShader
        .replace('#include <project_vertex>',`
          float a=sin(1.5*uTime+dot(instanceMatrix[3].xz,vec2(.376,.63)));
          float tip=max(0.,transformed.y);
          transformed.xz*=.723;
          transformed.x+=tip*tip*(.68+.87*a);
          #include <project_vertex>
        `);
   };
   m.needsUpdate=true;
}

function edge(m,maps){
   const previous=m.onBeforeCompile.bind(m),key=m.customProgramCacheKey();
   m.customProgramCacheKey=()=>key+'.verge';
   m.onBeforeCompile=(shader,r)=>{
      previous(shader,r);attach(shader,maps);shader.uniforms.uMix={value:.62};
      // Both sides of the actual lane share a strip of soil and lateral
      // cuts. Its height and thickness are retained beneath the traffic.
      shader.fragmentShader=definitions+shader.fragmentShader
        .replace('#include <metalnessmap_fragment>',`
           #include <metalnessmap_fragment>
           ${matter.replace('diffuseColor.rgb=mix(max','vec3 edging=mix(max')}
           vec2 metres=abs(pitch);
           float approach=1.-smoothstep(1.48,2.65,metres.y);
           float oval=length(pitch/vec2(36.217,84.348));
           float verge=(1.-smoothstep(.978,1.029,oval+.028*(erosion-.41)+.023*(seed-.43)));
           float farSide=smoothstep(34.44,36.41,metres.x+.94*(erosion-.46)+.42*seed);
           float turf=verge*(1.-farSide*approach);
           if(metres.x<36.175&&metres.x>33.9&&metres.y<2.98){
               turf=max(turf,(1.-farSide)*(1.-smoothstep(35.1,36.14,metres.x)));
           }
           // Repeated tread has worn the exposed gravel into the same
           // soil on both sides of the apron. Keep isolated leaf litter
           // and the turves beside the timber edging.
           float gate=1.-smoothstep(3.33,4.61,metres.y);
           gate*=smoothstep(32.,34.,metres.x);
           float margin=2.878-.0432*(metres.x-33.967)-metres.y;
           float cut=margin+.271*(detail-.493)+.206*(erosion-.438);
           float trampled=1.-smoothstep(.32,2.073,metres.y+detail*.147);
           float loam=1.-smoothstep(-.04,.568,cut);
           float rain=smoothstep(.438,.81,.68*detail+.335*erosion+.144*wear);
           vec3 clay=vec3(.059,.043,.031)*(.62+.75*wear+.51*erosion);
           vec3 earth=mix(clay,pad*vec3(.896,.756,.731),.215);
           vec3 grit=mix(earth,diffuseColor.rgb,clamp(.693-.24*rain-.145*trampled,.37,.75));
           float seam=smoothstep(43.1,44.76,metres.x+.592*(detail-.51));
           float val=max(loam,seam);
           diffuseColor.rgb=mix(mix(diffuseColor.rgb,mix(grit,earth,val),gate),edging,turf);
           roughnessFactor=mix(mix(roughnessFactor,.679+.124*wear-.292*rain-.083*trampled,gate),.67,turf);
        `)
        .replace('#include <normal_fragment_maps>',`
           #include <normal_fragment_maps>
           vec2 variation=crimp.xy*(.39+.181*damp);
           normal=normalize(mix(normal,mat3(viewMatrix)*vec3(variation.x,1.,-variation.y),turf));
           nonPerturbedNormal=normalize(mix(nonPerturbedNormal,mat3(viewMatrix)*vec3(0.,1.,0.),turf));
        `)
        .replace('vec4 incident=vGi;','vec4 incident=mix(vGi,groundLight(pitch),clamp(max(turf*1.23,gate*.74),0.,1.));');
   };
   m.needsUpdate=true;
}

// One fixed, irregular constellation of separate crowns per half-metre
// patch. Each accessible cell has its own orientation, offset and density.
// Frustum compaction only edits the 2-float origins, never the grass itself.
function carpet(){
   const g=new T.InstancedBufferGeometry(),shape=[],foot=[],style=[],index=[],panicles=[],stubble=[],tips=[];
   let seed=58133;
   const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   for(let i=0;i<76;i++){
      const x=rnd(),z=rnd(),cohort=rnd(),w=2+Math.floor(4*rnd()),f=rnd()*6.28;
      for(let j=0;j<w;j++){
          const tilt=f+6.28318*j/w+rnd()*1.35;
          const reach=.74*rnd()+.21,h=.49*cohort+.36*rnd()+.23;
          const offset=rnd()*.037,s=Math.sin(tilt),c=Math.cos(tilt);
          const tint=rnd(),span=.46+.74*rnd();
          const k=shape.length/3;
          for(const [side,t,fall] of [[-1,0,0],[1,0,0],[-.66,.605,.239],[.66,.605,.239],[0,1,1]]){
             shape.push(span*side,t,fall);
             foot.push(x+c*offset,z+s*offset,c,s);
             style.push(reach,h,tint,cohort);
          }
          index.push(k,k+1,k+2,k+1,k+3,k+2,k+2,k+3,k+4);
          // Use each real root and its own tip, even for the smallest
          // single-triangle silhouette. The shorter crowns fade first.
          panicles.push(k,k+1,k+4);
          if(cohort>=.548)stubble.push(k,k+1,k+4);
          if(cohort>=.883)tips.push(k,k+1,k+4);
      }
   }
   g.setIndex(index);
   g.setAttribute('position',new T.Float32BufferAttribute(shape,3));
   g.setAttribute('root',new T.Float32BufferAttribute(foot,4));
   g.setAttribute('shape',new T.Float32BufferAttribute(style,4));
   return [index,panicles,stubble,tips].map((ix,k)=>{
      const bed=k?new T.InstancedBufferGeometry():g;
      if(k){
        bed.setIndex(ix);
        for(const attr of ['position','shape','root'])bed.setAttribute(attr,g.attributes[attr]);
      }
      const side=[27,52,98,174][k];
      const origins=new T.InstancedBufferAttribute(new Float32Array(side*side*2),2);
      bed.setAttribute('parcel',origins.setUsage(T.DynamicDrawUsage));
      bed.instanceCount=0;
      return bed;
   });
}

const blades=`
   uniform float uTime;
   uniform sampler2D uRye,uSod,uMeasure;
   attribute vec4 root,shape;
   attribute vec2 parcel;
   centroid varying vec3 stemColour;
   vec3 parcelSeed(vec2 p){
      vec3 v=fract(p.xyx*vec3(.1031,.1099,.1113));
      v+=dot(v,v.yxz+13.71);
      return fract((v.xxy+v.yxx)*v.zyx);
   }
   void main(){
      vec3 state=parcelSeed(parcel);
      vec2 reflection=step(vec2(.5),state.xy)*2.-1.;
      vec2 corner=fract((root.xy-.5)*reflection+state.yz);
      vec2 plan=(parcel+corner)*.55;
      vec2 heading=root.zw*reflection;
      vec3 field=vec3(226.+plan.x,43.,-274.+plan.y);
      vec2 sampleUv=plan*vec2(1.,-1.);
      float wheel=1.-smoothstep(.33,2.91,abs(plan.y));
      float entrance=wheel*smoothstep(17.,36.,abs(plan.x));
      float circle=1.-smoothstep(.51,4.86,length(vec2(plan.x,abs(plan.y)-62.7)));
      vec2 rotor=mat2(.808,-.589,.589,.808)*sampleUv;
      vec3 sod=textureLod(uSod,sampleUv/2.51,2.5).rgb;
      vec3 rye=textureLod(uRye,rotor/1.46,2.5).rgb;
      vec3 mid=mix(sod,rye,.615)*vec3(.746,.98,.69);
      float leafy=smoothstep(.024,.119,mid.g);
      float tufts=shape.w+.18*(state.x-.5);
      float bed=clamp(.38+.68*leafy-.67*entrance-.37*circle+.38*(tufts-.65),.02,1.38);
      float focus=length(cameraPosition-field);
      // Stable coverage under motion. A taller seedhead outlasts the
      // mower-cut leaves at its own root. Keep the distant edge irregular.
      float lengthClass=smoothstep(.19,.98,.81*shape.w+.19*shape.z);
      float fringe=focus-2.41*(state.y-.5)-1.86*(shape.z-.5);
      float stable=1.-smoothstep(3.1+lengthClass*3.97,8.2+lengthClass*14.33,fringe);
      float harvest=smoothstep(.883,.995,shape.w);
      if(shape.w>=.883){
         float seeds=1.-smoothstep(11.9+5.7*harvest,28.1+14.3*harvest,fringe);
         stable=max(stable,seeds);
      }
      // Short leaves disappear before the 12.1 m parcel boundary.
      if(shape.w<.548)stable*=1.-smoothstep(8.5,11.62,focus);
      // The observer can climb a tower. Subpixel stems diminish on the
      // way up before the physical parcels leave the elevation budget.
      stable*=1.-smoothstep(7.1,9.68,abs(cameraPosition.y-43.));
      float edge=length(plan/vec2(36.217,84.348));
      float exposure=bed*stable*(1.-smoothstep(.988,1.002,edge));
      if(exposure<.014){gl_Position=vec4(-3.,-3.,-3.,1.);stemColour=vec3(0.);return;}
      float t=position.y;
      // On the curved tier the two shoulder vertices approach the
      // straight root-to-tip silhouette before the parcel changes index.
      float flatten=smoothstep(3.58,5.16,focus);
      float fall=mix(position.z,t,flatten);
      float bent=.64*fall+.29*t;
      float depth=smoothstep(2.7,9.8,focus);
      float h=exposure*.0602*shape.y*(1.+depth*.126+.312*harvest);
      float gust=sin(uTime*1.61-.8*plan.x-1.24*plan.y+1.4*state.z);
      float drift=sin(uTime*.58-.46*plan.y-.368*plan.x);
      vec2 bend=(.93*heading*shape.x+vec2(.137,.097)*(1.+.35*gust+.62*drift))*bent*h;
      field.y+=h*(t-.235*shape.x*fall)-.0017;
      float silhouette=1.+.633*depth+1.036*smoothstep(7.5,17.7,focus);
      silhouette+=2.214*harvest*smoothstep(12.,32.,focus);
      float width=position.x*(1.-.401515*flatten*step(.27,t));
      field.xz+=bend+vec2(-heading.y,heading.x)*width*.00316*silhouette*min(1.,exposure*2.53);
      gl_Position=projectionMatrix*viewMatrix*vec4(field,1.);
      vec4 incident=textureLod(uMeasure,sampleUv/vec2(96.,192.)+.5,.0);
      vec3 power=(exp2(incident.xyz*9.5)-1.)*.025;
      float g=mix(smoothstep(.03,.89,t),t,flatten);
      float dry=smoothstep(.72,.929,shape.z);
      float warm=.833+.343*g+.16*shape.w+.12*dot(heading,vec2(-.7,.63));
      float gleam=pow(max(0.,dot(normalize(cameraPosition-field),vec3(.47,.37,.8))),24.)*(.031+.103*g)*smoothstep(.712,.97,shape.z)*stable;
      vec3 tint=mix(vec3(.99,1.075,.98),vec3(1.94,1.50,1.21),dry);
      float lime=abs(length(plan)-6.13);
      vec2 oval=plan/vec2(27.432,76.2);
      float middle=abs(length(plan)-.305)+.03;
      float flank=abs(length(vec2(plan.x,abs(plan.y)-62.7))-7.2);
      float line=abs(length(oval)-1.)/max(.008,length(oval/max(.01,length(oval))/vec2(27.432,76.2)))-.022;
      float chalk=min(min(line,middle),min(lime,flank));
      if(abs(plan.x)>6.13&&abs(plan.x)<27.37)chalk=min(chalk,abs(plan.y)+.016);
      float coat=1.-smoothstep(.014,.115,abs(chalk)+.036*(state.z-.48));
      vec3 surface=mix((.83*mid+.365*vec3(.074,.094,.032))*tint,vec3(.328,.305,.219),coat*.93);
      // Dark root spaces and a backlit, moist lip. Blend slender pale
      // stems toward the sward colour as they approach the pixel limit.
      surface*=mix(vec3(1.),vec3(.974,.941,.891),depth);
      stemColour=surface*(.639+g*(.873-.178*depth))*warm+gleam;
      stemColour*=(1.18+.33*stable)*power*(.62+.38*incident.a)+vec3(.038,.047,.056);
   }
`;
const culm=`
   centroid varying vec3 stemColour;
   uniform float uTwilight,uLuminance,uOpenAir;
   void main(){
      vec3 cold=mix(vec3(1.),vec3(.29,.357,.525),uOpenAir*uTwilight);
      gl_FragColor=vec4(stemColour*cold*uLuminance,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
   }
`;
function plants(zone,maps,shared){
   const tiers=carpet();
   const uniforms={uTime:shared.uTime,uTwilight:shared.uTwilight,uLuminance:shared.uLuminance,uOpenAir:shared.uOpenAir};
   attach({uniforms},maps);
   const m=new T.ShaderMaterial({vertexShader:blades,fragmentShader:culm,side:T.DoubleSide,uniforms});
   const hedge=new T.Group();hedge.name='Bentgrass · living crowns';
   const runs=tiers.map((g,k)=>{
      const item=new T.Mesh(g,m);
      item.name=['Bentgrass · blades','Bentgrass · panicles','Bentgrass · stubble','Bentgrass · seedheads'][k];
      item.frustumCulled=false;
      hedge.add(item);
      return {item,g,slots:g.attributes.parcel,count:0};
   });
   const sphere=new T.Sphere(new T.Vector3(),.483);
   const limit=45.4;
   const cells=Math.ceil(limit/.55);
   return {mesh:hedge,release(){for(const g of tiers)g.dispose();m.dispose()},update(p,clip){
       hedge.visible=false;
       // The ellipse extends 36.2 by 84.4 m. Leave the full 45.4 m
       // of the outside tier plus its half-cell before rejecting a view.
       if(Math.abs(p.y-43)>9.75||Math.abs(p.x-226)>83||Math.abs(p.z+274)>131)return;
       const x=Math.floor((p.x-226)/.55),z=Math.floor((p.z+274)/.55);
       const rise=(p.y-43)*(p.y-43);
       for(const run of runs)run.count=0;
       for(let i=x-cells;i<=x+cells;i++){
          const u=226+.55*(i+.5),cross=rise+(u-p.x)*(u-p.x);
          if(cross>limit*limit)continue;
          const steps=Math.ceil(Math.sqrt(limit*limit-cross)/.55);
          for(let j=z-steps;j<=z+steps;j++){
            if(i*i*.000231+j*j*.0000425>1.053)continue;
            const v=-274+.55*(j+.5),d2=cross+(v-p.z)*(v-p.z);
            if(d2>limit*limit)continue;
            sphere.center.set(u,43.034,v);
            if(!clip.intersectsSphere(sphere))continue;
            const run=runs[d2<31.36?0:d2<146.41?1:d2<599.27?2:3];
            run.slots.setXY(run.count++,i,j);
          }
       }
       for(const {item,g,slots,count}of runs){
           item.visible=count>0;
           if(!count)continue;
           g.instanceCount=count;
           slots.clearUpdateRanges();slots.addUpdateRange(0,count*2);slots.needsUpdate=true;
           hedge.visible=true;
       }
   }};
}
