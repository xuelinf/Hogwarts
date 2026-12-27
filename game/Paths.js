import {Ground,unpack} from './Ground.js';

// Fixed-width arrays are reused between queries in the route worker. Keep the
// original binary-heap tie ordering: alternate paths can be equally good.
function grow(a){
  const b=new a.constructor(a.length*2);
  b.set(a);
  return b;
}

class Queue {
  constructor(){
    this.keys=new Int32Array(2048);
    this.values=new Float64Array(2048);
    this.count=0;
  }
  push(key,value){
    let i=this.count++;
    if(i===this.keys.length){
      this.keys=grow(this.keys);
      this.values=grow(this.values);
    }
    const k=this.keys,v=this.values;
    while(i){const j=(i-1)>>1;if(v[j]<=value)break;k[i]=k[j];v[i]=v[j];i=j}
    k[i]=key;v[i]=value;
  }
  pop(){
    const k=this.keys,v=this.values,out=k[0],n=--this.count;
    const key=k[n],val=v[n];
    let i=0,j=1;
    while(j+1<n){
      j+=Number(v[j+1]<v[j]);
      if(v[j]>=val)break;
      k[i]=k[j];v[i]=v[j];i=j;j=2*i+1;
    }
    if(j===n-1&&v[j]<val){k[i]=k[j];v[i]=v[j];i=j}
    k[i]=key;v[i]=val;return out;
  }
}

// A surface ID spans the whole map and includes its floor. A local search
// sees only a few of those addresses. Store parents by ordinal, and keep
// the hash table sparse without allocating an array per floor.
class Search {
  constructor(){
    const capacity=8192;
    this.slots=new Uint32Array(capacity*2);
    this.ids=new Int32Array(capacity);
    this.came=new Int32Array(capacity);
    this.costs=new Float64Array(capacity);
    this.done=new Uint8Array(capacity);
    this.y=new Uint16Array(capacity);
    this.wall=new Uint8Array(capacity);
    this.shift=32-Math.log2(this.slots.length);
    this.count=0;
  }
  begin(){
    this.slots.fill(0);
    this.count=0;
  }
  locate(id){
    const slots=this.slots,mask=slots.length-1;
    // Fibonacci hashing keeps consecutive addresses and floor offsets apart.
    let k=Math.imul(id,0x9e3779b1)>>>this.shift;
    while(slots[k]&&this.ids[slots[k]-1]!==id)k=(k+1)&mask;
    return k;
  }
  add(id,k){
    const i=this.count;
    if(i===this.ids.length){
      this.ids=grow(this.ids);
      this.came=grow(this.came);
      this.costs=grow(this.costs);
      this.done=grow(this.done);
      this.y=grow(this.y);
      this.wall=grow(this.wall);
      this.slots=new Uint32Array(this.slots.length*2);
      this.shift--;
      for(let j=0;j<i;j++)this.slots[this.locate(this.ids[j])]=j+1;
      k=this.locate(id);
    }
    this.slots[k]=i+1;
    this.ids[i]=id;
    this.done[i]=0;
    this.count++;
    return i;
  }
}

