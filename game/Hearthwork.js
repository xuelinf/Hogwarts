// The hearth survey uses metres relative to the centre of the I12 box.
// The long axis is Z. Heat diffuses along the grain, then spreads across
// the cracks into one bed. No new field download or per-frame CPU work.
export function seedBed(data,width,height,sources,wood){
  const vents=sources.map(([z,x,base,height,r,heat],i)=>{
    const k=Math.floor(i/3)*2,a=wood[k],b=wood[k+1];
    const dz=a&&b?b[2]-a[2]:0;
    const slope=Math.abs(dz)>.0001?(b[0]-a[0])/dz:0;
    return {x,z,base,height,heat,slope,along:1/(1.91*r+.012),across:1/(1.02*r+.009)};
  });
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const z=((i+.5)/width-.5)*2.074,x=((j+.5)/height-.5)*.638;
    let energy=0,altitude=0,reach=0,core=0;
    for(const v of vents){
      const u=(z-v.z)*v.along,d=(x-v.x-v.slope*(z-v.z))*v.across;
      const r=u*u+d*d;
      if(r>8.5)continue;
      const a=v.heat*Math.exp(-r);
      energy+=a;
      altitude+=a*v.base;
      reach+=a*v.height;
      core+=a*a*a;
    }
    const n=4*(i+j*width),inv=255/Math.max(.00001,energy);
    data[n]=Math.round(255*(1-Math.exp(-1.188*energy)));
    data[n+1]=Math.round(reach*inv);
    data[n+2]=Math.round(altitude*inv);
    data[n+3]=Math.round(255*Math.min(1,core));
  }
}

const parcel=`
  uniform vec3 centre,extent;
  uniform float uTime,uDraft;
  uniform vec4 uWood[8];
  varying vec3 vQ,vEye;
  varying vec4 vCoal[8];
`;
export const hearthVS=parcel+`
 void main(){
   vQ=position-centre;
   vEye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz-centre;
   // Project actual glowing fragments from the splits. The ray test in
   // the fragment stage stops at the same wood as the participating gas.
   for(int i=0;i<8;i++){
      int logIndex=(i%4)*2;
      float k=float(i),clock=uTime*(.86+.229*fract(k*.367))+.619*k;
      float age=fract(clock),id=floor(clock)+k*7.622;
      float seed=fract(sin(id*41.51)*2311.57);
      float light=fract(sin(id*36.278)*7258.7);
      float kick=smoothstep(.997,1.546,uDraft);
      vec4 source=mix(uWood[logIndex],uWood[logIndex+1],.108+.754*seed);
      vec3 p=source.xyz;
      float climb=age*(.86+.324*seed+.218*kick-.28*age);
      p.y+=source.w+climb;
      p.x+=age*(.06*sin(id+6.31*age)-.046);
      p.z+=age*(.117*cos(id+4.39*age)+.039*sin(uTime*2.13)-.17*source.z);
      float glow=smoothstep(.0,.097,age)*(1.-smoothstep(.51,.966,age));
      glow*=smoothstep(.441-.51*kick,.771-.547*kick,light);
      vCoal[i]=vec4(p,step(.001,source.w)*glow*(.66+1.14*seed+.73*kick));
   }
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }
`;

