import * as T from 'three';
import {supper} from './Service.js';
import {understorey} from './Understorey.js';
import {readTowpath,bindTowpath} from './Towpath.js';
import {exposureFields} from './Glen.js';
import {Masonry} from './Masonry.js';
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
    tiles[i]=blocks.map(([len,lo,hi])=>{
      const index=a.subarray(j,j+len);j+=len;
      return {index:new T.BufferAttribute(index,1),bounds:new T.Box3(new T.Vector3(...lo),new T.Vector3(...hi))};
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
       const k=.981+.105*Math.sin(g.attributes.position.getX(j)*102.+.52*j);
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
  for(let k=1;k<7;k++)stage[k]=items.every(({row:r})=>!r||r.ix[k]===r.ix[k-1])?stage[k-1]:k;
  return {group,items,bases,units,positions,stage,parts:[],bins:Array.from({length:7},()=>new Int32Array(units)),lengths:new Int32Array(7)};
}
function scatterBin(entry,lev){
  const {units,items,group}=entry,proxies=[];
  const buffer=new T.InstancedBufferAttribute(new Float32Array(units*16),16).setUsage(T.DynamicDrawUsage);
  for(const r of items){
    const src=r.o;
    const index=r.row?r.row.ix[lev]:src.geometry.index;
    if(!index)continue;
    const g=part(src.geometry,index);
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
function scatter(entry,f,c,scale,id,horizon,screen,mask){
  const {positions:p,units,lengths:l,bins,parts,bases}=entry;
  l.fill(0);let kept=0;
  const forest=id==='L08',rocks=id==='L01'||id==='L02';
  const max=(forest?1460:id==='L12'?87:id==='L09'?215:id==='L03'?185:rocks?470:155)/scale;
  outer:for(let i=0;i<units;i++){
    const j=i*4,x=p[j],y=p[j+1],z=p[j+2],r=p[j+3];
    const dx=c.x-x,dy=c.y-y,dz=c.z-z,d2=dx*dx+dy*dy+dz*dz;
    if(d2>max*max||d2*scale*scale>r*r*(forest?200000:17800))continue;
    for(let a=0;a<f.length;a++){
      const plane=f[a],n=plane.normal;
      if(n.x*x+n.y*y+n.z*z+plane.constant < -r)continue outer;
    }
    if(mask&&mask.ball(x,y,z,r)||screen.hidden(x,y,z,r)||horizon?.blocked(x,y,z,r))continue;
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
export class Detail {
  constructor(campus,horizon){
    this.masonry=new Masonry();this.masonry.open();
    this.campus=campus;this.horizon=horizon;this.decks=new Map();this.sections=new Map();
    this.matrix=new T.Matrix4();this.screen=new Screen();this.clip=new T.Frustum();this.factor=1;
    this.raw=false;
  }
  async read(id){
    if(id==='H08')return readTapers(this.campus);
    if(id==='L01')return ridges(this.campus);
    if(id.startsWith('d'))return {all:new Map(),nodes:{}};
    if(!this.decks.has(id))this.decks.set(id,fetchIndices(this.campus,id));
    return this.decks.get(id);
  }
  bind(zone,deck){
    understorey(zone,deck);
    const {group,id}=zone;
    if(id==='H08')bindTapers(this.campus,zone,deck);
    if(deck.towpath)bindTowpath(group,deck.towpath);
    group.updateMatrixWorld(true);
    const fixed=[],foliage=[],bunches=new Map();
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
          if(tiles.reduce((n,b)=>n+b.index.count,0)!==g.index.count)throw Error('山体原始索引数量不匹配');
          o.visible=false;
          for(const block of tiles){
            const geo=part(g,block.index),box=geo.boundingBox=block.bounds;
            if(field.strath&&box.max.y>250.){box.max.y+=19.25;box.min.y-=26.25}
            geo.boundingSphere=box.getBoundingSphere(new T.Sphere());
            const tile=new T.Mesh(geo,o.material);
            tile.frustumCulled=false;tile.matrixAutoUpdate=false;
            tile.matrix.copy(o.matrixWorld);tile.name=uid+'-'+j+'-'+fixed.length;
            fixed.push({o:tile,g:geo,row:null,uid,box,dynamic:false,size:box.getSize(vec).length(),key:0,terrain:true});
          }
          return;
        }
        if(row&&(['C01','C04','C05','C07','L06','L13','L18'].includes(id)&&g.index.count>72000||id==='L02'))row.limit=uid==='M0012'?3:4;
        if(o.isInstancedMesh){items.push({o,row});return}
        if(!o.visible)return;
        const box=g.boundingBox.clone().applyMatrix4(o.matrixWorld);
        const dynamic=!!zone.mixer&&id!=='I06'&&id!=='W02';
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
    for(const basket of bunches.values())foliage.push(record(group,basket));
    if(deck.tiles)for(const r of fixed)if(r.terrain)group.add(r.o);
    this.decks.delete(id);
    const meal=id==='H07'||id==='H07a'?supper(group,fixed):null;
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
    const mask=this.masonry.prepare(camera,this.matrix,this.raw);
    const outer=aperture(p,this.clip);
    // A submerged virtual eye has a lower sightline to the same point.
    // Any point hidden from the real eye by the solid hill is also hidden
    // from the reflection. Transparent meshes and sky remain unconstrained.
    const horizon=!screen.face&&this.horizon?.prepare(surfaceEye||camera)?this.horizon:null;
    this.ridge=!!horizon;this.drops=0;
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
      if(s.foliage.length)for(const e of s.foliage)vis+=scatter(e,planes,p,scale,id,horizon,screen,mask);
      const gate=id==='H06'||id==='H07'||id==='H07a'||id==='H03';
      for(const r of s.fixed){
        const {o,box,g,row}=r;
        if(sundial&&(r.uid==='M0106'||r.uid==='M0107')){o.visible=false;continue;}
        if(r.dynamic){o.updateWorldMatrix(true,false);box.copy(g.boundingBox).applyMatrix4(o.matrixWorld)}
        if(!visible(box,planes)||screen.covered(box,id)||gate&&!throughDoor(p,box)||mask&&mask.box(box)){o.visible=false;continue}
        const d=box.distanceToPoint(p),range=d*scale;
        if(r.size*474<range&&id!=='W05'){o.visible=false;continue}
        const cap=r.cap;
        if(this.floorCaps!==false&&horizon&&cap&&d>7&&horizon.blocked(cap[0],cap[1],cap[2],cap[3])){
           o.visible=false;this.drops++;continue;
        }
        if(row){
          let k=Math.min(row.limit??6,level(row,range));
          if(row.kind==='plain')k=this.raw?0:3;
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
      if(s.meal)s.meal.update(this.butler!==false);
      parts[id]=Math.round((count-before)/1000);
    }
    return this.stats={count,calls,vis,parts};
  }
}
