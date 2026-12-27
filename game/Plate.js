// The nine samples are accumulated in linear colour. They all share one
// simulation instant and one field of view. There is no capture of DOM text.
function readPixels(canvas){
  return new Promise((ok,fail)=>canvas.toBlob(blob=>{
    if(blob&&blob.size)ok(blob);
    else fail(Error('浏览器没有返回照片，请重试。'));
  },'image/png'));
}

export function plateSize(aspect){
  const a=Number.isFinite(aspect)&&aspect>0?aspect:16/9;
  // The long edge is 3840 px. Preserve the framing on 16:10 Mac screens,
  // ultrawides and portrait displays as well as a 16:9 Windows display.
  return [Math.max(2,2*Math.round(1920*Math.min(1,a))),
          Math.max(2,2*Math.round(1920*Math.min(1,1/a)))];
}

export function expose(w){
  const {renderer:r,canvas,film,cam}=w;
  const [width,height]=plateSize(cam.aspect);
  const gl=r.getContext();
  if(gl.isContextLost()||Math.min(r.capabilities.maxTextureSize,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE))<Math.max(width,height))
    throw Error('当前设备无法建立 4K 画布。');
  const initial={width:canvas.width,height:canvas.height,samples:film.main.samples,
    quality:w.quality,hold:w.hold,stats:w.stats,prep:w.lastPrep,frame:w.frame,
    light:w.rooms.lampFactor,lantern:w.lantern.intensity};
  try{
    // Separate subpixel positions already integrate coverage. Keeping a
    // 4x multisample buffer here would waste hundreds of MiB of GPU memory.
    w.hold=true;w.quality=2;
    film.main.dispose();film.main.samples=0;
    r.setSize(width,height,false);film.setSize(width,height);
    if(canvas.width!==gl.drawingBufferWidth||canvas.height!==gl.drawingBufferHeight)
      throw Error('浏览器限制了照片尺寸，未保存缩小的照片。');
    w.draw(0,true,true);
    if(gl.isContextLost())throw Error('渲染中断，请重试。');
    // toBlob snapshots the canvas synchronously before encoding begins.
    const image=readPixels(canvas);
    return image.then(blob=>({blob,width,height}));
  }finally{
    w.hold=initial.hold;w.quality=initial.quality;
    w.stats=initial.stats;w.frame=initial.frame;w.lastPrep=initial.prep;
    w.lastReflect=-10;w.rooms.lampFactor=initial.light;w.lantern.intensity=initial.lantern;
    film.main.dispose();film.main.samples=initial.samples;
    r.setSize(initial.width,initial.height,false);
    film.setSize(initial.width,initial.height);
  }
}

export function pictureDesk(w){
  const at=id=>document.getElementById(id);
  const img=at('print'),save=at('download'),status=at('printInfo');
  let serial=0,url='';
  function release(){
    serial++;
    img.hidden=true;img.removeAttribute('src');
    save.hidden=true;save.removeAttribute('href');
    if(url)URL.revokeObjectURL(url);
    url='';
  }
  async function shoot(){
    release();
    const token=serial,place=at('place').textContent.trim()||'校园';
    status.textContent='正在曝光 · 4K';
    at('putAway').focus();
    try{
      // Present the status and release pointer lock before rendering.
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      if(token!==serial)return;
      const {blob,width,height}=await expose(w);
      if(token!==serial)return;
      img.src=url=URL.createObjectURL(blob);
      await img.decode();
      if(token!==serial)return;
      if(img.naturalWidth!==width||img.naturalHeight!==height)throw Error('照片尺寸不符，请重试。');
      status.textContent=place+'　·　'+width+' × '+height;
      save.href=url;
      const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z/,'Z');
      save.download='Hogwarts-'+place.replace(/[^\p{L}\p{N}-]+/gu,'-')+'-'+stamp+'.png';
      img.hidden=false;save.hidden=false;
    }catch(error){
      if(token===serial)status.textContent=error.message||'暂时无法留影';
    }
  }
  return {shoot,release};
}
