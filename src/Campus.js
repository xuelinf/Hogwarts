/**
 * Editable campus runtime. No global cache, no implicit renderer, camera or simulation.
 * Three coordinates are in metres with Y upwards. The authoring origin is preserved.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/meshoptimizer/meshopt_decoder.mjs';

import {bindModifiers} from './Modifiers.js';

import {motionTrack} from '../game/Motion.js';
import {assetRoot as localRoot,streaming} from '../game/Resources.js';

async function resource(url, type = 'json') {
  const r = await fetch(url);
  if (!r.ok) throw new Error('Cannot load ' + url + ' · HTTP ' + r.status);
  return r[type]();
}

// glTF creates temporary wrappers for each zone. Intern the completed samplers,
 // so loading another wall never marks a resident 4K source dirty again.
const sharedSamplers = new WeakSet();
class Maps {
  constructor(budget,fast) {
    this.fast=fast;this.native=0;this.nativeErrors=[];
    this.items = new Map();
    this.variants = new WeakMap();
    this.compressed = new Map();
    this.budget = budget;
    this.bytes = 0;
  }
  async blob(url) {
    // Retain compressed bytes only. GPU textures and decoded pixels are released with the last zone.
    let b = this.compressed.get(url);
    if (b) this.compressed.delete(url);
    else {
      let error;
      for (let i=0; i<3 && !b; i++) {
        try { b = await resource(url,'blob'); }
        catch(e) { error=e; if (i<2) await new Promise(r=>setTimeout(r,150*(i+1))); }
      }
      if (!b) throw error;
      this.bytes += b.size;
    }
    this.compressed.set(url,b);
    while (this.bytes>this.budget && this.compressed.size) {
      const first = this.compressed.keys().next().value;
      this.bytes -= this.compressed.get(first).size;
      this.compressed.delete(first);
    }
    return b;
  }
  clear() { this.compressed.clear(); this.bytes=0; }
  acquire(url, held) {
    url = new URL(url, document.baseURI).href;
    let entry = this.items.get(url);
    if (!entry) {
      const promise = this.read(url);
      this.items.set(url, entry = { url, promise, references: 0 });
    }
    if (!held.has(entry)) { held.add(entry); entry.references++; }
    return entry.promise.then(t => {
      // A streamed ImageBitmap can have been promoted to BC7 in-place.
      // copy() onto its real storage class so GLTFLoader's UV transforms
      // and clones retain the compressed mip chain, even in a second zone.
      const sampler = t.isCompressedTexture?new THREE.CompressedTexture().copy(t):new THREE.Texture(t.image);
      sampler.flipY = false;
      sampler.needsUpdate = true;
      return sampler;
    });
  }
  reuse(t) {
    // A zone can finish parsing after the map was promoted by another zone.
    // Reattach that wrapper before interning any of its sampler variants.
    this.tiers?.refresh(t);
    const image = t.image;
    if (!image || !t.isTexture) return t;
    const key = [t.colorSpace,t.flipY,t.wrapS,t.wrapT,t.magFilter,t.minFilter,t.channel,t.anisotropy,
      t.offset.x,t.offset.y,t.repeat.x,t.repeat.y,t.rotation,t.center.x,t.center.y,
      t.generateMipmaps,t.type,t.format,t.premultiplyAlpha].join('/');
    let variants = this.variants.get(image);
    if (!variants) this.variants.set(image, variants = new Map());
    if (variants.has(key)) return variants.get(key);
    variants.set(key,t);
    sharedSamplers.add(t);
    return t;
  }
  async read(url) {
    return this.tiers?this.tiers.read(url):this.full(url);
  }
  async full(url) {
    if(this.fast){
       try{
          const native=await this.fast(url);
          if(native){this.native++;return native}
       }catch(error){this.nativeErrors.push(String(error));console.warn('Using original map',url,String(error))}
    }
    if (typeof createImageBitmap === 'function') {
      const blob = await this.blob(url);
      const image = await createImageBitmap(blob, { colorSpaceConversion:'none', premultiplyAlpha:'none' });
      const t = new THREE.Texture(image);
      t.flipY = false;
      t.needsUpdate = true;
      return t;
    }
    const t = await new THREE.TextureLoader().loadAsync(url);
    t.flipY = false;
    return t;
  }
  release(held) {
    for (const entry of held) {
      if (--entry.references === 0) {
        this.items.delete(entry.url);
        entry.promise.then(t => {
          const group = this.variants.get(t.image);
          if (group) for (const sampler of group.values()) sampler.dispose();
          this.variants.delete(t.image);
          t.dispose(); t.image?.close?.();
        }, () => {});
      }
    }
    held.clear();
  }
}

function disposeMeshes(root) {
   for(const item of releaseList(root)){item.disposeBoundsTree?.();item.dispose()}
}
function* releaseList(root) {
  const instanced=[];
  const geometries = new Set(), materials = new Set(), maps = new Set();
  root.traverse(o => {
    if (!o.isMesh) return;
    if (o.isInstancedMesh) instanced.push(o);
    geometries.add(o.geometry);
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m);
  });
  yield* instanced;
  yield* geometries;
  for (const m of materials) {
    for (const x of Object.values(m)) if (x?.isTexture && !x.isRenderTargetTexture) maps.add(x);
    yield m;
  }
  for (const t of maps) if (!sharedSamplers.has(t)) yield t;
}

/** Look up the source object, including a child that represents a single material slot. */
export function ownerOf(o) {
  while (o && !o.userData.uid) o = o.parent;
  return o || null;
}

