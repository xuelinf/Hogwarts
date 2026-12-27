import * as T from 'three';
import {autumnSkin} from './Deciduous.js';
import {nursery} from './Nursery.js';
import {lendingWheel} from './Scriptorium.js';

// The same surveyed receiver list feeds hedera.py. Positions are world
// coordinates in metres. A post shares its shadow across adjacent arch meshes.
const ivyPiers=[
 ["South","x",42.140,[-59.531,-55.881,-52.232,-37.634,-19.387]],
 ["West","z",-68.110,[28.890,37.150]],
 ["Striking","x",-58.800,[-76.362,-66.914]],
 ["Chimes","x",-72.170,[-66.914,-76.362]],
 ["Stonecrop","z",108.305,[-0.275]],
 ["Avens","x",-9.731,[99.908]],
 ["Hellebore","z",81.463,[-8.636,-0.711]],
 ["Rowan","x",4.809,[94.202,103.441]],
 ["Manuscript","z",-11.143,[-54.694,-63.802]],
 ["Chapter","x",-70.031,[-21.703,-28.986]],
 ["threshold","x",25.631,[-60.996,-52.537]],
 ["keepnorth","z",41.623,[24.608,27.228]],
 ["keepsouth","z",41.623,[42.023,44.643]]
];
function receiverLookup(){
  let slot=0;
  return ivyPiers.map(([name,axis,depth,centres])=>{
    const plane=axis==='x'?'z':'x';
    const bounds=centres.map(x=>{
      const local='(vCampus.'+axis+'-('+x.toFixed(4)+'))';
      return 'if(abs('+local+')<1.54){ivyCell='+(slot++)+'.0;ivyU='+local+';}';
    });
    // Back walls are more than half a metre behind the leaf plane. They
    // cannot receive a crisp silhouette, nor can the reveals seen edge-on.
    const convex=name==='keepnorth'||name==='keepsouth';
    const sign=['West','Avens','Manuscript','Chapter','threshold'].includes(name)?1:-1;
    const vector='(vCampus.'+plane+'-('+depth.toFixed(4)+'))';
    const distance=convex?'abs('+vector+')':(sign<0?'-':'')+vector;
    const incidence=convex?'abs(ivyNormal.'+plane+')':(sign<0?'-':'')+'ivyNormal.'+plane;
    const fade=convex?'1.-smoothstep(.59,.84,ivyDepth)':'smoothstep(-.311,.007,ivyDepth)*(1.-smoothstep(.502,.72,ivyDepth))';
    return 'if(abs('+vector+')<.83){float ivyDepth='+distance+';float projection=('+fade+')*smoothstep(.04,.84,'+incidence+');if(projection>.006){'+bounds.map(s=>s.replace('ivyCell=', 'backing=projection;ivyCell=')).join('else ')+'}}';
  }).join('\n');
}

// UV.y is signed distance from the attached petiole. Only the wall creepers
// use tiles 3..6. No additional draw or sampler is needed for leaf cuticles,
// the branching vein tissue and the projected ambient shadows on stone.
export const ivyPigment=`
   float ivyContact=0.,ivySkin=0.;
   if(layer==35. && vWeave.x>10. && vWeave.x<14.){
      float cultivar=floor(vWeave.x)-10.;
      vec2 tip=vec2(fract(vWeave.x),vWeave.y);
      vec4 realLeaf=texture(uTracery,vec3(tip,46.));
      float fade=smoothstep(.025,.116,fwidth(tip.x)+fwidth(tip.y));
      if(realLeaf.a<mix(.408,.207,fade))discard;
      vec3 base=cultivar<1.?vec3(60.,82.,31.):cultivar<2.?vec3(85.,108.,38.):
                cultivar<3.?vec3(101.,110.,31.):vec3(77.,93.,49.);
      vec3 veins=(realLeaf.rgb*255.+vec3(9.,12.,37.))/(base+vec3(9.,12.,37.));
      float lift=clamp(dot(veins,vec3(.311,.615,.074)),.336,1.717);
      vec3 cuticle=mix(vec3(lift),clamp(veins,vec3(.526),vec3(1.831)),.714);
      dye=mix(vec3(.883,.926,.839)*cuticle,vec3(.832,.891,.778),.119+.72*fade);
      ivySkin=.947-.438*smoothstep(.9,1.51,lift);
      // A raised midrib interrupts the broad waxy highlight.
      pocket=1.-lift;
      tooling=.084*(1.-fade);
   } else if(layer==35. && vWeave.x>3. && vWeave.x<7. && abs(vWeave.y-.396)<.512){
      float form=floor(vWeave.x)-3.;
      vec2 panel=vec2(mod(form,2.),floor(.5*form));
      vec2 blade=vec2(fract(vWeave.x),vWeave.y+.106);
      vec2 skin=texture(uTracery,vec3((panel+blade)*.5,43.)).rg;
      float fade=smoothstep(.08,.46,fwidth(blade.y)+.63*fwidth(blade.x));
      if(skin.g<mix(.349,.084,fade))discard;
      float wear=1.-smoothstep(.493,.835,skin.g+.234*fade);
      float sap=smoothstep(.529,.919,skin.r);
      vec3 wax=vec3(.717,.797,.782)*(.674+.768*skin.r);
      wax+=vec3(.173,.114,.071)*sap;
      wax*=mix(vec3(1.),vec3(1.196,.939,.815),wear);
      dye=mix(wax,dye,.064+.223*fade);
      ivySkin=1.-.36*sap;
   }
   if(layer==4. && abs(vCampus.y-57.102)<3.14 && dot(vViewPosition,vViewPosition)<676.){
      float ivyCell=-1.,ivyU=0.,backing=0.;
      vec3 ivyNormal=normalize(vNormal*mat3(viewMatrix));
      ${receiverLookup()}
      if(ivyCell>=0.){
          vec2 cell=vec2(mod(ivyCell,8.),floor(ivyCell*.125));
          vec2 st=vec2(.5+ivyU/3.25,(vCampus.y-53.855)/6.5);
          vec2 atlas=(cell+st)*vec2(.125,.25);
          float ambient=texture(uTracery,vec3(atlas,43.)).b;
          float sky=texture(uTracery,vec3(atlas+vec2(-.0016,.0024),43.),.53).b;
          float nearWall=1.-smoothstep(12.,25.9,length(vViewPosition));
          ivyContact=min(1.,ambient*.834+sky*.67)*nearWall*backing;
      }
   }
`;

// Keep each blade on its surveyed root axis and original moving tip.
// Each clump in the source uses three material slots. The lower quadrilateral
// and the terminal triangle often live in different slots, so pair the two
// across their common fold before fitting the curved centre line.
const vec=(a,i)=>new T.Vector3().fromBufferAttribute(a,i);
const metre=(a,i,j)=>vec(a,i).add(vec(a,j)).multiplyScalar(.5);
const edgeKey=(a,i,j)=>[a.getX(i),a.getY(i),a.getZ(i),a.getX(j),a.getY(j),a.getZ(j)].join(',');
const fract=x=>x-Math.floor(x);
// The woodland path birch and the younger coppice tree use consecutive
// rings in two materials. Keep their attachment points and reconnect
// each leaf to its own twig before the instances are batched.
function branchSurface({g,key},reserve,deck){
  const source=g.attributes,attrs={},index=g.index.array,tri=[];
  let count=source.position.count;
  const pairs=Object.entries(source);
  for(const [name,a] of pairs){
    const dest=new T.BufferAttribute(new a.array.constructor((count+reserve)*a.itemSize),a.itemSize,a.normalized);
    dest.array.set(a.array);
    attrs[name]=dest;
  }
  function extra(i,j,t){
    const k=count++;
    for(const [name,a] of pairs){
      // The three attributes below are set from the new curve.
      if(name==='position'||name==='aShoot')continue;
      const size=a.itemSize,out=attrs[name].array,src=a.array;
      for(let c=0;c<size;c++)out[k*size+c]=(1.-t)*src[i*size+c]+t*src[j*size+c];
    }
    return k;
  }
  function finish(end){
    for(let k=end;k<index.length;k++)tri.push(index[k]);
    const links=deck.all.get(key)??{kind:'canopy',len:index.length/3,change:{}};
    if(!(1 in links.change))links.change[1]=g.index;
    links.change[0]=new T.Uint32BufferAttribute(tri,1);
    deck.all.set(key,links);
    for(const [k,a] of Object.entries(attrs)){
      const out=new T.BufferAttribute(a.array.subarray(0,count*a.itemSize),a.itemSize,a.normalized);
      g.setAttribute(k,out);
    }
    g.morphAttributes.position=[g.attributes._flex,g.attributes._lag];
    g.computeBoundingBox();g.computeBoundingSphere();
  }
  return {source,attrs,index,tri,extra,finish};
}

