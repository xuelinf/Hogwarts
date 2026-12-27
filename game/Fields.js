// Proxies for the six sampled fields. The indexed foreshore is used verbatim.
import * as T from 'three';
import {asset,streaming} from './Resources.js';
export {asset};

const labels={
  courtyard:'courtyard',whinstone:'whinstone',contact:'Trail contact',
  lanternlight:'Space irradiance / ENU',fire:'Draft cells',fetch:'Wind packets'
};

// pocket_fields.py writes FLD1 with a 24-byte LE header followed by planes.
// Green, alpha and the other channels are physical values, never sRGB.
export function decodeField(key,bytes){
  const header=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(bytes.length<24||header.getUint32(0,true)!==0x31444c46)throw Error('Invalid field header');
  const word=i=>header.getUint16(i,true);
  const w=word(4),h=word(6),d=word(8),mode=word(10);
  const x=word(12),y=word(14),z=word(16),channels=word(18),step=header.getFloat32(20,true);
  if(!Object.hasOwn(labels,key)||!w||!h||!d||w>x||h>y||d>z||![0,1,3].includes(mode)||
     channels!==(key==='contact'?1:key==='fire'?2:4)||bytes.length!==24+w*h*d*channels)
    throw Error('Invalid field dimensions: '+key);
  if(key==='lanternlight'&&(!Number.isFinite(step)||step<=0||d<2)||
     key==='fire'&&(w!==h||h!==d)||key==='fetch'&&(d!==48||w!==h)||
     key==='contact'&&(d!==1||w*60!==h*64)||
     key==='courtyard'&&(d!==1||w*160!==h*232)||key==='whinstone'&&(d!==1||w!==h))
    throw Error('Invalid field sampling domain: '+key);
  const planes=bytes.subarray(24);
  const span=[x*step,y*step,z*step];
  if(channels===1&&mode===0)return {w,h,d,span,data:planes};
  const data=new Uint8Array(planes.length);
  let k=0;
  for(let c=0;c<channels;c++){
    let p=c;
    if(mode===0){
      for(;p<data.length;p+=channels)data[p]=planes[k++];
      continue;
    }
    for(let layer=0;layer<d;layer++)for(let row=0;row<h;row++){
      const end=k+w,stride=w*channels;
      let sum=0;
      if(mode===3&&row!==0){
        for(;k<end;k++,p+=channels)data[p]=(sum+=planes[k])+data[p-stride];
      }else{
        for(;k<end;k++,p+=channels)data[p]=(sum+=planes[k]);
      }
    }
  }
  return {w,h,d,span,data};
}

function texture(key,{w,h,d,data}){
  const volume=key==='lanternlight'||key==='fire';
  const t=volume?new T.Data3DTexture(data,w,h,d):
          key==='fetch'?new T.DataArrayTexture(data,w,h,d):new T.DataTexture(data,w,h);
  t.name=labels[key];
  t.format=key==='contact'?T.RedFormat:key==='fire'?T.RGFormat:T.RGBAFormat;
  t.type=T.UnsignedByteType;
  t.colorSpace=T.NoColorSpace;
  t.flipY=false;
  t.generateMipmaps=!volume;
  t.minFilter=volume?T.LinearFilter:T.LinearMipmapLinearFilter;
  t.magFilter=T.LinearFilter;
  if(!volume)t.anisotropy=key==='contact'?4:2;
  if(key==='fire'||key==='whinstone'||key==='fetch')t.wrapS=t.wrapT=T.RepeatWrapping;
  if(key==='fire')t.wrapR=T.RepeatWrapping;
  t.needsUpdate=true;
  return t;
}

/**
 * Each uniform is shared by all of its consumers, including mist, the
 * reflection pass and fire materials. Swap only its .value on promotion.
 * The caller's existing dispose methods still own the active textures.
 */
export function createFields({compact=streaming,stage=null}={}){
  const slots=new Map(),controller=new AbortController();
  let closed=false;

  async function first(slot){
    const {key,original}=slot;
    if(compact&&typeof DecompressionStream==='function'){
      try{
        const response=await fetch(asset('stream/fields/'+key+'.bin'),{signal:controller.signal});
        if(!response.ok)throw Error('Missing field '+key+' ('+response.status+')');
        const stream=response.body.pipeThrough(new DecompressionStream('deflate'));
        const raw=await new Response(stream).arrayBuffer();
        if(closed)throw Error('Fields disposed');
        const field=decodeField(key,new Uint8Array(raw));
        slot.uniform={value:texture(key,field)};
        slot.proxy=true;
        if(key==='lanternlight')return {
          uVapour:slot.uniform,uPlot:{value:new T.Vector3(...field.span)},uMoisture:{value:.516}
        };
        return slot.uniform;
      }catch(e){
        if(closed)throw e;
        console.warn('Using original field for '+key,e);
      }
    }
    const result=await original();
    slot.uniform=key==='lanternlight'?result.uVapour:{value:result};
    if(closed){slot.uniform.value.dispose();throw Error('Fields disposed')}
    return key==='lanternlight'?result:slot.uniform;
  }

  function uniform(key,original){
    if(closed)throw Error('Fields disposed');
    if(!Object.hasOwn(labels,key)||typeof original!=='function')throw Error('Unknown field '+key);
    let slot=slots.get(key);
    if(!slot){
      slot={key,original};
      slots.set(key,slot);
      slot.ready=first(slot).catch(e=>{slots.delete(key);throw e});
    }
    return slot.ready;
  }

  async function promote(slot){
    const previous=slot.uniform.value;
    const result=await slot.original();
    const next=slot.key==='lanternlight'?result.uVapour.value:result;
    if(closed||previous!==slot.uniform.value){next.dispose();return false}
    if(stage){
      try{await stage(next,()=>closed)}
      catch(e){next.dispose();throw e}
      if(closed||previous!==slot.uniform.value){next.dispose();return false}
    }
    if(slot.key==='lanternlight'){
      const shared=await slot.ready;
      if(closed){next.dispose();return false}
      shared.uPlot.value.copy(result.uPlot.value);
    }
    slot.uniform.value=next;
    slot.proxy=false;
    previous.dispose();
    return true;
  }

  async function upgrade(key){
    const slot=slots.get(key);
    if(!slot)return false;
    await slot.ready;
    if(!slot.proxy||closed)return false;
    slot.job??=promote(slot).finally(()=>slot.job=null);
    return slot.job;
  }

  function dispose(){
    if(closed)return;
    closed=true;
    controller.abort();
    slots.clear();
  }

  return {uniform,lantern:original=>uniform('lanternlight',original),upgrade,dispose};
}
