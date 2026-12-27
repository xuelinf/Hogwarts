import * as T from 'three';

// A small fraction of a Loop step. Weld the individual facets by position
// before smoothing so a three- or four-way seam always has the same profile.
const V=T.Vector3;
export function waterWorn(mesh){
  const g=mesh.geometry,p=g.getAttribute('position');
  const groups=[],weld=new Map(),vertex=new Uint16Array(p.count);
  const edges=new Map(),faces=[],tri=[];
  for(let i=0;i<p.count;i++){
    const a=new V().fromBufferAttribute(p,i),key=a.toArray().join('/');
    if(!weld.has(key)){
       weld.set(key,groups.length);
       groups.push({a,adj:new Set(),from:[]});
    }
    const k=vertex[i]=weld.get(key);groups[k].from.push(i);
  }
  const ed=(a,b)=>(a<b?a:b)*65536+(a<b?b:a);
  const add=(a,b,c)=>{
    const key=ed(a,b);
    if(!edges.has(key))edges.set(key,{a,b,opposite:[]});
    edges.get(key).opposite.push(c);groups[a].adj.add(b);groups[b].adj.add(a);
  };
  for(let j=0;j<g.index.count;j+=3){
    const a=vertex[g.index.getX(j)],b=vertex[g.index.getX(j+1)],c=vertex[g.index.getX(j+2)];
    if(a===b||a===c||b===c)continue;
    faces.push([a,b,c]);add(a,b,c);add(b,c,a);add(c,a,b);
  }
  // Don't round open or simplified far silhouettes.
  if(!faces.length||Array.from(edges.values()).some(e=>e.opposite.length!==2))return null;
  const xyz=[],src=[];
  const addVertex=(v,indices)=>{xyz.push(...v.toArray());src.push(indices);return src.length-1};
  const gain=.557;
  for(const {a,adj,from}of groups){
    const n=adj.size,beta=(5/8-(.375+.25*Math.cos(2*Math.PI/n))**2)*gain;
    const q=a.clone().multiplyScalar(1-beta);
    for(const j of adj)q.addScaledVector(groups[j].a,beta/n);
    addVertex(q,from);
  }
  for(const edge of edges.values()){
    const {a,b,opposite:[x,y]}=edge;
    const half=groups[a].a.clone().add(groups[b].a).multiplyScalar(.5);
    const q=groups[x].a.clone().add(groups[y].a).multiplyScalar(.5);
    edge.id=addVertex(half.lerp(q,.25*gain),groups[a].from.concat(groups[b].from));
  }
  for(const [a,b,c]of faces){
    const ab=edges.get(ed(a,b)).id,bc=edges.get(ed(b,c)).id,ca=edges.get(ed(c,a)).id;
    tri.push(a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca);
  }
  const out=new T.BufferGeometry();
  out.setAttribute('position',new T.Float32BufferAttribute(xyz,3));out.setIndex(tri);
  for(const [name,attr]of Object.entries(g.attributes)){
    if(name==='position'||name==='normal')continue;
    const n=attr.itemSize,values=new Float32Array(src.length*n);
    for(let j=0;j<src.length;j++){
       const row=src[j];
       for(let k=0;k<n;k++){
          let sum=0;
          for(const i of row)sum+=attr.getComponent(i,k);
          values[j*n+k]=sum/row.length;
       }
    }
    out.setAttribute(name,new T.BufferAttribute(values,n));
  }
  out.computeVertexNormals();
  // Keep contact with the surveyed bed after curving the profile.
  out.computeBoundingBox();
  const y=g.boundingBox.min.y-out.boundingBox.min.y;
  out.translate(0,y,0);out.computeBoundingSphere();
  out.name='Slate • water-worn';
  return out;
}
