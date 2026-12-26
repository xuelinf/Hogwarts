/** Game-side navigation in the authored world. The ground raster and multi-storey routes are distinct. */
import * as T from 'three';

async function expand(url) {
  const response=await fetch(url);
  if(!response.ok)throw new Error('Navigation data '+response.status);
  const stream=response.body.pipeThrough(new DecompressionStream('deflate'));
  return new Response(stream).arrayBuffer();
}

export async function loadFloor(campus) {
  const m=await campus.data('floor');
  const [heights,edges]=await Promise.all([expand(campus.url(m.packed)),expand(campus.url(m.graph.packed))]);
  if(heights.byteLength!==m.width*m.height*2||edges.byteLength!==m.graph.columns*m.graph.rows)throw new Error('Invalid navigation raster');
  return new Floor(m,new Int16Array(heights),new Uint8Array(edges));
}

class MinQueue {
  constructor(){this.heap=[];}
  put(id,key,dist) {
    const h=this.heap;
    let n=h.length;
    while(n>0){
      const parent=(n-1)>>1;
      if(h[parent].key<=key)break;
      h[n]=h[parent];n=parent;
    }
    h[n]={id,key,dist};
  }
  take() {
    const h=this.heap,lowest=h[0],tail=h.pop();
    if(!h.length)return lowest;
    let i=0;
    for(let j=1;j<h.length;j=i*2+1){
      if(j+1<h.length && h[j+1].key<h[j].key)j++;
      if(h[j].key>=tail.key)break;
      h[i]=h[j];i=j;
    }
    h[i]=tail;
    return lowest;
  }
}

