// Full-rate curves from pocket_motion.py, expanded to the native .f32 layout.
// A frame has consecutive components. All frames of one track are adjacent.
const tracks={
  'data/energy.f32':[1,4,7],
  'data/light_matrix.f32':[16,3,17],
  'data/light_color.f32':[3,3,0],
  'data/canopy.f32':[2,4,15],
  'data/emission.f32':[1,3,0]
};

function expand(raw,spec){
  const header=new DataView(raw);
  if(raw.byteLength<16||header.getUint32(0,true)!==0x31544f4d)throw Error('Invalid motion packet');
  const n=header.getUint16(4,true),frames=header.getUint16(6,true);
  const stride=header.getUint16(8,true),count=header.getUint16(10,true);
  const order=header.getUint16(12,true),precision=header.getUint16(14,true);
  const columns=n*stride,words=frames*count,offset=16+6*columns;
  if(!n||frames!==1440||stride!==spec[0]||order!==spec[1]||precision!==spec[2]||
     columns>65535||!count||count>columns||offset+words*4!==raw.byteLength)
    throw Error('Motion track shape mismatch');
  const rest=new Float32Array(raw,16,columns),ids=new Uint16Array(raw,16+4*columns,columns);
  const bytes=new Uint8Array(raw,offset);
  const curves=new Int32Array(words);
  for(let r=0,p=0;r<count;r++){
    let a=0,b=0,c=0,d=0;
    // Restore each curve independently in the 32-bit integer domain.
    for(let end=p+frames;p<end;p++){
      const z=bytes[p]|(bytes[p+words]<<8)|(bytes[p+2*words]<<16)|(bytes[p+3*words]<<24);
      const signed=(z>>>1)^-(z&1);
      a=order===4?(a+signed)|0:signed;
      b=(b+a)|0;
      c=(c+b)|0;
      d=(d+c)|0;
      curves[p]=d;
    }
  }
  const result=new Float32Array(columns*frames),bits=new Uint32Array(result.buffer);
  for(let i=0;i<columns;i++){
    const id=ids[i],channel=i%stride;
    if(id>=count)throw Error('Invalid motion curve index');
    const base=(i-channel)*frames+channel,first=id*frames;
    if(stride===16||stride===2){
      const scale=(channel>=12&&channel<15?8:1)*2**-precision;
      const origin=rest[i];
      for(let j=0,p=base;j<frames;j++,p+=stride)result[p]=origin+scale*curves[first+j];
    }else{
      // Power keeps its exponent. Material emission and light colour
      // carry every bit of the source floating-point values.
      for(let j=0,p=base;j<frames;j++,p+=stride)bits[p]=curves[first+j]<<precision;
    }
    result[base+1197*stride]=rest[i];
  }
  return result;
}

/** The caller selects delivery mode and can fall back to the original file. */
export async function motionTrack(campus,file){
  if(typeof file!=='string'||!Object.hasOwn(tracks,file))return null;
  const response=await fetch(campus.url('stream/motion/'+file.slice(5,-4)+'.bin'));
  if(!response.ok)throw Error('Missing motion track '+file+' ('+response.status+')');
  const stream=response.body.pipeThrough(new DecompressionStream('deflate'));
  return expand(await new Response(stream).arrayBuffer(),tracks[file]);
}
