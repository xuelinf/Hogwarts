/** Optional rigid-mesh collision. No prototype edits. Bounding trees are built lazily, with indirect face indices. */
import * as T from 'three';
import { MeshBVH, ExtendedTriangle, CENTER, acceleratedRaycast } from 'three-mesh-bvh';
import { ownerOf } from './Campus.js';

function meshRigid(o) {
  if(!o.isMesh||o.geometry.userData.dynamicSurface||o.isInstancedMesh||o.isSkinnedMesh||o.morphTargetInfluences?.length)return false;
  return !['volume','flame','water','overlay'].includes(o.material?.userData.surface);
}
export class RigidColliders {
  constructor(campus) {
    this.campus=campus;
    this.active=new Map();
    this.release=e=>this.detach(e.zone.id);
    campus.addEventListener('unload',this.release);
  }
  /** Limit by zone, and optionally by a list of root UIDs. Moving rigid transforms stay live. */
  attach(zone,ids=null){
    this.detach(zone);
    const region=this.campus.zones.get(zone);
    if(!region)throw new Error('Load '+zone+' before registering colliders');
    const keep=ids?new Set(ids):null, list=[];
    for(const root of region.group.children){
      if(keep&&!keep.has(root.userData.uid))continue;
      root.traverse(o=>{
        if(!meshRigid(o))return;
        if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
        list.push({o,box:new T.Box3(),prior:o.raycast,owned:false});
      });
    }
    this.active.set(zone,list);return this;
  }
  _ensure(rec) {
    const g=rec.o.geometry;
    if(!g.boundsTree){
      g.boundsTree=new MeshBVH(g,{strategy:CENTER,indirect:true,maxLeafSize:12,verbose:false});
      rec.owned=true;
    }
    rec.o.raycast=acceleratedRaycast;
    return g.boundsTree;
  }
  detach(zone) {
    const stack=this.active.get(zone);
    if(!stack)return;
    for(const r of stack) {
      r.o.raycast=r.prior;
      if(r.owned)r.o.geometry.boundsTree=null;
    }
    this.active.delete(zone);
  }
  *meshes(){
    for(const list of this.active.values())for(const record of list){
      if(!record.o.visible)continue;
      record.o.updateWorldMatrix(true,false);
      record.box.copy(record.o.geometry.boundingBox).applyMatrix4(record.o.matrixWorld);
      yield record;
    }
  }
  /** Rigid triangles touched by a capsule or by a sphere swept from a to b. */
  test(a,b,radius=.28) {
    const line=new T.Line3(a,b);
    const outer=new T.Box3().setFromPoints([a,b]).expandByScalar(radius);
    const local=new T.Box3(), inverse=new T.Matrix4(), triangle=new ExtendedTriangle();
    const closest=new T.Vector3(),centre=new T.Vector3();
    let best=null, least=radius;
    for (const rec of this.meshes()) {
      if(!outer.intersectsBox(rec.box))continue;
      const o=rec.o,tree=this._ensure(rec);
      inverse.copy(o.matrixWorld).invert();local.copy(outer).applyMatrix4(inverse);
      tree.shapecast({
        intersectsBounds:box=>box.intersectsBox(local),
        intersectsTriangle:(tri,index)=>{
          triangle.a.copy(tri.a).applyMatrix4(o.matrixWorld);
          triangle.b.copy(tri.b).applyMatrix4(o.matrixWorld);
          triangle.c.copy(tri.c).applyMatrix4(o.matrixWorld);
          triangle.needsUpdate=true;
          const d=triangle.closestPointToSegment(line,closest,centre);
          if(d<least){
            least=d;
            const normal=centre.clone().sub(closest);
            if(normal.lengthSq()<1e-12)triangle.getNormal(normal);
            const node=ownerOf(o);
            best={object:o,node,uid:node?.userData.uid,index,point:closest.clone(),distance:d,normal:normal.normalize(),penetration:radius-d};
          }
          return false;
        }
      });
    }
    return best;
  }
  /** Closest hit in the registered set, including the exact Blender object identity. */
  hit(raycaster) {
    const temp=new T.Vector3(),prior=raycaster.firstHitOnly;
    raycaster.firstHitOnly=true;
    let best=null;
    try {
      for(const rec of this.meshes()){
        if(!raycaster.ray.intersectBox(rec.box,temp))continue;
        if(!rec.box.containsPoint(raycaster.ray.origin)&&temp.distanceTo(raycaster.ray.origin)>(best?.distance??raycaster.far))continue;
        this._ensure(rec);
        const hit=raycaster.intersectObject(rec.o,false)[0];
        if(hit&&(!best||hit.distance<best.distance)){
          const node=ownerOf(rec.o);
          best={...hit,uid:node?.userData.uid,node};
        }
      }
    } finally {raycaster.firstHitOnly=prior;}
    return best;
  }
  dispose(){
    this.campus.removeEventListener('unload',this.release);
    for(const id of this.active.keys())this.detach(id);
  }
}

/** Use original hinge, bronze rings and frame data. The rest of the campus timeline keeps running. */
export class GreatDoor {
  constructor(campus) {
    this.campus=campus;
    this.leaves=Array.from({length:14},(_,i)=>'M'+String(211+i).padStart(4,'0'));
    this.value=this.goal=T.MathUtils.clamp((campus.frame-1015)/99,0,1);
    this.speed=.66;
  }
  get engaged(){return this.campus.pinnedFrames.has('H05');}
  set(value){this.value=this.goal=T.MathUtils.clamp(value,0,1);this.campus.setDoor(this.value);return this;}
  toggle(){this.goal=this.goal>.5?0:1;this.campus.setDoor(this.value);return this;}
  update(dt) {
    if(!this.engaged){this.value=this.goal=T.MathUtils.clamp((this.campus.frame-1015)/99,0,1);return;}
    const step=Math.max(0,dt)*this.speed;
    if(this.value!==this.goal){
      this.value+=T.MathUtils.clamp(this.goal-this.value,-step,step);
      this.campus.setDoor(this.value);
    }
  }
  release(){this.campus.setDoor(null);}
}
