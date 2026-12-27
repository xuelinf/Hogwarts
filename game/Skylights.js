// Linear HDR panoramas from pocket_sky.py. No render pass or GLSL change.
// All CPU arrays are top-down like HDRLoader, with a half-float alpha of 1.
export function decodeSky(bytes, {w,h,shift}) {
  const n=w*h;
  if(!Number.isInteger(h)||h<1||h>1024||w!==2*h||(shift!==2&&shift!==3)||bytes.length!==n*6)
    throw Error('Invalid HDR proxy extent');
  const rgba=new Uint16Array(n*4);
  let p=0;
  for(let y=0;y<h;y++){
    let r=0,g=0,b=0;
    for(let end=p+w;p<end;p++){
      const x=bytes[p]|(bytes[3*n+p]<<8);
      const a=bytes[n+p]|(bytes[4*n+p]<<8);
      const z=bytes[2*n+p]|(bytes[5*n+p]<<8);
      r+=(x>>>1)^-(x&1);
      g+=(a>>>1)^-(a&1);
      b+=(z>>>1)^-(z&1);
      rgba[4*p]=(g+r)<<shift;
      rgba[4*p+1]=g<<shift;
      rgba[4*p+2]=(g+b)<<shift;
      rgba[4*p+3]=0x3c00;
    }
  }
  return rgba;
}

function configure(T,key,t) {
  // Look, Loch and FourWinds sample daylight exclusively at LOD 0.
  t.generateMipmaps=key!=='west'&&key!=='dusk';
  t.minFilter=t.generateMipmaps?T.LinearMipmapLinearFilter:T.LinearFilter;
  t.magFilter=T.LinearFilter;
  t.wrapS=T.RepeatWrapping;
  t.mapping=T.EquirectangularReflectionMapping;
  t.colorSpace=T.LinearSRGBColorSpace;
  t.flipY=true;
  t.needsUpdate=true;
  return t;
}

const skyUniform={west:'uWest',dusk:'uDuskSky',vault:'uVault'};

function release(textures) {
  for(const t of new Set(Object.values(textures))){
    t.dispose();
    // Look keeps the original references for resolve() after promotion.
    if(t.isDataTexture)t.image.data=null;
  }
}

/**
 * Pass dusk:.46 only for the college's fixed blend. Omit dusk for an
 * animated sky. read() returns a texture, resolve() follows upgraded probes.
 * Call upgrade(key,uniforms,scene) on demand. A failed promotion leaves the
 * active proxy untouched, and the caller may retry it later.
 */