function birchRind(m){
  const prepare=m.onBeforeCompile,prior=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>prior+'.birch.branch';
  m.onBeforeCompile=(shader,renderer)=>{
    prepare.call(m,shader,renderer);
    shader.vertexShader='centroid varying vec2 vRind;\n'+shader.vertexShader
      .replace('#include <project_vertex>','vRind=uv;\n#include <project_vertex>');
    shader.fragmentShader='centroid varying vec2 vRind;uniform highp sampler2DArray uTracery;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        if(vTrait.b>.006){
          float age=clamp((vTrait.b-.012)*7.04,0.,1.);
          vec3 paper=texture(uTracery,vec3(vRind,51.)).rgb;
          float peel=dot(paper,vec3(.264,.669,.067));
          float scale=clamp(peel*1.973,.236,1.487);
          diffuseColor.rgb*=mix(vec3(.63+.32*scale),.5*paper+.692*scale,age);
          diffuseColor.rgb*=exp2(-4.*vTrait.b);
        }
      `);
  };
  m.needsUpdate=true;
}
function woodlandBoughs(parts,deck,uid){
  const oak=uid==='P159',coppice=oak||uid==='P164';
  if(parts.length!==5)return;
  const [bole,wood,...leaves]=parts;
  const white=uid==='P152';
  // The lightweight stream packs a three-byte signed normal into a
  // four-byte stride. Unpack only the edited specimens before
  // interpolating new attributes, keeping the integer representation.
  for(const {g}of parts){
    for(const [key,a]of Object.entries(g.attributes)){
      if(!a.isInterleavedBufferAttribute)continue;
      const size=a.itemSize,src=a.data.array,dst=new src.constructor(size*a.count);
      for(let i=0,j=a.offset;i<a.count;i++,j+=a.data.stride){
        for(let k=0;k<size;k++)dst[i*size+k]=src[j+k];
      }
      g.setAttribute(key,new T.BufferAttribute(dst,size,a.normalized));
    }
  }
  const boleCount=oak?765:coppice?764:1030;
  if(bole.g.attributes.position.count!==boleCount||wood.g.attributes.position.count!==(coppice?3280:13696)||
     parts.some(({g})=>!g.attributes._lag||!g.attributes._flex||
       Object.values(g.attributes).some(a=>a.isInterleavedBufferAttribute)))return;
  const trunk=branchSurface(bole,coppice?622:550,deck),twigs=branchSurface(wood,4800,deck),ends=[];
  if(white){
    twigs.attrs.uv=new T.BufferAttribute(new Float32Array(twigs.attrs.position.count*2),2);
  }
  const origin=new T.Vector3();
  const ring=(surface,first,sides,segments)=>{
    const p=surface.source.position;
    const centre=shift=>{
      const v=new T.Vector3();
      for(let s=0;s<sides;s++)v.add(vec(p,first+4*s+shift));
      return v.multiplyScalar(1/sides);
    };
    const a=centre(0),b=centre(3);
    const d=b.clone().sub(a),inv=1./Math.max(1.e-6,d.lengthSq());
    return {surface,first,sides,segments,a,b,d,inv,curve:[]};
  };
  function axis(leg,x){
    const h=Math.max(0.,Math.min(1.,leg.d.dot(x.clone().sub(leg.a))*leg.inv))*leg.segments;
    const i=Math.min(leg.segments-1,Math.floor(h));
    return leg.curve[i].clone().lerp(leg.curve[i+1],h-i);
  }
  function grow(leg,root,bow,thin){
    const {surface,first,sides,segments,a,d,curve}=leg;
    const {source,attrs,tri,extra}=surface;
    const p=attrs.position,n=attrs.normal;
    const lift=root.clone().sub(a);
    const axisLength=d.length(),phase=first*.3177;
    const lateral=new T.Vector3(-d.z,0.,d.x);
    const outside=surface===twigs,leader=sides===5;
    const hanging=outside&&!leader&&sides===3;
    for(let s=0;s<=segments;s++){
      const t=s/segments;
      curve.push(root.clone().addScaledVector(d,t).addScaledVector(lift,-.48*t)
                 .addScaledVector(bow,4*t*(1.-t)));
      if(white){
        const joint=curve[s];
        const wave=4.*t*(1.-t);
        joint.addScaledVector(lateral,wave*(.042*Math.cos(phase+3.44*t)+.023*Math.sin(phase)));
        const bowing=leader?.036:outside?.081:.019;
        joint.y+=wave*axisLength*bowing;
        if(hanging)joint.y-=t*t*axisLength*(.107+.214*(.5+.5*Math.sin(phase)));
      }
    }
    for(let j=0;j<sides;j++){
      const i=first+4*j;
      let prior;
      for(let s=0;s<=segments;s++){
        const t=s/segments;
        const row=!s?[i,i+1]:s===segments?[i+3,i+2]:[extra(i,i+3,t),extra(i+1,i+2,t)];
        for(let side=0;side<2;side++){
          const k=row[side];
          const spoke=vec(source.position,i+side).lerp(vec(source.position,i+3-side),t)
                    .sub(a).addScaledVector(d,-t);
          let width=thin*(1.-.086*Math.sin(t*3.14));
          if(white){
            // The pale heartwood passes through a narrow wrist into the
            // copper bark. Ring widths match where the two surfaces meet.
            const wrist=.697+.052*Math.sin(1.783*first);
            width*=leader?(outside?.739+.113*t:1.-(1.-wrist)*t):
                     .695+.191*t+.053*Math.sin(phase+.71*t);
          }
          const v=curve[s].clone().addScaledVector(spoke,width);
          p.setXYZ(k,v.x,v.y,v.z);
          const normal=spoke.normalize().lerp(vec(n,k),.181).normalize();
          n.setXYZ(k,normal.x,normal.y,normal.z);
          if(surface===twigs){
            if(white){
              // A band of pale silver bark dries to ochre and brown on
              // younger growth. Vary the age around, and along, the limb.
              const band=leader?.075*Math.exp(-t*4.7):0.;
              const maturity=leader?Math.pow(1.-t,1.7):.012;
              attrs._surface?.setZ(k,.012+.142*maturity);
              attrs.uv.setXY(k,first*.0365+t*axisLength*.72,(j+side)/sides*(leader?.227:.067)+first*.0541);
              const ridge=.857+.177*Math.max(-.6,normal.y)+.116*Math.sin(first*1.12+s*1.37);
              const age=.856+.29*t+.133*Math.sin(first*.974);
              const shade=ridge*age*(1.-.371*maturity);
              attrs.color.setXYZ(k,.181*shade+band,.128*shade+.922*band,.073*shade+.846*band);
            }else{
              const tint=1.19+.204*thin+.115*t;
              attrs.color.setXYZ(k,attrs.color.getX(k)*tint,attrs.color.getY(k)*tint,attrs.color.getZ(k)*tint);
            }
          }
        }
        if(s)tri.push(prior[0],prior[1],row[1],prior[0],row[1],row[0]);
        prior=row;
      }
    }
  }
  // The two halves of each main bough use the same derivative at the
  // elbow. Side branches grow from the new surface including at the fork.
  const limbs=coppice?15:8,stems=coppice?15:24;
  const first=boleCount-stems*5*4,body=trunk.index.length-stems*5*6;
  for(let j=0;j<body;j++)trunk.tri.push(trunk.index[j]);
  let offset=0;
  function branch(sides,segments){
    const r=ring(twigs,offset,sides,segments);
    offset+=sides*4;
    return r;
  }
  function offshoot(parent,sides,segments,k,thin){
    const r=branch(sides,segments);
    const bow=new T.Vector3(-r.d.z,.41*r.d.y,r.d.x);
    bow.multiplyScalar(.117*Math.sin(k*4.179));
    bow.y-=Math.min(.131,r.d.length()*(.049+.043*Math.cos(k*2.773)));
    grow(r,axis(parent,r.a),bow,thin);
    return r;
  }
  for(let j=0;j<limbs;j++){
    const a=ring(trunk,first+20*j,5,5),b=branch(5,5);
    const arc=a.d.clone().sub(b.d).multiplyScalar(.141);
    grow(a,a.a,arc,1.);
    grow(b,a.b,arc,.969);
    if(j%3){
      const bud=offshoot(a,4,3,j,.734);
      offshoot(bud,3,2,j+4,.859);
    }
    const fans=coppice?5:7,rays=coppice?2:5;
    for(let k=0;k<fans;k++){
      const q=offshoot(k?b:a,coppice?3:4,4,j*fans+k,.768);
      for(let l=0;l<rays;l++)ends.push(offshoot(q,3,2,(j*fans+k)*rays+l,.73));
    }
  }
  trunk.finish(body+limbs*5*6);
  twigs.finish(offset*1.5);
  for(const part of leaves){
    const p=part.g.attributes.position;
    let cursor=0;
    const matches=[];
    for(let i=0;i<p.count;i+=4){
      const root=vec(p,i);
      let hit=cursor,dist=.00022;
      for(let k=Math.max(0,cursor-1);k<Math.min(cursor+25,ends.length);k++){
        const {a,d,inv}=ends[k];
        origin.copy(root).sub(a);
        const t=origin.dot(d)*inv;
        if(t<.235||t>1.02)continue;
        const dd=origin.addScaledVector(d,-t).lengthSq();
        if(dd<dist){hit=k;dist=dd;}
      }
      if(dist===.00022)break;
      cursor=hit;
      const leg=ends[hit];
      const t=Math.max(0.,Math.min(1.,leg.d.dot(root.clone().sub(leg.a))*leg.inv));
      matches.push({base:axis(leg,root),leg,t});
    }
    if(!matches.length)continue;
    const s=branchSurface(part,matches.length*(coppice?7:5),deck);
    const {attrs,extra,tri}=s,shoulders=[];
    for(let j=0;j<matches.length;j++){
      const i=4*j,{base,leg,t}=matches[j],tip=vec(p,i+2).sub(vec(p,i));
      const side=vec(p,i+1).sub(vec(p,i+3)).multiplyScalar(.5);
      const normal=vec(s.source.normal,i),size=side.length();
      const seed=s.source.aShoot.getZ(i);
      const lower=.147+.041*seed,upper=(oak?.733:.681)+.082*seed;
      const mature=fract(seed*24.261+j*.177);
      const pale=fract(seed*4.137+.271*j);
      if(coppice||white){
        // Wind turns the petiole on the slender terminal branch. The
        // two leaf margins then fold around a curved central ridge.
        const axis=tip.clone().normalize();
        side.addScaledVector(axis,-side.dot(axis)*.739)
          .applyAxisAngle(axis,.852*(mature-.51));
        if(oak)side.multiplyScalar(.897+.135*seed);
        if(white){
          side.multiplyScalar(.731+.213*seed);
          tip.multiplyScalar(.809+.176*pale);
          side.applyAxisAngle(axis,.94*(pale-.5));
        }
        normal.crossVectors(side,tip).normalize();
      }
      const ia=extra(i,i+1,lower/.43),ib=extra(i,i+3,lower/.43);
      const ic=extra(i+1,i+2,(upper-.43)/.57),id=extra(i+3,i+2,(upper-.43)/.57);
      function put(k,t,f){
        const v=base.clone().addScaledVector(tip,t).addScaledVector(side,f);
        const ridge=white?.338+.194*pale:.246;
        const lift=white?(.214*Math.sin(3.11*t+5.73*seed)*f+.146*Math.sin(t*3.14)):.0;
        v.addScaledVector(normal,size*(ridge*Math.abs(f)-t*t*(.143+.401*seed)+lift));
        attrs.position.setXYZ(k,v.x,v.y,v.z);
        const n=normal.clone().addScaledVector(side,-f*(white?.628:.364)/Math.max(.001,size));
        if(white)n.addScaledVector(tip,(t-.26)*(.059+.36*pale)/tip.length());
        n.normalize();
        attrs.normal.setXYZ(k,n.x,n.y,n.z);
        attrs.aShoot.setXYZW(k,.5+(coppice||white?.463:.383)*f,t,seed,oak?.941:coppice?.882:.835);
        if(coppice||white){
          const dye=attrs.color;
          const tone=(.833+.367*pale)*(1.-.146*Math.abs(f)+.076*t);
          dye.setXYZ(k,Math.min(1.,dye.getX(k)*tone*(.897+.233*mature)),
                       Math.min(1.,dye.getY(k)*tone*(1.17-.232*mature)),
                       Math.min(1.,dye.getZ(k)*tone*.92));
        }
      }
      put(i,0.,0.);put(ia,lower,.619);put(ib,lower,-.631);
      put(i+1,.419,.973);put(i+3,.449,-.939);
      put(ic,upper,oak?.829:.616);put(id,upper,oak?-.813:-.592);put(i+2,1.,0.);
      if(coppice){
        const e=extra(i,i+2,lower),f=extra(i,i+2,.434),h=extra(i,i+2,upper);
        put(e,lower,0.);put(f,.434,0.);put(h,upper,0.);
        tri.push(i,ia,e, i,e,ib, ia,i+1,f, ia,f,e, e,f,i+3, e,i+3,ib,
                 i+1,ic,h, i+1,h,f, f,h,id, f,id,i+3, ic,i+2,h, h,i+2,id);
      }
      if(white){
        const e=extra(i,i+2,.437);
        put(e,.437,0.);
        tri.push(i,ia,ib, ia,i+1,e, ia,e,ib, e,i+3,ib, i+1,ic,e, e,id,i+3, ic,id,e, ic,i+2,id);
      }
      // Interpolate both wind displacements from the three bark corners
      // around the branch axis. Keep the leaf base attached at full sway.
      for(const name of ['_flex','_lag']){
        const f=twigs.source[name].array;
        for(let c=0;c<3;c++){
          const x=leg.first*3+c;
          const a=f[x]+f[x+12]+f[x+24],b=f[x+9]+f[x+21]+f[x+33];
          attrs[name].array[3*i+c]=(a*(1.-t)+b*t)/3.;
        }
      }
      if(coppice)shoulders.push(i,ia,ib,ia,i+1,i+3,ia,i+3,ib,i+1,ic,id,i+1,id,i+3,ic,i+2,id);
    }
    s.finish(matches.length*6);
    if(coppice&&matches.length*4===p.count){
      const levels=deck.all.get(part.key).change;
      if(!(3 in levels))levels[3]=levels[2]??levels[1];
      levels[2]=new T.Uint32BufferAttribute(shoulders,1);
    }
  }
}

function grass(parts,deck){
  if(parts.every(p=>p.g.hasAttribute('aShoot')))return;
  const stalks=new Map(),tips=[];
  for(const part of parts){
    const {g}=part,ix=g.index.array,p=g.attributes.position;
    part.extra=0;part.cursor=p.count;part.tris=[];part.medium=[];
    for(let j=0;j<ix.length;){
      const a=ix[j],b=ix[j+1],c=ix[j+2];
      if(ix[j+3]===a&&ix[j+4]===c){
         const d=ix[j+5];
         stalks.set(edgeKey(p,d,c),{part,a,b,c,d});
         part.extra+=4;j+=6;
      }else{
         tips.push({part,a,b,c,key:edgeKey(p,a,b)});
         part.extra+=4;j+=3;
      }
    }
  }
  if(tips.length!==stalks.size||tips.some(t=>!stalks.has(t.key)))return;
  // Only a few hundred new vertices across all prototypes. Instance
  // transforms, wind amplitudes and material batches remain shared.
  for(const part of parts){
    const old=part.g.attributes,next=part.next={};
    const n=part.cursor+part.extra;
    for(const [key,a] of Object.entries(old)){
      const dest=new T.BufferAttribute(new a.array.constructor(n*a.itemSize),a.itemSize,a.normalized);
      next[key]=dest;
    }
    next.aShoot=new T.Uint8BufferAttribute(new Uint8Array(4*n),4,true);
  }
  for(const tip of tips){
    const foot=stalks.get(tip.key),lower=foot.part,upper=tip.part;
    const lo=lower.g.attributes,hi=upper.g.attributes;
    const p=lo.position,b=metre(p,foot.a,foot.b),m=metre(p,foot.d,foot.c),e=vec(hi.position,tip.c);
    const seed=fract(67.11*b.x+89.57*b.z+11.71*m.x-13.17*m.z);
    const shoulder=m.clone().multiplyScalar(1.57).addScaledVector(b,-.285).addScaledVector(e,-.285);
    const w0=vec(p,foot.b).sub(b),w1=vec(p,foot.c).sub(m);
    const delta=shoulder.clone().sub(b),reach=e.clone().sub(shoulder);
    function put(part,i,t,side){
      const a=part.next,u=1.-t;
      const centre=b.clone().multiplyScalar(u*u).addScaledVector(shoulder,2.*t*u).addScaledVector(e,t*t);
      const tangent=delta.clone().lerp(reach,t).normalize();
      const wing=w0.clone().lerp(w1,Math.min(1.,2.*t));
      const twist=(seed-.5)*1.23*t*t;
      wing.applyAxisAngle(tangent,twist);
      const normal=wing.clone().cross(tangent).normalize();
      // Each plant has a surveyed centre, though individual feet on its
      // downhill rim can clear the soil. Root them below the true splay,
      // and let the crease narrow into the sheath as it enters the ground.
      const sheath=1.-T.MathUtils.smoothstep(t,0.,.38);
      const taper=(.85+.15*seed)*(1.-.34*t-.64*t*t*t)*(1.-.733*sheath);
      const rim=Math.min(.183,Math.hypot(b.x,b.z));
      const root=.565*Math.max(0.,1.-t/.694)**2;
      centre.x-=b.x*root;centre.z-=b.z*root;
      centre.y-=(.012+.33*rim+.016*seed)*sheath;
      centre.addScaledVector(wing,side*taper);
      normal.addScaledVector(wing,.157*side/Math.max(1.e-6,wing.length())).normalize();
      a.position.setXYZ(i,centre.x,centre.y,centre.z);
      a.normal.setXYZ(i,normal.x,normal.y,normal.z);
      a.aShoot.setXYZW(i,.5+.5*side,t,seed,0.);
      for(const name of Object.keys(lo)){
        if(name==='position'||name==='normal')continue;
        const start=lo[name],end=hi[name];
        for(let j=0;j<start.itemSize;j++){
          const x=start.getComponent(side<0?foot.a:foot.b,j);
          const y=start.getComponent(side<0?foot.d:foot.c,j);
          const z=end.getComponent(tip.c,j);
          const value=name==='color'?x*(1.-t)+z*t:x*u*u+2.*y*t*u+z*t*t;
          a[name].setComponent(i,j,value);
        }
      }
    }
    function strip(part,start,end,levels,middle){
      let previous=start,coarse=start;
      put(part,start[0],levels[0],-1);put(part,start[1],levels[0],1);
      for(let j=1;j<levels.length;j++){
        const row=j===levels.length-1?end:[part.cursor++,part.cursor++];
        const [l,r]=previous,t=levels[j];
        if(row.length===1){
          put(part,row[0],t,0);part.tris.push(l,r,row[0]);
        }else{
          put(part,row[0],t,-1);put(part,row[1],t,1);
          part.tris.push(l,r,row[1],l,row[1],row[0]);
        }
        // Retain the two inner bends until the 13 m changeover.
        if(j===levels.length-1||j===middle){
          const [a,b]=coarse;
          part.medium.push(a,b,row.at(-1));
          if(row.length===2)part.medium.push(a,row[1],row[0]);
          coarse=row;
        }
        previous=row;
      }
    }
    strip(lower,[foot.a,foot.b],[foot.d,foot.c],[0.,.159,.311,.523],2);
    strip(upper,[tip.a,tip.b],[tip.c],[.523,.721,.866,1.],1);
  }
  for(const {g,key,next,tris,medium} of parts){
    const links=deck.all.get(key)??{kind:'plants',len:g.index.count/3,change:{}};
    // Keep the base index identical for the loader's length check.
    // Restore its original coarse levels once the blade is subpixel.
    if(!(3 in links.change))links.change[3]=links.change[2]??links.change[1]??g.index;
    links.change[0]=new T.Uint32BufferAttribute(tris,1);
    links.change[2]=new T.Uint32BufferAttribute(medium,1);
    deck.all.set(key,links);
    for(const [k,a] of Object.entries(next))g.setAttribute(k,a);
    if(next._flex&&next._lag)g.morphAttributes.position=[next._flex,next._lag];
    g.computeBoundingBox();g.computeBoundingSphere();
  }
}

// Preserve the silhouette as the tree moves through the forest distance
// bands. Thin complete shoots in order of length instead of dropping random
// triangles. Never discard the leader or the bark beneath its long arms.
function larchTiers(bark,links,twigs,arms,forks,flushes,start,lower,spurs,firstSpray){
  if(!twigs||!links)return;
  const original=bark.index.array;
  const top=original.length-(bark.attributes.position.count-start-9*spurs.length)*1.5;
  const foot=top-(start-lower)*1.5;
  const pair=(out,a,b,c,d)=>out.push(a,b,d,a,d,c);
  const all=twigs.change[0].array;
  // Forest uses bands 0, 2, 3, 4, 5 and 6. Keep 1 available for preview.
  for(let level=2;level<=6;level++){
    const crown=[],support=[];
    const close=level===2,medium=level===3;
    const gate=[1.,1.,1.,.762,.562,.401,.213][level];
    for(let k=0;k<firstSpray;k+=8){
      const seed=fract(.171199*k+.281);
      if(seed>gate)continue;
      const offset=seed<.492?3:5;
      pair(crown,k,k+1,k+offset,k+offset-1);
      pair(crown,k+offset,k+offset-1,k+7,k+6);
    }
    const last=bark.attributes.position.count-9*spurs.length;
    const originalEnd=firstSpray*6/8*3;
    for(let i=0;i<flushes.length;i++){
      const f=flushes[i];
      if(!f.mid&&(!close||f.ray.lengthSq()<.135))continue;
      if(level>3&&!f.leader&&f.ray.lengthSq()<.111+.117*(level-4)&&f.age<.81)continue;
      const k=originalEnd+12*i;
      for(let j=0;j<12;j++)crown.push(all[k+j]);
    }
    // Both arcs of the main boughs and the full trunk are retained.
    for(let k=0;k<(level<6?top:foot);k++)support.push(original[k]);
    for(const [base,n]of arms){
      for(let i=0;i<n;i+=level<4?1:2){
        const k=base+4*i;
        pair(support,k,k+1,k+3,k+2);
      }
    }
    if(level<4)for(const [spray,base]of forks){
      if(medium&&fract(.171199*spray+.281)>gate)continue;
      for(let j=base;j<base+(close?12:8);j+=4)pair(support,j,j+1,j+3,j+2);
    }
    if(level<5)for(let i=0;i<spurs.length;i++){
      if(!spurs[i].mid&&!close)continue;
      const a=last+i*9;
      for(let k=0;k<(close?3:2);k++){
        const b=a+k,c=a+(k+1)%3;
        if(level<4){
          pair(support,b,c,b+3,c+3);
          pair(support,b+3,c+3,b+6,c+6);
        }else pair(support,b,c,b+6,c+6);
      }
    }
    links.change[level]=new T.Uint32BufferAttribute(support,1);
    twigs.change[level]=new T.Uint32BufferAttribute(crown,1);
  }
  links.change[1]=links.change[0];
  twigs.change[1]=twigs.change[0];
}

// A larch breaks out of the narrow cone of its neighbours. The surveyed
// root and the first two metres stay fixed. Each branch receives the same
// displacement as the parent bole, including both wind poses. All trees
// use their original world transforms and the cover is independent of view.
function larchLeader(wood,live,dry,height){
  const bend=(h,dx)=>{
    const t=T.MathUtils.clamp((h/height-.137)/.863,0.,1.);
    return dx?t*t*(.721*Math.sin(6.231*t-1.362)-.373)+.192*t*Math.sin(10.11*t)
       +.478*Math.sin(t*3.86)*Math.sin(t*3.14)-.167*t*t:
       t*(.352*Math.sin(5.835*t+.217)-.314*t+.114*Math.sin(9.472*t));
  };
  for(const g of [wood,live,dry]){
    if(!g)continue;
    const {position:p,normal:n,tangent:u,_flex,_lag}=g.attributes;
    for(let k=0;k<p.count;k++){
      const h=p.getY(k);
      if(h<.134*height)continue;
      const dx=bend(h,true),dz=bend(h,false);
      p.setX(k,p.getX(k)+dx);p.setZ(k,p.getZ(k)+dz);
      for(const w of [_flex,_lag]){
        if(!w)continue;
        w.setX(k,w.getX(k)+bend(h+w.getY(k),true)-dx);
        w.setZ(k,w.getZ(k)+bend(h+w.getY(k),false)-dz);
      }
      if(!n||g===live)continue;
      const a=(bend(h+.1,true)-bend(h-.1,true))*5.;
      const b=(bend(h+.1,false)-bend(h-.1,false))*5.;
      const norm=vec(n,k);
      norm.y-=norm.x*a+norm.z*b;
      norm.normalize();n.setXYZ(k,norm.x,norm.y,norm.z);
      if(u){
        const at=vec(u,k);at.x+=a*at.y;at.z+=b*at.y;
        at.normalize();u.setXYZ(k,at.x,at.y,at.z);
      }
    }
    for(const a of [p,n,u,_flex,_lag])if(a)a.needsUpdate=true;
  }
}

// Pendant spurs bear very short lateral shoots. Insert each curved twig
// into the same bark buffer as its parent, with the same motion at the
// socket. In the middle tier retain the supports of all surviving shoots.
function larchSpurs(bark,links,spurs,motions){
  if(!links||!spurs.length)return;
  const src=bark.attributes,start=src.position.count,count=start+9*spurs.length;
  const attrs={},near=[];
  for(const [key,a]of Object.entries(src)){
    const size=a.itemSize,out=new T.BufferAttribute(new a.array.constructor(count*size),size,a.normalized);
    if(a.isInterleavedBufferAttribute){
      for(let i=0,k=a.offset;i<a.count;i++,k+=a.data.stride)
        for(let j=0;j<size;j++)out.array[i*size+j]=a.array[k+j];
    }else out.array.set(a.array);
    attrs[key]=out;
  }
  const up=new T.Vector3(0,1,0),east=new T.Vector3(1,0,0);
  const values=Object.values(attrs);
  let first=start;
  for(const {curve,source,radius,wind} of spurs){
    const ray=curve[2].clone().sub(curve[0]).normalize();
    const side=ray.clone().cross(Math.abs(ray.y)>.94?east:up).normalize();
    for(let j=0;j<3;j++){
      const axis=curve[Math.min(2,j+1)].clone().sub(curve[Math.max(0,j-1)]).normalize();
      const north=axis.clone().cross(side).normalize();
      const across=north.clone().cross(axis);
      const thick=radius*[1.,.673,.194][j];
      for(let k=0;k<3;k++){
        const i=first+3*j+k,angle=2.0943951*k;
        const n=across.clone().multiplyScalar(Math.cos(angle)).addScaledVector(north,Math.sin(angle));
        const x=curve[j].clone().addScaledVector(n,thick);
        const sample=source+4*k+(j?3:0);
        for(const a of values){
          const sz=a.itemSize;
          for(let c=0;c<sz;c++)a.array[i*sz+c]=a.array[sample*sz+c];
        }
        attrs.position.setXYZ(i,x.x,x.y,x.z);
        attrs.normal.setXYZ(i,n.x,n.y,n.z);
        attrs.tangent?.setXYZ(i,axis.x,axis.y,axis.z);
        attrs.uv?.setXY(i,.215+j*.147,.17+k*.006);
        for(let l=0;l<motions.length;l++){
          const v=wind[j][l];attrs[motions[l]].setXYZ(i,v.x,v.y,v.z);
        }
        if(j===2)continue;
        const a=first+j*3+k,b=first+j*3+(k+1)%3;
        near.push(a,b,b+3,a,b+3,a+3);

      }
    }
    first+=9;
  }
  for(const [k,a]of Object.entries(attrs))bark.setAttribute(k,a);
  if(attrs._flex&&attrs._lag)bark.morphAttributes.position=[attrs._flex,attrs._lag];
  const joined=new Uint32Array(bark.index.count+near.length);
  joined.set(bark.index.array);joined.set(near,bark.index.count);
  links.change[0]=new T.BufferAttribute(joined,1);
  bark.computeBoundingBox();bark.computeBoundingSphere();
}

// Add small, out-of-plane flushes to the existing needle mesh. Each
// attachment follows a real growth point and has its own twist, camber,
// lighting and two wind displacements. The distant index lists stay intact.
function newFlushes(foliage,twigs,flushes,motions){
  if(!twigs||!flushes.length)return;
  const src=foliage.attributes,start=src.position.count,attrs={};
  const count=start+6*flushes.length,near=[],middle=[];
  for(const [k,a]of Object.entries(src)){
    const copy=new T.BufferAttribute(new a.array.constructor(count*a.itemSize),a.itemSize,a.normalized);
    if(a.isInterleavedBufferAttribute){
      const src=a.array,dst=copy.array,sz=a.itemSize;
      for(let j=0,j0=a.offset;j<a.count;j++,j0+=a.data.stride){
        for(let k=0;k<sz;k++)dst[sz*j+k]=src[j0+k];
      }
    }else copy.array.set(a.array);
    attrs[k]=copy;
  }
  const upright=new T.Vector3(0,1,0),row=[0,5,7],w=[.019,.312,.179],v=[0.,.615,1.];
  for(let j=0;j<flushes.length;j++){
    const {base,ray,wind,source,seed,age,mid}=flushes[j];
    const length=ray.length(),d=ray.clone().normalize();
    const axis=Math.abs(d.y)>.942?new T.Vector3(1,0,0):upright;
    const across=d.clone().cross(axis).normalize().applyAxisAngle(d,(seed-.5)*2.782);
    const bend=across.clone().cross(d).multiplyScalar((seed-.391)*.246*length);
    bend.y+=length*(.025+.081*Math.sin(seed*27.65));
    const twist=.718*Math.sin(seed*13.721),width=length*(.978+.374*fract(34.323*seed));
    const first=start+j*6;
    for(let h=0;h<3;h++){
      const t=v[h],at=base.clone().addScaledVector(ray,t).addScaledVector(bend,4*t*(1.-t));
      const tangent=across.clone().applyAxisAngle(d,twist*t);
      const normal=tangent.clone().cross(ray.clone().addScaledVector(bend,4.-8.*t)).normalize();
      for(let k=0;k<2;k++){
        const i=first+2*h+k,sample=source+row[h]+(h?-k:k);
        const pt=at.clone().addScaledVector(tangent,(2*k-1)*w[h]*width);
        attrs.position.setXYZ(i,pt.x,pt.y,pt.z);
        attrs.normal.setXYZ(i,normal.x,normal.y,normal.z);
        attrs.tangent?.setXYZW(i,tangent.x,tangent.y,tangent.z,src.tangent.getW(sample));
        attrs.uv.setXY(i,src.uv.getX(sample),.443359375-t*.40625);
        for(const name of ['color','_light','_surface']){
          const old=src[name],a=attrs[name];if(!old)continue;
          const size=old.itemSize;
          for(let c=0;c<size;c++)a.array[i*size+c]=old.array[sample*size+c];
        }
        for(let l=0;l<motions.length;l++){
          const delta=wind[l],breeze=length*t*t*(l?.016:.0068);
          attrs[motions[l]].setXYZ(i,delta.x+breeze*.812,delta.y+breeze*(seed-.5),delta.z-breeze*.353);
        }
        attrs.aWhorl.setXYZW(i,0,0,0,t);
        attrs.aBud.setXY(i,seed,age);
      }
    }
    const f=first;
    near.push(f,f+1,f+3,f,f+3,f+2,f+2,f+3,f+5,f+2,f+5,f+4);
    if(mid)middle.push(f,f+1,f+3,f,f+3,f+2,f+2,f+3,f+5,f+2,f+5,f+4);
  }
  function combine(index,tris){
    const list=new Uint32Array(index.count+tris.length);
    list.set(index.array);list.set(tris,index.count);
    return new T.BufferAttribute(list,1);
  }
  const levels=twigs.change,full=foliage.index,rest=levels[1]??full,medium=levels[2]??rest;
  if(!(3 in levels))levels[3]=medium;
  if(!(1 in levels))levels[1]=rest;
  levels[0]=combine(full,near);
  levels[2]=combine(medium,middle);
  for(const [name,a]of Object.entries(attrs))foliage.setAttribute(name,a);
  if(attrs._flex&&attrs._lag)foliage.morphAttributes.position=[attrs._flex,attrs._lag];
  foliage.computeBoundingBox();foliage.computeBoundingSphere();
}

// The old-stand and coppice firs carry the scanned pine_tree_01 material.
// There is one four-row spray per eight vertices. Corresponding bark cones
// are stored in the same whorl order, after the buttresses and dry limbs.
// Keep the base, elbow and last year's wood on the same axis as the
// needle sprays. A complete ring is generated only on the nearest tree.
function larchForks(bark,links,forks){
  if(!links||!forks.length)return;
  const src=bark.attributes,n=src.position.count;
  const count=n+forks.reduce((q,k)=>q+2*k.sides*(k.arc.length-2),0);
  const attrs={},segments=new Map();
  for(const [key,a]of Object.entries(src)){
    const out=new a.array.constructor(count*a.itemSize);
    out.set(a.array);
    attrs[key]=new T.BufferAttribute(out,a.itemSize,a.normalized);
  }
  let next=n;
  for(const {first,sides,arc,name,sun} of forks){
    const steps=arc.length-1;
    const tangent=arc.map((v,k)=>arc[Math.min(steps,k+1)].clone().sub(arc[Math.max(0,k-1)]).normalize());
    const basal=arc[0],tip=arc[steps];
    const a=vec(src.position,first).sub(basal).normalize();
    const b=vec(src.position,first+1).sub(basal).normalize();
    const axis=a.clone().cross(b).normalize();
    if(axis.dot(tangent[0])<0.)axis.multiplyScalar(-1.);
    const rotation=tangent.map(v=>new T.Quaternion().setFromUnitVectors(axis,v));
    const near=[],medium=[];
    for(let f=0;f<sides;f++){
      const i=first+4*f;
      const start=[i,i+1],end=[i+3,i+2];
      let prior,former;
      for(let j=0;j<=steps;j++){
        const t=j/steps,segment=j===0?start:j===steps?end:[next++,next++];
        const x=arc[j];
        for(let k=0;k<2;k++){
          const at=segment[k],lo=start[k],hi=end[k];
          if(j>0&&j<steps)for(const [key,m]of Object.entries(attrs)){
            if(key==='position'||key==='normal')continue;
            const data=src[key].array,size=m.itemSize;
            for(let c=0;c<size;c++)m.array[size*at+c]=(1.-t)*data[lo*size+c]+t*data[hi*size+c];
          }
          const normal=vec(src.position,lo).sub(basal);
          const r0=normal.length(),r1=vec(src.position,hi).distanceTo(tip);
          normal.normalize().applyQuaternion(rotation[j]);
          const flare=1.+.09*Math.exp(-t*11.)+.046*Math.sin(first*.327+t*7.343);
          const radius=flare*((1.-t)*r0+t*r1)*(name==='fore'?.846-.151*t:.727+.363*t);
          const v=x.clone().addScaledVector(normal,radius);
          if(name==='tip'&&j===0)v.addScaledVector(tangent[0],-.27*radius);
          if(name==='fore'&&j===steps)v.addScaledVector(tangent[steps],.29*radius);
          attrs.position.setXYZ(at,v.x,v.y,v.z);
          attrs.normal.setXYZ(at,normal.x,normal.y,normal.z);
          attrs.tangent?.setXYZ(at,tangent[j].x,tangent[j].y,tangent[j].z);
          const pale=.462+.071*sun+.085*normal.y+.046*Math.sin(first*2.352+j*.918);
          attrs._surface?.setZ(at,pale);
        }
        if(j)near.push(prior[0],prior[1],segment[1],prior[0],segment[1],segment[0]);
        if(j===0||2*j===steps||j===steps){
          if(j)medium.push(former[0],former[1],segment[1],former[0],segment[1],segment[0]);
          former=segment;
        }
        prior=segment;
      }
    }
    segments.set(first,{count:6*sides,near,medium});
  }
  for(const [key,a]of Object.entries(attrs))bark.setAttribute(key,a);
  if(attrs._flex&&attrs._lag)bark.morphAttributes.position=[attrs._flex,attrs._lag];
  for(const level of [0,2]){
    const index=links.change[level].array,out=[];
    for(let j=0;j<index.length;){
      const arc=segments.get(index[j]);
      if(arc){
        out.push(...(level?arc.medium:arc.near));
        j+=arc.count;
      }else{
        out.push(index[j],index[j+1],index[j+2]);j+=3;
      }
    }
    links.change[level]=new T.Uint32BufferAttribute(out,1);
  }
  links.change[1]=links.change[0];
  bark.computeBoundingBox();bark.computeBoundingSphere();
}

function seatedFirs(wood,needles,stub,deck,larch=false){
  if(!wood||!needles)return;
  const bark=wood.g,foliage=needles.g;
  if(foliage.hasAttribute('aWhorl'))return;
  const p=bark.attributes.position,q=foliage.attributes.position;
  const deep=q.count===10976,limbs=deep?84:61;
  if(!deep&&q.count!==4392)return;
  if(bark.index.count!==(deep?4767:1535)*3)return;
  const start=p.count-(deep?7392:1960);
  if(start<0||bark.index.getX(bark.index.count-(p.count-start)*1.5)!==start)return;
  const whorls=new T.BufferAttribute(new Float32Array(q.count*4),4);
  const arms=[],forks=[],motions=['_flex','_lag'].filter(k=>bark.attributes[k]&&foliage.attributes[k]);
  const row=[0,3,5,7],opposite=[1,2,4,6],rate=[0.,74/208,148/208,1.];
  let b=start,i=0;
  const center=(attr,j,n)=>{
    const x=new T.Vector3();
    for(let k=0;k<n;++k)x.add(vec(attr,j+4*k));
    return x.multiplyScalar(1/n);
  };
  const winds=(j,n)=>motions.map(attr=>center(bark.attributes[attr],j,n));
  const write=(attr,k,x)=>attr.setXYZ(k,x.x,x.y,x.z);
  function shiftRing(j,n,from,to,lo,hi,gain){
    for(let k=j;k<j+4*n;k++){
      const end=((k-j)&3)>1;
      const old=end?to:from,next=end?hi:lo;
      write(p,k,vec(p,k).sub(old).multiplyScalar(gain).add(next));
    }
  }
  const flushes=[],upright=new T.Vector3(0.,1.,0.);
  const buds=new T.Uint8BufferAttribute(new Uint8Array(q.count*2),2,true);
  function flush(base,ray,wind,source,seed,age,mid,leader=false){
    if(ray.lengthSq()<.01)return;
    flushes.push({base,ray,wind,source,seed,age,mid,leader});
  }
  // Lower deadwood is not an array of identical long black cones. Retain
  // the dry fans and snapped ends, lift a few live shoots only where the
  // crown starts, and seat the old lateral stub on the adjusted crook.
  const oldCount=deep?27:18,lower=start-(deep?40:16)*oldCount;
  const wet=stub?.g.attributes.position;
  const spurs=[],leaders=[];
  const line=center(p,start,4).y;
  if(larch){
    let height=-Infinity;
    for(let k=0;k<lower;k++)height=Math.max(height,p.getY(k));
    larchLeader(bark,foliage,stub?.g,height);
  }
  for(let j=0;j<oldCount;j++){
    const first=lower+j*(deep?40:16),last=deep?first+24:first;
    const root=center(p,first,deep?6:4),tip=center(p,last+3,4);
    const crook=deep?center(p,first+3,6):root;
    const seed=fract(17.177*root.x+11.073*j+root.y*.736);
    const age=fract(seed*9.636),dir=tip.clone().sub(root);
    const lateral=new T.Vector3(-dir.z,0.,dir.x).normalize();
    const alive=root.y>line*.572&&seed>.25;
    const length=dir.length(),keep=alive?.726+.306*age:.351+.394*seed;
    const next=root.clone().addScaledVector(dir,keep);
    next.addScaledVector(lateral,.334*(age-.46)*length);
    next.y+=length*((seed-.482)*.325+(alive?.124:-.081));
    const knee=deep?root.clone().lerp(next,.37+.21*age):root;
    if(deep){
      knee.addScaledVector(lateral,length*.087*Math.sin(j*9.37));
      knee.y-=length*(.069+.038*Math.sin(j*19.581));
      shiftRing(first,6,root,crook,root,knee,larch?.806:.926);
    }
    shiftRing(last,4,crook,tip,knee,next,larch?.73:.882);
    if(larch){
      for(let k=first;k<last+16;k++)bark.attributes._surface?.setZ(k,.47+.073*age+.058*seed);
    }
    if(j%3===0&&wet?.count===oldCount*4){
      const k=j*4,lo=center(wet,k,3),hi=center(wet,k+3,3);
      const attach=knee.clone().lerp(next,.48);
      const fork=next.clone().addScaledVector(lateral,length*(.215+.263*age));
      fork.y+=length*(.256*seed-.094);
      for(let n=k;n<k+12;n++){
        const end=((n-k)&3)>1;
        write(wet,n,vec(wet,n).sub(end?hi:lo).multiplyScalar(.92).add(end?fork:attach));
      }
    }
    if(!alive)continue;
    const wind=winds(last+3,4),donor=(deep?136:72)*(j%4);
    for(let k=0;k<(seed>.59?4:2);k++){
      const s=fract(seed*16.381+.381966*k);
      const ray=dir.clone().normalize().multiplyScalar(.31+.41*s);
      ray.addScaledVector(lateral,(k%2?-1:1)*(.22+.713*fract(s*3.137)));
      ray.y+=.252+.674*fract(s*9.673);
      ray.normalize().multiplyScalar((.279+.191*length)*(.733+.64*s));
      flush(next,ray,wind,donor,s,.232+.311*s,false);
    }
  }
  if(stub&&wet){
    wet.needsUpdate=true;
    stub.g.computeBoundingBox();stub.g.computeBoundingSphere();
  }
  // The apical leader should end in live shoots, not the flat top ring
  // of the stem. The older needles at its foot spread further laterally.
  let crown=0;
  for(let k=1;k<lower;k++)if(p.getY(k)>p.getY(crown))crown=k;
  const top=vec(p,crown),budWind=motions.map(n=>vec(bark.attributes[n],crown));
  if(larch){
    // Buds taper along a leader. Avoid a rosette above a bare rod.
    const a=center(p,start+7392-76,4);
    const m=winds(start+7392-76,4);
    for(let k=0;k<17;k++){
      const s=fract(4.327+k*.618034),t=(k+.847)/17.;
      const phase=k*2.39+3.791*s;
      const origin=a.clone().lerp(top,t);
      const reach=(.321+.273*s)*(1.-.797*t);
      const ray=new T.Vector3(reach*Math.cos(phase),.119+.27*s,reach*Math.sin(phase));
      const wind=m.map((v,l)=>v.clone().lerp(budWind[l],t));
      flush(origin,ray,wind,q.count-8,s,.564+.359*s,k%2===0,true);
    }
  }else for(let k=0;k<10;k++){
    const s=fract(.117+.862*top.x+k*.618034),r=k?(.134+.218*s):.039;
    const ray=new T.Vector3(r*Math.cos(k*2.4),k?.197+.212*fract(3.961*s):.454,r*Math.sin(k*2.4));
    flush(top,ray,budWind,q.count-8,s,.726+.244*s,k<6);
  }
  for(let j=0;j<limbs;j++){
    const a=center(p,b,4),m=center(p,b+3,4),z=center(p,b+19,3);
    const A=winds(b,4),M=winds(b+3,4),Z=winds(b+19,3);
    const axis=z.clone().sub(a),reach=axis.length();
    const tangent=new T.Vector3(-axis.z,0.,axis.x).normalize();
    const phase=j*2.8147+31.7*a.x+6.722*a.z;
    const nod=Math.sin(phase),rise=Math.cos(phase*2.13),f=j/limbs;
    const knee=m.clone().addScaledVector(tangent,reach*(.037+.091*nod));
    knee.y+=reach*(.101+.06*rise);
    const end=z.clone().addScaledVector(tangent,reach*.069*rise);
    end.y+=reach*(.132*nod+.061*rise+.045*f);
    if(larch){
      // At the tree line, alternate long swept boughs and short gaps.
      // The heavy lower wood droops before turning towards the light.
      const r=axis.clone();r.y=0.;r.normalize();
      const angle=Math.atan2(r.z,r.x);
      const group=.506*Math.sin(1.944*a.y+angle)+.394*Math.cos(2.57*a.y-angle);
      const long=.268*group+.149*nod+.123*Math.cos(2.36*angle+1.083*a.y);
      const spread=.192+.341*f+.067*Math.sin(.827*a.y)+long;
      const shoulders=Math.sin(2.762*a.y-.811*angle)*reach*.101;
      const leader=(j===limbs-7||j===limbs-11||j===limbs-17);
      const stretch=reach*spread+(leader?.698:.0);
      const lean=reach*(.141*Math.cos(a.y*.834+angle)+.062*rise);
      knee.addScaledVector(r,.412*stretch).addScaledVector(tangent,lean*.391);
      end.addScaledVector(r,stretch).addScaledVector(tangent,lean);
      knee.y+=shoulders*.78-reach*(.079-.117*f)+.215*Number(leader);
      end.y+=shoulders-reach*(.081-.154*f)+.63*Number(leader);
    }
    // Cubic interpolation keeps the old elbow and both end tangents.
    // Needles, spurs, bark and wind weights use these same centre lines.
    const steps=larch?(j<42?4:2):1;
    const axes=[];
    for(let u=0;u<2;u++){
      const x=u?knee:a,y=u?end:knee;
      const d=y.clone().sub(x),arc=[x];
      for(let s=1;s<steps;s++){
        const t=s/steps;
        const y0=x.clone().lerp(y,t);
        const arcBend=t*(1.-t)*(u?(1.-t):t);
        const dm=a.clone().sub(knee).add(end).sub(knee);
        y0.addScaledVector(dm,-.608*arcBend);
        y0.addScaledVector(tangent,t*(1.-t)*d.length()*.126*Math.sin(phase*1.77+u));
        y0.y+=t*(1.-t)*d.length()*(.134*rise-.051);
        arc.push(y0);
      }
      arc.push(y);axes.push(arc);
      if(larch)leaders.push({first:b+16*u,sides:u?3:4,arc,name:u?'tip':'fore',sun:rise});
    }
    function along(u,t){
      const arc=axes[u],h=Math.max(0.,Math.min(1.,t))*steps;
      const j=Math.min(steps-1,Math.floor(h));
      return arc[j].clone().lerp(arc[j+1],h-j);
    }
    const barkArm=b;
    const gain=1.087+.38*f*f;
    const bare=T.MathUtils.smoothstep(end.distanceTo(knee),1.08,2.44);
    shiftRing(b,4,a,m,a,knee,gain);
    shiftRing(b+16,3,m,z,knee,end,gain);
    arms.push([b,4],[b+16,3]);
    b+=28;
    if(j%3===0){
      const side=center(p,b+3,3);
      const target=side.clone().add(knee.clone().sub(m).lerp(end.clone().sub(z),.673));
      shiftRing(b,3,m,side,knee,target,gain);
      b+=12;
    }
    function spray(base,wind,terminal){
      const original=metre(q,i,i+1),tip=metre(q,i+6,i+7);
      const theta=i*.9267+phase,up=Math.sin(theta);
      const s=fract(11.123*up+.461*i+.448*phase);
      const tumbled=fract(s*17.674),roll=fract(s*8.946);
      // Paired shoots leave the same whorl, but their tips turn to the
      // light independently. Do not duplicate a flat comb on each side.
      const ray=terminal?end.clone().sub(knee):tip.clone().sub(original);
      if(terminal){
        // A terminal spray describes a year's growth, regardless of the
        // overall reach of the wood below it. Keep the connection at the
        // actual end of long limbs, not halfway down a two-metre bough.
        const limit=.527+.237*s+.119*roll;
        const rem=Math.min(.697-.178*s,limit/(ray.length()+.001));
        const start=1.-rem;
        base=along(1,start);
        wind=M.map((x,l)=>x.clone().lerp(Z[l],start));
        ray.multiplyScalar(rem*1.054);
        ray.y+=.063+.039*tumbled;
      }else{
        const size=ray.length();
        ray.applyAxisAngle(upright,.768*(roll-.5));
        ray.y+=size*(.636*(tumbled-.5)+.112*f+.103*up);
        if(larch)ray.y-=size*(.204+.272*tumbled)*(1.-.852*f);
        ray.normalize().multiplyScalar(size*(.733+.412*s)*(1.+.071*bare)*(larch?.921:1.));
      }
      const length=ray.length(),axis=ray.clone().normalize();
      const bow=length*(.133*Math.cos(theta*1.374)-.024);
      const dip=tangent.clone().multiplyScalar(length*.096*Math.sin(theta*1.633));
      dip.y=bow;
      const side=vec(q,i+4).sub(vec(q,i+5));
      side.addScaledVector(axis,-axis.dot(side));
      if(side.lengthSq()<1.e-7)side.copy(tangent);
      side.normalize().applyAxisAngle(axis,1.349*(tumbled-.5));
      const width=(.268+.104*roll+.039*f)*length*(1.+.051*bare)*(larch?.801+.147*s:1.);
      const spin=.695*Math.sin(theta*.83);
      let shoulder;
      for(let h=0;h<4;h++){
        const left=i+row[h],right=i+opposite[h],t=rate[h];
        const mid=base.clone().addScaledVector(ray,t).addScaledVector(dip,4*t*(1.-t));
        const edge=side.clone().applyAxisAngle(axis,t*spin);
        const normal=edge.clone().cross(ray.clone().addScaledVector(dip,4.-8.*t)).normalize();
        const half=width*(h===0?.091:h===3?.591+.249*up:h===1?.868+.211*s:1.);
        write(q,left,mid.clone().addScaledVector(edge,-half));
        write(q,right,mid.clone().addScaledVector(edge,half));
        if(h===1)shoulder=mid;
        for(const v of [left,right]){
          const {normal:n,tangent:tan}=foliage.attributes;
          write(n,v,normal);if(tan)write(tan,v,edge);
          buds.setXY(v,s,.197+.592*f+.195*tumbled);
          // Converge only the base of each spray onto the trunk when
          // woody supports reach the subpixel horizon tier.
          whorls.setXYZW(v,a.x-base.x,a.y-base.y,a.z-base.z,t);
          if(h===0)for(let k=0;k<motions.length;k++)write(foliage.attributes[motions[k]],v,wind[k]);
        }
      }
      i+=8;
      return shoulder;
    }
    const count=deep?(j%3===1?6:5):4;
    for(let k=0;k<count;k++){
      const t=deep?.194+.799*k/(count-1):.283+.218*k;
      const u=t<.5?2.*t:2.*t-1.;
      const root=along(t<.5?0:1,u);
      const wind=A.map((x,l)=>t<.5?x.clone().lerp(M[l],u):M[l].clone().lerp(Z[l],u));
      for(let side=0;side<2;side++){
        const shoulder=spray(root,wind,false);
        if(deep&&(k&1)){
          // The second spray branches at the true curved shoulder of the
          // first, with the little bark support ending at that same point.
          const socket=center(p,b,3),fork=center(p,b+3,3);
          shiftRing(b,3,socket,fork,root,shoulder,1.13);
          const tipMotion=winds(b+3,3);
          for(let l=0;l<motions.length;l++){
            const attr=foliage.attributes[motions[l]];
            write(attr,i-6,tipMotion[l]);write(attr,i-5,tipMotion[l]);
          }
          forks.push([i,b]);
          spray(shoulder,tipMotion,false);
          b+=12;
        }
      }
    }
    const donor=i;
    spray(knee,M,true);
    // Live clusters form on the upper and lower sides of one branch.
    // A few shorter shoots emerge from last year's wood just inside the
    // distal fan. Branches alternate between open gaps and dense tufts.
    const amount=(deep?3:2)+Math.floor(3.843*fract(phase*.713));
    const twig=end.clone().sub(knee).normalize();
    for(let k=0;k<amount;k++){
      const s=fract(phase*12.771+k*.618034),w=fract(7.769*s+j*.38141);
      // As the leader shortens, the next two lateral fans open along
      // the exposed length of the supporting branch to preserve density.
      const t=k===0?1.:k===1?1.-bare*(.301-.091*w):
        k===2?.719+.236*w-bare*.308:.097+.658*w;
      const socket=along(1,t);
      const wind=M.map((x,l)=>x.clone().lerp(Z[l],t));
      const ray=twig.clone().multiplyScalar(.381+.519*w);
      ray.addScaledVector(tangent,(k%2?-1:1)*(.395+.778*fract(s*5.381)));
      ray.y+=k<2?.342+.736*s:(.243-s)*1.37;
      const growth=1.+bare*(k===0?.127:k<3?.378:.169);
      ray.normalize().multiplyScalar(Math.min(1.18,(.164+.402*Math.sqrt(reach))*(.628+.683*w)*growth));
      flush(socket,ray,wind,donor,s,.391+.272*w+.316*f,k===0||k===1&&s>.384||k===2&&s>.293);
    }
    if(larch){
      // This year's amber spurs hang from last year's branch. Grow the
      // woody axis and the individual needle groups from identical points.
      const count=2+Number(j%3===2)+Number(f>.682);
      for(let k=0;k<count;k++){
        const phase0=fract(phase*5.379+k*.381966);
        const s=fract(.319*(j+1)+phase0*.612);
        const t=.123+.851*(k+.687*phase0)/count;
        const base=along(1,t);
        const axis=end.clone().sub(knee).normalize();
        const width=phase0*.279+.193;
        const lift=k===0&&j%4===1||j>limbs-11;
        const ray=axis.clone().multiplyScalar(.41+.378*phase0)
          .addScaledVector(tangent,(k%2?1:-1)*(.46+.493*s));
        ray.y+=(lift?.259+.39*s:-.274-.765*phase0);
        const span=Math.min(1.174,.218+.412*reach)*(.722+.727*s);
        ray.normalize().multiplyScalar(span);
        const bend=base.clone().addScaledVector(ray,.483).addScaledVector(tangent,span*.184*(s-.454));
        bend.y-=span*(lift?.024:.137);
        const apex=base.clone().add(ray);
        const origin=M.map((x,l)=>x.clone().lerp(Z[l],t));
        const winds=[origin];
        for(let u=1;u<3;u++){
          winds.push(origin.map((v,l)=>v.clone().addScaledVector(
            new T.Vector3(.847,.163*s,-.417),u*u*span*(l?.0021:.0013))));
        }
        const keep=k===1||f>.57&&k===0;
        const thin=(.007+.008*width)*(1.-.343*f);
        spurs.push({curve:[base,bend,apex],source:barkArm+16,radius:thin,wind:winds,mid:keep});
        const tip=apex.clone().sub(bend).normalize();
        for(let h=0;h<4;h++){
          const q=fract(s*17.659+h*.61803);
          const age=.113+.432*f+.437*q;
          const u=h===3?1.:(h+.164+.673*q)*.279;
          const i0=u<.5?0:1,v=u*2-i0;
          const start=i0?bend.clone().lerp(apex,v):base.clone().lerp(bend,v);
          const breeze=winds[i0].map((x,l)=>x.clone().lerp(winds[i0+1][l],v));
          const sprig=tip.clone().multiplyScalar(.549+.273*q)
            .addScaledVector(tangent,h===3?0.:(h%2?1:-1)*(.327+.375*q));
          sprig.y+=h===3?.187:-.343+.682*fract(q*3.615);
          sprig.normalize().multiplyScalar((.103+span*.268)*(.72+.576*q));
          flush(start,sprig,breeze,donor,q,age,keep&&h%2===1);
        }
      }
    }
  }
  foliage.setAttribute('aWhorl',whorls);
  foliage.setAttribute('aBud',buds);
  for(const g of [bark,foliage]){
    g.attributes.position.needsUpdate=true;
    g.computeBoundingBox();g.computeBoundingSphere();
  }
  for(const k of motions)foliage.attributes[k].needsUpdate=true;
  // The decimator can erase a whole wood section before simplifying its
  // attached sprays. Reinsert only absent sections in the two middle tiers.
  // In the far tiers the spray bases converge onto the trunk in the shader.
  const links=deck.all.get(wood.key);
  if(!links)return;
  const twigs=deck.all.get(needles.key);
  let current=bark.index,sprays=foliage.index;
  if(!larch)for(let level=1;level<=4;level++){
    if(level in links.change)current=links.change[level];
    if(twigs&&level in twigs.change)sprays=twigs.change[level];
    if(level===4){
      if(!(4 in links.change))links.change[4]=current;
      if(twigs&&!(4 in twigs.change))twigs.change[4]=sprays;
      break;
    }
    if(!current||current.count===bark.index.count)continue;
    const present=new Uint8Array(p.count),extra=[];
    for(const k of current.array)present[k]=1;
    // A secondary spray can survive without its parent's curved shoulder
    // or the small cone below it. In that case it branches one joint lower.
    // Reusing the two base vertices also gives it the parent's wind weights.
    if(forks.length&&twigs&&sprays){
      const live=new Uint8Array(q.count),redirect=new Uint8Array(q.count);
      for(const k of sprays.array)live[k]=1;
      let changed=false;
      for(const [first,cone]of forks){
        if(!live[first]||live[first-6])continue;
        if(present.subarray(cone,cone+12).some(Boolean))continue;
        redirect[first]=redirect[first+1]=1;
        changed=true;
      }
      if(changed)twigs.change[level]=new T.BufferAttribute(sprays.array.map(k=>k-8*redirect[k]),1);
      else if(!(level in twigs.change))twigs.change[level]=sprays;
    }
    for(const [first,n]of arms){
      let any=false;
      for(let k=first;k<first+4*n;k++)if(present[k]){any=true;break}
      if(any)continue;
      for(let k=first;k<first+4*n;k+=4)extra.push(k,k+1,k+2,k,k+2,k+3);
    }
    if(!extra.length)continue;
    const all=new Uint32Array(current.count+extra.length);
    all.set(current.array);all.set(extra,current.count);
    links.change[level]=new T.BufferAttribute(all,1);
  }
  newFlushes(foliage,twigs,flushes,motions);
  if(!larch)distantFans(twigs,deep,limbs);
  if(larch){
    larchSpurs(bark,links,spurs,motions);
    larchTiers(bark,links,twigs,arms,forks,flushes,start,lower,spurs,q.count);
    larchForks(bark,links,leaders);
    // The companion woodland-edge material shares the same shader.
    // Mark the long, fine needles on this particular prototype only.
    const w=foliage.attributes.aWhorl;
    for(let i=0;i<w.count;i++)w.setW(i,2.+w.getW(i));
    w.needsUpdate=true;
  }
}

// Let fine tips cover only the subsamples they really occupy. The
// single-sample reflection and battery profile retain the hard threshold.
function packetCoverage(m){
  const before=m.onBeforeRender;
  const gate={value:0};
  m.alphaToCoverage=Boolean(1);
  m.onBeforeRender=function(r,...args){
    before?.call(this,r,...args);
    gate.value=1.0*(r.getRenderTarget()?.samples>1?1:0);
  };
  return gate;
}
function firCuticles(m){
  const gate=packetCoverage(m);
  const prior=m.onBeforeCompile,key=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>key+'.pine.whorl.6';
  m.onBeforeCompile=(s,r)=>{
    prior.call(m,s,r);
    s.vertexShader='attribute vec4 aWhorl;attribute vec2 aBud;centroid varying vec4 vBud; flat varying float vLaterals;\n'+s.vertexShader
      .replace('#include <project_vertex>',`
        vBud=vec4(aBud,aWhorl.w,sign(vMapUv.x-.134765625));
        float progress=mod(aWhorl.w,2.);
        vLaterals=0.;
        #ifdef USE_INSTANCING
          float span=length(cameraPosition.xz-instanceMatrix[3].xz);
          float gather=smoothstep(63.,107.,span)*(1.-step(1.5,aWhorl.w));
          float collar=1.-progress;
          transformed+=aWhorl.xyz*(gather*collar*collar);
          vBud.x=fract(aBud.x+dot(instanceMatrix[3].xz,vec2(.3291,.5136)));
          // Both sides of a spray use one angular range. From close by
          // the original needle scan is resolved. Only the intermediate
          // angular sizes need a second image of the lateral growth.
          float reach=span*1.539865/max(.32,projectionMatrix[1][1]);
          float cohort=(vBud.x-.5)*1.95;
          vLaterals=smoothstep(17.3,23.6,reach-cohort)
                    *(1.-smoothstep(48.5,64.8,reach-3.*cohort));
        #endif
        // Shorten the bare part of the photographed rachis, vary its
        // attack angle, and keep normal and colour maps registered.
        float flank=progress*(1.-progress);
        vMapUv.x+=.067*(vBud.x-.5)*flank;
        #ifdef USE_INSTANCING
         float thick=smoothstep(39.,157.,span)*(1.-step(1.5,aWhorl.w));
         #ifdef USE_TANGENT
          float lateral=vMapUv.x-.134765625;
          transformed+=tangent.xyz*(lateral*thick*1.73*(.646+.6*vBud.x));
         #endif
         vMapUv.x=mix(vMapUv.x,.134765625,thick*.263);
        #endif
        vMapUv.y-=.40625*flank*(.317+.362*vBud.x);
        #ifdef USE_NORMALMAP
          vNormalMapUv=vMapUv;
        #endif
        #include <project_vertex>
      `);
    // Blend the original needle scan with cuttings only in the range
    // where a branch is legible but individual needles become subpixel.
    s.uniforms.uSprayCoverage=gate;
    s.fragmentShader='uniform float uSprayCoverage;centroid varying vec4 vBud; flat varying float vLaterals;\n'+s.fragmentShader;
    s.fragmentShader='uniform highp sampler2DArray uTracery;uniform float uSpecimen;\n'+s.fragmentShader;
    // Derivatives are calculated before the alpha test. Use the same
    // needle coordinates for pigment and relief even at cutout edges.
    const relief=T.ShaderChunk?.normal_fragment_maps;
    if(relief&&m.normalMap){
      const normalRead=relief.replaceAll('texture2D( normalMap, vNormalMapUv )',
        '(resolvedNeedles?textureGrad(normalMap,vNormalMapUv,needleX,needleY):textureLod(normalMap,vNormalMapUv,paintLevel+needleScale))');
      s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',
         '#ifdef USE_NORMALMAP\n  vec2 reliefSize=vec2(textureSize(normalMap,0));\n  float needleScale=.5*log2((reliefSize.x*reliefSize.y)/(needleSize.x*needleSize.y));\n#endif\n'+normalRead);
    }
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
        float larch=step(1.5,vBud.z);
        float t=clamp(vBud.z-2.*larch,0.,1.);
        float lateral=(vMapUv.x-.134765625)*9.4814815;
        float px=max(fwidth(t),.359*fwidth(lateral));
        float blur=smoothstep(.023,.197,px);
        // Only minified needles use the area of the projected scan.
        // Keep the native directional filter for the original larch
        // and whenever a visitor approaches the resolved needles.
        vec2 needleX=dFdx(vMapUv),needleY=dFdy(vMapUv);
        float axial=max(dot(needleX,needleX),dot(needleY,needleY));
        float needleArea=max(abs(needleX.x*needleY.y-needleX.y*needleY.x),.113*axial);
        float paintBias=.057+.498*blur-larch*(.281+.197*blur);
        vec2 needleSize=vec2(textureSize(map,0));
        float paintLevel=.5*log2(max(1.,needleArea*needleSize.x*needleSize.y))-.142;
        bool resolvedNeedles=larch>.5||px<.041;
        vec4 fir;
        if(resolvedNeedles){
          float span=exp2(paintBias);
          fir=textureGrad(map,vMapUv,needleX*span,needleY*span);
        }else{
          fir=textureLod(map,vMapUv,paintLevel+paintBias);
        }
        float arc=.078*sin(6.342*t)-.058*t;
        float off=abs(lateral-arc*(1.-.56*blur));
        float sprayRange=length(vViewPosition);
        float gather=smoothstep(55.,182.,sprayRange)*(1.-larch);
        float extent=.069+.109*blur-.033*t+.096*gather;
        float stem=(1.-smoothstep(.54*extent,extent+.014,off))*(1.-smoothstep(.526,.802,t));
        float leafAlpha=fir.a;
        float silhouette=.116+.523*smoothstep(.122,.428,t)-.586*smoothstep(.713,.997,t);
        float fill=1.-smoothstep(.643*silhouette,silhouette+.033,off);
        float edge=1.-smoothstep(.813,.986,t)*smoothstep(.513,.896,off);
        float alpha=max(stem,max(leafAlpha,.459*fill*blur)*edge);
        float cover=1.-smoothstep(.39+.163*sin(t*3.14),.77+.17*t,off);
        alpha=max(alpha,gather*.263*cover*(1.-smoothstep(.673,1.,t)));
        if(larch>.5){
          // Loosen the edges of each photographed spray. Warm new growth and
          // olive inner needles alternate at the same spacing as the spurs.
          float sense=sin(6.28*vBud.x+14.3*t);
          float slope=t-off*(.154+.081*vBud.x);
          float teeth=sin(slope*(56.+17.*vBud.x)+4.76*vBud.x);
          float spread=.154+.635*smoothstep(.032,.359,t)-.409*smoothstep(.692,1.,t);
          float edge=spread+.082*sense+.134*teeth*(1.-.692*blur);
          float falloff=1.-smoothstep(edge-.032,edge+.127,off);
          float core=smoothstep(.319,.756,blur)*.443*falloff;
          alpha=max(stem,max(core,leafAlpha*mix(.742,1.,falloff)));
        }
        // A short bare leader carries a second set of lateral sprays.
        // Its centre follows the twisted branch. The source is bounded
        // inside the silhouette, so a card edge cannot close the tip.
        float edgeGap=alpha-(.363-.073*blur);
        vec3 varnish=vec3(1.);
        float wing=mix(vBud.w,lateral,.318);
        float spread=(.615+.173*(vBud.x-.5))*wing;
        vec2 leader=vec2(spread,t);
        vec2 tx=dFdx(leader),ty=dFdy(leader);
        if(larch<.5){
          float vane=.64+.36*smoothstep(12.,51.,sprayRange);
          float lower=(1.-smoothstep(.081+.061*blur,.126+.147*blur,abs(wing)))*(1.-smoothstep(.655,.943,t));
          float basal=max(lower,fill*(.276+.33*blur)*vane);
          // Carry the irregular edge of the photographed needles
          // through the handoff. Keep the opening below each tip.
          float breast=1.-smoothstep(.541,.882,abs(wing));
          float crown=smoothstep(.131,.437,t)*(1.-smoothstep(.678,.989,t));
          float forward=breast*crown*(1.-vLaterals);
          float density=max(alpha+forward*(0.096+.053*blur),basal);
          float apical=smoothstep(.117,.452,abs(vBud.w));
          float taper=(1.-smoothstep(.863,.997,t)*apical)*(1.-smoothstep(.86,1.038,abs(vBud.w)));
          // Use the two fir cuttings in the top half of the existing
          // twig atlas. The fully resolved needles keep their own scan.
          float footprint=max(dot(tx,tx),dot(ty,ty));
          ivec3 sheet=textureSize(uTracery,0);
          if(vLaterals>.001&&uSpecimen>.5&&sheet.z>55&&footprint<0.060025){
            float seed=vBud.x;
            float right=step(.51,fract(seed*3.671+.354));
            float side=seed>.507?spread:-spread;
            float bend=(seed-.5)*.68*t*(1.-t);
            float halfWidth=mix(.823,.987,smoothstep(.043,.33,t));
            float centre=mix(.469+.126*t,.506-.005*t,right);
            float lengthAlong=.032+t*mix(.72,.984,fract(seed*9.31))+.19*side*side*(seed-.5);
            vec2 st=vec2(centre+side*halfWidth+bend,lengthAlong);
            vec2 at=.5*(clamp(st,vec2(.022),vec2(.976))+vec2(right,1.));
            // The original scan keeps anisotropic filtering. For the
            // lateral tuft integrate an area from the projected footprint,
            // capped on grazing shoots to stay inside its own quadrant.
            float size=sqrt(footprint);
            float area=max(abs(tx.x*ty.y-tx.y*ty.x),.26*footprint);
            float taps=.391*float(sheet.x);
            float lod=.5*log2(max(1.,area*taps*taps));
            vec4 spray=textureLod(uTracery,vec3(at,55.),lod);
            float edge=1.-smoothstep(.866,.996,t)*smoothstep(.135,.44,abs(side));
            float gap=spray.a*edge-mix(.186,.121,smoothstep(.012,.096,size));
            gap=min(gap,min(min(st.x,1.-st.x),.99-st.y)*3.);
            float ink=smoothstep(-.054,.359,gap);
            float useSpur=vLaterals*(1.-smoothstep(.104,0.245,size))*(.667+.333*smoothstep(.004,.065,size));
            float connected=max(basal,max(ink,leafAlpha*.647));
            density=mix(density,connected,.749*useSpur);
            vec3 base=mix(vec3(.39,.344,.204),vec3(.38,.389,.282),right);
            vec3 dye=clamp(spray.rgb/(base*max(.086,spray.a)),.41,1.71);
            varnish=mix(vec3(1.),dye,.422*ink*useSpur);
          }
          edgeGap=density*mix(1.,taper,.95)-(.324-.082*blur);
        }
        float band=clamp(.638*mix(fwidth(edgeGap),fwidth(alpha),larch),.032,.31);
        band+=(.115*blur+.049)*(1.-larch);
        float needleMask=mix(step(0.,edgeGap),smoothstep(-band,band,edgeGap),uSprayCoverage);
        if(needleMask<.077)discard;
        vec3 twig=vec3(.119,.084,.051);
        vec3 needle=max(fir.rgb/max(.486,leafAlpha),vec3(.028,.047,.023));
        vec3 sap=mix(twig,needle,smoothstep(.02,.412,leafAlpha));
        vec3 growth=mix(vec3(.781,.846,.721),vec3(1.303,1.218,.946),vBud.y);
        if(larch>.5){
          float age=smoothstep(.026,.964,.548*vBud.x+.537*vBud.y-.136*t);
          vec3 hue=mix(vec3(.718,.937,.636),vec3(1.244,1.178,.792),age);
          growth*=hue*(.705+.506*vBud.y+.214*t);
        }
        diffuseColor.rgb*=varnish*sap*growth*(.916+.135*t+.111*(vBud.x-.5));
      `).replace('#include <alphatest_fragment>','')
      .replace('#include <opaque_fragment>','#include <opaque_fragment>\n gl_FragColor.a=needleMask;')
      .replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        vec3 duskRay=mat3(viewMatrix)*normalize(vec3(-.46,.36,-.81));
        float reverse=clamp(-dot(normal,duskRay),0.,1.);
        float duskLight=(.183+.191*reverse)*(.513+.487*vGi.w)*clamp(uLuminance,.37,1.2);
        vec3 hazeNeedles=vec3(.012,.017,.013)*(.34+.66*vBud.y)*(.47+.53*t);
        reflectedLight.indirectDiffuse+=(material.diffuseContribution*vec3(.951,1.,.793)+hazeNeedles)*duskLight;
        reflectedLight.indirectSpecular*=.78-.418*blur;
        reflectedLight.directSpecular*=.74-.468*blur;
        if(larch<.5){
          // Sky light filters through young growth and the lit side of
          // the whorl. Keep older wood at the base under the crown.
          float back=max(.0,dot(-vViewPosition,duskRay))/max(.1,sprayRange);
          float leafage=smoothstep(.021,.566,t)*(.26+.44*vBud.y+.3*vBud.x);
          float energy=(0.011+0.064*back*back+0.061*reverse)*(.392+.608*vGi.w);
          float rim=1.-smoothstep(.018,.326,edgeGap);
          vec3 pigment=sqrt(max(vec3(.004),material.diffuseContribution))*vec3(.98,.946,.684);
          reflectedLight.indirectDiffuse+=pigment*leafage*(energy+.043*rim)*clamp(uLuminance,.37,1.2);
        }
      `);
  };
  m.needsUpdate=true;
}

// The old pinewood has one folded, three-sided cluster and two laterals
// per whorl. Distant index decimation treated each of their faces as an
// independent object. Keep a continuous leader and select entire whorls.
function treeline(parts,deck,uid){
  if(/^P(167|171|172|173)$/.test(uid))return highBirches(parts,deck,uid);
  if(parts.length!==5||parts[0].g.attributes.position.count!==492)return;
  const p=parts[0].g.attributes.position,bare=parts[0].g.index.array;
  const caps=new Map();
  for(let s=2;s<5;s++){
    const q=parts[s].g.attributes.position;
    for(let k=0;k<q.count;k+=4){
      const v=vec(q,k),id=v.toArray().join('/');
      if(!caps.has(id))caps.set(id,[]);
      caps.get(id).push({s,k,v,tip:vec(q,k+2),corner:vec(q,k+1)});
    }
  }
  const boughs=[...caps.values()].filter(x=>x.length===3).sort((a,b)=>a[0].v.y-b[0].v.y);
  if(boughs.length!==52)return;
  const pines=uid==='P166'||uid==='P170',fir=uid==='P165'||uid==='P169';
  const rings=[];
  for(let i=0;i<5;i++){
    const average=new T.Vector3();
    for(const j of (i<4?[0,1,4,6,8]:[3,2,5,7,9]))average.add(vec(p,Math.min(i,3)*10+j));
    rings.push(average.multiplyScalar(.2));
  }
  function heart(y){
    let j=0;
    while(j<3&&y>rings[j+1].y)j++;
    return rings[j].clone().lerp(rings[j+1],(y-rings[j].y)/(rings[j+1].y-rings[j].y));
  }
  // The same source branch controls the width, direction and light of
  // its silhouette. The inner fold from one whorl meets the next one.
  const g=parts[2].g,first=g.attributes.position.count;
  const leaves=[];
  const donor=(q,i)=>parts[q.s].g.attributes[i];
  function point(q,v,n,u,t,s,gain){
    leaves.push({q,v,n,u,t,s,gain});
    return first+leaves.length-1;
  }
  const budget=[0,0,0,52,pines?52:fir?46:49,pines?28:17,pines?20:16];
  for(const level of [3,4,5,6]){
    const out=parts.map(()=>[]),crown=out[2];
    const limbs=budget[level];
    for(let j=0;j<4;j++){
      const sides=level===3?5:level===4?2:1;
      for(let s=0;s<sides;s++){
        const i=j*30+6*Math.floor(5*s/sides);
        out[0].push(...bare.subarray(i,i+6));
      }
    }
    const nodes=[];
    for(let j=0;j<limbs;j++){
      const a=Math.floor(52*j/limbs),b=Math.floor(52*(j+1)/limbs);
      let branch=boughs[a],best=-Infinity;
      for(let k=a;k<b;k++){
        const c=boughs[k][0],score=c.tip.distanceTo(c.v)*(.621+.487*fract(k*.75488+.43));
        if(score>best){branch=boughs[k];best=score}
      }
      nodes.push(branch);
    }
    for(let j=0;j<limbs;j++){
      const branch=nodes[j],q=branch[0],root=q.v;
      const peak=q.tip.clone(),azimuth=peak.clone().sub(root);
      const side=new T.Vector3(-azimuth.z,0.,azimuth.x).normalize();
      const reach=Math.hypot(azimuth.x,azimuth.z);
      const fraction=j/(limbs-1),s=fract(root.y*7.837+peak.x*2.191+peak.z);
      const step=(rings[4].y-nodes[0][0].v.y)/limbs;
      const above=j+1<limbs?nodes[j+1][0].v.y:rings[4].y;
      const below=j>0?nodes[j-1][0].v.y:root.y-step*.71;
      const low=heart(root.y-step*(.668+.442*s)),high=heart(above+step*.203);
      if(fraction>.683)low.y-=.34*step;
      const radius=Math.max(.116,Math.max(...branch.map(x=>Math.abs(x.corner.clone().sub(root).dot(side)))));
      const width=(1.121+.442*s)*(level===3?.89:level===4?1.426:1.507)*radius;
      const dirt=.777+.369*fract(s*13.628);
      const up=azimuth.clone().normalize();up.y=.924;up.normalize();
      const a=point(q,low,up,.5,.0,s,.717*dirt);
      const h=point(q,high,up,.5,.104,s,.914*dirt);
      const b=point(q,peak,up,.5,1.,s,1.213*dirt);
      for(let m=0;m<2;m++){
        const sign=m===0?-1:1;
        const vs=fract(s*3.137+m*.361);
        const corner=heart(root.y).lerp(peak,.417+.256*vs).addScaledVector(side,width*sign*(j%2?1:-1));
        corner.y-=Math.min(.441,.143*step+.143*reach)*(.25+vs);
        if(level>3&&j%3===1)corner.y+=.101+.042*reach;
        const normal=up.clone().addScaledVector(side,sign*.68).normalize();
        const c=point(q,corner,normal,m?1.:0.,.539,s,dirt);
        if(level===3||(level===4&&j%(pines?2:fir?6:3)===0)){
          if(m)crown.push(a,c,b,b,c,h);else crown.push(a,b,c,b,h,c);
        }else if(m===0){
          if(j%2===0){
            crown.push(a,c,h,h,b,c);
          }else{
            crown.push(a,h,c,h,c,b);
          }
        }
        if(level===3){
          const mid=corner.clone().lerp(peak,.293);
          const tip=mid.clone().addScaledVector(side,sign*width*(.5+vs));
          tip.y+=.124+(.447-vs)*width;
          const f=point(q,tip,normal,m?.931:.069,.731,s,1.085*dirt);
          if(m)crown.push(c,f,b,c,a,f);else crown.push(c,b,f,c,f,a);
        }
      }
    }
    for(let s=0;s<5;s++){
      const r=deck.all.get(parts[s].key);
      if(!r)continue;
      r.change[level]=out[s].length?new T.Uint32BufferAttribute(out[s],1):null;
    }
  }
  writeTree(g,first,leaves,donor,.239);
}
function writeTree(g,first,leaves,donor,mask){
  const attrs={};
  for(const [name,src]of Object.entries(g.attributes)){
    const size=src.itemSize,data=src.array;
    const a=new T.BufferAttribute(new data.constructor((first+leaves.length)*size),size,src.normalized);
    if(src.isInterleavedBufferAttribute){
      for(let i=0,j=src.offset;i<first;i++,j+=src.data.stride)
        for(let k=0;k<size;k++)a.array[size*i+k]=data[j+k];
    }else a.array.set(data);
    for(let i=0;i<leaves.length;i++){
      const {q,v,n,u,t,s,gain}=leaves[i],at=first+i;
      if(name==='position')a.setXYZ(at,v.x,v.y,v.z);
      else if(name==='normal')a.setXYZ(at,n.x,n.y,n.z);
      else if(name==='aShoot')a.setXYZW(at,u,t,s,mask);
      else{
        const b=donor(q,name),start=b.isInterleavedBufferAttribute?q.k*b.data.stride+b.offset:q.k*size;
        for(let k=0;k<size;k++)a.array[at*size+k]=b.array[start+k]*(name==='color'&&k<3?gain:1.);
      }
    }
    attrs[name]=a;
  }
  for(const [name,a]of Object.entries(attrs))g.setAttribute(name,a);
  g.computeBoundingBox();g.computeBoundingSphere();
}
function highBirches(parts,deck,uid){
  if(parts.length!==5)return;
  const stem=parts[0].g,twigs=parts[1].g;
  const q=twigs.attributes.position;
  const cards=new Map(),shoots=[];
  for(let s=2;s<parts.length;s++){
    const p=parts[s].g.attributes.position;
    for(let k=0;k<p.count;k+=4){
      const origin=vec(p,k),id=origin.toArray().join('/');
      if(!cards.has(id))cards.set(id,[]);
      cards.get(id).push({s,k,origin,tip:vec(p,k+2),wing:vec(p,k+1)});
    }
  }
  if(cards.size+12!==q.count/12)return;
  const centre=i=>vec(q,i).add(vec(q,i+4)).add(vec(q,i+8)).multiplyScalar(1/3);
  let parent;
  const spans=[];
  for(let i=0;i<q.count;i+=12){
    const a=centre(i),b=centre(i+3);
    const flush=[...cards.values()].find(row=>row[0].origin.distanceToSquared(a)<.00016);
    if(!flush){
      parent={i,a,b};
      spans.push(parent);
      continue;
    }
    const pick=flush.find(x=>flush.filter(y=>x.tip.distanceToSquared(y.tip)<.0001).length===3);
    if(!pick||!parent)return;
    const scale=Math.max(.28,...flush.map(c=>c.wing.distanceTo(a.clone().lerp(pick.tip,.511))));
    shoots.push({a,b,parent,pick,seed:fract(.413*i+3.16*a.y),spread:Math.min(.629,scale)});
  }
  if(spans.length!==12||shoots.length!==cards.size)return;
  const g=parts[2].g,first=g.attributes.position.count,leaves=[];
  const donor=(q,i)=>parts[q.s].g.attributes[i];
  function point(q,v,n,u,t,s,gain){
    leaves.push({q,v,n,u,t,s,gain});
    return first+leaves.length-1;
  }
  const oak=uid==='P167'||uid==='P171';
  for(const level of [3,4,5,6]){
    const out=parts.map(()=>[]),pile=out[2],close=level===3,far=level>=5;
    const stride=far?level===5?2:3:1;
    for(let j=0;j<stem.index.count;j+=6*stride)out[0].push(...stem.index.array.subarray(j,j+6));
    for(const arm of spans){
      const count=far?level===5?1:0:3;
      for(let j=0;j<count;j++){
        const x=arm.i+4*j;
        out[1].push(x,x+1,x+2,x,x+2,x+3);
      }
    }
    // Let short laterals along the leader support the young crown.
    // The sockets are actual forks in the first twelve boughs.
    const end=spans.length-1;
    for(let j=level===6?end:end-4;j<=end;j++){
      const root=spans[j].a,high=spans[j].b;
      const ref=shoots.findLast(o=>o.parent===spans[j])??shoots[shoots.length-1];
      const d=high.clone().sub(root);
      const side=new T.Vector3(-d.z,0.,d.x).normalize();
      const up=d.clone().normalize();up.y+=.626;up.normalize();
      const foot=spans[j-1].a.clone().lerp(root,.117);
      const bud=spans[Math.min(j+1,end)].a.clone().lerp(root,.361);
      const seed=fract(j*.1297+.715*root.x);
      const lo=point(ref.pick,foot,up,.5,.012,seed,.816);
      const hi=point(ref.pick,bud,up,.5,.164,seed,.969);
      const reach=root.clone().lerp(high,.269+.174*seed);
      reach.y+=.067+.194*seed;
      const nose=point(ref.pick,reach,up,.5,.956,seed,1.151);
      for(let s=0;s<2;s++){
        const anchor=root.clone().lerp(reach,.469+.118*s);
        anchor.addScaledVector(side,(s?1:-1)*(.351+.192*seed));
        anchor.y+=.223-.344*s;
        const wing=point(ref.pick,anchor,up,s?.931:.069,.437,seed,.924+.159*s);
        pile.push(lo,wing,hi,hi,wing,nose);
      }
    }
    for(let k=0;k<shoots.length;k++){
      const {a,parent,pick:q,seed:s,spread}=shoots[k];
      if(!oak&&level===6&&k%2===1)continue;
      const tip=q.tip.clone(),dir=tip.clone().sub(a);
      const wing=new T.Vector3(-dir.z,0.,dir.x).normalize();
      const base=parent.a.clone().lerp(a,.006);
      const shoulder=a.clone().lerp(tip,.323+.289*s);
      const side=wing.clone().multiplyScalar(spread*(.659+.309*s));
      const lift=dir.length()*(.131+.147*fract(s*5.773));
      const left=shoulder.clone().sub(side),right=shoulder.clone().add(side);
      left.y-=.631*lift;right.y+=.419*lift;
      const up=dir.clone().normalize();up.y+=.897;up.normalize();
      const dark=fract(s*2.479)*.377+.831;
      const i=point(q,base,up,.5,.017,s,dark*.842);
      const h=point(q,tip,up,.5,.981,s,dark*1.163);
      const l=point(q,left,up.clone().addScaledVector(wing,-.497).normalize(),.061,.57,s,dark);
      const r=point(q,right,up.clone().addScaledVector(wing,.434).normalize(),.937,.49,s,dark*1.027);
      pile.push(i,l,h,i,h,r);
      const mid=shoulder.clone();mid.y+=lift;
      const m=point(q,mid,up,.51,.59,s,dark*1.143);
      if(level<6||oak)pile.push(i,m,l);
      if(level<=4){
        // Interior shoots break at the true shoulder, well below the
        // last pair of leaves. Their tips do not form one broad plate.
        pile.push(i,r,m);
        const off=(arm,sign)=>{
          const c=arm.clone().lerp(base,.373);
          const d=c.clone().addScaledVector(wing,sign*spread*(.43+.557*s));
          d.y+=lift*(.923+.429*s);
          const tilt=up.clone().addScaledVector(wing,.437*sign).normalize();
          const root=point(q,c,tilt,.483,.084,s,dark*.831);
          const edge=point(q,arm,tilt,sign>0?.88:.12,.553,s,dark);
          const top=point(q,d,tilt,.5,.911,s,dark*1.23);
          pile.push(root,top,edge);
          if(close||oak&&sign>0)pile.push(i,root,top);
        };
        off(left,-1);off(right,1);
      }
    }
    for(let s=0;s<5;s++){
      const r=deck.all.get(parts[s].key);
      if(!r)continue;
      r.change[level]=out[s].length?new T.Uint32BufferAttribute(out[s],1):null;
    }
  }
  writeTree(g,first,leaves,donor,.329);
}

// Keep each expanding cluster seated on the exact attachment of its
// petiole through both wind poses. Eight-bit local offsets are sufficient
// for a smooth transition once the leaf falls below two pixels.
// Keep an unbroken trunk and a complete hierarchy of supporting branches.
// Spend the same budget by thinning whole summer shoots at their petiole,
// never by retaining one arbitrary triangle of an autumn leaf.
function autumnLine(wood,buds,deck){
  if(wood.length!==2)return;
  const [heart,arms]=wood,bole=deck.all.get(heart.key),limbs=deck.all.get(arms.key);
  if(!bole||!limbs)return;
  const n=arms.g.index.count/3;
  if(n!==6848&&n!==1640)return;
  const deep=n===6848,number=deep?24:15,fans=deep?7:5,order=deep?4:3;
  let at=0;
  const keep=[];
  function collar(sides){
    const a=[at,at+(sides===5?8:4),at+(sides-1)*4];
    for(let i=0;i<3;i++){
      const x=a[i],y=a[(i+1)%3];
      keep.push(x,y,y+3,x,y+3,x+3);
    }
  }
  for(let i=0;i<number;i++){
    collar(5);
    at+=20+(i%3?28:0);
    for(let j=0;j<fans;j++){
      if(deep&&(j===2||j===fans-1))collar(order);
      at+=order*4+(deep?60:24);
    }
  }
  if(at*1.5!==arms.g.index.count)return;
  let trunk=heart.g.index;
  for(let i=1;i<=4;i++)if(i in bole.change)trunk=bole.change[i];
  const stable=new T.Uint16BufferAttribute(keep,1);
  for(let level=5;level<=6;level++){
    limbs.change[level]=stable;
    bole.change[level]=trunk;
  }
  for(const [g,count,key]of buds){
    const row=deck.all.get(key);
    if(!row||count<720)continue;
    let after=g.index;
    for(let level=1;level<=6;level++){
      if(level in row.change)after=row.change[level];
      if(!after||level<4)continue;
      const ix=after.array;
      const kept=[];
      // The same ordering is used on both sides of each distance boundary.
      const every=level===4?13:deep?8:6;
      for(let j=0;j<ix.length;j+=6){
        if(Math.floor(ix[j]/4)%every===2)continue;
        kept.push(ix[j],ix[j+1],ix[j+2],ix[j+3],ix[j+4],ix[j+5]);
      }
      if(ix.length%6===0&&kept.length)row.change[level]=new T.Uint16BufferAttribute(kept,1);
    }
  }
}

function distantFans(twigs,deep,limbs){
  if(!twigs)return;
  // Connected strips use the own middle fold of the donor and the
  // original bent apex. Alternate sides and continue each leader into
  // the next distance range to prevent a one-frame detached tip.
  const all=[[],[],[]];
  let cursor=0;
  for(let j=0;j<limbs;j++){
    const span=deep?(j%3===1?6:5):4;
    const sprays=[];
    for(let k=0;k<span;k++){
      for(let i=0;i<2;i++){
        sprays.push(cursor);cursor+=8;
        if(deep&&(k&1))cursor+=8;
      }
    }
    const end=cursor;cursor+=8;
    const u=fract(j*.38196+.1731),s=Math.floor(u*2);
    const side=sprays[2*(span-1)+s],other=sprays[2*(span-1)+(1-s)];
    const middle=sprays[2*Math.floor(span*.56)+(j%2)];
    function fan(i,level){
      const out=all[level-4];
      out.push(i,i+1,i+4,i,i+4,i+5,i+5,i+4,i+6,i+5,i+6,i+7);
    }
    for(let level=4;level<=6;level++){
      if(!deep&&level===6&&u>.826)continue;
      fan(u<.69?end:side,level);
      if(level===4||(level===5&&u<(deep?.623:.393)))fan(u<.69?side:other,level);
      if(level===4&&u<(deep?.746:.247))fan(u<.37?other:middle,level);
      if(level===4&&u<.172&&deep)fan(middle,level);
    }
  }
  for(let i=0;i<3;i++)twigs.change[i+4]=new T.Uint16BufferAttribute(all[i],1);
}

function autumnBuds(g,count,uid){
  const p=g.attributes.position;
  if(!count||count%4||!p||p.count<count)return;
  const sparse=uid==='P155'||uid==='P163';
  const thin=uid==='P152'||uid==='P164';
  const stems=new T.Int8BufferAttribute(new Int8Array(p.count*4),4,true);
  const stride=uid==='P152'?5:7;
  for(let i=0;i<p.count;i++){
    const root=i<count?i&~3:4*Math.floor((i-count)/stride);
    const x=p.getX(i)-p.getX(root),y=p.getY(i)-p.getY(root),z=p.getZ(i)-p.getZ(root);
    const span=Math.max(.513,Math.abs(x),Math.abs(y),Math.abs(z));
    const scale=1./span;
    stems.setXYZW(i,x*scale,y*scale,z*scale,sparse?.997:thin?.873:.731);
  }
  g.setAttribute('aRachis',stems);
}

function shoots(g,grouped){
  if(g.hasAttribute('aShoot'))return;
  const p=g.attributes.position,coords=new T.Uint8BufferAttribute(new Uint8Array(p.count*4),4,true);
  // The source has a distinct four-corner lozenge per physical shoot. UV
  // coordinates therefore follow the branch, including its wind targets.
  for(let i=0;i+3<p.count;i+=4){
    const s=fract((i+1)*.14644661+p.getX(i)*.345+p.getY(i)*.613+p.getZ(i)*.757);
    const h=grouped?.5:1.;
    coords.setXYZW(i,.5,0.,s,h);
    coords.setXYZW(i+1,1.,.46,s,h);
    coords.setXYZW(i+2,.5,1.,s,h);
    coords.setXYZW(i+3,0.,.46,s,h);
  }
  g.setAttribute('aShoot',coords);
}

const needle=`
   float tip=vShoot.y,side=abs(2.*vShoot.x-1.);
   float seed=vShoot.z;
   float range=1.-smoothstep(101.,198.,length(vViewPosition));
   float ridge=tip-.289*side;
   float rib=sin(ridge*(40.+seed*11.)+seed*7.);
   float fine=1.-smoothstep(.013,.079,fwidth(tip));
   vec2 sprigUv=vec2(.13477+(vShoot.x-.5)*.211,.44336-.405*tip);
   // Sample a slightly wider footprint for minified needles. Reduce the
   // contrast at tiny silhouettes without using the wet-paving alpha channel.
   float thin=smoothstep(.022,.196,max(fwidth(tip),fwidth(vShoot.x)));
   vec4 spray=texture2D(uNeedles,sprigUv,.218+.554*thin);
   float needles=spray.a-.307+.091*seed+rib*(.016+.079*fine);
   float spine=.042+(.114+(.093-.083*thin)*rib)*(1.-tip)-side;
   float margin=max(needles,spine)+.129*(1.-range);
   if(vShoot.w<.316){
     float ridge=1.-side-.616*tip;
     float comb=.49+.223*sin(31.6*tip-9.*side+seed*19.1)+.211*sin(57.*tip-13.*side+seed*7.1);
     float ribTips=.12*(1.-tip)-side;
     float nib=.324+.32*comb+.158*(1.-tip)-side;
     margin=max(ribTips,min(max(margin-.092,nib),ridge+.097*rib));
   }
   vec2 tx=dFdx(vShoot.xy),ty=dFdy(vShoot.xy);
   if(vShoot.w<.651&&uSpecimen>.5&&textureSize(uTracery,0).z>55){
      vec4 real=groveSample(vShoot,true,tx,ty);
      float season=0.969*(1.-smoothstep(.091,.296,max(length(tx),length(ty))));
      float coat=smoothstep(.008,.221,real.a);
      float keel=min(.063-side,.738-tip);
      margin=mix(margin,max(.071*margin+.929*real.a,keel),season);
      diffuseColor.rgb*=mix(vec3(.858),real.rgb,.579*coat);
   }
   float gate=clamp(fwidth(margin)*.72,.036,.291);
   float needleMask=mix(step(0.,margin),smoothstep(-gate,gate,margin),uSprayCoverage);
   if(needleMask<.081)discard;
   float scatter=(1.-smoothstep(.003,.117,margin))*(.27+.73*thin);
   diffuseColor.rgb*=.836+.144*tip+.199*seed+.103*rib*fine+.231*spray.a;
   diffuseColor.rgb+=vec3(.011,.017,.008)*tip;
   float transmission=.083+.089*tip;
