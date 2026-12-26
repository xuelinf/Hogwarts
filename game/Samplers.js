import {asset,gpuPack} from './Resources.js';
// Optional GPU-native equivalents of the original maps. A full mip chain
// travels as one immutable array; material samplers share those bytes.
import * as T from 'three';
export async function nativeTextures(renderer){
   if(!gpuPack||!renderer.extensions.has('EXT_texture_compression_bptc'))return null;
   if(new URL(location.href).searchParams.has('uncompressed'))return null;
   const table=asset('craft/bptc/table.json');
   try{
      const response=await fetch(table);
      if(!response.ok)return null;
      const files=new Set(await response.json());
      return async url=>{
          const name=decodeURIComponent(new URL(url).pathname.split('/').pop());
          if(!files.has(name))return null;
          const result=await fetch(new URL(encodeURIComponent(name)+'.bin',table));
          if(!result.ok)throw Error('Missing equivalent for '+name);
          const data=await result.arrayBuffer();
          const [magic,w,h,n]=new Uint32Array(data,0,4);
          if(magic!==0x37434248||!w||!h||w%4||h%4||n!==1+Math.floor(Math.log2(Math.max(w,h))))throw Error(name);
          const mips=[];
          let start=16;
          for(let level=0;level<n;level++){
             const width=Math.max(1,w>>level),height=Math.max(1,h>>level);
             const count=16*Math.ceil(width/4)*Math.ceil(height/4);
             mips.push({data:new Uint8Array(data,start,count),width,height});
             start+=count;
          }
          if(start!==data.byteLength)throw Error('Mip byte count: '+name);
          const t=new T.CompressedTexture(mips,w,h,T.RGBA_BPTC_Format,T.UnsignedByteType);
          t.flipY=false;t.needsUpdate=true;
          return t;
      };
   }catch{return null}
}
export function warmSamplerSet(renderer,campus){
  const unique=new Set();
  for(const {materials} of campus.zones.values()){
    for(const m of materials)for(const key of ['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap']){
       const t=m[key];
       if(t?.isTexture&&t.image?.width*t.image?.height>=1024*512)unique.add(t);
    }
  }
  for(const t of unique)renderer.initTexture(t);
  return unique.size;
}
