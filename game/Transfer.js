// Upload full-resolution pages behind the current texture, then swap at the
// caller. Keep the original buffer attached for WebGL context restoration.
// No placeholder is ever bound while only part of the new map is ready.
import * as T from 'three';

const frame=()=>new Promise(done=>requestAnimationFrame(done));
const MiB=1024*1024;
export async function transfer(renderer,t,stop=()=>false) {
  const {data,width:w,height:h,depth:d=1}=t.image;
  const gl=renderer.getContext();
  const check=()=>{if(stop()||gl.isContextLost())throw Error('Texture transfer interrupted')};
  check();
  const stack=t.isDataArrayTexture||t.isData3DTexture;
  if(!data||data.byteLength<5*MiB||t.isCompressedTexture||!('mipmapsAutoUpdate' in t)){
    renderer.initTexture(t);return;
  }
  const stride=data.length/h/d;
  const bytes=stride*data.BYTES_PER_ELEMENT;
  const storage=t.source,auto=t.mipmapsAutoUpdate;
  const pos=new T.Vector3();
  // dataReady=false allocates immutable storage including all mip levels.
  // Defer mip generation until the final slab. Any later restore can use
  // ordinary Three.js upload from the original, complete image data.
  storage.dataReady=false;
  t.mipmapsAutoUpdate=false;
  try {
    await frame(); check();
    renderer.initTexture(t);
    storage.dataReady=true;
    let step=4*MiB;
    const size=stack?d:h;
    const row=stack?bytes*h:bytes;
    for(let at=0;at<size;){
      await frame(); check();
      const run=Math.min(size-at,Math.max(1,Math.floor(step/row)));
      const end=at+run;
      if(end===size)t.mipmapsAutoUpdate=auto;
      const pitch=stack?h*stride:stride;
      const pixels=data.subarray(at*pitch,end*pitch);
      // Three's unpack flip reverses each strip within itself. Reverse
      // the destination strip order too, exactly matching a full HDR upload.
      const part=stack?new T.Data3DTexture(pixels,w,h,run):new T.DataTexture(pixels,w,run);
      part.type=t.type;part.format=t.format;part.flipY=t.flipY;
      pos.set(0,stack?0:t.flipY?h-end:at,stack?at:0);
      const tick=performance.now();
      renderer.copyTextureToTexture(part,t,null,pos);
      const elapsed=performance.now()-tick;
      step=Math.min(8*MiB,Math.max(1*MiB,step*(elapsed>2?.53:elapsed<.94?1.34:1)));
      at=end;
    }
  } finally {
    storage.dataReady=true;t.mipmapsAutoUpdate=auto;
  }
}

// The envelope of a full baked field consists of two uint32 dimensions
// followed by a zlib stream. Direct sunshine uses fixed external dimensions.
export async function unpackPlane(url,header=true){
  if(typeof Worker==='function'){
    let worker;
    try{
      worker=new Worker(new URL('./PlaneDecoder.js',import.meta.url),{type:'module'});
      return await new Promise((resolve,reject)=>{
        worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data);
        worker.onerror=e=>reject(Error(e.message));
        worker.postMessage({url:String(url),header});
      });
    }catch(e){console.warn('Decoding light map locally',e)}
    finally{worker?.terminate()}
  }
  const {plane}=await import('./PlaneCodec.js');
  return plane(String(url),header);
}
