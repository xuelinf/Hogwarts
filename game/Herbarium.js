import * as T from 'three';

// These opaque glTF primitives use identical shading. The visible colour,
// sheen, occlusion and baked irradiance live in the vertex, not the material.
// Join within a prototype only, never across different wind or object poses.
function key(item){
  const mesh=item.o,m=mesh.material,g=mesh.geometry,a=g.attributes;
  if(!/^(Loch · (Canopy |bracket |Loam |Herbage |Clay |Cape bells |Sepal|Loch · (broken branch|exposed twig))|Glen • yellow)/.test(m.name))return;
  if(m.map||m.normalMap||m.roughnessMap||m.alphaMap||m.aoMap||m.emissiveMap||m.metalnessMap||m.transparent||m.alphaTest||m.opacity!==1||
    !a.color||!a._surface||!a._light||m.userData.surface!=='solid')return;
  const format=Object.entries(a).map(([name,v])=>[name,v.itemSize,v.normalized,v.array.constructor.name].join('/')).sort().join(',');
  return [m.customProgramCacheKey(),m.side,m.color.toArray(),m.vertexColors,
    m.userData.heat,m.userData.orm,m.emissive.toArray(),m.emissiveIntensity,format,g.morphAttributes.position?.length,mesh.matrixWorld.elements].join('|');
}
function join(list){
  if(list.length<2)return list[0];
  // Match Three's opaque sort on primitives that meet at exactly the
  // same depth. A few neighbouring branches share a coplanar leaf seam.
  list.sort((a,b)=>a.o.material.id-b.o.material.id);
  const first=list[0].o,source=first.geometry;
  const target=new T.BufferGeometry();
  const shifts=[];let count=0;
  for(const {o} of list){
    shifts.push(count);count+=o.geometry.attributes.position.count;
  }
  for(const [name,t]of Object.entries(source.attributes)){
    const n=t.itemSize;
    const out=new t.array.constructor(count*n);
    let p=0;
    for(const {o}of list){
      const a=o.geometry.attributes[name];
      if(!a.isInterleavedBufferAttribute){out.set(a.array,p);p+=a.array.length;continue}
      const src=a.data.array,stride=a.data.stride;
      for(let i=0,j=a.offset;i<a.count;i++,j+=stride){
        for(let k=0;k<n;k++)out[p++]=src[j+k];
      }
    }
    target.setAttribute(name,new T.BufferAttribute(out,n,t.normalized));
  }
  if(source.morphAttributes.position){
     target.morphTargetsRelative=source.morphTargetsRelative;
     target.morphAttributes.position=[target.attributes._flex,target.attributes._lag];
  }
  target.boundingBox=source.boundingBox.clone();
  for(const {o}of list)target.boundingBox.union(o.geometry.boundingBox);
  target.boundingSphere=target.boundingBox.getBoundingSphere(new T.Sphere());
  const deck=[];let previous;
  for(let lev=0;lev<7;lev++){
    const cells=list.map(q=>q.row?q.row.ix[lev]:q.o.geometry.index);
    if(previous&&cells.every((a,i)=>a===previous[i])){deck.push(deck[lev-1]);continue}
    previous=cells;
    let n=0;
    for(const a of cells)n+=a?.count??0;
    if(!n){deck.push(null);continue}
    const ix=count<=65535?new Uint16Array(n):new Uint32Array(n);
    let j=0;
    for(let q=0;q<cells.length;q++){
      const cell=cells[q];if(!cell)continue;
      const a=cell.array,s=shifts[q];
      for(let i=0;i<cell.count;i++)ix[j++]=a[i]+s;
    }
    deck.push(new T.BufferAttribute(ix,1));
  }
  target.setIndex(deck[0]);
  const o={name:first.name+' · shared pigment',material:first.material,geometry:target,
           matrixWorld:first.matrixWorld,morphTargetInfluences:first.morphTargetInfluences,
           morphTargetDictionary:first.morphTargetDictionary};
  return {o,row:{ix:deck,kind:list[0].row?.kind}};
}
export function groupPigments(items){
  const bins=new Map();
  for(const item of items){
    const id=key(item)??item;
    if(!bins.has(id))bins.set(id,[]);
    bins.get(id).push(item);
  }
  return [...bins.values()].map(join);
}