`;
const leaf=`
   float tip=vShoot.y,side=abs(2.*vShoot.x-1.);
   float seed=vShoot.z;
   float crown=1.-smoothstep(.55,.85,vShoot.w);
   float fine=1.-smoothstep(.017,.091,fwidth(tip));
   float serration=sin((tip-.33*side)*(34.+seed*16.)+seed*6.);
   float width=sqrt(max(0.,4.*tip*(1.-tip)));
   float margin=width*(.643+.123*seed-.199*crown+serration*(.061+.209*crown)*fine)+.033;
   float visible=1.-smoothstep(25.+69.*crown,69.+148.*crown,length(vViewPosition));
   float border=mix(width*(.804+.116*seed)+.064,margin,visible)-side;
   // The branch and leaf apex stay attached under both wind morphs.
   // Use cutouts only while veins subtend at least a couple of pixels.
   float edgeWear=abs(tip-.46);
   float axial=clamp(1.083+.92*edgeWear+.217*crown,.95,1.814);
   vec2 blade=vec2(.5+(vShoot.x-.5)*axial,tip);
   vec2 px=dFdx(blade),py=dFdy(blade);
   float silver=1.-step(.023,abs(vShoot.w-.882));
   float oak=1.-step(.023,abs(vShoot.w-.941));
   float matureBirch=1.-step(.008,abs(vShoot.w-.835));
   float young=silver+oak+matureBirch;
   float sampled=uSpecimen*(1.-smoothstep(7.+young*4.,21.+young*14.,length(vViewPosition)));
   vec3 patina=vec3(1.);
   if(matureBirch>.5&&sampled>.007){
      // A serrated birch's primary rib and lateral veins are registered
      // to its own rolled margins. The late-season pigment is separate.
      float v=.019+.966*tip;
      vec2 birchUv=vec2(.498+.782*(vShoot.x-.5),v);
      vec3 cuticle=textureGrad(uTracery,vec3(birchUv,48.),.683*px,.683*py).rgb;
      float green=cuticle.g-cuticle.b;
      float wear=smoothstep(.08,.274,green);
      float tissue=clamp((cuticle.g-.353)*5.724,-.318,.944);
      float vein=smoothstep(.018,.47,tissue);
      float outline=green-.111+.043*(1.-fine);
      border=mix(border,outline,sampled);
      float old=.5+.5*sin(seed*17.831);
      vec3 hue=mix(vec3(.759,.989,.647),vec3(1.146,.754,.358),old);
      vec3 plate=hue*(.926+tissue*mix(.493,1.,wear));
      plate+=vein*vec3(.156,.214,.079);
      patina=mix(patina,plate,sampled);
   }else if(sampled>.007){
      float species=min(3.,floor(seed*4.));
      vec4 textureLeaf=lateOctober(species,blade,px,py);
      float contour=textureLeaf.a-.392+.108*(1.-fine);
      border=mix(border,contour,sampled);
      patina=mix(patina,textureLeaf.rgb,sampled*.842);
   }
   if(young>.5){
     float view=1.-smoothstep(21.,51.,length(vViewPosition));
     if(oak>.5){
       // Unequal lobes on either side of the primary vein. Retain the
       // sampled tissue inside and the narrow stalk down to the twig.
       float rib=tip-.091*side+.019*(vShoot.x-.5);
       float lobes=cos(rib*(27.+6.*seed)+6.3*seed);
       float scale=.509+.338*smoothstep(.112,.682,tip);
       float oakEdge=width*scale*(.896+.174*lobes)-side;
       oakEdge=min(oakEdge,tip-.059-.122*side);
       border=mix(border,oakEdge,view);
       patina=mix(patina,vec3(.968,.899,.725),view*(1.-smoothstep(.015,.22,oakEdge))*.37);
     }
     if(matureBirch>.5){
       float edge=width*(.831+.091*serration*fine)-side;
       edge=min(edge,tip-.056-.139*side);
       border=mix(border,min(edge,border+.013),view);
       patina=mix(patina,vec3(1.161,.907,.741),view*(1.-smoothstep(.011,.178,edge))*.184);
     }
     border=max(border,min(mix(.032,.052,matureBirch)-side,.237-tip));
   }
   if(vShoot.w<.39){
     float tuft=sin(21.*tip+side*3.77+6.*seed);
     float shape=width*(.784+.181*tuft)+.083-side;
     float lobes=.176*sin(32.7*tip-13.*side+seed*8.)+.089*cos(57.97*tip+side*16.-seed*3.);
     float edge=width*(.673+.162*tuft+lobes)+.045-side;
     border=max(.065-side,min(min(border+.082,shape),edge));
   }
   vec2 tx=dFdx(vShoot.xy),ty=dFdy(vShoot.xy);
   if(crown>.5&&uSpecimen>.5&&textureSize(uTracery,0).z>55){
      vec4 real=groveSample(vShoot,false,tx,ty);
      float season=0.969*(1.-smoothstep(.082,.247,max(length(tx),length(ty))));
      float coat=smoothstep(.008,.243,real.a);
      float keel=min(.048-side,.729-tip);
      border=mix(border,max(.074*border+.926*real.a,keel),season);
      patina*=mix(vec3(.864),real.rgb,.48*coat);
   }
   float lip=clamp(fwidth(border)*.723,.017,.288);
   float needleMask=mix(step(0.,border),smoothstep(-lip,lip,border),uSprayCoverage);
   if(needleMask<.082)discard;
   float scatter=(1.-fine)*(1.-smoothstep(.0,.254,border));
   float vein=1.-smoothstep(.016,.085,side);
   diffuseColor.rgb*=.933+.301*seed+.229*tip+fine*(.097*serration+.22*vein);
   diffuseColor.rgb+=vec3(.014,.012,.003)*tip;
   diffuseColor.rgb*=patina;
   float transmission=(.092+.084*tip)*(1.+matureBirch*(1.047+.209*seed));
