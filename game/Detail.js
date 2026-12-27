import * as T from 'three';
import {cutBack} from './Foundations.js';
import {waterWorn} from './Scree.js';
import {readCressets} from './Cressets.js';
import {supper} from './Service.js';
import {groupPigments} from './Herbarium.js';
import {understorey} from './Understorey.js';
import {readTowpath,bindTowpath} from './Towpath.js';
import {exposureFields} from './Glen.js';
import {Masonry} from './Masonry.js';
import {streaming} from './Resources.js';
import {Screen,throughDoor} from './Screen.js';
import {spaceAt} from '../src/Views.js';
import {readTapers,bindTapers} from './Tapers.js';
import {MeshoptDecoder} from '../vendor/meshoptimizer/meshopt_decoder.mjs';
const ranges={
  court:[3.4,11,27,55,108,185],room:[1.85,4.1,8.6,17,34,64],
  plants:[3,8,17,32,60,104],canopy:[12,29,60,104,172,290],
  cliff:[6,18,45,95,185,360],candle:[1,2.4,3.8,5.6,7.2,17],
};
const vec=new T.Vector3();
function level(row,d){
  if(!row)return 0;
  const s=ranges[row.kind];if(!s)return 0;
  let j=6;while(j>0&&d<s[j-1])j--;
  return j;
}
function part(g,index){
  const geo=new T.BufferGeometry();
  geo.attributes={...g.attributes};geo.morphAttributes={...g.morphAttributes};
  geo.morphTargetsRelative=g.morphTargetsRelative;
  geo.boundingBox=g.boundingBox?.clone();geo.boundingSphere=g.boundingSphere?.clone();
  geo.setIndex(index);
  return geo;
}
// Share the source vertex arrays. Only the triangle order and culling boxes
// differ, so a horizon tile and a trail meet on their exact original corners.
async function ridges(campus){
  const [r,fields]=await Promise.all([fetch(campus.url('levels/ridges.bin')),exposureFields(campus)]);
  if(!r.ok)throw Error('山地分区数据不可用');
  const bin=await r.arrayBuffer(),n=new DataView(bin).getUint32(0,true);
  const parts=JSON.parse(new TextDecoder().decode(new Uint8Array(bin,4,n)));
  const tiles={};
  await Promise.all(Object.entries(parts).map(async([i,[start,bytes,count,blocks]])=>{
    const raw=await MeshoptDecoder.decodeGltfBufferAsync(count,4,new Uint8Array(bin,4+n+start,bytes),'INDICES');
    const a=new Uint32Array(raw.buffer,raw.byteOffset,count);
    let j=0;
    tiles[i]=blocks.map(([len,lo,hi,cap,peaks])=>{
      const index=a.subarray(j,j+len);j+=len;
      // Authored after foundation cuts and highland uplift. Keep older
      // surveys compatible without dropping any tile or changing its LOD.
      return {index:new T.BufferAttribute(index,1),bounds:new T.Box3(new T.Vector3(...lo),new T.Vector3(...hi)),cap,peaks};
    });
    if(j!==count)throw Error('地形块索引不完整');
  }));
  return {tiles,fields,nodes:{},all:new Map()};
}
async function fetchIndices(campus,key){
  const r=await fetch(campus.url('levels/'+key+'.lod'));
  if(!r.ok)throw Error('精度数据不可用 '+key);
  const buf=await r.arrayBuffer();const n=new DataView(buf).getUint32(0,true);
  const {nodes,meshes}=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,n)));
  const turns=key==='C04'?await fetch(campus.url('navigation/turns.json')).then(r=>r.json()):null;
  const all=new Map();
  for(const [k,[kind,len,levels]] of Object.entries(meshes)){
    const change={};
    for(const [l,start,bytes,count] of levels){
      if(!count){change[l]=null;continue}
      const b=new Uint32Array(count);
      MeshoptDecoder.decodeIndexSequence(new Uint8Array(b.buffer),count,4,new Uint8Array(buf,n+4+start,bytes));
      change[l]=new T.BufferAttribute(b,1);
    }
    all.set(k,{kind,len,change});
  }
  return {nodes,all,turns,towpath:key==='L03'?await readTowpath(campus):null};
}
function links(deck,uid,i,g){
  if(uid==='M0037'&&deck.turns?.[i]&&!g.userData.stairUpdated){
    for(const key of ['position','normal','tangent']){
      const a=g.getAttribute(key);if(!a)continue;
      const x=key==='position'?-54.11:0,z=key==='position'?-54.925:0;
      for(const j of deck.turns[i]){
        const u=a.getX(j)-x,v=a.getZ(j)-z;
        a.setX(j,x+v);a.setZ(j,z-u);
      }
      a.needsUpdate=true;
    }
    g.computeBoundingBox();g.computeBoundingSphere();g.userData.stairUpdated=true;
  }
  const row=deck.all.get(deck.nodes[uid]+':'+i);
  if(!row||g.userData.dynamicSurface)return null;
  if(g.index.count!==row.len*3)throw Error('精度数据与模型不符 '+uid+'/'+i);
  const ix=[row.change[0]??g.index];
  for(let j=1;j<=6;++j)ix[j]=j in row.change?row.change[j]:ix[j-1];
  return {kind:row.kind,ix};
}
// Some props use the terrain shader without a painted terrain tint. These
// exported the fallback RGB bytes (22,24,28) into a normalized 16-bit stream.
// Restore an unpainted slate tint for those vertices only. Retain their 4K
// diffuse, normal, roughness, baked occlusion, and all painted cliff colours.
function pebble(mesh,id,uid){
  if(id==='L03'&&mesh.material.name.startsWith('Roads · loose slate')){
    const g=mesh.geometry;if(g.userData.stained)return;
    const c=g.attributes.color,f=g.attributes._surface;
    for(let j=0;j<c.count;j++){
       const k=.861+.085*Math.sin(g.attributes.position.getX(j)*102.+.52*j);
       const veining=.018+.022*(g.attributes.normal.getY(j)*.5+.5);
       c.setXYZ(j,c.getX(j)*k+veining*1.06,c.getY(j)*k+veining,c.getZ(j)*k+veining*.91);
       f.setX(j,.723+.065*Math.sin(4.637*j));
    }
    c.needsUpdate=f.needsUpdate=true;g.userData.stained=true;
  }

}
function slate(mesh,id){
  if(!['L02','L15','L16','dL02','dL16'].includes(id)||
     mesh.material.name!=='Loch · Graphite, split quartz and bracken')return;
  const g=mesh.geometry,c=g.attributes.color;
  if(!c||!c.normalized||g.userData.slateRepaired)return;
  let fixed=0;
  for(let j=0;j<c.count;j++){
    if(c.array[j*c.itemSize]!==22||c.array[j*c.itemSize+1]!==24||c.array[j*c.itemSize+2]!==28)continue;
    c.setXYZ(j,.37,.39,.4);fixed++;
  }
  if(fixed)c.needsUpdate=true;
  g.userData.slateRepaired=fixed;
}
function gardenBed(a,source){
   if(!source)return null;
   const p=source.array;
   let n=0;
   const dest=new p.constructor(p.length);
   for(let u=0;u<p.length;u+=3){
      const i=p[u],j=p[u+1],k=p[u+2];
      const x=a.getX(i)+a.getX(j)+a.getX(k);
      const z=a.getZ(i)+a.getZ(j)+a.getZ(k);
      if(x>252&&x<318&&Math.abs(z)<15)continue;
      dest[n++]=i;dest[n++]=j;dest[n++]=k;
   }
   return new T.BufferAttribute(dest.subarray(0,n),1);
}
function bounds(g){
  if(!g.boundingBox)g.computeBoundingBox();
  if(!g.boundingSphere)g.computeBoundingSphere();
}
// A visitor looking through a single open arch only needs the fraction of the
// landscape that projects through it. The four clip planes contain the whole
// rectangular opening. Interior structure is never clipped by these planes.
const openings=[[-47.3,3.72,63.4],[26.7,4.18,63.2]].map(([z,r,h])=>
  new T.Box3(new T.Vector3(-27-r,53.45,z-.24),new T.Vector3(-27+r,h,z+.24)));