// A 32-column page exists only where there are overpasses or split islands.
// Extra floors retain the original Ground ordering. A positive row selects
// a run of heights, a negative row is a split single-storey square.
class FloorIndex {
  constructor(g,labels){
    this.g=g;this.lo=Infinity;
    const pages=this.pages=new Uint32Array(Math.ceil(g.size/32));
    const ext=g.extra;
    let n=32; // the first page is the shared all-zero page
    for(let j=0;j<ext.length;j+=2){
      const k=ext[j]>>>5;
      if(!pages[k]){pages[k]=n;n+=32}
    }
    for(let j=0;j<labels.length;j+=3){
      const k=labels[j]>>>5;
      if(!pages[k]){pages[k]=n;n+=32}
    }
    const rows=this.rows=new Int32Array(n);
    for(let j=ext.length-2;j>=0;j-=2){
      const k=ext[j];
      rows[pages[k>>>5]+(k&31)]=(j>>>1)+1;
    }
    const lower=this.lower=new Int32Array(ext.length>>>1);
    const upper=this.upper=new Int32Array(ext.length>>>1);
    for(let j=0;j<labels.length;j+=3){
      const k=labels[j],rank=labels[j+1],home=labels[j+2],slot=pages[k>>>5]+(k&31),r=rows[slot];
      if(rank)upper[r+rank-2]=home;
      else if(r>0)lower[r-1]=home;
      else rows[slot]=-home;
    }
  }
  variant(k,rank){
    if(rank>=this.g.maxLevels)return 0;
    const r=this.rows[this.pages[k>>>5]+(k&31)];
    if(r<=0)return rank?0:-r;
    return rank?this.upper[r+rank-2]:this.lower[r-1];
  }
  // Pack (layer, height) in one integer, zero if there is no supporting
  // cell. This has the same selection order and step limit as Ground.at.
  find(k,h,rank){
    const g=this.g;
    if(k>=this.lo&&k<=this.hi&&h>=this.bottom&&h<=this.top&&this.map.columns.has(k)){
      const grid=this.map.grid,id=grid.at(k,h);
      return id<0?0:(Math.floor(id/g.size)<<16)|grid.get(id);
    }
    const y=g.low[k];
    if(!y)return 0;
    if(Math.abs(y-h)<=g.stepUnits)return y;
    if(y>h)return 0;
    const r=this.rows[this.pages[k>>>5]+(k&31)];
    if(r<=0)return 0;
    const a=g.extra;
    // Consecutive cells on a stair often occupy the same layer. Verify
    // the height before using this hint; otherwise search the full stack.
    if(rank){
      const j=(r+rank-2)*2;
      if(a[j]===k&&Math.abs(a[j+1]-h)<=g.stepUnits&&
         (rank===1||a[j-1]<h-g.stepUnits))return (rank<<16)|a[j+1];
    }
    for(let j=(r-1)*2,layer=1;a[j]===k;j+=2,layer++){
      const u=a[j+1];
      if(Math.abs(u-h)<=g.stepUnits)return (layer<<16)|u;
      if(u>h)break;
    }
    return 0;
  }
}

