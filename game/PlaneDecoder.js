import {plane} from './PlaneCodec.js';
self.onmessage=async({data:{url,header}})=>{
  try{
    const value=await plane(url,header);
    self.postMessage(value,[value.raw]);
  }catch(e){self.postMessage({error:String(e)})}
};