function aperture(p,clip){
  if(p.y<53.5||p.y>62.5||p.z< -46.8||p.z>25.65)return null;
  if(!(p.z>=16&&Math.abs(p.x+27)<2.55)&&spaceAt(p)!=='grand')return null;
  const a=clip.intersectsBox(openings[0]),b=clip.intersectsBox(openings[1]);
  if(a===b)return null;
  const {min:lo,max:hi}=openings[a?0:1];
  const z=(lo.z+hi.z)*.5,d=z-p.z;
  const add=(x,y,k)=>new T.Plane(new T.Vector3(x,y,k),-x*p.x-y*p.y-k*p.z).normalize();
  return [...clip.planes,add(1,0,(p.x-lo.x)/d),add(-1,0,(hi.x-p.x)/d),
    add(0,1,(p.y-lo.y)/d),add(0,-1,(hi.y-p.y)/d),new T.Plane(new T.Vector3(0,0,Math.sign(d)),-Math.sign(d)*(z-Math.sign(d)*.8))];
}
function visible(box,planes){
  const a=box.min,b=box.max;
  for(let j=0;j<planes.length;j++){
    const plane=planes[j],n=plane.normal;
    if((n.x>0?b.x:a.x)*n.x+(n.y>0?b.y:a.y)*n.y+(n.z>0?b.z:a.z)*n.z+plane.constant<0)return false;
  }
  return true;
}
// One stream for matching botanical profiles. Different species, poses,
 // material lists or meshoptimizer LOD decks never share instance data.
