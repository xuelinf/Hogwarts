import {asset} from './Resources.js';
// Both transfer-heavy tasks run off the animation thread. Avoid aligning glTF meshopt
// records with copies on the UI thread. Arrays are transferred after lossless decode.
import {MeshoptDecoder as M} from '../vendor/meshoptimizer/meshopt_decoder.mjs';
const root=asset('');
async function get(p){
 const r=await fetch(new URL(p,root));
 if(!r.ok)throw Error(p+' '+r.status);
 return r;
}
async function laminate(size){
 const {layers,tones}=await (await get(size===512?'stream/grain/index.json':'craft/grain.json')).json();
 // These specimens sit beside both atlas resolutions. Keep their original
 // pixels until the worker builds the selected GPU tier. The ivy has real alpha.
 if(layers.length!==44)throw Error('Unexpected carpentry atlas');
 layers.push(['craft/freestone.png'],['craft/quarterOak.png'],['craft/ivies.png'],['craft/autumn.png'],['craft/botany.png'],['craft/heath.png'],['craft/monstera.png'],['craft/betula.png'],['craft/hessian.png'],['craft/foliose.png'],['craft/ticking.png'],['craft/spurs.png']);
 const canvas=new OffscreenCanvas(size,size);
 const ctx=canvas.getContext('2d',{willReadFrequently:true,alpha:true});
 const small=512;
 const surface=new Uint8Array(size*size*4*layers.length),relief=new Uint8Array(small**2*4*10);
 let hasTips=true;
 const tucked=size===512&&layers.length===56;
 let jobs=layers.flatMap((paths,i)=>paths.map((path,j)=>[i,j,path]));
 // Identical RGBA bytes from the brush pack's 512-pixel worker pass.
 // The higher tier always uses the original lossless sources.
 if(tucked){
    const url='stream/grain/specimens.bin';
    try{
      const packed=await get(url);
      const raw=await new Response(packed.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
      const last=44+raw.byteLength/(size*size*4);
      if(last!==layers.length&&last!==54&&last!==55)throw Error('Painted layers truncated');
      surface.set(new Uint8Array(raw),44*size*size*4);
      jobs=jobs.filter(([i])=>i<44||i>=last);
    }catch(e){console.warn('Reading original foliage and stone',e)}
 }
 // Brushing overlay, already matched to the worker's colour space and mip tier.
 // Keep the previous cover available if the optional contact sheet is absent.
 const nap=(async()=>{
   try{
     const r=await get(size===512?'stream/grain/velour.ray':'craft/velour.ray');
     const raw=await new Response(r.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
     if(raw.byteLength!==size*size)throw Error('Velour tile mismatch');
     return new Uint8Array(raw);
   }catch(err){console.warn('Using the original fabric pile',err);return null}
 })();
 const read=async()=>{
   while(jobs.length){
    const [i,j,path]=jobs.shift(),s=j===0?size:small;
    let im;
    try{
      im=await createImageBitmap(await (await get(path)).blob(),{resizeWidth:s,resizeHeight:s,resizeQuality:'high',imageOrientation:'flipY'});
    }catch(err){
      if(i===55){hasTips=false;console.warn('Twig sheet unavailable, retaining the mesh cutouts',err);continue}
      if(i!==54)throw err;
      console.warn('Fine linen unavailable, using the original weave',err);
      continue;
    }
    ctx.globalCompositeOperation='copy';ctx.drawImage(im,0,0,s,s);im.close();
    const a=ctx.getImageData(0,0,s,s).data;
    if(j===0){
     // Convert greyscale modulation to a neutral multiplier so the same timber
     // can be stained in walnut, myrtle and oak without destroying its grain.
     if(tones[i]){
      const [r,g,b]=tones[i].map(v=>124/Math.max(v*255,25));
      for(let k=0;k<a.length;k+=4){
       if(i===7){
         const base=a[k]*r;
         a[k]=a[k+1]=a[k+2]=base;
       }else{
         const y=(a[k]*r*.45+a[k+1]*g*.42+a[k+2]*b*.13);
         a[k]=a[k]*r*.61+y*.39;a[k+1]=a[k+1]*g*.61+y*.39;a[k+2]=a[k+2]*b*.61+y*.39;
       }
      }
     }
     surface.set(a,i*a.length);
    }else{
     const index=a.length*(i===40?8:i===42?9:i);
     if(j===1)for(let k=0;k<a.length;k+=4){
       relief[index+k]=a[k];relief[index+k+1]=a[k+1];relief[index+k+2]=a[k+2];
     }
     else{
       const scale=128/(255*Math.max(.12,tones[i]?.[3]??.79));
       for(let k=0;k<a.length;k+=4)relief[index+k+3]=Math.min(255,a[k+1]*scale);
     }
    }
   }
 };
 await Promise.all(Array.from({length:3},read));
 const napTile=await nap;
 if(napTile)for(let i=0,j=41*size*size*4+3;i<napTile.length;i++,j+=4)surface[j]=napTile[i];
 return [{surface:hasTips?surface:surface.subarray(0,55*size*size*4),relief,size,small,count:hasTips?layers.length:55},[surface.buffer,relief.buffer]];
}
async function unpack(key){
 let bin=await (await get('craft/rooms/'+encodeURIComponent(key)+'.hall')).arrayBuffer();
 const fmt=new DataView(bin);
 if(fmt.getUint32(0,true)===0x5a4c4148){
    const raw=fmt.getUint32(4,true);
    const pipe=new Blob([new Uint8Array(bin,8)]).stream().pipeThrough(new DecompressionStream('deflate'));
    bin=await new Response(pipe).arrayBuffer();
    if(bin.byteLength!==raw)throw Error('Room length '+key);
 }
 const len=new DataView(bin).getUint32(0,true);
 const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(bin,4,len)));
 const src=([index,n])=>new Uint8Array(bin,index+len+4,n);
 const transfers=[];
 const add=a=>{transfers.push(a.buffer);return a};
 async function uncompress(section){
    if(!section)return;
    const stream=new Blob([src(section.chunk)]).stream().pipeThrough(new DecompressionStream('deflate'));
    section.data=add(new Uint8Array(await new Response(stream).arrayBuffer()));
 }
 const patches=Promise.all([uncompress(meta.shadow),uncompress(meta.ground)]);
 await M.ready;
 const step=[12,4,8,4,4,4,4];
 for(const p of meta.parts){
    p.arrays=p.seg.map((seg,j)=>{
       const n=j===6?p.i:p.n,y=add(new Uint8Array(n*step[j]));
       M.decodeGltfBuffer(y,n,step[j],src(seg),j===6?'INDICES':'ATTRIBUTES');
       return y;
    });
 }
 await patches;
 return [meta,transfers];
}
self.onmessage=async({data:{key,size}})=>{
 try{
    const [data,buffers]=key==='$grain'?await laminate(size):await unpack(key);
    self.postMessage({key,data},buffers);
 }catch(e){self.postMessage({key,error:e.message+' '+e.stack})}
};
