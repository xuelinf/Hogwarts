/** Reusable game props. One decode per template, independent animation mixers per copy. */
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {extractGLB} from './Extract.js';

/**
 * Loads only one part of the source zone. Does not add a zone to campus.root.
 * @param {import('./Campus.js').Campus} campus
 * @param {string} uid
 * @param {{family?:boolean,origin?:string,instanceId?:number,cache?:object}} options
 * @returns {Promise<PropTemplate>}
 */
export async function loadProp(campus,uid,options={}){
  const list=await campus.data('objects');
  const entry=list.find(o=>o.id===uid);
  if(!entry)throw new RangeError('Missing object '+uid);
  const at=entry.count?(options.instanceId??0):null;
  const blob=await extractGLB(campus,entry.zone,{...options,uid,origin:options.origin??'auto',instanceId:at});
  const model=await new GLTFLoader().parseAsync(await blob.arrayBuffer(),'');
  const props=new PropTemplate(model,entry);
  return props;
}
export class PropTemplate {
  constructor(gltf,record){
    this.source=gltf.scene;
    this.entry=record;
    this.offset=new T.Vector3().fromArray(gltf.parser.json.scenes[0].extras.translationRemoved);
    this.clips=gltf.animations;
    this.children=new Set();
    this.disposed=false;
  }
  /** Each actor has an outer transform, free for locomotion even when the imported clips animate the part. */
  instantiate({frame=1198,copyMaterials=false,world=false}={}){
    if(this.disposed)throw Error('Disposed prop template');
    const group=new T.Group(),body=this.source.clone(true),materials=new Map();
    group.add(body);group.name=this.entry.name;group.userData.uid=this.entry.id;
    if(world)group.position.copy(this.offset);
    if(copyMaterials)body.traverse(o=>{
      if(!o.isMesh)return;
      if(!materials.has(o.material))materials.set(o.material,o.material.clone());
      o.material=materials.get(o.material);
    });
    const mixer=new T.AnimationMixer(body);
    const actions=this.clips.map(clip=>{
      const a=mixer.clipAction(clip);a.clampWhenFinished=true;
      a.setLoop(T.LoopOnce,1);return a.play();
    });
    const pool=this.children;
    let closed=false;
    const actor={root:group,body,mixer,actions,frame,
      seekFrame(value) {
        if(closed)throw Error('Released prop instance');
        if(!Number.isFinite(value))throw new RangeError('frame must be finite');
        this.frame=T.MathUtils.clamp(value,1,1440);
        for(const a of actions){a.enabled=true;a.paused=false}
        mixer.setTime((this.frame-1)/24);
        return this;
      },
      advance(dt){return this.seekFrame(1+T.MathUtils.euclideanModulo(this.frame-1+dt*24,1440))},
      dispose(){
        if(closed)return;closed=true;
        mixer.stopAllAction();mixer.uncacheRoot(body);
        for(const mat of materials.values())mat.dispose();
        materials.clear();group.removeFromParent();pool.delete(this);
      }
    };
    pool.add(actor);
    return actor.seekFrame(frame);
  }
  dispose(){
    if(this.disposed)return;
    this.disposed=true;
    for(const actor of this.children)actor.dispose();
    const meshes=new Set(),materials=new Set(),maps=new Set();
    this.source.traverse(o=>{if(o.isMesh){meshes.add(o.geometry);materials.add(o.material)}});
    for(const m of materials){
      for(const attr of Object.values(m))if(attr?.isTexture)maps.add(attr);
      m.dispose();
    }
    for(const g of meshes)g.dispose();
    for(const t of maps)t.dispose();
    this.source.clear();this.clips=[];
  }
}
