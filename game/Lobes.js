// Form a shallow folded leaf on the original four surveyed corners. The
// attachment point, lamina tip, margin and both wind keys have one owner.
import * as T from 'three';
const kinds=new Set(['P147','P150','P155','P162','P163']);
const fract=n=>n-Math.floor(n);

// A stem ends in a tiny three-sided tube. Each edge gets the same two
// bends, so the cut end is still attached to its parent and every root can
// be sampled on the actual centreline under both flex and lag.
function branchTips(g,key,deck){
  const src=g.attributes,pos=src.position,faces=g.index;
  const deep=pos.count===13696;
  if(!deep&&pos.count!==3280)return;
  const count=pos.count,locations=[];
  let at=0;
  for(let j=0;j<(deep?24:15);j++){
    at+=20+(j%3?28:0);
    for(let b=0;b<(deep?7:5);b++){
      at+=deep?16:12;
      for(let h=0;h<(deep?5:2);h++){
         locations.push(at);at+=12;
      }
    }
  }
  const row=deck.all.get(key);
  if(at!==count||!row||faces.count!==count*1.5)return;
  const size=count+locations.length*6,parts={};
  for(const [name,a] of Object.entries(src)){
     const packed=a.isInterleavedBufferAttribute;
     const buf=packed?a.data.array:a.array;
     const dst=new buf.constructor(a.itemSize*size);
     if(packed){
        for(let i=0,j=a.offset;i<count;i++,j+=a.data.stride)
          for(let k=0;k<a.itemSize;k++)dst[i*a.itemSize+k]=buf[j+k];
     }else dst.set(buf);
     parts[name]=new T.BufferAttribute(dst,a.itemSize,a.normalized);
  }
  const p=parts.position,n=parts.normal;
  const wind=['_flex','_lag'];
  const point=new T.Vector3(),normal=new T.Vector3();
  const newIx=new Uint16Array(faces.count+locations.length*36);
  let prev=0,iv=0,ex=count;
  const lines=[];
  function centre(a,i){
    const q=new T.Vector3();
    for(let j=0;j<3;j++)q.add(point.fromBufferAttribute(a,i+4*j));
    return q.multiplyScalar(1/3);
  }
  for(const start of locations){
    const j=start*1.5;
    newIx.set(faces.array.subarray(prev,j),iv);iv+=j-prev;prev=j+18;
    const origin=centre(pos,start),tip=centre(pos,start+3);
    const d=tip.clone().sub(origin),inv=1/Math.max(.000001,d.lengthSq());
    const seed=fract(start*.017433+tip.y*.69+origin.z*.03);
    const bend=new T.Vector3(-d.z,.03*d.x,d.x);
    if(bend.lengthSq()<1e-6)bend.set(d.y,.0,-d.x);
    bend.normalize().multiplyScalar(Math.min(.043,d.length()*.063)*(.543+seed)*(seed>.52?1:-1));
    bend.y+=d.length()*(.031+.03*seed);
    const lean=bend.clone().multiplyScalar(.784+.779*fract(seed*7.11));
    lean.y-=.034*d.length()*fract(start*.769);
    const branch={origin,d,inv,bend,lean,wind:wind.map(name=>[centre(parts[name],start),centre(parts[name],start+3)])};
    lines.push(branch);
    for(let ring=0;ring<2;ring++){
      const offset=ring===0?bend:lean;
      const w=(ring+1)/3;
      for(let k=0;k<3;k++){
        const lo=start+4*k,hi=lo+3,to=ex+ring*3+k;
        for(const a of Object.values(parts)){
          const arr=a.array,s=a.itemSize;
          for(let c=0;c<s;c++)arr[to*s+c]=(1-w)*arr[lo*s+c]+w*arr[hi*s+c];
        }
        normal.fromBufferAttribute(p,to).sub(origin).addScaledVector(d,-w);
        const r=normal.length();
        normal.normalize();
        // Leave the junctions stationary. Thicken the live bark slightly
        // before it tapers to the original dormant tip.
        point.fromBufferAttribute(p,to).add(offset).addScaledVector(normal,.21*r);
        p.setXYZ(to,point.x,point.y,point.z);
        n.setXYZ(to,normal.x,normal.y,normal.z);
        for(let c=0;c<wind.length;c++){
          point.lerpVectors(...branch.wind[c],w);
          parts[wind[c]].setXYZ(to,point.x,point.y,point.z);
        }
        if(ring===0){
          const next=ex+(k+1)%3;
          newIx.set([lo,lo+1,next,lo,next,to,to,next,next+3,to,next+3,to+3,to+3,next+3,hi-1,to+3,hi-1,hi],iv);
          iv+=18;
        }
      }
    }
    ex+=6;
  }
  newIx.set(faces.array.subarray(prev),iv);
  if(!(1 in row.change))row.change[1]=faces;
  row.change[0]=new T.BufferAttribute(newIx,1);
  for(const [name,a] of Object.entries(parts))g.setAttribute(name,a);
  if(g.morphAttributes.position)g.morphAttributes.position=[parts._flex,parts._lag];
  g.computeBoundingBox();g.computeBoundingSphere();
  return lines;
}