// Mature specimens in house six use the same surveyed plinths as these
// nursery pots. The latter remain available outside the room's draw range.
const conservatory={P364:[68,69,70],P365:[65],P367:[89,90,91],P368:[63],
  P369:[54,55],P370:[55,56],P371:[59,60],P373:[69,70],P374:[67,68]};
// A tighter cylinder for the second, terrain-only rejection test. Derive
// the extents once per species. Each row covers all distance tiers, both
// wind poses at their largest recorded weights and the full petiole spill.
function treeCaps(entry,wind) {
  const items=entry.items;
  let low=Infinity,high=-Infinity,radius=0;
  for(const {o} of items){
    if(!o.matrixWorld.elements.every((v,i)=>v===(i%5===0?1:0)))return;
    const g=o.geometry,{position:p,_flex:f,_lag:l,aRachis:stem}=g.attributes;
    if(g.morphAttributes.position&&!(g.morphTargetsRelative&&f&&l))return;
    for(let i=0;i<p.count;i++){
      const x=Math.abs(p.getX(i))+(f?wind*(Math.abs(f.getX(i))+Math.abs(l.getX(i))):0)+(stem?1.61*Math.abs(stem.getX(i)):0);
      const z=Math.abs(p.getZ(i))+(f?wind*(Math.abs(f.getZ(i))+Math.abs(l.getZ(i))):0)+(stem?1.61*Math.abs(stem.getZ(i)):0);
      const dy=(f?wind*(Math.abs(f.getY(i))+Math.abs(l.getY(i))):0)+(stem?1.61*Math.abs(stem.getY(i)):0);
      const y=p.getY(i);
      low=Math.min(low,y-dy);high=Math.max(high,y+dy);radius=Math.max(radius,x*x+z*z);
    }
  }
  if(!Number.isFinite(radius+low+high))return;
  const out=new Float32Array(5*entry.units),m=entry.bases;
  for(let i=0,j=0;i<entry.units;i++,j+=16){
    if(m[j+5]<=0)continue;
    const a=m[j],b=m[j+2],c=m[j+8],d=m[j+10];
    const s=Math.max(a*a+b*b,c*c+d*d)+Math.abs(a*c+b*d);
    const dy=Math.sqrt(radius*(m[j+1]*m[j+1]+m[j+9]*m[j+9]));
    const mid=(low+high)*.5;
    const extent=.5*(high-low)*Math.sqrt(m[j+4]*m[j+4]+m[j+6]*m[j+6]);
    out[5*i]=Math.sqrt(s*radius)+extent+.076;
    out[5*i+1]=m[j+13]+low*m[j+5]-dy-.076;
    out[5*i+2]=m[j+13]+high*m[j+5]+dy+.076;
    out[5*i+3]=m[j+12]+mid*m[j+4];
    out[5*i+4]=m[j+14]+mid*m[j+6];
  }
  entry.caps=out;
}
function groundCap(g,block){
  // Use current surveyed elevations, including the raised ranges and
  // lowered house foundations, without depending on the old tile boxes.
  const p=g.attributes.position,ix=block.index.array;
  const b=block.bounds,x=(b.min.x+b.max.x)*.5,z=(b.min.z+b.max.z)*.5;
  let top=-Infinity,r2=0;
  for(let j=0;j<ix.length;j++){
    const i=ix[j],dx=p.getX(i)-x,dz=p.getZ(i)-z;
    top=Math.max(top,p.getY(i));r2=Math.max(r2,dx*dx+dz*dz);
  }
  const radius=Math.sqrt(r2)+.091;
  return [x,top+.131-radius,z,radius];
}