export function createSkylights(campus,T,hd,{compact=true,dusk=null,stage=null}={}) {
  const waiting=new Map();
  let worker,id=0,sent=false;
  function originalTexture(url){
    if(typeof Worker==='undefined'||typeof T.DataUtils?.toHalfFloat!=='function')return hd.loadAsync(url);
    if(!worker){
      worker=new Worker(new URL('./Prism.js',import.meta.url),{type:'module'});
      worker.onmessage=({data:{id,pixels,w,h,error}})=>{
        const job=waiting.get(id);if(!job)return;
        waiting.delete(id);
        if(error)job.reject(Error(error));
        else job.resolve(new T.DataTexture(pixels,w,h,T.RGBAFormat,T.HalfFloatType));
      };
      worker.onerror=e=>{
        for(const p of waiting.values())p.reject(Error(e.message));
        waiting.clear();worker?.terminate();worker=null;sent=false;
      };
    }
    let table;
    if(!sent){
      table=new Uint16Array(65536);
      for(let e=0;e<256;e++){
        const scale=2**(e-128)/255;
        for(let n=1;n<256;n++)table[(e<<8)+n]=T.DataUtils.toHalfFloat(Math.min(65504,n*scale));
      }
      sent=true;
    }
    return new Promise((resolve,reject)=>{
       const key=++id;
       waiting.set(key,{resolve,reject});
       worker.postMessage({url,id:key,table},table?[table.buffer]:[]);
    }).catch(error=>{
       if(closed)throw error;
       console.warn('Using standard HDR loader',url,error);
       return hd.loadAsync(url);
    });
  }
  const small=compact&&typeof DecompressionStream==='function';
  const fixed=small&&dusk===.46;
  const slotName=key=>fixed&&(key==='west'||key==='dusk')?'evening':key;
  const original=key=>campus.manifest.sky[key]||campus.manifest.reflections[key]||'sky/'+key+'.hdr';
  const slots=new Map(), replacements=new WeakMap();
  const controller=new AbortController();
  let index,closed=false;

  async function fetchSky(path){
    const res=await fetch(campus.url(path),{signal:controller.signal});
    if(!res.ok)throw Error('Missing '+path+' ('+res.status+')');
    return res;
  }

  async function proxy(id,keys){
    index??=fetchSky('stream/sky/index.json').then(r=>r.json());
    const manifest=await index;
    if(manifest.format!=='rgb16-delta-v1'||(id==='evening'&&manifest.dusk!==dusk)||
       keys.some(k=>manifest.entries[k]?.full!==original(k)))throw Error('HDR proxy manifest mismatch');
    const rec=manifest.entries[id];
    const res=await fetchSky(rec.file);
    const stream=res.body.pipeThrough(new DecompressionStream('deflate'));
    const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
    const rgba=decodeSky(bytes,rec);
    const t=configure(T,keys[0],new T.DataTexture(rgba,rec.w,rec.h,T.RGBAFormat,T.HalfFloatType));
    return Object.fromEntries(keys.map(k=>[k,t]));
  }

  async function full(keys){
    const textures={};
    try{
      // Keep the two large RGBE decode buffers out of memory together.
      for(const k of keys){
        textures[k]=configure(T,k,await originalTexture(campus.url(original(k))));
        if(closed)throw Error('Skylights disposed');
      }
      return textures;
    }catch(e){release(textures);throw e}
  }

  async function initial(id,slot){
    if(small){
      try{
        slot.textures=await proxy(id,slot.keys);
        slot.proxy=true;
      }catch(e){
        if(closed)throw e;
        console.warn('Using original HDR for '+id,e);
      }
    }
    if(!slot.textures)slot.textures=await full(slot.keys);
    if(closed){release(slot.textures);throw Error('Skylights disposed')}
  }

  async function read(key){
    if(closed)throw Error('Skylights disposed');
    const id=slotName(key);
    let slot=slots.get(id);
    if(!slot){
      slot={keys:id==='evening'?['west','dusk']:[key]};
      slots.set(id,slot);
      slot.ready=initial(id,slot).catch(e=>{slots.delete(id);throw e});
    }
    await slot.ready;
    if(closed)throw Error('Skylights disposed');
    return slot.textures[key];
  }

  async function promote(slot,uniforms,scene){
    const previous=slot.textures;
    for(const k of slot.keys){
      if(skyUniform[k]&&uniforms?.[skyUniform[k]]?.value!==previous[k])
        throw Error('Sky uniform missing or detached: '+k);
    }
    const next=await full(slot.keys);
    if(closed){release(next);return false}
    if(stage){
      try{for(const t of new Set(Object.values(next)))await stage(t,()=>closed)}
      catch(e){release(next);throw e}
      if(closed){release(next);return false}
    }
    // Swap both views of a shared evening panorama in the same turn.
    for(const k of slot.keys){
      const target=skyUniform[k];
      if(target)uniforms[target].value=next[k];
      else{
        replacements.set(previous[k],next[k]);
        if(scene?.environment===previous[k])scene.environment=next[k];
      }
    }
    slot.textures=next;
    slot.proxy=false;
    release(previous);
    return true;
  }

  async function upgrade(key,uniforms,scene){
    const slot=slots.get(slotName(key));
    if(!slot)return false;
    await slot.ready;
    if(closed||!slot.proxy)return false;
    slot.job??=promote(slot,uniforms,scene).finally(()=>slot.job=null);
    return slot.job;
  }

  function dispose(){
    if(closed)return;
    closed=true;
    worker?.terminate();worker=null;
    for(const job of waiting.values())job.reject(Error('Skylights disposed'));
    waiting.clear();
    controller.abort();
    for(const slot of slots.values())if(slot.textures)release(slot.textures);
    slots.clear();
  }

  return {read,upgrade,resolve:t=>replacements.get(t)??t,dispose};
}