// Match district.cpp's 1 m connected components locally. Only cells on
// moving flights, and whole components that can meet them in the same
// square, can split or join when a stair pivots. Everything else keeps its
// original node number and edge order, even directly above the machinery.
class StairGraph {
  constructor(paths,map){
    const g=paths.g,dirs=paths.dirs,s=paths.stride;
    this.paths=paths;this.map=map;
    const changed=new Set(),blocks=new Set();
    // The nine frames hold local geometry and edges only, never routes.
    this.frames=[];
    let lo=g.size,hi=-1,bottom=Infinity,top=-Infinity;
    for(const {id,h,mask} of map.entries.values()){
      const k=id%g.size,b=paths.block(k);
      if(mask&1)changed.add(paths.home(id));
      blocks.add(b);
      for(let j=0;j<4;j++){
        const q=k+dirs[j];
        if(paths.block(q)!==b)continue;
        const next=g.at(q,h);
        if(next>=0)changed.add(paths.home(next));
      }
      lo=Math.min(lo,k);hi=Math.max(hi,k);
      bottom=Math.min(bottom,h);top=Math.max(top,h);
    }
    this.lo=lo;this.hi=hi;
    this.bottom=bottom-g.stepUnits;this.top=top+g.stepUnits;
    const cells=this.cells=[],index=this.index=new Map(),totals=new Map();
    function add(id,h,mask,old){
      const k=id%g.size;
      index.set(id,cells.length);
      cells.push({id,k,h,mask,old,block:paths.block(k),cost:100});
      if(old!==-1)totals.set(old,(totals.get(old)||0)+1);
    }
    // A cell outside the moving table is valid in all nine stop bits.
    for(const b of blocks){
      const start=(b%paths.bw+Math.floor(b/paths.bw)*g.width)*s;
      for(let z=0;z<s;z++)for(let x=0;x<s;x++){
        const k=start+x+z*g.width;
        if(!g.low[k])continue;
        let j=g.alt.get(k);
        for(let rank=0;;rank++){
          const id=k+rank*g.size,old=paths.home(id);
          if(changed.has(old))add(id,g.get(id),map.entries.get(id)?.mask??511,old);
          if(g.extra[j]!==k)break;
          j+=2;
        }
      }
    }
    for(const {id,h,mask} of map.entries.values())if(!(mask&1))add(id,h,mask,-1);
    // Retain the terrain component of each old island's cost. Recompute
    // its narrowness penalty after any split, removal or merge.
    for(const c of cells)if(c.old!==-1)c.cost=paths.points[4*c.old+3]-narrow(totals.get(c.old));
    const boundary=this.boundary=new Set();
    for(const u of changed){
      for(let j=paths.heads[u];j<paths.heads[u+1];j++){
        const v=paths.values[j];
        if(!changed.has(v))boundary.add(v);
      }
    }
    this.changed=changed;
    this.edgeFlag=new Uint8Array(paths.n+cells.length);
  }
  select(stop){
    const frame=this.frames[stop]??=this.build();
    this.frame=frame;
    const start=this.paths.n*4;
    this.paths.points.set(frame.points,start);
  }
  build(){
    const {cells,index,paths,map}=this,{g,dirs}=paths;
    const n=cells.length,parent=new Int32Array(n);
    const links=[];
    function root(i){
      while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}
      return i;
    }
    for(let j=0;j<n;j++)parent[j]=map.allows(cells[j].mask)?j:-1;
    for(let j=0;j<n;j++){
      if(parent[j]<0)continue;
      const item=cells[j];
      for(let side=0;side<4;side++){
        const next=map.grid.at(item.k+dirs[side],item.h);
        if(next<0)continue;
        const k=index.get(next);
        if(k===undefined){
          // A complemented ID points to an unchanged exterior component.
          links.push(j,~paths.home(next));
        }else if(k<j){
          if(item.block===cells[k].block)parent[root(j)]=root(k);
          else links.push(j,k);
        }
      }
    }
    const base=paths.n,labels=new Int32Array(n),roots=new Map(),means=[],counts=[];
    for(let j=0;j<n;j++){
      if(parent[j]<0)continue;
      const r=root(j),c=cells[j];
      let v=roots.get(r);
      if(v===undefined){
        roots.set(r,v=counts.length);
        means.push(0,0,0,0);counts.push(0);
      }
      labels[j]=v+base;
      counts[v]++;
      means[v*4]+=c.k%g.width;
      means[v*4+1]+=c.h*5;
      means[v*4+2]+=Math.floor(c.k/g.width);
      means[v*4+3]+=c.cost;
    }
    const edges=new Map();
    const outside=u=>{
      if(edges.has(u))return edges.get(u);
      const row=new Set();
      for(let k=paths.heads[u];k<paths.heads[u+1];k++){
        const v=paths.values[k];
        if(!this.changed.has(v))row.add(v);
      }
      edges.set(u,row);
      return row;
    };
    for(const u of this.boundary)outside(u);
    for(let i=0;i<counts.length;i++){
      const m=counts[i];
      for(let j=0;j<3;j++)means[i*4+j]=Math.round(means[i*4+j]/m);
      means[i*4+3]=Math.floor(means[i*4+3]/m)+narrow(m);
      edges.set(i+base,new Set());
    }
    for(let j=0;j<links.length;j+=2){
      const a=labels[links[j]],k=links[j+1],b=k<0?~k:labels[k];
      edges.get(a).add(b);
      (k<0?outside(b):edges.get(b)).add(a);
    }
    for(const [u,row]of edges){
      this.edgeFlag[u]=1;
      edges.set(u,Int32Array.from(row).sort());
    }
    return {edges,labels,points:Int32Array.from(means)};
  }
}
function narrow(count){return Math.floor(.45*(100-Math.min(100,count)))}

