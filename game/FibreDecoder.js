// Decode the source images once off the main thread and retain the RGBA8
// texels for later context restoration. No downscaling or palette conversion.
self.onmessage=async({data})=>{
  try{
    const jobs=await Promise.all(data.map(async url=>{
       const response=await fetch(url);
       if(!response.ok)throw Error('Field texture HTTP '+response.status);
       const bitmap=await createImageBitmap(await response.blob(),{premultiplyAlpha:'none',colorSpaceConversion:'none',imageOrientation:'flipY'});
       try{
          const {width,height}=bitmap;
          const frame=new OffscreenCanvas(width,height);
          const c=frame.getContext('2d',{alpha:false,willReadFrequently:true});
          c.drawImage(bitmap,0,0);
          const raw=c.getImageData(0,0,width,height).data.buffer;
          return {width,height,raw};
       }finally{bitmap.close()}
    }));
    self.postMessage(jobs,jobs.map(item=>item.raw));
  }catch(error){self.postMessage({error:String(error)})}
};
