// The first bronze wheel above the lending desk. Preserve the original
// eye bolt and shorten only the straight length of the suspension bar.
// The same offset seats the chased fittings in scrinium.py.
const rise=1.216;

export function libraryLight(rig){
  const lamp=rig.lamps[rig.index.get('Iron wheel • candle bounce.004')];
  if(!lamp||lamp.type!=='POINT'||lamp.poseTrack!==undefined)return;
  const m=lamp.matrix;
  if(Math.hypot(m[12]+36.5,m[13]-59.889,m[14]+12.016)>.001)return;
  // Its energy track is sampled afresh each frame from this static pose.
  lamp.position[1]=m[13]+=rise;
}

export function lendingWheel(zone){
  if(zone.id!=='I07')return;
  const fitting=zone.group.children.find(o=>o.userData.uid==='M1858');
  if(!fitting)return;
  // GLB M1858 is translated by (-36.5,54,-8), with identity basis. The
  // other wheels, reading lights and animated dust stay in their mounts.
  fitting.traverse(o=>{
    if(!o.isMesh)return;
    const g=o.geometry;
    if(g.userData.lendingWheel)return;
    const p=g.attributes.position;
    let moved=0;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)+4.016;
      if(y>5.274&&y<6.48&&x*x+z*z<1.177*1.177){
        p.setY(i,y+rise);
        moved++;
      }
    }
    if(!moved)return;
    g.userData.lendingWheel=true;
    p.needsUpdate=true;
    g.computeBoundingBox();
    g.computeBoundingSphere();
    // Leave one millimetre for rounding at the extremal rim vertices.
    g.boundingSphere.radius+=.001;
  });
}
