import * as T from 'three';
import {asset} from './Resources.js';

// All four distances are affine functions on a plane. Interpolate them on the
// actual leaded cells, so the weathered putty line follows each cut edge even
// where the stonemason has trimmed a diamond against a curved window head.
export function bevels(geometry){
 if(geometry.getAttribute('came'))return;
 const pos=geometry.getAttribute('position'),index=geometry.getIndex()?.array;
 const n=pos.count,groups=new Int32Array(n),d=new Float32Array(n*4).fill(.27);
 for(let i=0;i<n;i++)groups[i]=i;
 function group(k){
   while(groups[k]!==k){groups[k]=groups[groups[k]];k=groups[k]}
   return k;
 }
 if(index){
    for(let i=0;i<index.length;i+=3){
       const a=group(index[i]);
       groups[group(index[i+1])]=a;groups[group(index[i+2])]=a;
    }
 }
 const sets=new Map();
 for(let i=0;i<n;i++){
    const k=group(i);
    let part=sets.get(k);if(!part)sets.set(k,part=[]);
    part.push(i);
 }
 const sample=i=>new T.Vector3().fromBufferAttribute(pos,i);
 const slope=new T.Vector3();
 for(const part of sets.values()){
    if(part.length>4||part.length<3)continue;
    const p=part.map(sample),origin=p.reduce((v,u)=>v.add(u),new T.Vector3()).multiplyScalar(1/p.length);
    // Avoid ordering by the index of either GL triangle. The alternate
    // diagonal of a reflective cell must give the same refraction.
    const u=p[0].clone().sub(origin).normalize(),normal=p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).normalize();
    const v=new T.Vector3().crossVectors(normal,u);
    const r=p.map(q=>q.sub(origin)),axes=p.map((pt,i)=>[Math.atan2(pt.dot(v),pt.dot(u)),i]).sort((a,b)=>a[0]-b[0]).map(a=>a[1]);
    for(let j=0;j<axes.length;j++){
       const a=r[axes[j]],b=r[axes[(j+1)%axes.length]];
       slope.subVectors(b,a).cross(normal).normalize();
       const bias=a.dot(slope);
       for(let k=0;k<part.length;k++)d[4*part[k]+j]=Math.abs(slope.dot(r[k])-bias);
    }
 }
 geometry.setAttribute('came',new T.BufferAttribute(d,4));
}

export const isQuarry=m=>m.userData.surface==='glass'&&/^Folio • (lemon|dusk|frost|cloudpane|amberlight|azure|opal|mottle|ruby)$/.test(m.name);

export function sheetKit(){
 const uStriae={value:null},uDrawn={value:0};
 let stopped=false,started=false;
 function load(){
    if(started||stopped)return;
    started=true;
    new T.TextureLoader().loadAsync(asset('craft/blown.png').href).then(t=>{
       if(stopped){t.dispose();return}
       t.colorSpace=T.NoColorSpace;t.name='Leaded quarry / striae and seed';
       t.wrapS=t.wrapT=T.MirroredRepeatWrapping;t.anisotropy=4;t.needsUpdate=true;
       uStriae.value=t;uDrawn.value=1;
    }).catch(e=>console.warn('Using the embedded cylinder grain',e));
 }
 return {load,uniforms:{uStriae,uDrawn},dispose(){stopped=true;uStriae.value?.dispose();uStriae.value=null}};
}