`;
// The earlier climbing plants and shed leaves are already folded solids.
// Register their ribs to the four specimens without flattening the lobes.
const runners=`
   bool wall=vShoot.w<.5;
   vec2 blade=vShoot.xy;
   float seed=vShoot.z;
   float species=min(3.,floor(seed*4.));
   vec2 dx=dFdx(blade),dy=dFdy(blade);
   float detail=uSpecimen*(1.-smoothstep(9.,21.,length(vViewPosition)));
   float rim=abs(blade.x-.5);
   float scatter=.237*rim;
   float transmission=wall?.104:.041;
   if(detail>.015){
      vec4 pattern;
      if(wall){
          vec4 panel=species<.5?vec4(336.,536.,601.,517.):species<1.5?vec4(934.,493.,536.,467.):
                     species<2.5?vec4(320.,1119.,573.,491.):vec4(924.,1123.,615.,509.);
          vec3 avg=species<.5?vec3(60.,82.,31.):species<1.5?vec3(85.,108.,38.):
                   species<2.5?vec3(101.,110.,31.):vec3(77.,93.,49.);
          vec2 scale=vec2(.962,.928)*panel.zw/1254.;
          vec2 st=vec2(panel.x,1254.-panel.y)/1254.+(blade-vec2(.5,.016))*scale;
          pattern=textureGrad(uTracery,vec3(st,46.),dx*scale,dy*scale);
          pattern.rgb=clamp((pattern.rgb*255.+vec3(10.,14.,39.))/(avg+vec3(10.,14.,39.)),vec3(.373),vec3(1.957));
      }else pattern=lateOctober(species,blade,dx,dy);
      if((1.-pattern.a)*smoothstep(.08,.36,rim)*detail>.612)discard;
      // Fade to fresh leaf tissue at the petiole, keeping the stalk attached.
      diffuseColor.rgb*=mix(vec3(1.),pattern.rgb,.866*detail*smoothstep(.11,.58,pattern.a));
   }
   if(wall){
      diffuseColor.rgb*=vec3(1.134,1.234,1.019)*(.931+seed*.242);
      diffuseColor.rgb+=vec3(.011,.016,.003);
   }