// Integrate the parabolic emission profile between consecutive gas
// samples. Its cubic antiderivative preserves thin fronts at a distance.
const front=`
 float reaction(float fromSample,float toSample){
    float a=clamp(fromSample,.0,1.),b=clamp(toSample,.0,1.);
    float delta=abs(toSample-fromSample);
    float span=delta>.0001?abs(b-a)/delta:1.;
    return span*(2.*(a+b)-1.3333333*(a*a+a*b+b*b));
 }
`;
export const hearthFS=parcel+front+`
 precision highp sampler3D;
 uniform sampler3D uFlue;
 uniform sampler2D uBed;
 // Exact, capped cylinders with endpoints from the measured billets.
 float clearAir(vec3 origin,vec3 dir,float limit){
    for(int i=0;i<8;i+=2){
      vec4 a=uWood[i],b=uWood[i+1];
      vec3 axis=b.xyz-a.xyz,delta=origin-a.xyz;
      float l=dot(axis,axis),r=dot(axis,dir),u=dot(axis,delta);
      float A=l-r*r,B=l*dot(dir,delta)-u*r,C=l*(dot(delta,delta)-a.w*a.w)-u*u;
      float h=B*B-A*C;
      if(A>.00001&&h>0.){
         float t=(-B-sqrt(h))/A;
         float z=u+t*r;
         if(z>.0&&z<l&&t>.0)limit=min(limit,t);
      }
      if(abs(r)>.00001){
         float t=((r>.0?.0:l)-u)/r;
         vec3 q=delta+t*dir-(r>.0?vec3(0.):axis);
         if(t>.0&&dot(q,q)<a.w*a.w)limit=min(limit,t);
      }
    }
    return limit;
 }
 void main(){
    vec3 d=normalize(vQ-vEye);
    vec3 exitT=(.5*extent-sign(d)*vQ)/max(abs(d),vec3(.000001));
    float ray=min(exitT.x,min(exitT.y,exitT.z));
    if(ray<.0001)discard;
    if(min(vQ.y,vQ.y+d.y*ray)<-.165)ray=clearAir(vQ,d,ray);
    float distanceToEye=length(vQ-vEye);
    float rate=mix(39.,30.,smoothstep(2.4,6.9,distanceToEye));
    float count=clamp(ray*rate,7.,41.);
    float ds=ray/count;
    float start=.5;
    float t=uTime+.35,boost=uDraft-1.;
    float wind=.187*sin(2.36*t)+.089*cos(4.73*t);
    vec3 drift=vec3(.047*cos(t*.736),-.221*t,.024*sin(t*1.631));
    vec3 sum=vec3(0.);
    float trans=1.,prior=-1.;
    for(int j=0;j<41;j++){
       if(float(j)+start>=count||trans<.021)break;
       vec3 p=vQ+d*(ds*(float(j)+start));
       float y=p.y+.567;
       if(y<.072||y>1.13||abs(p.z)>.978)continue;
       float lift=max(.0,y-.163);
       // A single rising current entrains adjacent flames. Finer folds
       // share its speed and direction. Do not animate the fuel texture.
       vec3 uv=p*vec3(.592,.267,.523)+drift;
       vec2 swell=texture(uFlue,uv).rg-.5;
       vec2 roll=texture(uFlue,uv*vec3(2.29,1.943,2.471)+vec3(.174*swell.x,.156*swell.y,.201*swell.y)).rg-.5;
       vec2 source=p.zx*(1.+vec2(.328,.797)*lift);
       source+=lift*vec2(wind+.157*sin(7.04*y-5.195*t+3.29*p.z),.035*sin(3.2*t+6.8*p.z));
       source+=(.092+.525*lift)*swell+(.044+.134*lift)*roll;
       vec4 bed=texture2D(uBed,.5+source/vec2(2.074,.638));
       float collar=max(abs(source.x)/1.037,abs(source.y)/.319);
       if(bed.r<.077||collar>=1.08){prior=-1.;continue;}
       vec2 fringe=texture(uFlue,uv*vec3(4.813,3.83,5.19)+vec3(.192*roll.y,.316*roll.x,.214*swell.x)).rg-.5;
       float above=y-bed.b;
       float reach=.172+.83*bed.g+.143*bed.a+.098*boost;
       float h=max(.0,above)/reach;
       float eddy=.613*swell.y+.391*swell.x+.229*roll.x+.107*fringe.y;
       float mixRatio=bed.r+.053*bed.a-.502-.262*h-.221*h*h+eddy;
       float flame=smoothstep(-.026,.057,mixRatio);
       float now=(mixRatio+.014)*6.27;
       float shell=reaction(prior,now);
       prior=now;
       float root=smoothstep(-.036,.081,above+.037*roll.x+.029*fringe.x);
       float edge=(1.-smoothstep(.861,1.08,collar))*(1.-smoothstep(.86,1.13,y));
       edge*=1.-smoothstep(.423,.497,max(abs(p.x)/extent.x,abs(p.z)/extent.z));
       float hot=clamp(.587-.603*h+.239*bed.a+.273*roll.y+.187*fringe.x+.186*shell,.0,1.);
       float gas=(flame*(.012+.062*hot)+.752*shell)*edge*root;
       gas*=max(.021,.581+1.07*roll.y+.556*fringe.x+.317*swell.x);
       vec3 colour=mix(vec3(.77,.023,.003),vec3(5.796,.674,.007),smoothstep(.0,.62,hot));
       colour=mix(colour,vec3(11.97,4.73,.47),smoothstep(.641,1.,hot));
       float opacity=1.-exp(-gas*ds*7.17);
       sum+=trans*opacity*colour;
       trans*=1.-opacity*.89;
    }
    float diameter=.00234+.00043*min(6.,distanceToEye);
    for(int i=0;i<8;i++){
       vec3 delta=vCoal[i].xyz-vQ;
       float z=dot(delta,d);
       if(z<=0.||z>=ray||vCoal[i].w<.008)continue;
       vec3 gap=delta-d*z;
       gap.y*=.428;
       float r=dot(gap,gap)/(diameter*diameter);
       if(r>74.)continue;
       float spark=exp(-r)+.066*exp(-r*.083);
       sum+=vec3(4.63,1.387,.183)*spark*vCoal[i].w;
    }
    gl_FragColor=vec4(sum*(.717+.329*boost),1.-trans);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
 }
`;

