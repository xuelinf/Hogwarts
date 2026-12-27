import * as T from 'three';
import {transfer} from './Transfer.js';
export function bedrock(owner,renderer){
  let ended=false,job,source;
  function texture(n,pixels){
    const t=new T.DataArrayTexture(pixels,n,n,6);
    t.name='Inlet / six surface scans';
    t.format=T.RedFormat;t.unpackAlignment=1;
    t.generateMipmaps=n>1;t.minFilter=n>1?T.LinearMipmapLinearFilter:T.LinearFilter;
    t.magFilter=T.LinearFilter;t.anisotropy=2;t.needsUpdate=true;
    return t;
  }
  const entry={value:texture(1,new Uint8Array(6).fill(128))};
  owner.addEventListener('dispose',()=>{
    ended=true;source?.terminate();entry.value.dispose();
  });
  function warm(){
    if(ended||job||navigator.connection?.saveData||!renderer)return;
    const n=(navigator.deviceMemory||8)<4?512:1024;
    job=new Promise((accept,reject)=>{
       source=new Worker(new URL('./Gneiss.js',import.meta.url),{type:'module'});
       source.onerror=reject;
       source.onmessage=({data})=>data.error?reject(Error(data.error)):accept(data);
       source.postMessage(n);
    }).then(async d=>{
       if(ended)return;
       const t=texture(d.n,d.pixels);
       try{await transfer(renderer,t,()=>ended)}
       catch(e){t.dispose();throw e}
       if(ended){t.dispose();return}
       const previous=entry.value;entry.value=t;previous.dispose();
    }).catch(e=>{if(!ended)console.warn('Using surveyed vertex albedo',e)}).finally(()=>{source?.terminate();source=null});
  }
  return {entry,warm};
}