`;
const rush=`
   float tip=vShoot.y,side=abs(2.*vShoot.x-1.);
   float seed=vShoot.z;
   float stem=1.-step(.26,vShoot.w);
   vec3 rush=vec3(.097,.107,.033);
   vec3 straw=vec3(.229,.143,.044);
   float dry=smoothstep(-.037,.054,diffuseColor.r-diffuseColor.g+.032*(seed-.5));
   vec3 colour=mix(rush,straw,dry);
   float rib=1.-smoothstep(.03,.172,side);
   float growth=smoothstep(.01,1.,tip);
   vec3 pigment=mix(diffuseColor.rgb*1.31,colour,.46);
   float grain=.86+.287*seed+.136*rib-.112*side*side;
   pigment*=grain*(.735+.79*growth);
   float foot=1.-smoothstep(.071,.43,tip);
   pigment=mix(pigment,vec3(.102,.072,.035)*(.892+.247*seed),foot*.715);
   pigment+=growth*growth*vec3(.037,.026,.006);
   // Heath and rushes share some of the same materials.
   diffuseColor.rgb=mix(diffuseColor.rgb*(.921+.325*tip+.268*seed)+vec3(.012,.015,.004),pigment,stem);
   if(stem<.5){
     float ripple=sin((tip-.234*side)*(27.+17.*seed)+seed*6.);
     float edge=sqrt(max(0.,4.*tip*(1.-tip)))*(.556+.154*seed+.073*ripple)+.033;
     if(side>edge)discard;
     diffuseColor.rgb*=.89+.23*rib+.097*ripple;
   }
   float margin=length(vCampus.xz-vec2(-186.5,-64.1));
   float underPines=1.-smoothstep(13.,26.,margin);
   float ringShelter=underPines*(1.-smoothstep(-185.75,-177.,vCampus.x));
   diffuseColor.rgb*=mix(vec3(1.),vec3(.727,.752,.801),underPines)+vec3(.185,.175,.142)*ringShelter;
   float transmission=mix(.113+.091*growth,.143+.203*growth,stem)*(1.-.471*underPines+.288*ringShelter);
   float scatter=0.;
