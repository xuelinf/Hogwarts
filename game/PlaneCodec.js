export async function plane(url,header){
  const r=await fetch(url);
  if(!r.ok)throw Error('Light map HTTP '+r.status);
  let width,height,depth,step,body=r.body;
  if(header){
    const source=await r.blob();
    const offset=header==='volume'?16:8;
    const view=new DataView(await source.slice(0,offset).arrayBuffer());
    if(offset===16){
      depth=view.getUint32(8,true);step=view.getFloat32(12,true);
      if(!depth||!Number.isFinite(step)||step<=0)throw Error('Invalid lighting grid');
    }
    width=view.getUint32(0,true);
    height=view.getUint32(4,true);
    body=source.slice(offset).stream();
  }
  const raw=await new Response(body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
  return {width,height,depth,step,raw};
}