export async function openCampus(base = localRoot, options = {}) {
  const root = new URL(base, document.baseURI);
  const [manifest] = await Promise.all([resource(new URL('campus.json',root)), MeshoptDecoder.ready]);
  if (manifest.formatVersion !== 1) throw new Error('Unsupported campus.json version');
  return new Campus(root, manifest, options);
}

export class Campus extends THREE.EventDispatcher {
  constructor(root, manifest, options = {}) {
    super();
    this.base = root;
    this.manifest = manifest;
    this.options = { anisotropy: 8, concurrency: 3, ...options };
    this.root = new THREE.Group();
    this.root.name = manifest.project;
    this.frame = manifest.rest;
    this.meta = new Map(manifest.zones.map(z => [z.id,z]));
    this.nodes = new Map();
    this.zones = new Map();
    this.pending = new Map();
    this.pinnedFrames = new Map();
    this.maps = new Maps(options.sourceCacheBytes ?? 144*1024*1024,options.fast);
    this.reclaim=[];
    this.files = new Map();
    this.canopy = null;
    this.closed = false;
  }
  url(file) { return new URL(file, this.base).href; }
  async data(name) {
    const path = this.manifest.data[name];
    if (!path) throw new Error('Unknown dataset ' + name);
    if (!this.files.has(name)) {
      const f = resource(this.url(path)).catch(e => { this.files.delete(name); throw e; });
      this.files.set(name, f);
    }
    return this.files.get(name);
  }
  async floats(file) {
    if(streaming){
      try{const a=await motionTrack(this,file);if(a)return a}
      catch(e){console.warn('Using original motion track',file,e)}
    }
    return new Float32Array(await resource(this.url(file), 'arrayBuffer'));
  }
  get(uid) { return this.nodes.get(uid); }
  find(needle) {
    const test = typeof needle === 'function' ? needle : o => o.userData.sourceName.includes(needle);
    return [...this.nodes.values()].filter(test);
  }
  loadZone(id) {
    if (this.closed) return Promise.reject(new Error('This campus has been disposed'));
    if (!this.meta.has(id)) return Promise.reject(new Error('Unknown zone ' + id));
    if (this.zones.has(id)) return Promise.resolve(this.zones.get(id));
    if (this.pending.has(id)) return this.pending.get(id);
    const p = this._read(this.meta.get(id)).finally(() => this.pending.delete(id));
    this.pending.set(id,p);
    return p;
  }
  async _read(meta,previous=null) {
    const held = new Set(), manager = new THREE.LoadingManager();
    const failures = [];
    manager.addHandler(/\.(?:png|jpe?g|webp)(?:\?.*)?$/i, {
      load: (url,done,_progress,fail) => this.maps.acquire(url,held).then(done, e => {failures.push(url + ' (' + String(e) + ')'); fail(e);})
    });
    let gltf;
    try {
      const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
      const uri=this.url(meta.file);
      if(meta.shell&&meta.file.endsWith('.bin')){
        const response=await fetch(uri);
        if(!response.ok)throw Error(meta.id+' · HTTP '+response.status);
        const raw=await new Response(response.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
        gltf=await loader.parseAsync(raw,new URL('./',uri).href);
      }else gltf = await loader.loadAsync(uri);
      if (this.closed) throw new Error('Campus closed during load');
      if (failures.length || held.size !== meta.textures.length) throw new Error(meta.id + ' missing texture ' + failures.join(' '));
      const wind=[];
      if ((meta.id==='L08' || meta.id==='L09') && !this.canopy) {
        const [key,rows] = await Promise.all([this.data('canopy'),this.floats('data/canopy.f32')]);
        this.canopy={ rows, keys:new Map(key.names.map((k,i)=>[k,i])) };
      }
      const group = gltf.scene;
      const defs = gltf.parser.json.nodes;
      if (group.children.length !== meta.nodes) throw new Error('Unexpected node count ' + meta.id);
      const ids = [], materialSet = new Set();
      for (let j=0; j<group.children.length; ++j) {
        const node = group.children[j];
        const def = defs[gltf.parser.json.scenes[0].nodes[j]];
        Object.assign(node.userData,def.extras);
        ids.push(node.userData.uid);
        if (!node.userData.uid || (this.nodes.has(node.userData.uid) && !previous?.ids.includes(node.userData.uid))) throw new Error('Invalid node id in ' + meta.id);
        node.traverse(o => {
          if (!o.isMesh) return;
          if (o.isInstancedMesh && o.geometry.attributes._flex) {
            const g=o.geometry;
            // r188's InstancedMesh has no shared weights until requested. Retain a portable rest mesh.
            g.morphAttributes.position=[g.attributes._flex,g.attributes._lag];
            g.morphTargetsRelative=true;
            THREE.Mesh.prototype.updateMorphTargets.call(o);
            const index=this.canopy.keys.get(node.userData.sourceName);
            if (index===undefined) throw new Error('Missing canopy profile '+node.userData.sourceName);
            wind.push({ index, target:o.morphTargetInfluences });
          }
          const m = o.material;
          if (m.userData.surface === 'volume') o.visible = false;
          if (materialSet.has(m)) return;
          materialSet.add(m);
          for (const name of ['map','normalMap','metalnessMap','roughnessMap','emissiveMap','aoMap']) {
            const t = m[name];
            if (!t) continue;
            t.anisotropy = this.options.anisotropy;
            m[name] = this.maps.reuse(t);
          }
        });
      }
      group.name = meta.id + ' · ' + meta.label;
      group.userData.zone = meta.id;
      const clips = gltf.animations;
      const mixer = clips.length ? new THREE.AnimationMixer(group) : null;
      const actions = clips.map(clip => {
        const a = mixer.clipAction(clip);
        a.setLoop(THREE.LoopOnce,1); a.clampWhenFinished = true; return a.play();
      });
      const segment = { id:meta.id, meta, group, ids, materials:materialSet, clips, actions, mixer, held, wind };
      segment.modifiers=await bindModifiers(this,segment);
      if(this.closed) throw new Error('Campus closed during load');
      this._pose(segment);
      if(!previous)this.commitZone(segment);
      return segment;
    } catch (e) {
      if (!previous&&this.zones.has(meta.id)) this.unload(meta.id);
      else { if (gltf) disposeMeshes(gltf.scene); this.maps.release(held); }
      throw e;
    }
  }
  commitZone(segment) {
    const {id,group,ids}=segment;
    this.zones.set(id, segment);
    group.children.forEach((node,index) => this.nodes.set(ids[index],node));
    this.root.add(group);
    this.dispatchEvent({type:'load',zone:segment});
  }
  discardZone(segment) {
    if(!segment)return;
    segment.mixer?.stopAllAction();
    if(this.options.incremental&&!this.closed)this.reclaim.push(releaseList(segment.group));
    else disposeMeshes(segment.group);
    this.maps.release(segment.held);
  }
  async load(ids, onProgress) {
    const parts = [...new Set(typeof ids==='string'?[ids]:ids)];
    for (const id of parts) if (!this.meta.has(id)) throw new Error('Unknown zone ' + id);
    const total = parts.reduce((s,n) => s+this.meta.get(n).bytes,0);
    let cursor=0, bytes=0, done=0, error;
    const worker = async () => {
      while (cursor<parts.length && !error) {
        const id = parts[cursor++];
        try {
          const r = await this.loadZone(id);
          bytes += r.meta.bytes;
          onProgress?.({id,done:++done,count:parts.length,bytes,total,progress:bytes/total});
        } catch (e) { error = e; }
      }
    };
    await Promise.all(Array.from({length:Math.max(1,Math.min(parts.length,this.options.concurrency))},worker));
    if (error) throw error;
    return this;
  }
  async loadPreset(id, { replace = false, onProgress } = {}) {
    const ids = this.manifest.presets[id];
    if (!ids) throw new Error('Unknown preset ' + id);
    if (replace) for (const old of this.zones.keys()) if (!ids.includes(old)) this.unload(old);
    return this.load(ids,onProgress);
  }
  loadAll(onProgress) { return this.loadPreset('all',{onProgress}); }
  _pose(z) {
    z.modifiers?.(this.pinnedFrames.get(z.id)??this.frame);
    if (z.wind.length) {
      const k=Math.floor(this.frame)-1,t=this.frame-1-k;
      const d=this.canopy.rows;
      for (const w of z.wind) {
        const a=(w.index*1440+k)*2,b=k===1439?a:a+2;
        w.target[0]=d[a]+(d[b]-d[a])*t;
        w.target[1]=d[a+1]+(d[b+1]-d[a+1])*t;
      }
    }
    if (!z.mixer) return;
    for (const a of z.actions) { a.paused = false; a.enabled = true; }
    z.mixer.setTime(((this.pinnedFrames.get(z.id)??this.frame)-1)/this.manifest.fps);
  }
  pinZoneFrame(id,frame) {
    if (!this.meta.has(id)) throw new RangeError('Unknown zone '+id);
    if (frame===null) this.pinnedFrames.delete(id);
    else if (Number.isFinite(frame)) this.pinnedFrames.set(id,THREE.MathUtils.clamp(frame,1,this.manifest.frames));
    else throw new TypeError('Expected a frame number or null');
    const z=this.zones.get(id);
    if(z)this._pose(z);
    return this;
  }
  setDoor(progress) {
    return this.pinZoneFrame('H05',progress===null?null:1015+THREE.MathUtils.clamp(progress,0,1)*99);
  }
  seekFrame(number) {
    if (!Number.isFinite(number)) throw new TypeError('Frame must be finite');
    this.frame = THREE.MathUtils.clamp(number,1,this.manifest.frames);
    for (const z of this.zones.values()) this._pose(z);
    this.dispatchEvent({type:'frame',frame:this.frame});
    return this;
  }
  advance(seconds) {
    const {fps,frames} = this.manifest;
    return this.seekFrame(1+THREE.MathUtils.euclideanModulo(this.frame-1+seconds*fps,frames));
  }
  pick(raycaster, zones = [...this.zones.keys()]) {
    this.root.updateWorldMatrix(true,true);
    const roots = zones.map(n => this.zones.get(n)?.group).filter(Boolean);
    for (const hit of raycaster.intersectObjects(roots,true)) {
      const o = hit.object;
      if (!o.visible || o.material?.userData.surface === 'volume') continue;
      const node = ownerOf(o);
      if (node) return { ...hit, sourceInstanceId:o.userData.sourceInstanceIds?.[hit.instanceId]??hit.instanceId, node, uid:node.userData.uid, zone:node.userData.zone };
    }
    return null;
  }
  drain(limit=.56){
    if(!this.reclaim.length)return;
    const end=performance.now()+limit;
    do{
      const {done,value}=this.reclaim[0].next();
      if(done)this.reclaim.shift();
      else {value.disposeBoundsTree?.();value.dispose()}
    }while(this.reclaim.length&&performance.now()<end);
  }
  unload(id) {
    const z = this.zones.get(id);
    if (!z) return false;
    this.dispatchEvent({type:'unload',zone:z});
    this.root.remove(z.group);
    z.mixer?.stopAllAction();
    z.mixer?.uncacheRoot(z.group);
    if(this.options.incremental&&!this.closed)this.reclaim.push(releaseList(z.group));
    else disposeMeshes(z.group);
    this.maps.release(z.held);
    for (const uid of z.ids) this.nodes.delete(uid);
    this.zones.delete(id);
    return true;
  }
  dispose() {
    this.closed=true;
    for (const id of this.zones.keys()) this.unload(id);
    this.root.removeFromParent();
    this.files.clear();
    this.drain(Infinity);
    this.maps.clear();
    this.canopy=null;
    this.dispatchEvent({type:'dispose'});
  }
}

export function setLens(camera, mm, gate=36) {
  camera.fov=2*THREE.MathUtils.radToDeg(Math.atan(gate/(2*mm*camera.aspect)));
  camera.updateProjectionMatrix();
}

export function placeCamera(camera,shot) {
  camera.position.fromArray(shot.position);
  camera.up.set(0,1,0);
  camera.lookAt(new THREE.Vector3().fromArray(shot.direction).add(camera.position));
  camera.updateMatrixWorld(true);
  setLens(camera,shot.lens);
}

/** Evaluate a row from data/walks.json or data/cinematics.json at a fractional frame. */
const q0=new THREE.Quaternion(), q1=new THREE.Quaternion(), p0=new THREE.Vector3(), p1=new THREE.Vector3();
export function follow(camera,track,frame) {
  const t=THREE.MathUtils.clamp(frame-track.first,0,track.samples.length-1);
  const j=Math.floor(t), a=track.samples[j], b=track.samples[Math.min(j+1,track.samples.length-1)], u=t-j;
  const walk=a.length===7, k=walk?0:1;
  camera.position.lerpVectors(p0.fromArray(a,k),p1.fromArray(b,k),u);
  if (walk) camera.quaternion.slerpQuaternions(q0.fromArray(a,3),q1.fromArray(b,3),u);
  else camera.lookAt(p0.fromArray(a,4).lerp(p1.fromArray(b,4),u).add(camera.position));
  camera.updateMatrixWorld(true);
  setLens(camera,walk?track.lens:THREE.MathUtils.lerp(a[7],b[7],u));
}