`;
const plumes=`
// Keep the narrow portion at the attachment and the end of the leader.
// Quadrants are stored bottom-up in layer 55. Each original sample begins
// at its own cut end. Derivatives follow the unfurled geometry.
vec4 groveSample(vec4 shoot, bool evergreen, vec2 dx, vec2 dy) {
  float seed=shoot.z,t=shoot.y;
  float right=step(.51,fract(seed*3.671+.354));
  float hinge=evergreen?mix(.469,.506,right):mix(.478,.484,right);
  float crown=evergreen?mix(.595,.501,right):mix(.511,.517,right);
  float root=evergreen?.032:.028;
  float side=(shoot.x-.5)*(seed>.507?1.:-1.);
  float curve=.19*side*side*(seed-.5);
  float taper=mix(.823,.987,smoothstep(.043,.33,t));
  float lobe=mix(.72,.984,fract(seed*9.31));
  vec2 st=vec2(mix(hinge,crown,t)+side*taper+.17*(seed-.5)*sin(t*3.1416),root+t*lobe+curve);
  vec2 uv=.5*(clamp(st,vec2(.022),vec2(.976))+vec2(right,evergreen?1.:0.));
  vec4 tap=textureGrad(uTracery,vec3(uv,55.),.373*dx,.373*dy);
  float sideTip=1.-smoothstep(.135,.44,abs(side));
  float bole=.023+.024*max(0.,.6-t);
  float stem=(1.-smoothstep(.37*bole,bole,abs(side)))*(1.-smoothstep(.084,.713,t));
  vec3 hue=tap.rgb/max(.086,tap.a);
  vec3 avg=evergreen?mix(vec3(.39,.344,.204),vec3(.38,.389,.282),right):mix(vec3(.541,.367,.216),vec3(.609,.484,.236),right);
  vec3 pigment=clamp(hue/avg,.41,1.71);
  float gathering=smoothstep(.012,.096,max(length(dx),length(dy)));
  float edge=1.-smoothstep(.866,.996,t)*(1.-sideTip);
  float gap=max(stem,tap.a*edge)-mix(.186,.121,gathering);
  gap=min(gap,min(min(st.x,1.-st.x),.99-st.y)*3.);
  return vec4(pigment,gap);
}
`;
function surface(m,kind,stock){
  const crop=kind==='pine'||kind==='leaf';
  const gate=crop?packetCoverage(m):null;
  const prior=m.onBeforeCompile,base=m.customProgramCacheKey();
  const code=kind==='runners'?runners:kind==='rush'?rush:kind==='pine'?needle:leaf;
  m.customProgramCacheKey=()=>base+'.understorey.'+kind;
  m.onBeforeCompile=(s,r)=>{
    prior.call(m,s,r);
    s.vertexShader='attribute vec4 aShoot; centroid varying vec4 vShoot;\n'+s.vertexShader
      .replace('#include <project_vertex>',`
        vShoot=aShoot;
        #ifdef USE_INSTANCING
          vShoot.z=fract(aShoot.z+dot(instanceMatrix[3].xz,vec2(.3073,.1791)));
        #endif
        #include <project_vertex>
      `);
    if(kind==='leaf'){
      s.vertexShader='attribute vec4 aRachis;\n'+s.vertexShader.replace('#include <project_vertex>',`
        #ifdef USE_INSTANCING
          float depth=length(cameraPosition-instanceMatrix[3].xyz);
          float thin=smoothstep(.76,.996,aRachis.w);
          float gather=.378*smoothstep(8.,31.,depth)
                      +.516*smoothstep(27.,83.,depth)
                      +1.17*smoothstep(77.,229.,depth);
          float shootScale=(.914+.114*thin)*(.822+.267*vShoot.z);
          gather+=.622*smoothstep(15.,44.,depth)*(1.-smoothstep(86.,218.,depth));
          transformed+=aRachis.xyz*(.513*gather*shootScale);
        #endif
        #include <project_vertex>
      `);
    }
    if(crop){
       s.uniforms.uSprayCoverage=gate;
       s.fragmentShader='uniform float uSprayCoverage;\n'+s.fragmentShader.replace('#include <opaque_fragment>','#include <opaque_fragment>\n gl_FragColor.a=needleMask;');
    }
    if(kind==='leaf'||kind==='runners')s.fragmentShader='uniform highp sampler2DArray uTracery; uniform float uSpecimen;\n'+autumnSkin+s.fragmentShader;
    if(crop){
       if(kind==='pine')s.fragmentShader='uniform highp sampler2DArray uTracery;uniform float uSpecimen;\n'+s.fragmentShader;
       s.fragmentShader=s.fragmentShader.replace('void main() {',plumes+'\nvoid main() {');
    }
    if(kind==='pine'){
      s.uniforms.uNeedles={value:stock};
      s.fragmentShader='uniform sampler2D uNeedles;\n'+s.fragmentShader;
    }
    s.fragmentShader='centroid varying vec4 vShoot;\n'+s.fragmentShader
      .replace('#include <alphatest_fragment>','#include <alphatest_fragment>\n'+code)
      .replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        vec3 lightThrough=mat3(viewMatrix)*normalize(vec3(-.46,.36,-.81));
        float reverseLight=clamp(-dot(normal,lightThrough),.0,1.);
        float lift=transmission*(.797+.439*reverseLight)*(.57+.43*vGi.w);
        vec3 skylight=vec3(.023,.029,.027)*scatter*(.42+.58*reverseLight)*(.57+.43*vGi.w);
        reflectedLight.indirectDiffuse+=(material.diffuseContribution*vec3(1.,.908,.697)*lift+skylight)*clamp(uLuminance,.36,1.27);
        ${kind==='leaf'?`
        float halo=max(.0,dot(-normalize(vViewPosition),lightThrough));
        float autumn=smoothstep(6.,29.,length(vViewPosition))*(1.-crown);
        vec3 glow=sqrt(max(vec3(.002),material.diffuseContribution))*vec3(.849,.663,.422);
        float lowSun=.052+.108*reverseLight+.12*halo*halo;
        reflectedLight.indirectDiffuse+=glow*(autumn*lowSun*1.54*(.52+.48*vGi.w)*clamp(uLuminance,.36,1.27));
        if(matureBirch>.5){
          float glare=max(0.,dot(-normalize(vViewPosition),lightThrough));
          float honey=.023+.097*reverseLight+.153*glare*glare;
          vec3 scatterHue=sqrt(max(vec3(.003),material.diffuseContribution))*vec3(1.,.688,.271);
          reflectedLight.indirectDiffuse+=scatterHue*honey*(.644+.351*vGi.w)*clamp(uLuminance,.36,1.27);
        }`:''}
      `);
  };
  m.needsUpdate=true;
}

