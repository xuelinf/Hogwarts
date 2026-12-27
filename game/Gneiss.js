// One irradiance multiplier per UV texel, computed from the matching
// original scan. Keep exposed bedrock neutral under different illuminants.
import {asset} from './Resources.js';
const readings=[["coastal-cliff-01-color-ff7b68ec5.jpg",53.7,22.7],["coastal-cliff-02-color-f2d65dfc3.jpg",76.6,22.7],["namaqualand-cliff-01-color-72501708e.jpg",86.2,20.2],["namaqualand-cliff-02-color-9618e2a42.jpg",86.3,22.8],["rock-face-01-color-447525a84.jpg",89.2,33.4],["rock-face-02-color-928fe2b96.jpg",99,25.1]];
self.onmessage=async({data:n})=>{
 try{
   const pixels=new Uint8Array(n*n*readings.length),canvas=new OffscreenCanvas(n,n);
   const ctx=canvas.getContext('2d',{willReadFrequently:true});
   ctx.globalCompositeOperation='copy';
   for(let i=0;i<readings.length;i++){
      const [file,mean,sigma]=readings[i];
      const resp=await fetch(asset('textures/'+file),{priority:'low'});
      if(!resp.ok)throw Error('Missing surface survey '+file);
      const bmp=await createImageBitmap(await resp.blob(),{resizeWidth:n,resizeHeight:n,imageOrientation:'flipY',resizeQuality:'high'});
      ctx.drawImage(bmp,0,0);bmp.close();
      const src=ctx.getImageData(0,0,n,n).data;
      for(let k=0,j=n*n*i;k<src.length;k+=4){
        const g=.299*src[k]+.587*src[k+1]+.114*src[k+2];
        pixels[j++]=Math.max(0,Math.min(255,Math.round(128+(g-mean)*(43/sigma))));
      }
   }
   postMessage({pixels,n},[pixels.buffer]);
 }catch(e){postMessage({error:String(e)})}
};