export const pileFS=`
${front}
 precision highp sampler3D;
 uniform sampler3D uFlue;
 uniform float uTime,uFlow,uFender;
 varying vec3 vQ,vEye;
 varying float vSeed;
 // The hall has two overlapping media: oak and a low apron over the ash.
 // The front grate is independently stoked. A narrow burner or torch
 // never enters this program.
 void main(){
    vec3 d=normalize(vQ-vEye);
    vec3 exitT=(.5-sign(d)*vQ)/max(abs(d),vec3(.000001));
    float ray=min(exitT.x,min(exitT.y,exitT.z));
    if(ray<.0001)discard;
    // Use a continuous step size. Oblique rays only need to sample
    // the active portion of the volume.
    vec3 region=vec3(.398,.449,.47);
    vec3 inv=1./max(abs(d),vec3(.000001));
    vec3 side=sign(d)*vQ;
    vec3 entry=(-region-side)*inv,leave=(region-side)*inv;
    float first=max(.0,max(entry.x,max(entry.y,entry.z)));
    float last=min(ray,min(leave.x,min(leave.y,leave.z)));
    float lengthAir=last-first;
    if(lengthAir<=.0)discard;
    float count=clamp(lengthAir*41.,7.,44.);
    float ds=lengthAir/count;
    // Anchor the sampling phase to the grate when viewing through
    // the upper face. Thin fronts then stay put as the eye moves.
    float phase=abs(d.x)>.19?fract((-vQ.x/d.x-first)/ds):.5;
    float t=uTime+vSeed;
    float breeze=.091*sin(2.73*t)+.058*sin(4.13*t);
    vec3 drift=vec3(.062*sin(t*.682),-.247*t,.047*cos(t*1.216));
    vec3 sum=vec3(0.);
    float trans=1.,prior=-1.;
    for(int j=0;j<44;j++){
       if(float(j)+phase>=count||trans<.023)break;
       vec3 p=vQ+d*(first+ds*(float(j)+phase));
       float y=p.y+.5;
       if(y<.061||y>.916)continue;
       vec3 uv=p*vec3(.543,.269,1.009)+drift;
       vec2 swell=texture(uFlue,uv).rg-.5;
       vec2 roll=texture(uFlue,uv*vec3(2.19,1.681,1.989)+vec3(.186*swell,.177*swell.x)).rg-.5;
       vec2 fringe=texture(uFlue,uv*vec3(3.843,3.14,4.279)+vec3(.26*roll,.174*swell.x)).rg-.5;
       vec2 draught=vec2(.091*cos(t*3.27-y*6.179),breeze+.062*sin(7.6*y-5.616*t));
       vec2 q=p.xz+y*draught+(.059+.421*y)*swell+(.024+.116*y)*roll;
       float spread=length(vec2(q.x,max(0.,abs(q.y)-.253+.087*y)*1.71));
       float supply=.097+.242*swell.y+.166*swell.x+.157*roll.x+.058*fringe.y;
       float ratio=supply+.098-.13*y-.144*y*y-spread+.035*sin(16.69*q.y+1.9*t);
       float now=(ratio+.024)*12.93;
       float shell=reaction(prior,now);
       prior=now;
       float root=smoothstep(.061,.246,y+.153*swell.y+.16*roll.x+.087*fringe.y);
       float edge=(1.-smoothstep(.662,.916,y))*(1.-smoothstep(.379,.469,abs(p.z)));
       edge*=1.-smoothstep(.224,.396,abs(p.x));
       float hot=clamp(.718-.837*y+.329*swell.x+.311*roll.y+.193*fringe.x+.196*shell,.0,1.);
       float fire=smoothstep(-.011,.022,ratio);
       float gas=(fire*(.019+.046*hot)+.574*shell)*edge*root;
       gas*=.19*max(.12,.58+fringe.y)+max(.017,.491+.845*roll.y+.569*fringe.x);
       vec3 colour=mix(vec3(.774,.026,.003),vec3(4.62,.52,.007),smoothstep(.0,.617,hot));
       colour=mix(colour,vec3(9.91,3.7,.418),smoothstep(.575,1.,hot));
       float opacity=1.-exp(-gas*ds*4.53);
       sum+=trans*opacity*colour;
       trans*=1.-opacity*.881;
    }
    gl_FragColor=vec4(sum*uFlow*(.967-.452*uFender),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
 }
`;