// The March litter source stores seven triangles per leaf. Their downward
// faces sampled very little of the sky at the drain. Keep their contact
// points and LOD indices, soften the fold and light the visible upper face.
function MarchLitter(zone){
  // Rigid offsets in 0.1 mm (Y) and mm (Z), measured after folding.
  const runnel={
    195238148:[-63,0],196078081:[-37,0],196188206:[-50,0],196858126:[-54,0],201978174:[-61,0],204768146:[-37,0],
    278088042:[-64,0],345788009:[-21,0],293567979:[-125,0],376168073:[-34,0],363358035:[-39,0],179668010:[-149,0],
    154937924:[-155,0],321471820:[-63,12],319501760:[-45,0],35271963:[51,0],116401969:[17,0],217642028:[-120,0],
    214962020:[-127,0],474631989:[41,0],365861968:[24,0],196938131:[-77,0],204948300:[-71,0],278138146:[-57,0],
    293387985:[11,0],360877986:[27,0],317837976:[-131,0],364648018:[-129,0],155688012:[-73,0],53751832:[-68,0],
    54481893:[-52,0],144861875:[-48,0],146601769:[-63,0],294381936:[-54,0],297061853:[-44,0],345271766:[-70,0],
    161372017:[-97,0],466862029:[-41,0],36231972:[70,0],7432016:[-114,0],344802030:[-119,0],365391991:[50,0],
    195778170:[-69,0],320488268:[-41,-52],321038136:[-40,0],317958303:[170,0],350948061:[-39,0],345837967:[-138,0],
    319177938:[-25,0],180838087:[-58,0],333368002:[-123,0],364908030:[-20,0],296928019:[36,0],52981845:[-33,0],
    143861817:[-73,0],145261875:[-41,0],220211735:[-81,0],233411987:[-35,0],394381919:[-66,0],215102059:[-93,0],
    344331942:[4,0],476871982:[57,0],195958184:[-65,0],318428207:[-35,0],318478138:[-40,0],350498170:[-62,0],
    291997983:[-81,0],179158043:[-51,0],305358001:[-152,0],53711801:[-59,0],144111814:[-57,0],218561899:[-25,0],
    219101743:[-71,0],227311863:[-42,0],345321896:[-39,0],343431810:[-66,0],232411991:[-22,0],444542011:[-125,0],
    394352027:[-94,0],116011949:[28,0],115362013:[-38,0],218491951:[71,0],344282054:[-138,0],475412067:[-23,0],
    205208177:[-55,0],277048169:[-66,-8],279578097:[-69,0],318298071:[23,0],333497984:[-151,0],364408009:[-149,0],
    52351968:[-48,0],146681898:[-41,0],229621840:[-51,0],294641799:[-50,0],320821817:[-80,0],467151958:[-41,0],
    466371963:[-59,0],218291901:[68,0],344641931:[-22,0],476431923:[27,0],250492047:[-122,0],203808194:[-66,0],
    318518135:[-34,0],351568126:[-45,0],351638102:[-31,0],351728132:[-63,0],117788077:[26,0],118867998:[-64,0],
    157188015:[-57,0],305728045:[27,0],304597979:[17,0],226811930:[-38,0],229891809:[-52,0],226611834:[-43,0],
    228281812:[-38,0],293531777:[-23,0],295701883:[-24,0],295641873:[-36,0],320231947:[-74,0],319051811:[-57,0],
    343741832:[-58,0],344761832:[-73,0],445642056:[-60,0],116662013:[-31,0],204088118:[-48,0],277778177:[-56,0],
    353358213:[-30,0],293607982:[-146,0],294568009:[16,0],334327954:[-134,0],334018050:[25,0],360617990:[-157,0],
    52171865:[-68,0],55131935:[-55,0],145701947:[-23,0],219721762:[-57,0],227951854:[-51,0],295701774:[-35,0],
    321851916:[-49,0],319811786:[-57,61],33761971:[64,0],6001977:[14,0],199311932:[-53,0],216872000:[14,0],
    216191978:[53,0],363232012:[39,0],506051908:[-23,0],505151967:[-26,0],504661987:[-47,0],505472008:[-143,0],
    202848106:[-51,0],278198172:[-50,0],277808056:[-65,0],318548109:[-32,0],350098095:[-60,0],345218048:[17,0],
    116717955:[-137,0],156588056:[-46,0],220581836:[-31,0],221731773:[-69,0],218561930:[-37,0],345201736:[-80,37],
    345361808:[-50,0],233401999:[-57,0],233691997:[-40,0],444981957:[-47,0],157402013:[-78,0],199612017:[-101,0],
    136608565:[-31,0],138768171:[42,0],139048097:[61,0],131698109:[139,0],138018205:[51,0],139568286:[357,0],
    136948235:[132,0],135218278:[145,0],199718738:[-29,-77],201128668:[-23,0],199868638:[-36,0],200928653:[0,-36],
    200938682:[-23,0],200198290:[353,0],199288024:[95,0],198978196:[109,0],204658142:[118,0],265558700:[-21,-18],
    267028014:[137,0],268298151:[163,0],267438277:[158,0],267438091:[145,0],268398206:[156,0],266686710:[102,0],
    255306947:[-20,0],331028217:[58,0],332888155:[128,0],333478295:[370,0],330568290:[73,-5],326978259:[66,0],
    318506294:[54,0],324196742:[38,0],327136547:[200,0],400628177:[132,0],399788392:[365,0],7138408:[-33,0],
    6848431:[-37,0],55441374:[0,26],57691332:[0,87],57321331:[-32,7],51951599:[394,0],56332047:[49,0],
    59321789:[43,0],56431822:[92,0],54581709:[140,0],122871365:[-26,0],122501280:[0,110],122731294:[-30,0],
    122731747:[45,0],126701834:[61,0],201991349:[-27,0],204751873:[79,0],197871647:[395,0],201811649:[372,0],
    252121313:[-36,0],254971347:[0,13],254081328:[-28,0],255201592:[384,0],256521728:[335,0],259243150:[53,0],
    262043603:[43,0],254802925:[84,0],255563545:[84,0],319251299:[-23,50],321531386:[-20,0],322681740:[46,0],
    317031878:[62,0],317521938:[36,0],395931330:[-28,0],396231837:[56,0],402321632:[377,0],398761893:[85,0],
    396231855:[41,0],399631723:[116,0],397561879:[60,0],460741351:[-20,0],460931395:[-21,0],459051361:[-24,0],
    458861690:[109,0],456161745:[361,0],459231725:[363,0],9031604:[-30,0],4551533:[-31,0],6411612:[-25,0],
    513911633:[-27,0],136408682:[0,-50],137748707:[-35,0],137718680:[-31,-11],133428709:[-28,0],132968327:[375,0],
    136008153:[153,0],133478262:[322,0],133708298:[140,0],137848162:[158,0],199398696:[0,-56],201238242:[127,0],
    264728569:[-33,0],266678636:[-24,0],264908689:[0,-43],266648700:[0,-5],261398109:[29,0],266318099:[150,0],
    264828343:[363,0],261986521:[183,0],333598713:[-24,-114],331378573:[-29,0],331718644:[-33,0],332128092:[109,0],
    322666526:[184,0],396208636:[-20,0],396808595:[-29,0],398248647:[-22,0],400578331:[94,-26],395548293:[120,0],
    394168191:[123,0],7948407:[-26,0],513998373:[-36,0],514068390:[-28,0],56821289:[-25,69],56591323:[-29,0],
    59241397:[-37,0],57561907:[84,0],62201965:[22,0],55511740:[118,0],56531622:[363,0],121221319:[0,26],
    122391812:[73,0],121411694:[357,0],127843266:[50,0],126903228:[35,0],125273065:[51,0],201461344:[0,27],
    200571408:[-33,0],202761892:[85,0],198391719:[345,0],256391607:[368,0],251661761:[83,0],254541811:[79,0],
    252681752:[74,0],254591724:[60,0],318171268:[0,6],318811989:[39,0],317941810:[56,0],326033876:[64,0],
    397361350:[0,7],396692031:[74,0],392711690:[363,0],403691906:[94,0],401201637:[369,0],458591861:[131,0],
    462561686:[353,0],462981914:[125,0],461941767:[136,0],9121592:[-25,0],514191563:[-24,0],513171534:[-30,0],
    136028678:[0,-15],139568444:[380,0],129896995:[-25,0],198528711:[-34,0],266788698:[0,-71],265328681:[-21,0],
    267508173:[154,0],269328085:[176,0],269668071:[148,0],251096214:[84,0],254146529:[206,0],256726637:[11,0],
    332248630:[-28,-70],331798672:[-29,0],332398133:[125,0],332788040:[121,0],332998332:[115,-11],334098120:[128,0],
    400638202:[121,0],395988118:[122,0],394827952:[-37,0],6818400:[-23,0],514088378:[-26,0],61721878:[46,0],
    53351757:[122,45],59801928:[50,0],123811356:[-24,25],117861836:[130,0],119541789:[137,0],121461978:[159,0],
    122071816:[138,0],122091764:[67,0],123561651:[368,0],118291899:[143,0],128093616:[34,0],131423257:[103,0],
    130663287:[99,0],201041617:[396,0],202131787:[76,0],203871705:[85,0],255581372:[-22,0],253401345:[-33,5],
    252341673:[99,15],254771816:[91,0],252911939:[97,0],258281816:[177,0],251261762:[71,0],318711312:[-29,0],
    319161623:[371,0],322391959:[46,0],398641291:[-33,0],399411818:[91,0],461721376:[-21,0],459581823:[120,0],
    462281696:[388,0],457351899:[109,0],461961856:[118,0],456883154:[86,0],135828626:[-25,0],136228641:[-31,0],
    134988592:[-36,0],134416343:[-32,0],198898685:[0,-34],205398177:[140,0],201828294:[371,0],196488079:[86,0],
    201778244:[121,0],198918308:[354,0],202948308:[377,0],198798275:[120,0],199168166:[119,0],197788240:[134,0],
    267208645:[-21,0],268168621:[-29,0],269088258:[163,0],266568387:[385,0],263606666:[16,0],265196796:[38,0],
    331298718:[0,-93],331148650:[-27,-49],332318636:[0,-72],331258019:[46,0],334798055:[142,0],331486527:[198,0],
    396738645:[-21,0],396408127:[128,0],396338352:[94,-32],7208427:[-21,0],3948429:[-22,0],59001562:[367,0],
    121351333:[0,86],120001339:[-29,0],119041710:[132,0],125881728:[46,20],125321613:[394,0],198371323:[-32,0],
    201492043:[71,0],253651341:[-23,22],250721563:[395,0],255871797:[57,0],257561807:[187,0],265493402:[128,0],
    319131413:[-21,0],320221403:[-30,0],317951705:[342,0],318391995:[47,0],316421737:[150,0],322111885:[53,0],
    319311937:[54,0],322153119:[31,0],321952918:[47,0],398501333:[0,49],393081696:[57,0],400271671:[363,0],
    399121784:[56,0],460591309:[-29,0],460631334:[-30,82],459161739:[137,9],459463130:[94,0],453763470:[60,0],
    458803356:[110,0],4471623:[-31,0],7761592:[-23,0],8091545:[-36,0],513591561:[-37,0],136248711:[0,-29],
    137588180:[94,0],136568280:[357,0],133757029:[-34,0],130946400:[-38,0],200218673:[-23,0],198998143:[103,0],
    269548264:[168,0],264238440:[370,0],332938629:[-37,0],333028642:[0,-52],327588341:[35,-40],337198293:[360,0],
    330428348:[43,-28],325236669:[146,0],397468636:[-27,0],396238637:[-24,-47],393968239:[98,0],395008167:[135,0],
    395038194:[108,0],4638448:[-23,0],7458348:[-29,0],5868389:[-430,-69],4598413:[-29,0],512558450:[-28,0],
    59641632:[395,0],54681786:[123,0],55221842:[99,0],138943120:[32,0],128883773:[26,0],199481367:[-30,0],
    199581342:[-33,0],198971779:[42,0],204701680:[98,16],197831760:[73,0],198381840:[92,0],194571851:[85,0],
    252001311:[0,19],251711398:[-29,0],255681703:[68,47],261053510:[67,0],318661262:[-37,0],318591334:[0,15],
    321601338:[168,0],322171343:[137,0],317801610:[381,0],318471640:[394,0],323551811:[52,0],398551374:[-37,0],
    396631864:[58,0],463621790:[129,0],460441704:[143,0],460541738:[119,0],452493020:[43,0],455763340:[102,0],
    5531640:[-264,39],514501646:[-333,34],515131602:[-30,0],136158213:[164,0],136537962:[-29,0],129106795:[-25,0],
    133046459:[6,0],197278718:[261,0],199558690:[-28,0],200798655:[-20,0],201478693:[0,-123],199708153:[106,0],
    267958624:[-35,0],267888271:[340,0],258926855:[17,0],258186617:[192,0],328328157:[38,0],327808096:[34,0],
    334368123:[137,0],325546864:[-29,0],399648672:[0,-11],395277990:[-24,0],400418161:[130,0],397658230:[136,0],
    398438219:[144,0],395808315:[100,0],397178225:[113,0],6838429:[-33,0],511528448:[-37,0],511708391:[-36,0],
    54901402:[-25,0],57851313:[-29,94],60441861:[49,0],55041742:[107,0],121191730:[139,0],116081890:[133,0],
    124001881:[58,0],122561654:[42,39],122041771:[54,0],200791352:[-32,0],198511298:[-32,97],199171378:[-26,0],
    199211358:[-33,0],253801290:[0,45],252891337:[0,78],256611790:[139,0],251691858:[76,0],257833249:[28,0],
    261642957:[29,0],256883214:[34,0],259443765:[74,0],320641261:[-32,2],320341371:[0,28],316171579:[383,0],
    321833221:[83,0],325332939:[16,0],397351307:[0,30],397271800:[65,0],401811803:[87,0],394501827:[85,0],
    457651800:[118,0],462911755:[116,0],456143236:[101,0],459623423:[103,0],455503142:[78,0],7891644:[-25,0],
    511631667:[-21,0],512541623:[-35,0],134948676:[-32,0],137418677:[-37,0],130668030:[168,0],132287127:[-36,0],
    198728613:[0,-120],200708675:[0,-52],197788298:[113,0],202998357:[368,0],267528630:[-35,0],264058673:[-32,0],
    267638212:[165,0],264788273:[353,0],264408168:[122,0],261616183:[20,0],338208123:[113,0],332098210:[150,0],
    331308193:[75,0],317376775:[13,0],332646833:[-34,0],397208724:[-29,-91],396358667:[-28,0],397148564:[-33,0],
    396968110:[113,0],396648269:[110,0],6148391:[-21,0],512808422:[-29,0],56841360:[-31,0],59361790:[51,0],
    56221843:[98,0],57931821:[34,0],120501333:[-23,0],123171391:[-22,0],117371606:[387,0],121361633:[376,0],
    138372995:[65,0],136953083:[63,0],197431915:[91,0],200561847:[91,0],255021671:[370,0],254771884:[71,0],
    256083854:[46,0],318371357:[-25,0],321541541:[372,0],316071912:[141,0],323573546:[76,0],322713594:[83,0],
    399081368:[-20,0],399651349:[-31,0],399661803:[111,0],395031824:[68,0],459191403:[0,31],460041799:[119,0],
    456083917:[75,0],5171610:[-35,0],514931672:[-310,7],515381573:[-21,0],511201540:[-24,0],138268370:[372,0],
    134058264:[131,0],139378074:[53,0],132558203:[140,0],201338727:[-21,-53],198738689:[0,-118],200078331:[389,0],
    201768217:[124,0],204808285:[332,0],198748100:[88,0],264638726:[0,-102],268598303:[379,0],269698446:[366,0],
    264208175:[119,0],334288674:[-29,0],396528712:[-36,0],4898439:[-37,0],512668439:[-29,0],57941324:[-29,0],
    56621410:[-34,0],58911311:[-37,0],55911879:[106,0],122971350:[-25,0],122551287:[0,43],121461413:[-25,0],
    119541786:[154,0],134603098:[45,0],200461291:[-22,0],200381741:[345,0],205051978:[68,0],200631633:[391,0],
    200631698:[79,0],202171937:[58,0],197041887:[111,0],254321295:[-25,56],250841830:[75,0],258581728:[174,36],
    263993510:[147,0],320151680:[371,0],316891908:[106,0],316191563:[396,0],318001636:[392,0],328013619:[38,0],
    396261294:[-21,0],398111981:[89,0],396751669:[382,0],461131396:[-26,0],458921381:[-21,0],460121761:[127,0],
    458221873:[112,0],460501540:[366,0],456491775:[124,0],453983352:[75,0],460253479:[73,0],511771605:[-36,0],
    513781592:[-20,0],
  };
  const corners=[0,1,2,7,2,3,4,7,4,5,6,7,6,0,7];
  const pigment=[.879,1.053,.934,.972,.825,.942,1.084,1.149];
  const unique=[0,1,2,5,6,9,10,3];
  const shades=[];
  const u0=[.5,.978,.817,.81,.51,.132,.009,.5];
  const v0=[0,.369,.607,.74,1.,.662,.363,.501];
  const batch=new Set();
  for(const node of zone.group.children){
    if(!/^M009[012345]$/.test(node.userData.uid))continue;
    node.traverse(o=>{
      if(!o.isMesh||!o.material.name.includes('March leaf'))return;
      const g=o.geometry;
      if(g.userData.marchLitter)return;
      const {position:p,normal:n,color:c,_light:l}=g.attributes;
      if(!p||!n||!c||!l||p.count%15)return;
      let adjusted=0;
      const shoot=new T.Uint8BufferAttribute(new Uint8Array(p.count*4),4,true);
      for(let i=0;i<p.count;i+=15){
        const fallen=Math.abs(p.getY(i)-54.)<.142;
        const phase=fract(p.getX(i)*6.363+p.getZ(i)*11.32+p.getY(i)*3.54);
        for(let a=0;a<15;a++){
          const corner=corners[a];
          shoot.setXYZW(i+a,u0[corner],v0[corner],phase,fallen?1:0);
        }
        if(!fallen)continue;
        const bed=(node.userData.uid==='M0092'||node.userData.uid==='M0094')
          ?runnel[Math.round((p.getX(i)+10)*1000)*10000+Math.round((p.getZ(i)-30)*1000)]:null;
        let floor=Infinity;
        for(const u of unique)floor=Math.min(floor,p.getY(i+u));
        const age=fract(p.getX(i)*11.371+p.getZ(i)*7.091+i*.01832);
        const hue=fract(p.getZ(i)*5.863+p.getX(i)*17.113);
        const light=.289+.058*age;
        const tone=.822+.376*age;
        for(let k=0;k<8;k++){
          const j=i+unique[k];
          const cast=k===7?.017:k===0||k===4?-.009:0.;
          const stain=tone*pigment[k];
          const y=floor+(p.getY(j)-floor)*(.496+.297*hue);
          const r=(.723*c.getX(j)+.109+.077*hue)*stain;
          const green=(.905*c.getY(j)+.043+.016*(1.-hue))*stain;
          const b=(.782*c.getZ(j)+.011)*stain;
          const nx=n.getX(j)*.496,nz=n.getZ(j)*.496;
          const ny=Math.sign(n.getY(j))*Math.sqrt(Math.max(.001,1.-nx*nx-nz*nz));
          shades[k]=[y,r,green,b,nx,ny,nz,Math.max(l.getX(j),light+cast),
                      Math.max(l.getY(j),light-.019+cast),Math.max(l.getZ(j),light-.046+cast),
                      Math.max(l.getW(j),.481+.189*age+cast*2.)];
        }
        for(let k=0;k<15;k++){
          const j=i+k,a=shades[corners[k]];
          if(bed){p.setY(j,a[0]+bed[0]*.0001);p.setZ(j,p.getZ(j)+bed[1]*.001)}
          else p.setY(j,a[0]);
          c.setXYZ(j,a[1],a[2],a[3]);n.setXYZ(j,a[4],a[5],a[6]);
          l.setXYZW(j,a[7],a[8],a[9],a[10]);
        }
        adjusted++;
      }
      if(adjusted)for(const a of [p,n,c,l])a.needsUpdate=true;
      g.setAttribute('aShoot',shoot);
      g.userData.marchLitter=p.count/15;
      batch.add(o.material);
    });
  }
  for(const m of batch)surface(m,'runners');
}

