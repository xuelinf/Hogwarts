// The materials of an occluded space are first used while approaching it.
// Feed the renderer a few real meshes per frame. Never touch their transforms,
// active LOD, rig or parent. The target is not sampled by the final image.
import * as T from 'three';
const keys=['map','normalMap','aoMap','emissiveMap','metalnessMap','roughnessMap'];
export class Rehearsal{
  constructor(world){
    this.world=world;this.textures=[];this.have=new WeakSet();this.batches=[];
    this.stage=new T.Scene();this.stage.matrixWorldAutoUpdate=false;
    this.target=new T.WebGLRenderTarget(24,16,{type:T.HalfFloatType,samples:world.film.main.samples,
        depthTexture:new T.DepthTexture(24,16,T.UnsignedIntType)});
    this.taken=0;this.drawn=0;
  }
  accept(t,valid){
    if(t?.isTexture&&!this.have.has(t)){
      this.have.add(t);
      this.textures.push({t,valid});
    }
  }
  protect(zone){
    const world=this.world,c=world.campus;
    const valid=()=>c.zones.get(zone.id)===zone;
    for(const m of zone.materials)for(const k of keys)this.accept(m[k],valid);
    const fixed=world.detail.sections.get(zone.id)?.fixed;
    if(!fixed||!/^[HI]/.test(zone.id))return;
    // The camera can enter the room at any time. The first draw is always
    // valid, even with some resources left on this queue.
    const set=new Set(),early=[],other=[];
    for(const r of fixed)if(!r.o.isInstancedMesh){
      const m=r.o.material;
      if(set.has(m))other.push(r.o);
      else{set.add(m);early.push(r.o)}
    }
    this.batches.push({items:early.concat(other),i:0,valid,zone});
  }
  // Stream the original vertex channels of the incoming keep. On the r188
  // renderer an invisible material still registers geometry; no fragment
  // shader, substitute mesh or image transfer is needed. Dispatch a subset
  // per frame while the existing sector continues to draw at full speed.
  async resident(zone){
    const {world:w,target}=this,renderer=w.renderer;
    const jobs=[],seen=new Set();
    const screen=new T.Scene(),empty=new T.MeshBasicMaterial();
    empty.visible=false;screen.matrixWorldAutoUpdate=false;
    let packet=[],size=0;
    const put=()=>{if(packet.length)jobs.push(packet);packet=[];size=0};
    zone.group.traverse(object=>{
      if(!object.isMesh||object.isInstancedMesh)return;
      const g=object.geometry;
      for(const [name,a]of Object.entries(g.attributes)){
        const b=a.isInterleavedBufferAttribute?a.data:a;
        if(seen.has(b))continue;
        seen.add(b);
        const cost=b.array.byteLength;
        if(size+cost>10*1024*1024)put();
        const last=packet.at(-1);
        if(last?.geometry===g)last.active[name]=a;
        else packet.push({geometry:g,normal:g.attributes,active:{[name]:a}});
        size+=cost;
      }
    });
    put();
    try{
      for(const batch of jobs){
        await new Promise(requestAnimationFrame);
        if(w.campus.closed)return;
        const before=renderer.getRenderTarget();
        try{
          for(const page of batch){
            const o=new T.Mesh(page.geometry,empty);
            o.frustumCulled=false;o.boundingSphere=new T.Sphere();
            page.geometry.attributes=page.active;
            screen.add(o);
          }
          renderer.setRenderTarget(target);
          renderer.render(screen,w.cam);
        }finally{
          renderer.setRenderTarget(before);
          for(const item of batch)item.geometry.attributes=item.normal;
          screen.clear();
        }
      }
    }finally{empty.dispose()}
  }
  advance(frameCost){
    if(frameCost>15.5||document.hidden)return;
    const t0=performance.now(),{world:w,stage,target}=this;
    const r=w.renderer;
    const windowMs=Math.min(2.15,Math.max(.72,11.7-frameCost));
    while(this.textures.length){
      const {t,valid}=this.textures.shift();
      if(!valid())continue;
      if(r.properties.get(t).__version!==t.version){
        r.initTexture(t);this.taken++;
        if(performance.now()-t0>windowMs)break;
      }
    }
    if(!this.batches.length||performance.now()-t0>windowMs)return;
    const group=this.batches[0];
    if(!group.valid()||group.zone.group.visible&&group.i>32){this.batches.shift();return}
    const objects=stage.children;
    objects.length=0;
    for(const o of w.scene.children){
       if(o.isLight||o.children.some(c=>c.isLight))objects.push(o);
    }
    stage.environment=w.scene.environment;stage.environmentIntensity=w.scene.environmentIntensity;
    stage.fog=w.scene.fog;
    const prev=r.getRenderTarget(),restore=[];
    let n=0;
    while(group.i<group.items.length&&restore.length<18&&n<56000){
      const o=group.items[group.i++];
      if(o.visible&&group.zone.group.visible)continue;
      restore.push([o,o.visible,o.frustumCulled]);
      o.visible=true;o.frustumCulled=false;
      n+=(o.geometry.index?.count||0)/3;
      objects.push(o);
    }
    if(group.i===group.items.length)this.batches.shift();
    if(!restore.length)return;
    try{
      r.setRenderTarget(target);
      r.render(stage,w.cam);this.drawn+=restore.length;
    }finally{
      r.setRenderTarget(prev);
      for(const [o,v,f] of restore){o.visible=v;o.frustumCulled=f}
      objects.length=0;
    }
  }
}