export const carbon=`
        if(uStove.w>.0){
          // The ordinary ranges all follow their room's long axis.
          // Use the existing mechanism as the origin for the ash bed.
          vec3 r=vCampus-uStove.xyz;
          r.xz=vec2(dot(r.xz,uAxis.xy),dot(r.xz,uAxis.zw));
          if(abs(r.z)<1.173&&abs(r.x)<.642&&r.y>-.19&&r.y<1.389){
            bool wood=layer<2.||layer==5.&&vSheen.y<.071;
            if(wood&&abs(r.y)<.239){
              vec3 j=carbonAt(r,.163,uStove.w);
              float gain=.071*j.x;
              reflectedLight.directDiffuse=min(vec3(.105),reflectedLight.directDiffuse*gain);
              reflectedLight.indirectDiffuse*=gain;
              reflectedLight.directSpecular*=.047;
              reflectedLight.indirectSpecular*=.164;
              totalEmissiveRadiance=embersAt(j);
            }else if(layer==3.||layer==4.){
              vec2 at=vec2(r.z+.679*r.x,r.y);
              vec4 wash=texture2D(uGrain,at*vec2(.816,.397));
              float stain=smoothstep(.05,1.23,.82*r.y+.51*wash.r+.15*wash.g);
              float area=1.-smoothstep(.737,1.173,abs(r.z));
              float plume=area*smoothstep(-.19,.04,r.y);
              float charred=mix(1.,.436-.394*stain,plume);
              reflectedLight.directDiffuse*=charred;
              reflectedLight.indirectDiffuse*=charred;
              reflectedLight.directSpecular*=1.-.887*plume;
              reflectedLight.indirectSpecular*=1.-.784*plume;
              float burn=.65+.15*sin(uTime*4.37+3.89*r.z)+.114*sin(uTime*6.13-4.87*r.z);
              totalEmissiveRadiance+=vec3(.104,.031,.006)*plume*burn*uStove.w*(1.-stain);
            }
          }
        }
        vec3 bed=vCampus-vec3(-13.793,62.405,-40.5);
        if((layer==4.&&vSheen.z<.01||layer==3.&&bed.y>-.571)&&abs(bed.y)<.91&&abs(bed.z)<1.066&&bed.x>-.34&&bed.x<.38){
          vec2 face=vec2(bed.z+.566*bed.x,bed.y);
          vec4 pore=texture2D(uGrain,face*vec2(1.812,1.278));
          vec4 tar=texture2D(uGrain,face*vec2(.47,.238)+.237);
          float throat=exp(-1.94*bed.z*bed.z);
          float deposit=smoothstep(-.369,.538,bed.y-.134+.241*throat+.41*(tar.g-.5)+.17*(pore.r-.5));
          float coat=(layer==3.?.407:1.)*(.741-.549*deposit)*(.813+.284*pore.g);
          float flicker=.85+.087*sin(uTime*5.21+4.33*bed.z)+.106*sin(uTime*7.161-3.53*bed.z);
          totalEmissiveRadiance+=vec3(.064,.016,.002)*throat*(1.-deposit)*flicker*uDraft;
          coat*=.553+.477*flicker;
          reflectedLight.directDiffuse*=coat;
          reflectedLight.indirectDiffuse*=coat;
          reflectedLight.directSpecular*=.332;
          reflectedLight.indirectSpecular*=.217;
        }
        if(all(lessThan(abs(bed-vec3(-.04,-.444,0.)),vec3(.39,.268,1.027)))){
          bool bark=layer==40.;
          bool seam=layer==4.&&vSheen.z>1.;
          bool coal=layer==3.&&bed.y<-.571;
          if(bark||seam||coal){
            vec3 burn=carbonAt(bed,seam?1.:coal?.421:.0,uDraft);
            float albedo=burn.r*(seam?.037:1.);
            reflectedLight.directDiffuse*=albedo;
            reflectedLight.indirectDiffuse*=albedo;
            reflectedLight.directSpecular*=.129;
            reflectedLight.indirectSpecular*=.126;
            totalEmissiveRadiance=embersAt(burn);
            if(bed.y<-.483){
              float bank=(1.-smoothstep(-.717,-.483,bed.y))*burn.b*burn.b;
              totalEmissiveRadiance+=vec3(.087,.005,.001)*bank*uDraft;
            }
          }
        }
`;

