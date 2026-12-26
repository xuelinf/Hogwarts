/** Source light rig in world metres, independent of renderer and simultaneous light budget. */
import * as T from 'three';
const V=T.Vector3;
export async function loadLights(campus) {
  const d=await campus.data('lights');
  const [power,matrices,colors]=await Promise.all([d.power,d.poses,d.colors].map(f=>campus.floats('data/'+f)));
  for(const [key,items,stride] of [['energyTrack',power,1],['poseTrack',matrices,16],['colorTrack',colors,3]]) {
    if(items.length!==d.frames*stride*d.lamps.filter(e=>e[key]!==undefined).length) throw new Error('Inconsistent light data '+key);
  }
  const index=new Map(d.lamps.map((e,j)=>[e.name,j]));
  const b=new T.Matrix4(),pa=new V(),pb=new V(),sa=new V(),sb=new V(),qa=new T.Quaternion(),qb=new T.Quaternion();
  const mix=(data,i,next,t)=>data[i]+(data[i+next]-data[i])*t;
  /** Fractional frames interpolate colour, power, translation, orientation and scale. */
  function sample(id,frame=campus.frame,out={}) {
    if(typeof id==='string')id=index.get(id);
    const def=d.lamps[id];
    if(!def||!Number.isFinite(frame))throw new RangeError('Unavailable light or frame');
    const x=T.MathUtils.clamp(frame-1,0,d.frames-1),j=Math.floor(x),t=x-j,next=j+1===d.frames?0:1;
    out.source=def;
    const m=out.matrix??=new T.Matrix4(),p=out.position??=new V(),c=out.color??=new T.Color();
    out.energy=def.energyTrack===undefined?def.energy:mix(power,def.energyTrack*d.frames+j,next,t);
    if(def.colorTrack===undefined)c.fromArray(def.color);
    else {
      const k=(def.colorTrack*d.frames+j)*3;
      c.setRGB(mix(colors,k,next*3,t),mix(colors,k+1,next*3,t),mix(colors,k+2,next*3,t));
    }
    if(def.poseTrack===undefined)m.fromArray(def.matrix);
    else {
      const k=(def.poseTrack*d.frames+j)*16;
      m.fromArray(matrices,k);
      if(t>0){
        m.decompose(pa,qa,sa);
        b.fromArray(matrices,k+16).decompose(pb,qb,sb);
        m.compose(pa.lerp(pb,t),qa.slerp(qb,t),sa.lerp(sb,t));
      }
    }
    p.setFromMatrixPosition(m);
    return out;
  }
  return {lamps:d.lamps,index,sample};
}

/** Baked illumination already lights the set. Keep only local moving highlights within the real-time budget. */
export function localLighting(bank,points) {
  const candidates=[];
  for(const [id,lamp] of bank.lamps.entries()) {
    if (lamp.type!=='POINT'||lamp.hidden||lamp.energy>=500)continue;
    const s=bank.sample(id,1198);
    s.id=id;
    s.score=0;
    s.dynamic=lamp.energyTrack!==undefined||lamp.poseTrack!==undefined||lamp.colorTrack!==undefined;
    candidates.push(s);
  }
  const eye=new V(),dir=new V(),v=new V(),best=[];
  const size=points.length;
  return (camera,frame)=>{
    camera.getWorldPosition(eye);camera.getWorldDirection(dir);
    best.length=0;
    for(const s of candidates) {
      if(s.dynamic)bank.sample(s.id,frame,s);
      v.subVectors(s.position,eye);
      const r=v.lengthSq();
      if(r>961||s.energy<.025)continue;
      const facing=v.dot(dir)/Math.sqrt(r+.015);
      // Rank by the reference strength so a tiny flame variation cannot repeatedly displace a neighbour.
      s.score=(.3+Math.sqrt(Math.max(.03,s.source.energy)))*(.26+.74*T.MathUtils.smoothstep(facing,-.44,.26))/(3+r);
      let j=best.length;
      while(j>0&&best[j-1].score<s.score)--j;
      if(j>size)continue;
      best.splice(j,0,s);
      if(best.length>size+1)best.pop();
    }
    const threshold=best[size]?.score??0;
    for(let j=0;j<size;j++){
      const s=best[j],p=points[j];
      if(!s){p.intensity=0;p.userData.source=null;continue;}
      p.userData.source=s.source.name;
      p.position.copy(s.position);p.color.copy(s.color);
      // Smoothly fade across the priority boundary to avoid light pops when the view turns.
      const fade=T.MathUtils.smoothstep((s.score-threshold)/Math.max(s.score,1e-12),0,.17);
      p.intensity=Math.min(1.3,s.energy*.016)*fade;
      p.distance=Math.min(7.,2.+Math.sqrt(s.energy)*.7);
    }
  };
}
