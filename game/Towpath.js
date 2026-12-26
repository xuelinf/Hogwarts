// A sparse patch to L03. Preserve all original LOD index buffers, material
// assignments, vertex streams and prototype counts. No new render objects.
export async function readTowpath(campus) {
  const response = await fetch(campus.url('craft/towpath.ray'));
  if (!response.ok) throw Error('石阵步道数据不可用');
  const buffer = await response.arrayBuffer();
  const u = new Uint32Array(buffer);
  const paths = new Map(), groups = new Map();
  let start = 3;
  if (u[0] === 0x31505754) {
    // During a rolling rebuild the first, single-path edition can be cached.
    paths.set('M2422',{count:u[1],vertices:new Float32Array(buffer,16,8*u[2])});
    start = 4 + 8*u[2];
  } else if (u[0] === 0x32505754) {
    for (let i=0; i<u[1]; i++) {
      const uid = 'M' + u[start], count = u[start+1], changed = u[start+2];
      if (!changed || changed > count || paths.has(uid)) throw Error('步道顶点数据不符');
      const vertices = new Float32Array(buffer, (start+3)*4, 8*changed);
      paths.set(uid,{count,vertices});
      start += 3+vertices.length;
    }
  } else throw Error('步道格式不符');
  const prototypes = u[0] === 0x31505754 ? u[3] : u[2];
  for (let i=0; i<prototypes; i++) {
    const uid = 'P' + String(u[start]).padStart(3,'0');
    const count = u[start+1], changed = u[start+2];
    if (!changed || changed > count || groups.has(uid)) throw Error('步道散布数据不符');
    const rows = new Float32Array(buffer, (start+3)*4, changed*13);
    groups.set(uid,{count,rows});
    start += 3+rows.length;
  }
  if (start !== u.length) throw Error('石阵步道数据不完整');
  return {paths, groups};
}

function regrade(geometry, data) {
  const {position, normal, tangent} = geometry.attributes;
  if (position.count !== data.count) throw Error('石阵步道顶点顺序不符');
  const p = data.vertices;
  for (let i=0; i<p.length; i+=8) {
    const k = p[i];
    position.setY(k,p[i+1]);
    normal.setXYZ(k,p[i+2],p[i+3],p[i+4]);
    tangent?.setXYZ(k,p[i+5],p[i+6],p[i+7]);
  }
  position.needsUpdate = normal.needsUpdate = true;
  if (tangent) tangent.needsUpdate = true;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

function settle(mesh, {count,rows}) {
  const matrix = mesh.instanceMatrix;
  if (matrix?.count !== count) throw Error('步道散布点数不符');
  for (let i=0; i<rows.length; i+=13) {
    const start = 16*rows[i];
    for (let col=0; col<4; col++) {
      const j = i+1+col*3, k = start+col*4;
      matrix.array[k] = rows[j];
      matrix.array[k+1] = rows[j+1];
      matrix.array[k+2] = rows[j+2];
    }
  }
  matrix.needsUpdate = true;
  mesh.boundingBox = mesh.boundingSphere = null;
}

// Apply before building culling lists. Absolute transforms make rebinding
// deterministic even if a zone has been streamed out and back in.
export function bindTowpath(group, data) {
  for (const node of group.children) {
    const uid = node.userData.uid;
    const updates = data.groups.get(uid);
    const path = data.paths.get(uid);
    if (!path && !updates) continue;
    node.traverse(mesh => {
      if (!mesh.isMesh) return;
      if (updates) settle(mesh,updates);
      else regrade(mesh.geometry,path);
    });
  }
}