export function kiln(shader){
 shader.vertexShader='attribute vec4 came;centroid varying vec4 vCame;\n'+shader.vertexShader.replace('vTrait=_surface;', 'vTrait=_surface;vCame=came;');
 shader.fragmentShader='uniform sampler2D uPrior,uStriae,uGrain;uniform vec2 uThrough;uniform float uPane,uDrawn;centroid varying vec4 vCame;\n'+shader.fragmentShader;
 shader.fragmentShader=shader.fragmentShader.replace('outgoingLight=aerial(outgoingLight,vCampus);',`
   // Tangent-space coordinates move with the stonework. Each fragment
   // sees the same air seeds from the interior and across the court.
   vec3 nGlass=nonPerturbedNormal*mat3(viewMatrix);
   nGlass*=gl_FrontFacing?1.:-1.;
   vec2 rakeGlass=vec2(-nGlass.z,nGlass.x);
   vec2 localGlass=vec2(dot(vCampus.xz,rakeGlass),vCampus.y);
   vec2 wetWall=texture2D(uGrain,localGlass*vec2(1.26,.154)+vec2(.13,.45)).rg;
   vec2 freshet=texture2D(uGrain,localGlass*vec2(6.7,2.419)+wetWall*.086).gb;
   float gap=min(min(vCame.x,vCame.y),min(vCame.z,vCame.w));
   float scaleGlass=max(.0007,length(fwidth(localGlass)));
   float setIn=1.-smoothstep(.005,.044+scaleGlass,gap);
   float leadSide=(1.-smoothstep(.005,.014+scaleGlass*.43,gap))*(1.-smoothstep(.006,.073,scaleGlass));
   float silicate=dot(uHeat,vec3(.874,1.743,1.411));
   vec2 fibre=localGlass*vec2(2.54,1.777)+vec2(silicate*3.22,.771*silicate)+vec2(.063*wetWall.g,0.);
   vec2 track=vec2(.0012,.0);
   float rolled=texture2D(uStriae,fibre).r;
   float dipped=texture2D(uStriae,fibre+track).r;
   float lines=(wetWall.x-.5)*.117+(freshet.x-.5)*.194;
   float fineGlass=1.-smoothstep(.011,.063,scaleGlass);
   float series=mix(lines,clamp((rolled-.59021)*4.31,-.55,.28),uDrawn);
   float lenses=mix((freshet.y-.5)*.23,clamp((dipped-rolled)*3.94,-.61,.61),uDrawn)*fineGlass;
   float seeds=clamp(-series-.208,0.,.36)*fineGlass;
   float ran=smoothstep(.411,.86,wetWall.g+.13*(freshet.x-.5));
   float distG=max(.6,length(vViewPosition));
   float swelling=dot(wetWall-.5,vec2(.171,.296))+.174*(freshet.g-.5)+.024*sin(localGlass.y*23.7+2.5*wetWall.g);
   float strength=1.230;
   float aged=clamp(.216+setIn*(.291+.263*ran)+.234*ran-.217*series*strength,.08,.82);
   vec2 cylinder=vec2(.49*(wetWall.x-.5)+.23*(wetWall.y-.5)+.53*lenses+.47*series,
                      .31*(freshet.y-.5)+.31*series+.39*swelling);
   vec3 tanGlass=vec3(rakeGlass.x,0.,rakeGlass.y);
   vec3 bends=(tanGlass*cylinder.x+vec3(0.,cylinder.y,0.))*strength;
   float nvGlass=abs(dot(normal,normalize(vViewPosition)));
   float schlickGlass=.043+.912*pow(.999-clamp(nvGlass,.0,.999),4.8);
   float glimmer=mix(.57,1.32,smoothstep(-.056,.115,lenses+.551*swelling));
   vec2 uvGlass=gl_FragCoord.xy*uThrough;
   vec2 slip=(mat3(viewMatrix)*bends).xy;
   slip.x*=uThrough.x/max(.0001,uThrough.y);
   slip*=clamp(.00746/distG+.00323,.0011,.014);
   float edgeScale=clamp(gap*24.,.0,1.);
   vec2 targetGlass=clamp(uvGlass+slip*edgeScale,.0005,.9995);
   vec3 viewGlass=texture2D(uPrior,targetGlass).rgb;
   // Leaded glass retains light through the amber and ruby panes, with
   // independently attenuated channels through the coloured sheet.
   vec3 pigment=max(vec3(.001),uHeat);
   float lumGlass=max(.02,max(pigment.r,max(pigment.g,pigment.b)));
   vec3 dyeGlass=pigment/lumGlass;
   vec3 extinction=mix(vec3(.87,.923,.956),dyeGlass,.528+.426*smoothstep(.096,.412,lumGlass-min(pigment.g,min(pigment.r,pigment.b))));
   vec3 transmittedGlass=pow(max(vec3(.016),extinction),vec3(clamp(.82+.37*aged+.183*swelling,.41,1.41)));
   float cloud=clamp(0.253+.18*aged+setIn*.071+series*.14*strength+.073*swelling,.125,.82);
   vec3 glowGlass=totalEmissiveRadiance*(.343+.119*aged)*(.73+min(1.,.58*lumGlass));
   vec3 reflectionGlass=min(vec3(2.),reflectedLight.indirectSpecular+.587*reflectedLight.directSpecular)*(.43+.24*glimmer);
   vec3 silt=vec3(.029,.024,.019)*smoothstep(.024,.43,aged);
   vec3 paneLight=mix(viewGlass*transmittedGlass,glowGlass+vec3(.013,.017,.023)+silt,cloud);
   vec3 firing=clamp(vec3(1.)+vec3(1.14,1.06,.926)*(.84*swelling+.62*series*strength-.544*seeds),vec3(.34),vec3(1.43));
   vec3 lacquer=mix(vec3(.068,.086,.118),vec3(.221,.217,.201),glimmer-.389);
   vec3 filtered=mix(max(vec3(0.),paneLight)*firing,glimmer*lacquer,schlickGlass)+reflectionGlass;
   float cameShade=1.-(.264*setIn+.239*leadSide)*(.81+.32*ran);
   filtered*=cameShade;
   float crop=smoothstep(.0,.013,min(min(uvGlass.x,uvGlass.y),min(1.-uvGlass.x,1.-uvGlass.y)));
   float resolved=uPane*crop;
   float rescaleGlass=1.-smoothstep(7.,86.,distG);
   vec3 baseGlass=mix(max(vec3(.0),outgoingLight),.554*outgoingLight*firing+reflectionGlass,.629*rescaleGlass);
   outgoingLight=mix(aerial(baseGlass*mix(1.,cameShade,rescaleGlass),vCampus),filtered,resolved);
   diffuseColor.a=mix(.362+.149*aged+.195*schlickGlass,1.,resolved);
`);
}

