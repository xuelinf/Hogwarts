/** Optional frustum compaction of scattered vegetation and rubble. Vertices and triangles stay unchanged. */
import * as T from 'three';

function collect(root) {
  const items=[];
  root.traverse(o=>{if(o.isInstancedMesh) items.push(o);});
  if (!items.length) return null;
  const first=items[0], count=first.count,box=new T.Box3(),sub=new T.Box3();
  let triangles=0;
  for(const o of items) {
    const g=o.geometry;
    if(!g.boundingBox)g.computeBoundingBox();
    sub.copy(g.boundingBox);
    // The embedded deformations reach either side of the reference pose.
    for(const a of g.morphAttributes.position??[]) {
      const d=new T.Box3().setFromBufferAttribute(a);
      const padding=new T.Vector3().max(d.max).max(d.min.negate()).multiplyScalar(1.82);
      sub.expandByVector(padding);
    }
    box.union(sub);
    triangles+=g.index.count/3;
  }
  const bounds=box.getBoundingSphere(new T.Sphere());
  const base=first.instanceMatrix.array.slice(),sphere=new T.Sphere(),m=new T.Matrix4();
  const balls=new Float32Array(4*count);
  const extents=new T.Box3(),offset=new T.Vector3();
  for(let i=0;i<count;++i){
    m.fromArray(base,i*16);
    sphere.copy(bounds).applyMatrix4(m);
    sphere.radius+=.008;
    sphere.center.toArray(balls,i*4);balls[i*4+3]=sphere.radius;
    extents.expandByPoint(offset.copy(sphere.center).addScalar(sphere.radius));
    extents.expandByPoint(offset.copy(sphere.center).addScalar(-sphere.radius));
  }
  // Stable bounds prevent an O(instance count) rebuild per material and unstable depth sorting.
  const bound=extents.getBoundingSphere(new T.Sphere());
  const old=items.map(o=>[o,o.frustumCulled,o.instanceMatrix,o.boundingBox,o.boundingSphere]);
  const packed=new T.InstancedBufferAttribute(new Float32Array(base.length),16).setUsage(T.DynamicDrawUsage);
  const indices=new Int32Array(count).fill(-1);
  for(const o of items){
    o.instanceMatrix=packed;o.frustumCulled=false;
    o.boundingBox=extents.clone();o.boundingSphere=bound.clone();
    o.userData.sourceInstanceIds=indices;
  }
  return {first,count,triangles,items,old,indices,base,balls,packed,n:-1};
}

function restore(record) {
  for(const [o,culled,original,box,sphere] of record.old){
    o.dispose();
    o.frustumCulled=culled;
    o.instanceMatrix=original;
    o.count=record.count;
    o.boundingBox=box;o.boundingSphere=sphere;
    delete o.userData.sourceInstanceIds;
  }
}

/** Apply only to immutable scatter transforms, not to a moving gameplay character. */
export class Visibility {
  constructor(campus,{minPixels=0,horizon=null}={}) {
    this.campus=campus;
    this.minPixels=minPixels;this.horizon=horizon;
    this.entries=new Map();
    this.clip=new T.Matrix4();
    this.local=new T.Matrix4();
    this.last=new T.Matrix4();
    this.frustum=new T.Frustum();
    this.dirty=true;
    this.load=e=>{
      const z=e.zone;
      if(!z.meta.instances)return;
      const groups=z.group.children.filter(x=>x.userData.scatter).map(collect).filter(Boolean);
      this.entries.set(z.id,groups);
      this.dirty=true;
    };
    this.unload=e=>{
      const arr=this.entries.get(e.zone.id);
      if(arr)for(const r of arr)restore(r);
      this.entries.delete(e.zone.id);
      this.dirty=true;
    };
    for(const zone of campus.zones.values())this.load({zone});
    campus.addEventListener('load',this.load);
    campus.addEventListener('unload',this.unload);
  }
  update(camera,height=1080,force=false) {
    if(!this.entries.size)return this.stats={kept:0,total:0,culled:0};
    camera.updateMatrixWorld();
    this.clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    if(!force && !this.dirty && this.clip.equals(this.last))return this.stats;
    this.dirty=false;this.last.copy(this.clip);
    const eye=camera.position, px=height*camera.projectionMatrix.elements[5]*.5;
    let kept=0,total=0,culled=0,hiddenByHills=0;
    const active=this.horizon?.prepare(camera);
    for (const groups of this.entries.values()) for(const r of groups) {
      r.first.updateWorldMatrix(true,false);
      this.local.multiplyMatrices(this.clip,r.first.matrixWorld);
      this.frustum.setFromProjectionMatrix(this.local);
      const f=this.frustum.planes;
      const test=active&&r.first.matrixWorld.elements.every((x,i)=>x===(i%5===0?1:0));
      const {base,balls,indices,packed,count}=r,arr=packed.array;
      let n=0,changed=false;
      outer:for(let i=0;i<count;++i){
        const j=i*4, x=balls[j],y=balls[j+1],z=balls[j+2],radius=balls[j+3];
        for(let k=0;k<6;++k) {
          const p=f[k],d=p.normal;
          if(d.x*x+d.y*y+d.z*z+p.constant< -radius)continue outer;
        }
        if(test&&this.horizon.blocked(x,y,z,radius)){hiddenByHills+=r.triangles;continue;}
        if(this.minPixels>0){
          const dx=x-eye.x,dy=y-eye.y,dz=z-eye.z;
          if(4*radius*radius*px*px<this.minPixels*this.minPixels*(dx*dx+dy*dy+dz*dz))continue;
        }
        if(indices[n]!==i){
          indices[n]=i;changed=true;
          const a=n*16,b=i*16;
          for(let k=0;k<16;k++)arr[a+k]=base[b+k];
        }
        ++n;
      }
      kept+=n;total+=count;culled+=(count-n)*r.triangles;
      if(changed&&n){
        packed.clearUpdateRanges();packed.addUpdateRange(0,n*16);packed.needsUpdate=true;
      }
      if(changed||n!==r.n)for(const o of r.items){
        o.count=n;
      }
      r.n=n;
    }
    return this.stats={kept,total,culled,hiddenByHills};
  }
  dispose(){
    for(const rows of this.entries.values()) for(const r of rows)restore(r);
    this.entries.clear();
    this.campus.removeEventListener('load',this.load);
    this.campus.removeEventListener('unload',this.unload);
  }
}