export class Floor {
  constructor(meta,heights,edges) {
    this.meta=meta;this.heights=heights;this.edges=edges;
    const g=meta.graph;
    this.deltas=g.directions.map(([x,z])=>x+z*g.columns);
    this.dist=new Float32Array(edges.length);
    this.parents=new Int32Array(edges.length);
  }
  cell(i,j) {
    const m=this.meta;
    if(i<0||j<0||i>=m.width||j>=m.height)return null;
    const value=this.heights[i+j*m.width];
    return value===m.empty?null:m.level+value*m.unit;
  }
  height(x,z) {
    const m=this.meta;
    return this.cell(Math.floor((x-m.x0)/m.cell),Math.floor((z-m.z0)/m.cell));
  }
  point(i,j) {
    const m=this.meta,y=this.cell(i,j);
    return y===null?null:new T.Vector3(m.x0+(i+.5)*m.cell,y,m.z0+(j+.5)*m.cell);
  }
  nearest(x,z,range=2) {
    const m=this.meta,i=Math.floor((x-m.x0)/m.cell),j=Math.floor((z-m.z0)/m.cell);
    const n=Math.ceil(range/m.cell);
    let best=null,dd=range*range;
    for (let b=j-n;b<=j+n;b++)for(let a=i-n;a<=i+n;a++){
      const p=this.point(a,b);
      if(!p)continue;
      const ds=(x-p.x)**2+(z-p.z)**2;
      if(ds<dd){best=p;dd=ds;}
    }
    return best;
  }
  clear(ax,az,bx,bz) {
    const m=this.meta,s=m.cell;
    const x=(ax-m.x0)/s,z=(az-m.z0)/s;
    const dx=(bx-ax)/s,dz=(bz-az)/s;
    let i=Math.floor(x),j=Math.floor(z),h=this.cell(i,j);
    if(h===null)return false;
    const sx=Math.sign(dx),sz=Math.sign(dz);
    const tx=dx===0?Infinity:1/Math.abs(dx),tz=dz===0?Infinity:1/Math.abs(dz);
    let a=dx===0?Infinity:(i+(sx>0?1:0)-x)/dx;
    let b=dz===0?Infinity:(j+(sz>0?1:0)-z)/dz;
    const ei=Math.floor((bx-m.x0)/s),ej=Math.floor((bz-m.z0)/s);
    let guard=2+Math.abs(ei-i)+Math.abs(ej-j);
    while((i!==ei||j!==ej)&&--guard>0) {
      if(Math.abs(a-b)<1e-8&&i!==ei&&j!==ej) {
        const c=this.cell(i+sx,j),d=this.cell(i,j+sz);
        if(c===null||d===null||Math.abs(c-h)>m.step+.0001||Math.abs(d-h)>m.step+.0001)return false;
        i+=sx;j+=sz;a+=tx;b+=tz;
      } else if((a<b&&i!==ei)||j===ej){i+=sx;a+=tx;}
      else {j+=sz;b+=tz;}
      const k=this.cell(i,j);
      if(k===null||Math.abs(k-h)>m.step+.0001)return false;
      h=k;
    }
    return i===ei&&j===ej;
  }
  /** Move a standing camera by a horizontal displacement. Stops at obstacles and slides along walls. */
  move(eye,dx,dz,height=1.63) {
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/(this.meta.cell*.78)));
    dx/=steps;dz/=steps;
    if(this.height(eye.x,eye.z)===null)return false;
    for(let i=0;i<steps;i++) {
      const x=eye.x,z=eye.z;
      if(this.clear(x,z,x+dx,z+dz)){eye.x+=dx;eye.z+=dz;}
      else if(dx!==0&&this.clear(x,z,x+dx,z))eye.x+=dx;
      else if(dz!==0&&this.clear(x,z,x,z+dz))eye.z+=dz;
      else break;
    }
    eye.y=this.height(eye.x,eye.z)+height;
    return true;
  }
  _vertex(k) {
    const g=this.meta.graph;
    return this.point((k%g.columns)*g.stride,Math.floor(k/g.columns)*g.stride);
  }
  _link(p) {
    const m=this.meta,g=m.graph;
    const i0=Math.round(((p.x-m.x0)/m.cell-.5)/g.stride),j0=Math.round(((p.z-m.z0)/m.cell-.5)/g.stride);
    let best=-1,d=Infinity;
    for(let i=i0-5;i<=i0+5;++i)for(let j=j0-5;j<=j0+5;++j) {
      const k=i+g.columns*j;
      if(i<0||j<0||i>=g.columns||j>=g.rows||!this.edges[k])continue;
      const q=this._vertex(k);
      const e=(p.x-q.x)**2+(p.z-q.z)**2;
      if(e<d&&this.clear(p.x,p.z,q.x,q.z)){d=e;best=k;}
    }
    return best;
  }
  /** Return a list of foot positions in metres. A blocked or unreachable endpoint returns null. */
  path(start,end) {
    const sy=this.height(start.x,start.z),ey=this.height(end.x,end.z);
    if(sy===null||ey===null)return null;
    const first=new T.Vector3(start.x,sy,start.z),last=new T.Vector3(end.x,ey,end.z);
    if(this.clear(first.x,first.z,last.x,last.z))return [first,last];
    const a=this._link(first),b=this._link(last);
    if(a<0||b<0)return null;
    const w=this.meta.graph.columns,goalX=b%w,goalZ=Math.floor(b/w);
    const heuristic=v=>{
      const dx=Math.abs(v%w-goalX),dz=Math.abs(Math.floor(v/w)-goalZ);
      return Math.max(dx,dz)+.41421356237*Math.min(dx,dz);
    };
    const heap=new MinQueue(), dist=this.dist,prev=this.parents;
    dist.fill(Infinity);dist[a]=0;prev[a]=-1;
    heap.put(a,heuristic(a),0);
    while(heap.heap.length){
      const {id,dist:g}=heap.take();
      if(g!==dist[id])continue;
      if(id===b)break;
      const mask=this.edges[id];
      for(let i=0;i<8;i++)if(mask&(1<<i)) {
        const n=id+this.deltas[i];
        const v=Math.fround(g+(i%2?Math.SQRT2:1));
        if(v>=dist[n])continue;
        dist[n]=v;prev[n]=id;heap.put(n,v+heuristic(n),v);
      }
    }
    if(dist[b]===Infinity)return null;
    const raw=[last];
    for(let n=b;n!==-1;n=prev[n]) raw.push(this._vertex(n));
    raw.push(first);raw.reverse();
    const output=[first];
    let i=0;
    while(i<raw.length-1){
      let j=i+1;
      for(let k=i+2;k<raw.length;k++) {
        if(!this.clear(raw[i].x,raw[i].z,raw[k].x,raw[k].z))break;
        j=k;
      }
      if(!this.clear(raw[i].x,raw[i].z,raw[j].x,raw[j].z))return null;
      output.push(raw[j]);i=j;
    }
    return output;
  }
}

/** Shortest route across the measured path network. Includes quay, upper library and common room. */
export function routeBetween(walks,origin,destination) {
  if(!(origin in walks.nodes)||!(destination in walks.nodes))throw new RangeError('Unknown landmark');
  const cost=new Map([[origin,0]]),prev=new Map(),todo=new Set(Object.keys(walks.nodes));
  while(todo.size){
    let u=null;
    for(const v of todo)if(cost.has(v)&&(u===null||cost.get(v)<cost.get(u)))u=v;
    if(!u||u===destination)break;
    todo.delete(u);
    for(const p of walks.paths) {
      const reverse=p.destination===u;
      if(!reverse&&p.origin!==u)continue;
      const v=reverse?p.origin:p.destination;
      const d=cost.get(u)+p.distance;
      if(!todo.has(v)||d>=(cost.get(v)??Infinity))continue;
      cost.set(v,d);prev.set(v,{from:u,to:v,id:p.id,reverse});
    }
  }
  if(!cost.has(destination))return null;
  const legs=[];
  for(let id=destination;id!==origin;id=prev.get(id).from)legs.unshift(prev.get(id));
  return {legs,metres:cost.get(destination)};
}