export function dryLead(s){
 if(!s.fragmentShader.includes('sampler2D uGrain'))s.fragmentShader='uniform sampler2D uGrain;\n'+s.fragmentShader;
 s.fragmentShader=s.fragmentShader.replace('metalnessFactor=clamp(vTrait.g,0.,1.);',`
    vec2 facet=vec2(vCampus.x*.793-vCampus.z*.59,vCampus.y+.232*vCampus.x);
    vec3 powder=texture2D(uGrain,facet*3.534).rgb;
    vec3 grind=texture2D(uGrain,facet*17.49).rgb;
    float crust=smoothstep(.19,.81,powder.g*.76+grind.r*.24);
    float mineral=.27+crust*.68;
    metalnessFactor=mix(clamp(vTrait.g,0.,1.),.138,mineral);
    roughnessFactor=mix(roughnessFactor,.682+.082*grind.b,mineral);
    diffuseColor.rgb*=vec3(1.32,1.24,1.27)*(.81+.453*powder.b);
    diffuseColor.rgb+=vec3(.041,.054,.056)*crust;
 `).replace('outgoingLight=aerial(outgoingLight,vCampus);',`
    vec3 axis=normalize(nonPerturbedNormal*mat3(viewMatrix));
    float bounce=.41+.59*max(.0,axis.y);
    outgoingLight+=vec3(.009,.0113,.0126)*bounce*(.43+.638*mineral);
    outgoingLight=aerial(outgoingLight,vCampus);
 `);
}