function expand(part,key,deck,birch,tips){
  const p=part.attributes.position,n=p.count;
  if(n%4||!n||part.index.count!==n*1.5||part.hasAttribute('aRachis'))return;
  const row=deck.all.get(key);
  if(!row||row.len*3!==part.index.count)return;
  const pieces=n/4,count=n+pieces*7;
  const attrs={};
  for(const [name,source] of Object.entries(part.attributes)){
    const a=source.isInterleavedBufferAttribute?source.data.array:source.array;
    const size=source.itemSize;
    const v=new a.constructor(count*size);
    if(source.isInterleavedBufferAttribute){
      for(let i=0,j=source.offset;i<n;i++,j+=source.data.stride)
        for(let c=0;c<size;c++)v[i*size+c]=a[j+c];
    }else v.set(a);
    attrs[name]=new T.BufferAttribute(v,size,source.normalized);
  }
  const blade=attrs.aShoot=new T.Uint8BufferAttribute(new Uint8Array(count*4),4,true);
  const rachis=attrs.aRachis=new T.Int8BufferAttribute(new Int8Array(count*4),4,true);
  const v=attrs.position,nor=attrs.normal;
  const at=new T.Vector3(),tip=at.clone(),side=at.clone(),normal=at.clone(),q=at.clone(),u=at.clone();
  const ix=new Uint16Array(pieces*36);
  // New points sit on the two side arcs and the midrib. Transfer flex,
  // lag and precomputed incident light along the same parent edge.
  const edges=[0,1,.36, 0,3,.36, 1,2,.53, 3,2,.53, 0,2,.16, 0,2,.46, 0,2,.742];
  for(const [name,b] of Object.entries(attrs)){
    if(name==='position'||name==='normal'||name==='aShoot'||name==='aRachis')continue;
    const a=b.array,w=b.itemSize;
    let offset=n*w;
    for(let j=0;j<pieces;j++){
      const i=j*4;
      for(let e=0;e<edges.length;e+=3){
        const p=(i+edges[e])*w,q=(i+edges[e+1])*w,f=edges[e+2];
        for(let c=0;c<w;c++)a[offset++]=a[p+c]*(1.-f)+a[q+c]*f;
      }
    }
  }
  let cursor=0,seated=0;
  let seed=.5,size=.5,twist=0.,width=.43,axis=1;
  function set(k,s,t,amount){
     const curl=t*.268*(t+seed)+.096*t*s*twist;
     const ridge=amount*(Math.abs(s)*(.267+.379*seed)+curl);
     q.copy(tip).multiplyScalar(t).addScaledVector(side,s).addScaledVector(normal,size*ridge);
     rachis.setXYZW(k,q.x/.513,q.y/.513,q.z/.513,birch?.997:.731);
     v.setXYZ(k,at.x+q.x,at.y+q.y,at.z+q.z);
     u.copy(normal).addScaledVector(side,(-.453-.243*seed)*s/size);
     u.addScaledVector(tip,-t*axis*(.093+.127*twist));u.normalize();
     nor.setXYZ(k,u.x,u.y,u.z);
     blade.setXYZW(k,.5+s*width,t,seed,birch?.835:.941);
  }
  for(let j=0;j<pieces;j++){
    const a=j*4,b=a+1,c=a+2,d=a+3,i=n+7*j;
    at.fromBufferAttribute(v,a);tip.fromBufferAttribute(v,c).sub(at);
    side.fromBufferAttribute(v,b).sub(q.fromBufferAttribute(v,d)).multiplyScalar(.5);
    normal.crossVectors(side,tip).normalize();
    size=Math.max(.001,side.length());axis=1./Math.max(.001,tip.length());
    seed=fract((a+1)*.14644661+at.x*.345+at.y*.613+at.z*.757);
    twist=fract(j*.191+seed*17.8)-.5;
    if(tips&&tips.length){
      let best=.000357,branch,position;
      // The survey records consecutive petioles in the same sequence
      // as their parent shoots, skipping a few dormant ends.
      const lo=Math.max(0,cursor-1),hi=Math.min(tips.length,cursor+33);
      for(let h=lo;h<hi;h++){
        const arm=tips[h];
        q.copy(at).sub(arm.origin);
        const t=q.dot(arm.d)*arm.inv;
        if(t<.246||t>1.026)continue;
        const dd=q.addScaledVector(arm.d,-t).lengthSq();
        if(dd<best){best=dd;cursor=h;position=Math.min(t,1);branch=arm}
      }
      if(branch){
        const t=position,w=t*3;
        const first=Math.max(0,1-Math.abs(w-1)),second=Math.max(0,1-Math.abs(w-2));
        at.copy(branch.origin).addScaledVector(branch.d,t)
          .addScaledVector(branch.bend,first).addScaledVector(branch.lean,second);
        // Preserve each leaf's relative motion, adding only the
        // displacement shared with the supporting twig at its heel.
        for(let h=0;h<2;h++){
          const path=branch.wind[h],delta=h===0?attrs._flex:attrs._lag;
          q.lerpVectors(path[0],path[1],t).sub(u.fromBufferAttribute(delta,a));
          for(let j=0;j<11;j++){
            const k=j<4?a+j:i+j-4;
            delta.setXYZ(k,delta.getX(k)+q.x,delta.getY(k)+q.y,delta.getZ(k)+q.z);
          }
        }
        seated++;
      }
    }
    width=birch?.468:.447;
    set(a,0,0,0);
    set(b,1.,.46,.823);set(c,0.,1.,.897);set(d,-1.,.46,.917);
    const lo=.152+.04*seed,hi=.747+.078*twist;
    set(i,.564+.117*twist,lo,1.);set(i+1,-.632+.103*twist,lo,1.);
    set(i+2,birch?.622:.834,hi,1.);set(i+3,birch?-.584:-.783,hi,1.);
    set(i+4,0.,lo,1.);set(i+5,0.,.46,1.);set(i+6,0.,hi,1.);
    ix.set([a,i,i+4,a,i+4,i+1, i,b,i+5,i,i+5,i+4,i+4,i+5,d,i+4,d,i+1,
      b,i+2,i+6,b,i+6,i+5,i+5,i+6,i+3,i+5,i+3,d,i+2,c,i+6,i+6,c,i+3],36*j);
  }
  part.userData.seated=[seated,pieces];
  if(!(1 in row.change))row.change[1]=part.index;
  row.change[0]=new T.BufferAttribute(ix,1);
  for(const [name,a]of Object.entries(attrs))part.setAttribute(name,a);
  if(part.morphAttributes.position)part.morphAttributes.position=[attrs._flex,attrs._lag];
  part.computeBoundingBox();part.computeBoundingSphere();
}
export async function growLimbs(zone,deck,streamed){
  if(zone.id!=='L08'||deck.shell)return;
  let start=performance.now();
  for(const node of zone.group.children){
    const id=node.userData.uid;
    if(!kinds.has(id))continue;
    const parts=[];
    node.traverse(o=>{if(o.isMesh)parts.push(o)});
    const tips=branchTips(parts[1].geometry,deck.nodes[id]+':1',deck);
    for(let j=2;j<parts.length;j++){
      if(!parts[j].material.name.startsWith('Loch · Canopy '))continue;
      if(streamed&&performance.now()-start>1.475){
         await new Promise(requestAnimationFrame);
         start=performance.now();
      }
      expand(parts[j].geometry,deck.nodes[id]+':'+j,deck,id==='P155'||id==='P163',tips);
    }
  }
}
