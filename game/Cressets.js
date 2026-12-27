// The two flame channels use all 1440 original samples. Rigid transform
// deltas cost seven signed words at each knot. Evaluate the current frame
// without allocating a 58 MiB array of densely sampled matrices.
export function decodeCressets(bytes,meta){
  const [magic,n,t,keys,knots,step]=new Uint32Array(bytes,0,6);
  const track=24+n*40,link=track+keys*t*8,base=(link+n+3)&~3,plane=knots*n*7;
  if(magic!==0x31584157||n!==meta.count||t!==meta.frames||step<1||knots!==1+Math.ceil((t-1)/step)||
     base+2*plane!==bytes.byteLength||keys>255)throw Error('Incompatible candle light data');
  const rest=new Float32Array(bytes,24,n*10),curves=new Float32Array(bytes,track,keys*t*2);
  const ids=new Uint8Array(bytes,link,n);
  const delta=new Uint8Array(bytes,base),poses=new Float32Array(plane);
  for(let channel=0;channel<7;channel++){
    let pos=channel*knots*n;
    const scale=1/(channel<3?125000:640000);
    for(let i=0;i<n;i++){
      if(ids[i]>=keys)throw Error('Missing candle motion');
      const origin=rest[10*i+channel];
      let q=0;
      for(let k=0;k<knots;k++,pos++){
        q+=((delta[pos]|delta[plane+pos]<<8)<<16)>>16;
        poses[(i*knots+k)*7+channel]=origin+scale*q;
      }
    }
  }
  const apply=(values,frame)=>{
    const f=Math.floor(frame)-1,blend=frame-f-1,next=f===t-1?0:2;
    const a=Math.min(knots-2,Math.floor(f/step));
    const u=(frame-1-a*step)/Math.min(step,t-1-a*step);
    for(let i=0;i<n;i++){
      const p=7*(i*knots+a),q=12*i,b=(ids[i]*t+f)*2;
      for(let l=0;l<7;l++)values[q+l+(l>2?1:0)]=poses[p+l]+(poses[p+l+7]-poses[p+l])*u;
      for(let l=0;l<3;l++)values[q+8+l]=rest[10*i+7+l];
      values[q+3]=curves[b]+(curves[b+next]-curves[b])*blend;
      values[q+11]=curves[b+1]+(curves[b+next+1]-curves[b+1])*blend;
    }
  };
  return {apply,all:new Map(),nodes:{}};
}
export async function readCressets(campus){
  const response=await fetch(campus.url('stream/motion/cressets.bin'));
  if(!response.ok)throw Error('Candle motion '+response.status);
  return decodeCressets(await new Response(response.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer(),campus.meta.get('H08'));
}
