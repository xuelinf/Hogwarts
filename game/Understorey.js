import * as T from 'three';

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
  return ivyPiers.map(([,axis,depth,centres])=>{
    const plane=axis==='x'?'z':'x';
    const bounds=centres.map(x=>{
      const local='(vCampus.'+axis+'-('+x.toFixed(4)+'))';
      return 'if(abs('+local+')<1.54){ivyCell='+(slot++)+'.0;ivyU='+local+';}';
    });
    return 'if(abs(vCampus.'+plane+'-('+depth.toFixed(4)+'))<.731){'+bounds.join('else ')+'}';
  }).join('\n');
}

// UV.y is signed distance from the attached petiole. Only the wall creepers
// use tiles 3..6. No additional draw or sampler is needed for leaf cuticles,
// the branching vein tissue and the projected ambient shadows on stone.
export const ivyPigment=`
   if(layer==35. && vWeave.x>3. && vWeave.x<7. && abs(vWeave.y-.396)<.512){
      float form=floor(vWeave.x)-3.;
      vec2 panel=vec2(mod(form,2.),floor(.5*form));
      vec2 blade=vec2(fract(vWeave.x),vWeave.y+.106);
      vec2 skin=texture(uTracery,vec3((panel+blade)*.5,43.)).rg;
      float fade=smoothstep(.08,.46,fwidth(blade.y)+.63*fwidth(blade.x));
      if(skin.g<mix(.349,.084,fade))discard;
      float wear=1.-smoothstep(.493,.835,skin.g+.234*fade);
      float sap=clamp((skin.r-.533)*2.45,0.,1.);
      vec3 wax=vec3(.731,.859,.716)*(.446+1.27*skin.r);
      wax+=vec3(.719,.527,.413)*sap;
      wax*=mix(vec3(1.),vec3(1.32,.897,.653),wear);
      dye=mix(wax,dye,.074+.207*fade);
   }
   if(layer==4. && abs(vCampus.y-57.102)<3.14 && dot(vViewPosition,vViewPosition)<676.){
      float ivyCell=-1.,ivyU=0.;
      ${receiverLookup()}
      if(ivyCell>=0.){
          vec2 cell=vec2(mod(ivyCell,8.),floor(ivyCell*.125));
          vec2 st=vec2(.5+ivyU/3.25,(vCampus.y-53.855)/6.5);
          float ambient=texture(uTracery,vec3((cell+st)*vec2(.125,.25),43.)).b;
          float nearWall=1.-smoothstep(12.,25.9,length(vViewPosition));
          dye*=1.-vec3(.446,.389,.367)*ambient*nearWall;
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
// The low birch on the woodland path is the original P152 prototype.
// Its lower boughs are built from consecutive rings in two materials. Keep
// their measured attachment points, resample the axes and reconnect each
// leaf by projection onto its own twig before the instances are batched.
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

function birch(parts,deck){
  if(parts.length!==5)return;
  const [bole,wood,...leaves]=parts;
  if(bole.g.attributes.position.count!==1030||wood.g.attributes.position.count!==13696||
     parts.some(({g})=>!g.attributes._lag||!g.attributes._flex||
       Object.values(g.attributes).some(a=>a.isInterleavedBufferAttribute)))return;
  const trunk=branchSurface(bole,550,deck),twigs=branchSurface(wood,4800,deck),ends=[];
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
    for(let s=0;s<=segments;s++){
      const t=s/segments;
      curve.push(root.clone().addScaledVector(d,t).addScaledVector(lift,-.48*t)
                 .addScaledVector(bow,4*t*(1.-t)));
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
          const v=curve[s].clone().addScaledVector(spoke,thin*(1.-.086*Math.sin(t*3.14)));
          p.setXYZ(k,v.x,v.y,v.z);
          const normal=spoke.normalize().lerp(vec(n,k),.181).normalize();
          n.setXYZ(k,normal.x,normal.y,normal.z);
          if(surface===twigs){
            const tint=1.19+.204*thin+.115*t;
            attrs.color.setXYZ(k,attrs.color.getX(k)*tint,attrs.color.getY(k)*tint,attrs.color.getZ(k)*tint);
          }
        }
        if(s)tri.push(prior[0],prior[1],row[1],prior[0],row[1],row[0]);
        prior=row;
      }
    }
  }
  // The two halves of each main bough use the same derivative at the
  // elbow. Side branches grow from the new surface including at the fork.
  const limbs=8,first=1030-24*5*4,body=trunk.index.length-24*5*6;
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
    for(let k=0;k<7;k++){
      const q=offshoot(k?b:a,4,4,j*7+k,.768);
      for(let l=0;l<5;l++)ends.push(offshoot(q,3,2,j*35+k*5+l,.73));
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
    const s=branchSurface(part,matches.length*4,deck);
    const {attrs,extra,tri}=s;
    for(let j=0;j<matches.length;j++){
      const i=4*j,{base,leg,t}=matches[j],tip=vec(p,i+2).sub(vec(p,i));
      const side=vec(p,i+1).sub(vec(p,i+3)).multiplyScalar(.5);
      const normal=vec(s.source.normal,i),size=side.length();
      const seed=s.source.aShoot.getZ(i);
      const lower=.147+.041*seed,upper=.681+.082*seed;
      const ia=extra(i,i+1,lower/.43),ib=extra(i,i+3,lower/.43);
      const ic=extra(i+1,i+2,(upper-.43)/.57),id=extra(i+3,i+2,(upper-.43)/.57);
      function put(k,t,f){
        const v=base.clone().addScaledVector(tip,t).addScaledVector(side,f);
        v.addScaledVector(normal,size*(.246*Math.abs(f)-t*t*(.143+.401*seed)));
        attrs.position.setXYZ(k,v.x,v.y,v.z);
        const n=normal.clone().addScaledVector(side,-f*.364/Math.max(.001,size)).normalize();
        attrs.normal.setXYZ(k,n.x,n.y,n.z);
        attrs.aShoot.setXYZW(k,.5+.383*f,t,seed,1.);
      }
      put(i,0.,0.);put(ia,lower,.619);put(ib,lower,-.631);
      put(i+1,.419,.973);put(i+3,.449,-.939);
      put(ic,upper,.616);put(id,upper,-.592);put(i+2,1.,0.);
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
      tri.push(i,ia,ib,ia,i+1,i+3,ia,i+3,ib,i+1,ic,id,i+1,id,i+3,ic,i+2,id);
    }
    s.finish(matches.length*6);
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

// Add small, out-of-plane flushes to the existing needle mesh. Each
// attachment follows a real growth point and has its own twist, camber,
// lighting and two wind displacements. The distant index lists stay intact.
function newFlushes(foliage,twigs,flushes,motions){
  if(!twigs||!flushes.length)return;
  const src=foliage.attributes,start=src.position.count,attrs={};
  const count=start+6*flushes.length,near=[],middle=[];
  for(const [k,a]of Object.entries(src)){
    const copy=new T.BufferAttribute(new a.array.constructor(count*a.itemSize),a.itemSize,a.normalized);
    copy.array.set(a.array);attrs[k]=copy;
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
function seatedFirs(wood,needles,stub,deck){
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
  function flush(base,ray,wind,source,seed,age,mid){
    if(ray.lengthSq()<.01)return;
    flushes.push({base,ray,wind,source,seed,age,mid});
  }
  // Lower deadwood is not an array of identical long black cones. Retain
  // the dry fans and snapped ends, lift a few live shoots only where the
  // crown starts, and seat the old lateral stub on the adjusted crook.
  const oldCount=deep?27:18,lower=start-(deep?40:16)*oldCount;
  const wet=stub?.g.attributes.position;
  const line=center(p,start,4).y;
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
      shiftRing(first,6,root,crook,root,knee,.926);
    }
    shiftRing(last,4,crook,tip,knee,next,.882);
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
  for(let k=0;k<10;k++){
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
        base=knee.clone().lerp(end,start);
        wind=M.map((x,l)=>x.clone().lerp(Z[l],start));
        ray.multiplyScalar(rem*1.054);
        ray.y+=.063+.039*tumbled;
      }else{
        const size=ray.length();
        ray.applyAxisAngle(upright,.768*(roll-.5));
        ray.y+=size*(.636*(tumbled-.5)+.112*f+.103*up);
        ray.normalize().multiplyScalar(size*(.733+.412*s)*(1.+.071*bare));
      }
      const length=ray.length(),axis=ray.clone().normalize();
      const bow=length*(.133*Math.cos(theta*1.374)-.024);
      const dip=tangent.clone().multiplyScalar(length*.096*Math.sin(theta*1.633));
      dip.y=bow;
      const side=vec(q,i+4).sub(vec(q,i+5));
      side.addScaledVector(axis,-axis.dot(side));
      if(side.lengthSq()<1.e-7)side.copy(tangent);
      side.normalize().applyAxisAngle(axis,1.349*(tumbled-.5));
      const width=(.268+.104*roll+.039*f)*length*(1.+.051*bare);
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
      const root=t<.5?a.clone().lerp(knee,u):knee.clone().lerp(end,u);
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
      const socket=knee.clone().lerp(end,t);
      const wind=M.map((x,l)=>x.clone().lerp(Z[l],t));
      const ray=twig.clone().multiplyScalar(.381+.519*w);
      ray.addScaledVector(tangent,(k%2?-1:1)*(.395+.778*fract(s*5.381)));
      ray.y+=k<2?.342+.736*s:(.243-s)*1.37;
      const growth=1.+bare*(k===0?.127:k<3?.378:.169);
      ray.normalize().multiplyScalar(Math.min(1.18,(.164+.402*Math.sqrt(reach))*(.628+.683*w)*growth));
      flush(socket,ray,wind,donor,s,.391+.272*w+.316*f,k===0||k===1&&s>.384||k===2&&s>.293);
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
  for(let level=1;level<=4;level++){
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
}

function firCuticles(m){
  const prior=m.onBeforeCompile,key=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>key+'.pine.whorl.2';
  m.onBeforeCompile=(s,r)=>{
    prior.call(m,s,r);
    s.vertexShader='attribute vec4 aWhorl;attribute vec2 aBud;centroid varying vec3 vBud;\n'+s.vertexShader
      .replace('#include <project_vertex>',`
        vBud=vec3(aBud,aWhorl.w);
        #ifdef USE_INSTANCING
          float span=length(cameraPosition.xz-instanceMatrix[3].xz);
          float gather=smoothstep(63.,107.,span);
          float collar=1.-aWhorl.w;
          transformed+=aWhorl.xyz*(gather*collar*collar);
          vBud.x=fract(aBud.x+dot(instanceMatrix[3].xz,vec2(.3291,.5136)));
        #endif
        // Shorten the bare part of the photographed rachis, vary its
        // attack angle, and keep normal and colour maps registered.
        float progress=aWhorl.w;
        float flank=progress*(1.-progress);
        vMapUv.x+=.067*(vBud.x-.5)*flank;
        vMapUv.y-=.40625*flank*(.317+.362*vBud.x);
        #ifdef USE_NORMALMAP
          vNormalMapUv=vMapUv;
        #endif
        #include <project_vertex>
      `);
    // The real alpha is retained on the outer margin of each spray. Only
    // the lower midrib gets a coverage floor, letting individual bud tips
    // and the gaps between them finish the silhouette against the sky.
    s.fragmentShader='centroid varying vec3 vBud;\n'+s.fragmentShader;
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
        float t=clamp(vBud.z,0.,1.);
        float lateral=(vMapUv.x-.134765625)*9.4814815;
        float px=max(fwidth(t),.359*fwidth(lateral));
        float blur=smoothstep(.023,.197,px);
        vec4 fir=texture2D(map,vMapUv,.057+.498*blur);
        float arc=.078*sin(6.342*t)-.058*t;
        float off=abs(lateral-arc*(1.-.56*blur));
        float extent=.069+.109*blur-.033*t;
        float stem=(1.-smoothstep(.54*extent,extent+.014,off))*(1.-smoothstep(.526,.802,t));
        float leafAlpha=fir.a;
        float silhouette=.116+.523*smoothstep(.122,.428,t)-.586*smoothstep(.713,.997,t);
        float fill=1.-smoothstep(.643*silhouette,silhouette+.033,off);
        float edge=1.-smoothstep(.813,.986,t)*smoothstep(.513,.896,off);
        float alpha=max(stem,max(leafAlpha,.459*fill*blur)*edge);
        if(alpha<.363-.073*blur)discard;
        vec3 twig=vec3(.119,.084,.051);
        vec3 needle=max(fir.rgb/max(.486,leafAlpha),vec3(.028,.047,.023));
        vec3 sap=mix(twig,needle,smoothstep(.02,.412,leafAlpha));
        vec3 growth=mix(vec3(.781,.846,.721),vec3(1.303,1.218,.946),vBud.y);
        diffuseColor.rgb*=sap*growth*(.916+.135*t+.111*(vBud.x-.5));
      `).replace('#include <alphatest_fragment>','')
      .replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        float reverse=clamp(-dot(normal,mat3(viewMatrix)*normalize(vec3(-.46,.36,-.81))),0.,1.);
        float duskLight=(.183+.191*reverse)*(.513+.487*vGi.w)*clamp(uLuminance,.37,1.2);
        vec3 hazeNeedles=vec3(.012,.017,.013)*(.34+.66*vBud.y)*(.47+.53*t);
        reflectedLight.indirectDiffuse+=(material.diffuseContribution*vec3(.951,1.,.793)+hazeNeedles)*duskLight;
        reflectedLight.indirectSpecular*=.78-.418*blur;
        reflectedLight.directSpecular*=.74-.468*blur;
      `);
  };
  m.needsUpdate=true;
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
   float margin=max(needles,spine)+.366*(1.-range);
   if(margin<0.)discard;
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
   float border=mix(1.06,margin,visible)-side;
   if(border<0.)discard;
   float scatter=(1.-fine)*(1.-smoothstep(.0,.254,border));
   float vein=1.-smoothstep(.016,.085,side);
   diffuseColor.rgb*=.933+.301*seed+.229*tip+fine*(.097*serration+.22*vein);
   diffuseColor.rgb+=vec3(.014,.012,.003)*tip;
   float transmission=.092+.084*tip;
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
   diffuseColor.rgb*=mix(vec3(1.),vec3(.727,.752,.801),underPines);
   float transmission=mix(.113+.091*growth,.143+.203*growth,stem)*(1.-.471*underPines);
   float scatter=0.;
`;
function surface(m,kind,stock){
  const prior=m.onBeforeCompile,base=m.customProgramCacheKey();
  const code=kind==='rush'?rush:kind==='pine'?needle:leaf;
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
      `);
  };
  m.needsUpdate=true;
}

// The March litter source stores seven triangles per leaf. Their downward
// faces sampled very little of the sky at the drain. Keep their contact
// points and LOD indices, soften the fold and light the visible upper face.
function MarchLitter(zone){
  const corners=[0,1,2,7,2,3,4,7,4,5,6,7,6,0,7];
  const pigment=[.879,1.053,.934,.972,.825,.942,1.084,1.149];
  const unique=[0,1,2,5,6,9,10,3];
  const shades=[];
  for(const node of zone.group.children){
    if(!/^M009[2345]$/.test(node.userData.uid))continue;
    node.traverse(o=>{
      if(!o.isMesh||!o.material.name.includes('March leaf'))return;
      const g=o.geometry;
      if(g.userData.marchLitter)return;
      const {position:p,normal:n,color:c,_light:l}=g.attributes;
      if(!p||!n||!c||!l||p.count%15)return;
      let adjusted=0;
      for(let i=0;i<p.count;i+=15){
        if(Math.abs(p.getY(i)-54.)>.142)continue;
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
          p.setY(j,a[0]);c.setXYZ(j,a[1],a[2],a[3]);n.setXYZ(j,a[4],a[5],a[6]);
          l.setXYZW(j,a[7],a[8],a[9],a[10]);
        }
        adjusted++;
      }
      if(adjusted){
        for(const a of [p,n,c,l])a.needsUpdate=true;
        g.userData.marchLitter=adjusted;
      }
    });
  }
}

export function understorey(zone,deck){
  if(zone.id==='C14')return MarchLitter(zone);
  if(zone.id!=='L08'&&zone.id!=='L09')return;
  const materials=new Map();
  const stock=Array.from(zone.materials).find(m=>m.name.includes('pine_tree_01')&&m.map)?.map;
  for(const node of zone.group.children){
    const {uid,sourceName=''}=node.userData;
    if(!uid?.startsWith('P'))continue;
    const isRush=sourceName.includes('Meadow · rush')||sourceName.includes('Braes · sedges');
    const grouped=sourceName.includes('native pinewood')||sourceName.includes('Upland tree line');
    let i=0;const blades=[],boughs=[];
    let bole=null,fir=null,stub=null;
    node.traverse(o=>{
      if(!o.isMesh)return;
      const key=deck.nodes[uid]+':'+i++,m=o.material,g=o.geometry;
      if(uid==='P152')boughs.push({key,g});
      if(zone.id==='L08'&&i===1)bole={key,g};
      if(zone.id==='L08'&&i===2&&m.name.includes('broken branch'))stub={key,g};
      if(zone.id==='L08'&&m.map&&m.name.includes('pine_tree_01')){
        fir={key,g};materials.set(m,'spray');
        return;
      }
      if(!isRush&&!m.name.startsWith('Loch · Canopy '))return;
      if(isRush)blades.push({key,g});
      else shoots(g,grouped);
      const pine=stock&&/Canopy 0[012]\./.test(m.name);
      materials.set(m,zone.id==='L09'?'rush':pine?'pine':'leaf');
    });
    if(blades.length)grass(blades,deck);
    if(boughs.length)birch(boughs,deck);
    if(fir)seatedFirs(bole,fir,stub,deck);
  }
  for(const [m,kind]of materials){
    if(kind==='spray')firCuticles(m);
    else surface(m,kind,stock);
  }
}