// Anisotropic checks form across and along the grain. All coordinates
// are in world metres, independent of a billet's tessellation or UV cuts.
export const carbonGrain=`
vec3 carbonAt(vec3 p,float split,float draught){
   vec2 plane=vec2(p.z-.22*p.x,p.y+.824*p.x);
   vec4 grain=texture2D(uGrain,plane*vec2(1.864,3.937));
   vec4 flake=texture2D(uGrain,plane*vec2(.735,1.72)+.018*grain.ba);
   vec2 cells=plane*vec2(15.91,39.19)+.786*grain.rg+.487*flake.rg+.136*grain.ba;
   vec2 uv=fract(cells),tile=floor(cells);
   vec2 closest=vec2(8.);
   float tint=.5;
   for(int k=-1;k<=1;k++)for(int j=-1;j<=1;j++){
      vec2 cell=vec2(float(k),float(j));
      vec3 q=fract((tile+cell).xyx*vec3(.1031,.103,.0973));
      q+=dot(q,q.yzx+33.33);
      vec2 seed=fract((q.xx+q.yz)*q.zy);
      vec2 delta=cell-uv+.08+.84*seed;
      float r=dot(delta,delta);
      if(r<closest.x)tint=seed.x;
      closest=vec2(min(r,closest.x),min(closest.y,max(r,closest.x)));
   }
   float gap=closest.y-closest.x;
   // At walking distance each fissure can cover less than a pixel.
   // Keep its energy instead of letting hot points blink in and out.
   float width=min(.29,length(fwidth(cells))*.42);
   float line=1.-smoothstep(.012-width,.162+width,gap);
   float edge=1.-smoothstep(.053,.359,gap);
   float ash=smoothstep(.463,.804,.45*grain.g+.35*flake.g+.20*tint);
   float heat=smoothstep(.358,.769,.71*flake.r+.134*flake.g+.26*grain.r);
   float pulse=.787+.227*sin(uTime*2.48+10.16*flake.r+7.32*p.z)+.29*(draught-1.);
   float live=heat*pulse*(.144+.891*smoothstep(.329,.666,grain.g+.28*(tint-.5)));
   float seam=split*smoothstep(.463,.743,grain.g+.376*(flake.g-.5));
   float ember=live*(.024+.311*line+.064*edge+.103*seam+.027*grain.b);
   float albedo=(.389+.489*tint+ash*1.439+.32*edge)*(1.-.721*line);
   return vec3(albedo,ember,heat);
}
vec3 embersAt(vec3 burn){
   return burn.g*mix(vec3(.367,.011,.002),vec3(3.53,.683,.036),smoothstep(.068,.704,burn.g));
}
`;
// The old masonry, grate and billets are baked into the zone meshes.
// Share a single shader variant, with a profile for each actual surface.
const SPLIT=1,HALL_ASH=2,HALL_LOG=3,BARK=4,COTTAGE=5,FENDER=6,LINING=7,HALL_TILE=8;
export function cinder(name,zone){
   if(zone==='I12'){
      if(name==='Range • brass'||name==='Glen • iron'||name==='Folio • bronze')return FENDER;
      if(name==='Folio • cinder'||name==='Folio • coal'||name==='Folio • kiln')return LINING;
      if(name==='Glen • bark'||name==='Folio • soot')return BARK;
   }
   if(zone==='L13'&&name==='Glen • bark')return COTTAGE;
   if(name==='Folio • afterglow')return SPLIT;
   if(name==='H • Ember behind ash')return HALL_ASH;
   if(/^H • Grate \| (Alligator char|Baked end grain)$/.test(name))return HALL_LOG;
   if(/^H • Hearth \| (Smoke-blackened slate|Heat-darkened slate|Kiln-darkened stone|Reddened lining|Scorched lining|Spent ash)$/.test(name))return HALL_TILE;
   return 0;
}
export function scorch(s,kind){
   s.uniforms.uCinder={value:kind};
   s.fragmentShader='uniform sampler2D uGrain;uniform float uDraft;uniform int uCinder;\n'+
    s.fragmentShader.replace('#include <opaque_fragment>',`
        bool hall=uCinder==${HALL_ASH}||uCinder==${HALL_LOG}||uCinder==${HALL_TILE};
        bool cottage=uCinder==${COTTAGE};
        vec3 p=vCampus-vec3(-13.793,62.405,-40.5);
        if(hall)p=vCampus-(vCampus.x< -57.?vec3(-64.417,54.433,1.163):vec3(-49.583,54.452,-4.161));
        if(cottage)p=vCampus-vec3(-256.32,38.633,-113.093);
        bool local=cottage?all(lessThan(abs(p),vec3(.46,.181,.413))):
          all(lessThan(abs(p-vec3(.038,-.421,0.)),vec3(.394,.22,.925)));
        if(uCinder==${HALL_TILE}){
          vec2 uv=vec2(p.z+.45*p.x,p.y);
          vec4 dust=texture2D(uGrain,uv*vec2(.572,.337));
          vec4 crack=texture2D(uGrain,uv*vec2(1.378,1.926)+.147*dust.rg);
          float plume=exp(-.751*p.z*p.z);
          float soot=smoothstep(.084,1.539,p.y+.328*plume+.619*(dust.r-.5));
          float coat=mix(.796,.317,soot)*(.745+.289*crack.g+.156*dust.g);
          outgoingLight*=coat;
          outgoingLight+=vec3(.058,.011,.002)*plume*(1.-soot)*(.873+.127*sin(4.33*uTime+4.27*p.z));
        }else if(uCinder==${FENDER}){
          if(abs(p.z)<.949&&p.x<-.241&&p.x>-.464&&p.y<.069){
            vec2 uv=mat2(.864,.489,-.489,.864)*(p.zy+vec2(-.68,.786)*p.x);
            vec4 grain=texture2D(uGrain,uv*vec2(3.99,3.73));
            vec4 scab=texture2D(uGrain,uv*1.211+.174*grain.rg);
            float oxide=smoothstep(.196,.798,.492*grain.g+.508*scab.r);
            float wear=.316+.437*oxide+.19*grain.b;
            float hotSpot=pow(max(.0,dot(normal,normalize(vViewPosition))),6.);
            outgoingLight*=mix(vec3(.423,.39,.357),vec3(.891,.883,.841),oxide)*wear;
            outgoingLight+=vec3(.037,.011,.002)*hotSpot*scab.g*uDraft;
          }
        }else if(uCinder==${LINING}){
          if(abs(p.z)<1.092&&p.x>-.592&&p.y<.709){
            if(p.y<-.632){
              vec3 burn=carbonAt(p,.71,uDraft);
              float heat=smoothstep(-.519,-.106,p.x)*(1.-smoothstep(.456,1.019,abs(p.z)));
              outgoingLight=outgoingLight*(.16+.289*burn.r)+heat*(1.74*embersAt(burn)+
                vec3(.063,.005,.001)*burn.b*uDraft);
            }else{
              outgoingLight*=.27+.173*texture2D(uGrain,p.zy*.672).r;
            }
          }
        }else if(hall||local){
          bool split=uCinder==${SPLIT}||uCinder==${HALL_ASH};
          vec3 heat=carbonAt(p,split?.764:.041,hall||cottage?1.:uDraft);
          float light=min(.279,dot(outgoingLight,vec3(.322,.55,.128)));
          vec3 charred=vec3(.095,.044,.021)*light*heat.r;
          outgoingLight=charred+embersAt(heat);
        }
        #include <opaque_fragment>
    `);
   s.fragmentShader=s.fragmentShader.replace('uniform float uTime;', 'uniform float uTime;\n'+carbonGrain);
}