export function understorey(zone,deck){
  if(zone.id==='I07')return lendingWheel(zone);
  if(zone.id==='L12')return nursery(zone,deck);
  if(zone.id==='C14')return MarchLitter(zone);
  if(zone.id!=='L08'&&zone.id!=='L09')return;
  const materials=new Map();
  const stock=Array.from(zone.materials).find(m=>m.name.includes('pine_tree_01')&&m.map)?.map;
  for(const node of zone.group.children){
    const {uid,sourceName=''}=node.userData;
    if(!uid?.startsWith('P'))continue;
    const isRush=sourceName.includes('Meadow · rush')||sourceName.includes('Braes · sedges');
    const grouped=sourceName.includes('native pinewood')||sourceName.includes('Upland tree line');
    let i=0;const blades=[],boughs=[],crowns=[],buds=[],line=[];
    const firCrown=/^P(16[5-9]|17[0-3])$/.test(uid);
    let bole=null,fir=null,stub=null;
    node.traverse(o=>{
      if(!o.isMesh)return;
      const key=deck.nodes[uid]+':'+i++,m=o.material,g=o.geometry;
      if(uid==='P152'||uid==='P164'||uid==='P159')boughs.push({key,g});
      if(firCrown)crowns.push({key,g});
      if(i<=2&&/^P(147|150|152|155|159|162|163|164)$/.test(uid))line.push({key,g});
      if(uid==='P152'&&i===2)birchRind(m);
      if(zone.id==='L08'&&i===1)bole={key,g};
      if(zone.id==='L08'&&i===2&&m.name.includes('broken branch'))stub={key,g};
      if(zone.id==='L08'&&m.map&&m.name.includes('pine_tree_01')){
        fir={key,g};materials.set(m,'spray');
        return;
      }
      if(!isRush&&!m.name.startsWith('Loch · Canopy '))return;
      if(isRush)blades.push({key,g});
      else {
        shoots(g,grouped);
        if(/^P(147|150|152|155|159|162|163|164)$/.test(uid))buds.push([g,g.attributes.position.count,key]);
      }
      const pine=stock&&/Canopy 0[012]\./.test(m.name);
      materials.set(m,zone.id==='L09'?'rush':pine?'pine':'leaf');
    });
    if(crowns.length)treeline(crowns,deck,uid);
    if(blades.length)grass(blades,deck);
    if(boughs.length)woodlandBoughs(boughs,deck,uid);
    if(buds.length)autumnLine(line,buds,deck);
    for(const [g,count]of buds)if(!g.hasAttribute('aRachis'))autumnBuds(g,count,uid);
    if(fir)seatedFirs(bole,fir,stub,deck,sourceName.includes('Larch · Deep wood'));
  }
  for(const [m,kind]of materials){
    if(kind==='spray')firCuticles(m);
    else surface(m,kind,stock);
  }
}