// Original horizon grid predates the surveyed remote summits and owlery
// floors. Keep all raised surfaces eligible to draw. Do not let the old
// higher cells cover scenery through the newly lowered ones.
function restoreSurvey(horizon){
  if(!horizon?.limits||horizon.surveyed)return;
  const grid=horizon.limits;
  for(let z=0;z<71;z++)for(let x=79;x<234;x++){
    const i=z*1024+x;
    grid[i]=Math.max(-32000,grid[i]-28);
  }
  for(let z=0;z<115;z++)for(let x=84;x<334;x++){
    const i=1048576+z*1024+x;
    grid[i]=Math.min(32000,grid[i]+81);
  }
  for(let z=505;z<=516;z++)for(let x=352;x<=367;x++){
    const i=z*1024+x;
    grid[i]=Math.min(grid[i],665);
  }
  horizon.surveyed=true;
}
// A ridge can hide an entire near tile whose upper, distant edge would
// escape the bounding cylinder. Partition its tests, never its geometry.
function peaks(g,block){
  const p=g.attributes.position,ix=block.index.array;
  const b=block.bounds,ox=(b.min.x+b.max.x)*.5,oz=(b.min.z+b.max.z)*.5;
  const cols=Array.from({length:4},()=>[Infinity,Infinity,-Infinity,-Infinity,-Infinity]);
  for(let j=0;j<ix.length;j+=3){
    const i=ix[j],a=cols[(p.getX(i)>ox?1:0)+(p.getZ(i)>oz?2:0)];
    for(let k=0;k<3;k++){
      const v=ix[j+k],x=p.getX(v),z=p.getZ(v);
      a[0]=Math.min(a[0],x);a[1]=Math.min(a[1],z);
      a[2]=Math.max(a[2],x);a[3]=Math.max(a[3],z);
      a[4]=Math.max(a[4],p.getY(v));
    }
  }
  return cols.filter(a=>Number.isFinite(a[4])).map(([x,z,u,v,h])=>{
    const r=Math.hypot(u-x,v-z)*.5+.093;
    return [(x+u)*.5,h-r+.131,(z+v)*.5,r];
  });
}
function cliffBack(group,horizon){
  for(let i=0;i<group.length;i++){
    const a=group[i];if(!horizon.blocked(a[0],a[1],a[2],a[3]))return false;
  }
  return group.length>0;
}
// Room groups and device state remain under their original owner. The
// current pass can omit a static outdoor mesh only if all its corners are
// outside the frustum or its whole volume is behind stone or terrain.
function clearYards(view,planes,mask,horizon){
  const held=view.heldYards??(view.heldYards=[]);
  for(const mesh of held)mesh.visible=true;
  held.length=0;
  if(!view.repl?.live||view.yards===false||view.raw)return;
  for(const rec of view.repl.live.values()){
    if(!rec.group.visible||rec.row.floor!==-2||!rec.row.key.startsWith('yard-')||
       rec.gizmos.length||rec.driven.length)continue;
    for(const o of rec.group.children){
      if(!o.isMesh||!o.visible||o.userData.fine||o.children.length||o.matrixAutoUpdate)continue;
      const g=o.geometry;
      if(g.index.count<18000||!g.boundingBox)continue;
      const b=g.userData.surveyBox??(g.userData.surveyBox=g.boundingBox.clone().expandByScalar(.341));
      const c=b.min,d=b.max;
      let hide=!visible(b,planes)||mask?.box(b);
      if(!hide&&horizon){
        const span=Math.sqrt((d.x-c.x)**2+(d.z-c.z)**2)*.5;
        hide=horizon.blocked((c.x+d.x)*.5,d.y-span,(c.z+d.z)*.5,span);
      }
      if(hide){held.push(o);o.visible=false}
    }
  }
}
function record(group,bunch){
  const items=bunch[0],first=items[0].o;
  const units=bunch.reduce((s,entry)=>s+entry[0].o.count,0);
  const bases=bunch.length>1?new Float32Array(units*16):first.instanceMatrix.array;
  let slot=0;
  for(const batch of bunch){
    if(bunch.length>1)bases.set(batch[0].o.instanceMatrix.array,slot);
    slot+=batch[0].o.count*16;
    for(const {o} of batch)o.visible=false;
  }
  const m=new T.Matrix4(),box=new T.Box3();
  const positions=new Float32Array(units*4);
  for(const r of items){
    box.union(r.o.geometry.boundingBox);r.o.visible=false;
    r.buffers=new Map();
  }
  const local=box.getBoundingSphere(new T.Sphere()),s=new T.Sphere();
  for(let i=0;i<units;i++){
    m.fromArray(bases,i*16);s.copy(local).applyMatrix4(m);
    s.center.toArray(positions,i*4);positions[i*4+3]=s.radius*1.06+.05;
  }
  // An unchanged index stream between two cumulative LOD tiers costs
  // exactly the same geometry. Merge its transforms while the deck is open.
  const stage=new Uint8Array(7);
  const curved=items.some(({o})=>o.geometry.userData.stained);
  for(let k=1;k<7;k++)stage[k]=!(curved&&k===1)&&items.every(({row:r})=>!r||r.ix[k]===r.ix[k-1])?stage[k-1]:k;
  return {group,items,bases,units,positions,stage,parts:[],bins:Array.from({length:7},()=>new Int32Array(units)),lengths:new Int32Array(7)};
}
function scatterBin(entry,lev){
  const {units,group}=entry,proxies=[];
  const items=entry.merged||entry.items;
  const buffer=new T.InstancedBufferAttribute(new Float32Array(units*16),16).setUsage(T.DynamicDrawUsage);
  for(const r of items){
    const src=r.o;
    const index=r.row?r.row.ix[lev]:src.geometry.index;
    if(!index)continue;
    const polished=lev===0&&src.geometry.userData.stained?waterWorn(src):null;
    const g=polished??part(src.geometry,index);
    const layer=new T.InstancedMesh(g,src.material,1);
    layer.instanceMatrix=buffer;layer.frustumCulled=false;
    layer.boundingSphere=g.boundingSphere.clone();layer.boundingBox=g.boundingBox.clone();
    layer.name=src.name+' | distance '+lev;
    layer.morphTargetInfluences=src.morphTargetInfluences;
    layer.morphTargetDictionary=src.morphTargetDictionary;
    layer.matrix.copy(src.matrixWorld);layer.matrixAutoUpdate=false;
    if(!layer.material.transparent)layer.renderOrder=lev+1;
    layer.userData.range=true;
    layer.count=0;group.add(layer);proxies.push(layer);
  }
  return entry.parts[lev]={buffer,proxies,ids:new Int32Array(units).fill(-1),count:-1};
}
function scatter(entry,f,c,scale,id,horizon,screen,mask,botany,extra,survey){
  const {positions:p,units,lengths:l,bins,parts,bases}=entry;
  l.fill(0);let kept=0;
  const forest=id==='L08',rocks=id==='L01'||id==='L02';
  const max=(forest?1460:id==='L12'?87:id==='L09'?215:id==='L03'?185:rocks?470:155)/scale;
  outer:for(let i=0;i<units;i++){
    if(botany&&entry.potted?.[i])continue;
    const j=i*4,x=p[j],y=p[j+1],z=p[j+2],r=p[j+3];
    const dx=c.x-x,dy=c.y-y,dz=c.z-z,d2=dx*dx+dy*dy+dz*dz;
    if(d2>max*max||d2*scale*scale>r*r*(forest?200000:17800))continue;
    for(let a=0;a<f.length;a++){
      const plane=f[a],n=plane.normal;
      if(n.x*x+n.y*y+n.z*z+plane.constant < -r)continue outer;
    }
    if(mask&&mask.ball(x,y,z,r)||screen.hidden(x,y,z,r)||horizon?.blocked(x,y,z,r))continue;
    if(extra&&entry.caps){
      const cap=entry.caps,span=cap[5*i];
      if(span>0){
        const ax=cap[5*i+3],az=cap[5*i+4],foot=cap[5*i+1],top=cap[5*i+2];
        for(let a=0;a<f.length;a++){
          const plane=f[a],n=plane.normal;
          const w=Math.sqrt(n.x*n.x+n.z*n.z);
          if(n.x*ax+n.y*(n.y>0?top:foot)+n.z*az+plane.constant < -span*w)continue outer;
        }
        if(survey?.blocked(ax,top-span,az,span))continue;
        if(!streaming&&survey&&mask&&mask.checkBox(ax-span,foot,az-span,ax+span,top,az+span))continue;
      }
    }
    const d=Math.sqrt(d2)*scale;
    let level;
    if(forest)level=d<22?0:d<55?2:d<105?3:d<169?4:d<250?5:6;
    else if(rocks)level=d<10?0:d<33?2:d<100?4:6;
    else if(id==='L12')level=d<6.3?0:d<14.5?1:d<25?2:d<39?3:d<66?4:5;
    else level=d<4?0:d<13?2:d<28?3:d<60?4:6;
    const j0=entry.stage[level];
    bins[j0][l[j0]++]=i;kept++;
  }
  for(let i=0;i<7;i++){
    const n=l[i];if(!n&&!parts[i])continue;
    const bin=parts[i]??scatterBin(entry,i);
    const {buffer,proxies,ids}=bin,b=buffer.array;
    let diff=false;
    for(let k=0;k<n;k++){
      const index=bins[i][k];if(index===ids[k])continue;
      ids[k]=index;diff=true;
      for(let j=0;j<16;j++)b[k*16+j]=bases[index*16+j];
    }
    if(diff&&n){buffer.clearUpdateRanges();buffer.addUpdateRange(0,n*16);buffer.needsUpdate=true}
    if(n!==bin.count)for(const layer of proxies){layer.visible=n>0;layer.count=n}
    bin.count=n;
  }
  return kept;
}
// A mixer may drive only the fire in a hall with hundreds of static
// fixtures. Keep a conservative fallback if any track cannot be bound.
function activeTracks(zone){
  if(!zone.mixer||!zone.clips?.length||zone.id!=='H06')return null;
  const targets=new Set();
  for(const clip of zone.clips)for(const track of clip.tracks){
    const name=T.PropertyBinding.parseTrackName(track.name).nodeName;
    const root=T.PropertyBinding.findNode(zone.group,name);
    if(!root||root===zone.group)return null;
    root.traverse(o=>targets.add(o));
  }
  return targets;
}
export class Detail {
  constructor(campus,horizon){
    this.masonry=new Masonry();this.masonry.open();
    restoreSurvey(horizon);
    this.campus=campus;this.horizon=horizon;this.decks=new Map();this.sections=new Map();
    this.matrix=new T.Matrix4();this.screen=new Screen();this.clip=new T.Frustum();this.factor=1;
    this.raw=false;
  }
  async read(id,compact=false){
    if(compact){
      if(id==='H08')return readCressets(this.campus);
      if(id==='L01')return ridges({url:path=>this.campus.url('stream/land/'+path.split('/').pop())});
      return {nodes:{},all:new Map(),shell:true};
    }
    if(id==='H08')return readTapers(this.campus);
    if(id==='L01')return ridges(this.campus);
    if(id.startsWith('d'))return {all:new Map(),nodes:{}};
    if(!this.decks.has(id))this.decks.set(id,fetchIndices(this.campus,id));
    const ready=this.decks.get(id);
    if(this.light&&['I05','I06'].includes(id)){
      const [deck,field]=await Promise.all([ready,this.light.read(id)]);
      deck.moving=field;
    }
    return ready;
  }
  bind(zone,deck){
    if(!deck.shell)understorey(zone,deck);
    const {group,id}=zone;
    if(deck.moving)this.light.bind(group,deck.moving,id);
    if(!deck.shell&&id==='H08')bindTapers(this.campus,zone,deck);
    if(deck.towpath)bindTowpath(group,deck.towpath);
    group.updateMatrixWorld(true);
    const fixed=[],foliage=[],bunches=new Map(),moving=activeTracks(zone);
    for(const node of group.children){
      const uid=node.userData.uid;if(!uid)continue;
      const items=[];let j=0;
      node.traverse(o=>{
        if(!o.isMesh)return;
        const g=o.geometry;slate(o,id);pebble(o,id,uid);bounds(g);
        const tiles=deck.tiles?.[j];
        const row=links(deck,uid,j++,g);
        if(tiles&&uid==='M1983'){
          const field=deck.fields[j-1];
          if(field.first.count!==g.attributes.position.count)throw Error('地形顶点顺序不一致');
          g.setAttribute('drainage',field.first);
          g.setAttribute('shelter',field.next);
          if(field.strath&&!g.userData.surveyed){
            const a=field.strath,p=g.attributes.position;
            if(a.count!==p.count)throw Error('流域顶点顺序不匹配');
            for(let k=0;k<p.count;k++){
              const cut=a.array[4*k+3]-128;
              if(cut)p.setY(k,p.getY(k)+.25*cut);
            }
            p.needsUpdate=true;
            g.setAttribute('strath',a);g.userData.surveyed=true;
          }
          if(!g.userData.bedded){
            cutBack(g.attributes.position);
            g.userData.bedded=true;
          }
          if(tiles.reduce((n,b)=>n+b.index.count,0)!==g.index.count)throw Error('山体原始索引数量不匹配');
          o.visible=false;
          for(const block of tiles){
            const geo=part(g,block.index),box=geo.boundingBox=block.bounds;
            if(field.strath&&box.max.y>250.){box.max.y+=19.25;box.min.y-=26.25}
            geo.boundingSphere=box.getBoundingSphere(new T.Sphere());
            const tile=new T.Mesh(geo,o.material);
            tile.frustumCulled=false;tile.matrixAutoUpdate=false;
            tile.matrix.copy(o.matrixWorld);tile.name=uid+'-'+j+'-'+fixed.length;
            fixed.push({o:tile,g:geo,row:null,uid,box,dynamic:false,size:box.getSize(vec).length(),key:0,terrain:true,cap:block.cap??groundCap(g,block),peaks:block.peaks??peaks(g,block)});
          }
          return;
        }
        if(row&&(['C01','C04','C05','C07','L06','L13','L18'].includes(id)&&g.index.count>72000||id==='L02'))row.limit=uid==='M0012'?3:4;
        if(row&&['M0029','M0053','M0054'].includes(uid)&&/^C • (Split slate|Western|Flax)/.test(o.material.name))row.limit=0;
        if(row&&id==='L11')row.limit=2; // Keep the ribs and glazing bars under the glass.
        if(o.isInstancedMesh){items.push({o,row});return}
        if(!o.visible)return;
        const box=g.boundingBox.clone().applyMatrix4(o.matrixWorld);
        const dynamic=moving?moving.has(o):!!zone.mixer&&id!=='W02';
        const r={o,g,row,uid,box,dynamic,size:box.getSize(vec).length(),key:0};
        if(!dynamic&&id!=='L01'&&id[0]!=='W'){
            const a=box.min,b=box.max;
            const radius=.5*Math.hypot(b.x-a.x,b.z-a.z)+.023;
            r.cap=[.5*(a.x+b.x),b.y+.034-radius,.5*(a.z+b.z),radius];
        }
        if(uid==='M0077'&&/^Glen • (bark|moss)$/.test(o.material.name)){
            const cache=new Map();
            r.original=g.index;
            r.border=(row?.ix??[g.index]).map(ix=>{
               if(!cache.has(ix))cache.set(ix,gardenBed(g.attributes.position,ix));
               return cache.get(ix);
            });
        }
        o.frustumCulled=false;
        r.rubble=o.material.name==='Clock • Mixed rubble';
        fixed.push(r);
      });
      if(items.length){
        const key=deck.nodes[uid]!=null&&['L02','L08','L09'].includes(id)?
          [deck.nodes[uid],node.userData.sourceName,items.length].join('|'):uid;
        let basket=bunches.get(key);
        if(!basket)bunches.set(key,basket=[]);
        basket.push(items);
      }
    }
    for(const [key,basket] of bunches){
      const batch=record(group,basket);
      if(id==='L08')treeCaps(batch,1.81);
      if(id==='L08'||id==='L12')batch.merged=groupPigments(batch.items);
      if(id==='L12'&&conservatory[key]){
        batch.potted=new Uint8Array(batch.units);
        for(const i of conservatory[key]){
          const j=i*16+12;
          if(Math.hypot(batch.bases[j]-115.014,batch.bases[j+2]+55.0513)<5.16&&Math.abs(batch.bases[j+1]-54)<1.)
            batch.potted[i]=1;
        }
      }
      foliage.push(batch);
    }
    if(deck.tiles)for(const r of fixed)if(r.terrain)group.add(r.o);
    this.decks.delete(id);
    const meal=!deck.shell&&['H02','H06','H07','H07a'].includes(id)?supper(group,fixed,id):null;
    this.sections.set(id,{fixed,foliage,group,meal});
    return zone;
  }
  unbind(id){
    const s=this.sections.get(id);
    if(!s)return;
    for(const r of s.fixed)if(r.row)r.g.setIndex(r.row.ix[0]);
    s.meal?.dispose();
    this.campus.zones.get(id)?.resetTapers?.();
    this.sections.delete(id);
  }
  update(camera,height=900,surfaceEye=null){
    camera.updateMatrixWorld();
    const f=this.clip.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)).planes;
    const p=camera.position,scale=this.raw?.001:this.factor;
    const screen=this.screen.prepare(camera,this.clip);
    const enclosed=!surfaceEye&&this.enclosed;
    const mask=this.masonry.prepare(camera,this.matrix,this.raw,enclosed);
    const outer=aperture(p,this.clip);
    // A submerged virtual eye has a lower sightline to the same point.
    // Any point hidden from the real eye by the solid hill is also hidden
    // from the reflection. Transparent meshes and sky remain unconstrained.
    const horizon=!screen.face&&this.horizon?.prepare(surfaceEye||camera)?this.horizon:null;
    this.ridge=!!horizon;this.drops=0;
    const land=this.campus.zones.get('L01');
    const survey=land&&!land.meta?.shell?horizon:null;
    clearYards(this,f,streaming?null:mask,survey);
    let count=0,calls=0,vis=0;const parts={};
    for(const [id,s] of this.sections){
      if(!s.group.visible)continue;
      const before=count;
      const sundial=this.repl?.live.get('yard-rue-sundial')?.group.visible;
      if(screen.face&&id[0]!=='H'&&id!=='C02'&&id!=='W04'&&id!=='C11'){
        s.group.visible=false;continue;
      }
      const base=id.startsWith('d')?id.slice(1):id;
      const planes=outer&&base[0]!=='I'&&base!=='C01'?outer:f;
      const botany=id==='L12'&&this.repl?.live.get('glass601')?.group.visible;
      if(s.foliage.length)for(const e of s.foliage){
         vis+=scatter(e,planes,p,scale,id,horizon,screen,mask,botany,this.trees!==false,survey);
      }
      const gate=id==='H06'||id==='H07'||id==='H07a'||id==='H03';
      for(const r of s.fixed){
        const {o,box,g,row}=r;
        if(sundial&&(r.uid==='M0106'||r.uid==='M0107')){o.visible=false;continue;}
        if(r.dynamic){o.updateWorldMatrix(true,false);box.copy(g.boundingBox).applyMatrix4(o.matrixWorld)}
        if(!visible(box,planes)||screen.covered(box,id)||gate&&!throughDoor(p,box)||mask&&mask.box(box)){o.visible=false;continue}
        const d=box.distanceToPoint(p),range=d*scale;
        if(r.size*474<range&&id!=='W05'){o.visible=false;continue}
        const cap=r.cap;
        if((!r.terrain||survey&&this.highlands!==false)&&this.floorCaps!==false&&horizon&&cap&&d>7&&(horizon.blocked(cap[0],cap[1],cap[2],cap[3])||r.peaks&&cliffBack(r.peaks,horizon))){
           o.visible=false;this.drops++;continue;
        }
        if(row){
          let k=Math.min(row.limit??6,level(row,range));
          if(row.kind==='plain')k=this.raw?0:3;
          // One set of original brass tubes drives all landing instancers.
          // A distant source must never simplify the nearest gallery.
          if(id==='I05'&&r.uid>='M1786'&&r.uid<='M1799')k=0;
          // Preserve the arrises of stones facing a visitor on the gallery.
          if(r.rubble&&range<8.3)k=0;
          if(row.kind==='water')k=this.raw?0:p.y<6?2:p.y<19?4:6;
          const ix=sundial&&r.border?r.border[k]:row.ix[k];
          if(!ix){o.visible=false;continue}
          if(g.index!==ix)g.setIndex(ix);
          r.key=k;
        }else if(r.border){const use=sundial?r.border[0]:r.original;if(g.index!==use)g.setIndex(use);}
        o.visible=true;
        o.renderOrder=Math.floor(Math.log2(d*.25+1));
        count+=g.index?.count/3||0;calls++;
      }
      if(s.meal)s.meal.update(this.butler!==false,this.trays!==false);
      parts[id]=Math.round((count-before)/1000);
    }
    return this.stats={count,calls,vis,parts};
  }
}
