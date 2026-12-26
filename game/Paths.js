import {Ground,unpack} from './Ground.js';

class Queue {
  constructor(){this.keys=[];this.values=[]}
  push(key,value){
    const k=this.keys,v=this.values;
    let i=k.length;
    while(i){let j=(i-1)>>1;if(v[j]<=value)break;k[i]=k[j];v[i]=v[j];i=j;}
    k[i]=key;v[i]=value;
  }
  pop(){
    const k=this.keys,v=this.values,out=k[0],key=k.pop(),val=v.pop(),n=k.length;
    if(!n)return out;
    let i=0;
    for(;;){
      let j=i*2+1;if(j>=n)break;
      if(j+1<n&&v[j+1]<v[j])j++;
      if(v[j]>=val)break;
      k[i]=k[j];v[i]=v[j];i=j;
    }
    k[i]=key;v[i]=val;return out;
  }
}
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
    const variants=this.variants=new Map();
    for(let j=0;j<labels.length;j+=3)variants.set(labels[j]+labels[j+1]*g.size,labels[j+2]);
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
  block(u){
    const k=u%this.g.size;
    return this.xcol[k%this.g.width]+this.zcol[Math.floor(k/this.g.width)];
  }
  home(u){return this.variants.get(u)??this.block(u)}
  scaffold(from,to){
    const a=this.home(from),b=this.home(to);
    const {dist,came,closed,heads,values,points:p}=this;
    const front=new Queue();dist.fill(Infinity);closed.fill(0);
    front.push(a,0);dist[a]=0;came[a]=-1;
    const tx=p[4*b],ty=p[4*b+1],tz=p[4*b+2];
    while(front.keys.length){
      const u=front.pop();
      if(u===b){
        const list=[];for(let i=u;i>=0;i=came[i])list.push(i);
        return list.reverse();
      }
      if(closed[u])continue;
      closed[u]=1;
      const c=u*4,x=p[c],z=p[c+2],y=p[c+1];
      for(let j=heads[u];j<heads[u+1];j++){
        const v=values[j];if(closed[v])continue;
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
    const {g,region,points:p,bw}=this,w=g.width;
    region.fill(0);
    for(let j=Math.max(0,start-1);j<=Math.min(end+1,way.length-1);j++){
      const id=way[j],k=this.xcol[p[id*4]]+this.zcol[p[id*4+2]];
      for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++)region[k+x+z*bw]=1;
    }
    // A finer search inside the corridor uses all physical layers and observes the same corners as walking.
    const front=new Queue(),seen=new Map(),came=[],costs=[],ids=[],done=[];
    const dirs=[1,-1,w,-w,1+w,1-w,w-1,-1-w],adj=new Int32Array(4);
    let count=0,checks=0;
    function insert(id,via,cost,score){
      let n=seen.get(id);
      if(n===undefined){n=count++;seen.set(id,n);ids[n]=id;}
      came[n]=via;costs[n]=cost;front.push(n,score);
    }
    insert(from,-1,0,0);
    const goal=to%g.size,tx=goal%w,tz=Math.floor(goal/w),ty=g.get(to);
    while(front.keys.length){
      const j=front.pop();if(done[j])continue;
      checks++;
      done[j]=1;
      const u=ids[j];
      if(u===to){
        const chain=[];for(let i=j;i>=0;i=came[i])chain.push(ids[i]);
        chain.reverse();
        return {chain,checks};
      }
      const k=u%g.size,h=g.get(u);
      const cost=costs[j],prev=came[j]>=0?u-ids[came[j]]:0;
      for(let i=0;i<4;i++)adj[i]=g.at(k+dirs[i],h);
      for(let i=0;i<8;i++){
        const delta=dirs[i],q=k+delta;
        const v=i<4?adj[i]:g.next(u,q);
        if(v<0)continue;
        const a=seen.get(v);
        if(a!==undefined&&done[a])continue;
        const x=q%w,z=Math.floor(q/w),block=this.xcol[x]+this.zcol[z];
        if(!region[block])continue;
        const y=g.get(v),c=p[(this.variants.get(v)??block)*4+3];
        let dist=cost+(i<4?1:1.414214)*(.72+c*.0028)+Math.abs(y-h)*.014+(prev&&prev!==v-u?.045:0);
        if(a!==undefined&&dist>=costs[a])continue;
        // Avoid hugging walls when there is room to pass. Test the *current* floor.
        if(g.at(q-2,y)<0||g.at(q+2,y)<0||g.at(q-2*w,y)<0||g.at(q+2*w,y)<0)dist+=.4;
        if(a!==undefined&&dist>=costs[a])continue;
        const X=Math.abs(x-tx),Z=Math.abs(z-tz);
        const estimate=(Math.max(X,Z)+.414214*Math.min(X,Z))*1.18+Math.abs(ty-y)*.024;
        insert(v,j,dist,dist+estimate);
      }
    }
    throw Error('这条路有障碍物，请换一个落点');
  }
  pull(ids){
    const g=this.g,out=[g.point(ids[0])];
    for(let i=0;i<ids.length-1;){
      let j=Math.min(i+70,ids.length-1);
      for(;j>i+1;j--){
        if(!g.clear(ids[i],ids[j]))continue;
        // Do not cut a wide bend across a bank or skip a staircase landing.
        const a=g.point(ids[i]),b=g.point(ids[j]);
        let fits=true;
        for(let k=i+4;k<j;k+=4){
          const v=g.point(ids[k]),t=(k-i)/(j-i);
          if(Math.abs(v.y-(a.y+(b.y-a.y)*t))>.42||
            Math.hypot(v.x-a.x-(b.x-a.x)*t,v.z-a.z-(b.z-a.z)*t)>.7){fits=false;break}
        }
        if(fits)break;
      }
      i=j;out.push(g.point(ids[i]));
    }
    return out;
  }
}
