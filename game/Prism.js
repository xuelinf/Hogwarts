// Radiance scanlines. The worker handles only the campus' native -Y,+X
// RGBE images, and the caller retains Three's full loader as the fallback.
let lut;
export function decodeRGBE(data,table){
  const header=new TextDecoder('ascii').decode(data.subarray(0,768));
  const rc=/\n-Y (\d+) \+X (\d+)\r?\n/.exec(header);
  if(!rc||!header.slice(0,rc.index).includes('FORMAT=32-bit_rle_rgbe'))throw Error('HDR header');
  let i=rc.index+rc[0].length;
  const h=Number(rc[1]),w=Number(rc[2]);
  if(h<=0||h>4096||w!==2*h)throw Error('HDR dimensions');
  const row=new Uint8Array(4*w),pixels=new Uint16Array(4*h*w);
  let k=0;
  for(let y=0;y<h;y++){
     if(data[i++]!==2||data[i++]!==2||((data[i++]<<8)|data[i++])!==w)throw Error('HDR row length');
     for(let p=0;p<row.length;){
       const code=data[i++],size=code>128?code-128:code;
       if(!size||p+size>row.length)throw Error('HDR run');
       if(code>128)row.fill(data[i++],p,p+size);
       else{row.set(data.subarray(i,i+size),p);i+=size}
       p+=size;
     }
     for(let x=0;x<w;x++){
        const idx=row[3*w+x]<<8;
        pixels[k++]=table[idx+row[x]];
        pixels[k++]=table[idx+row[x+w]];
        pixels[k++]=table[idx+row[x+w*2]];
        pixels[k++]=0x3c00;
     }
  }
  if(i>data.length)throw Error('Truncated HDR');
  return {pixels,w,h};
}
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope)self.onmessage=async({data:{id,url,table}})=>{
  try{
    if(table)lut=table;
    const response=await fetch(url,{credentials:'omit'});
    if(!response.ok)throw Error('HDR HTTP '+response.status);
    const raw=new Uint8Array(await response.arrayBuffer());
    const result=decodeRGBE(raw,lut);
    self.postMessage({id,...result},[result.pixels.buffer]);
  }catch(e){self.postMessage({id,error:String(e)})}
};