export class Paths {
  static async open(){
    const [g,b]=await Promise.all([Ground.open(),unpack('ways')]);
    return new Paths(g,b);
  }
  constructor(g,b){
    this.g=g;
    const [step,n,nm,ne]=new Int32Array(b,0,4);
    this.stride=step;this.bw=Math.ceil(g.width/step);
    this.n=n;this.points=new Int32Array(b,16,n*4);
    const labels=new Int32Array(b,16+n*16,nm*3),edges=new Int32Array(b,16+n*16+nm*12,ne*2);
    this.raster=new FloorIndex(g,labels);
    this.front=new Queue();
    this.search=new Search();
    const w=g.width;
    this.dirs=new Int32Array([1,-1,w,-w,1+w,1-w,w-1,-1-w]);
    this.adj=new Int32Array(4);
    const heads=this.heads=new Int32Array(n+1),values=this.values=new Int32Array(edges.length);
    for(let i=0;i<edges.length;i++)heads[edges[i]+1]++;
    for(let i=1;i<=n;i++)heads[i]+=heads[i-1];
    const ctr=heads.slice();
    for(let i=0;i<edges.length;i+=2){
      const a=edges[i],z=edges[i+1];values[ctr[a]++]=z;values[ctr[z]++]=a;
    }
    this.came=new Int32Array(n);this.dist=new Float64Array(n);this.closed=new Uint8Array(n);
    this.region=new Uint8Array(this.bw*Math.ceil(g.height/step));
    this.xcol=Int32Array.from({length:g.width},(_,i)=>Math.floor(i/step));
    this.zcol=Int32Array.from({length:g.height},(_,i)=>Math.floor(i/step)*this.bw);
  }
  withStairs(map){
    const turns=new StairGraph(this,map);
    // Reserve enough scratch space even if every edited cell were a
    // separate island. Both views run synchronously on the same worker.
    const n=this.n+turns.cells.length;
    const points=new Int32Array(4*n);points.set(this.points);this.points=points;
    this.came=new Int32Array(n);this.dist=new Float64Array(n);this.closed=new Uint8Array(n);
    const {lo,hi,bottom,top}=turns;
    const raster=Object.assign(Object.create(this.raster),{lo,hi,bottom,top,map});
    return Object.assign(Object.create(this),{g:map.grid,turns,raster});
  }
  block(u){
    const k=u%this.g.size;
    return this.xcol[k%this.g.width]+this.zcol[Math.floor(k/this.g.width)];
  }
  home(u){
    const i=this.turns?.index.get(u);
    if(i!==undefined)return this.turns.frame.labels[i];
    return this.raster.variant(u%this.g.size,Math.floor(u/this.g.size))||this.block(u);
  }
  scaffold(from,to){
    const a=this.home(from),b=this.home(to);
    const {dist,came,closed,heads,values,points:p}=this;
    const front=this.front;front.count=0;dist.fill(Infinity);closed.fill(0);
    front.push(a,0);dist[a]=0;came[a]=-1;
    const tx=p[4*b],ty=p[4*b+1],tz=p[4*b+2];
    while(front.count){
      const u=front.pop();
      if(u===b){
        const list=[];for(let i=u;i>=0;i=came[i])list.push(i);
        return list.reverse();
      }
      if(closed[u])continue;
      closed[u]=1;
      const c=u*4,x=p[c],z=p[c+2],y=p[c+1];
      const extra=this.turns?.edgeFlag[u]?this.turns.frame.edges.get(u):null;
      const links=extra||values;
      for(let j=extra?0:heads[u],end=extra?extra.length:heads[u+1];j<end;j++){
        const v=links[j];if(closed[v])continue;
        const k=v*4,dx=p[k]-x,dz=p[k+2]-z,dy=Math.abs(y-p[k+1])*.01;
        const h=Math.max(3,Math.sqrt(dx*dx+dz*dz));
        const cost=dist[u]+(p[k+3]+p[c+3])*.005*h+dy*.68;
        if(cost>=dist[v])continue;
        came[v]=u;dist[v]=cost;
        const xx=p[k]-tx,zz=p[k+2]-tz;
        front.push(v,cost+Math.sqrt(xx*xx+zz*zz)*.93+Math.abs(ty-p[k+1])*.005);
      }
    }
    throw Error('没有连续的步行通路');
  }
  solve(from,to){
    const {g,points:p}=this;
    if(from<0||to<0)throw Error('请在可通行的地面上选点');
    const way=this.scaffold(from,to),w=g.width;
    const stops=[[0,from]];
    // Limit exploration beneath tall towers. Checkpoints are real cells from the
    // coarse path's exact island and are smoothed out in a final line test.
    for(let i=29;i<way.length-18;i++){
      const u=way[i],b=u*4,n=p[b]+p[b+2]*w;
      const anchor=g.at(n,Math.round(p[b+1]/5));
      if(anchor<0||this.home(anchor)!==u)continue;
      const y=g.get(anchor);
      if(i-stops.at(-1)[0]<40&&[2,-2,w*2,-w*2].some(d=>g.at(n+d,y)<0))continue;
      stops.push([i,anchor]);i+=28;
    }
    stops.push([way.length-1,to]);
    const cells=[from];let checks=0;
    for(let i=1;i<stops.length;i++){
      const [start,a]=stops[i-1],[end,b]=stops[i];
      const result=this.corridor(a,b,way,start,end);
      checks+=result.checks;
      for(let j=1;j<result.chain.length;j++)cells.push(result.chain[j]);
    }
    const points=this.pull(cells);
    return {points,steps:cells.length,checks,towns:way.length};
  }
  corridor(from,to,way,start,end){
    const {g,region,points:p,bw,front,search:s,dirs,adj,raster}=this,w=g.width;
    region.fill(0);
    for(let j=Math.max(0,start-1);j<=Math.min(end+1,way.length-1);j++){
      const id=way[j],k=this.xcol[p[id*4]]+this.zcol[p[id*4+2]];
      for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++)region[k+x+z*bw]=1;
    }
    front.count=0;
    s.begin();
    const init=s.add(from,s.locate(from));
    s.y[init]=g.get(from);s.came[init]=-1;s.costs[init]=0;front.push(init,0);
    const goal=to%g.size,tx=goal%w,tz=Math.floor(goal/w),ty=g.get(to);
    let checks=0;
    while(front.count){
      const j=front.pop();
      if(s.done[j])continue;
      checks++;s.done[j]=1;
      const u=s.ids[j];
      if(u===to){
        const chain=[];for(let i=j;i>=0;i=s.came[i])chain.push(s.ids[i]);
        chain.reverse();
        return {chain,checks};
      }
      const k=u%g.size,h=s.y[j],cost=s.costs[j],prev=s.came[j]>=0?u-s.ids[s.came[j]]:0;
      const layer=Math.floor(u/g.size);
      for(let i=0;i<4;i++)adj[i]=raster.find(k+dirs[i],h,layer);
      for(let i=0;i<8;i++){
        const q=k+dirs[i];
        let code;
        if(i<4)code=adj[i];
        else{
          // Same supercover corner guards as Ground.next. Each cardinal
          // neighbour was sampled once on this exact source floor.
          const a=adj[(i-4)>>1],b=adj[2+(i&1)];
          if(!a||!b||Math.abs(q%w-k%w)!==1)continue;
          code=raster.find(q,h,layer);
          const z=code&65535;
          if(Math.abs((a&65535)-z)>g.stepUnits||Math.abs((b&65535)-z)>g.stepUnits)continue;
        }
        if(!code)continue;
        const rank=code>>>16,v=q+rank*g.size;
        const slot=s.locate(v);
        let a=s.slots[slot]-1;
        if(a>=0&&s.done[a])continue;
        const x=q%w,z=Math.floor(q/w),block=this.xcol[x]+this.zcol[z];
        if(!region[block])continue;
        const y=code&65535,c=p[(raster.variant(q,rank)||block)*4+3];
        let dist=cost+(i<4?1:1.414214)*(.72+c*.0028)+Math.abs(y-h)*.014+(prev&&prev!==v-u ? .045 : 0);
        if(a>=0&&dist>=s.costs[a])continue;
        const wall=a>=0?s.wall[a]:+(!raster.find(q-2,y,rank)||!raster.find(q+2,y,rank)||
                                 !raster.find(q-2*w,y,rank)||!raster.find(q+2*w,y,rank));
        if(wall)dist+=.4;
        if(a>=0&&dist>=s.costs[a])continue;
        const X=Math.abs(x-tx),Z=Math.abs(z-tz);
        const estimate=(Math.max(X,Z)+.414214*Math.min(X,Z))*1.18+Math.abs(ty-y)*.024;
        if(a<0){a=s.add(v,slot);s.y[a]=y;s.wall[a]=wall}
        s.came[a]=j;s.costs[a]=dist;front.push(a,dist+estimate);
      }
    }
    throw Error('这条路有障碍物，请换一个落点');
  }
  pull(ids){
    // Test bend and rise limits before tracing the physical supercover.
    const g=this.g,vertices=ids.map(id=>g.point(id)),out=[vertices[0]];
    for(let i=0;i<ids.length-1;){
      let j=Math.min(i+70,ids.length-1);
      for(;j>i+1;j--){
        // Do not cut a wide bend across a bank or skip a staircase landing.
        const a=vertices[i],b=vertices[j];
        let fits=true;
        for(let k=i+4;k<j;k+=4){
          const v=vertices[k],t=(k-i)/(j-i);
          if(Math.abs(v.y-(a.y+(b.y-a.y)*t))>.42||
            Math.hypot(v.x-a.x-(b.x-a.x)*t,v.z-a.z-(b.z-a.z)*t)>.7){fits=false;break}
        }
        if(fits&&g.clear(ids[i],ids[j]))break;
      }
      i=j;out.push(vertices[i]);
    }
    return out;
  }
}
