import {asset} from './Resources.js';
// The headlands are opaque metric geometry, also seen by the planar lake
// camera. Their daylight visibility is solved together with the old hills.
import * as T from 'three';
import {air} from './Glen.js';

const vertex = `
  attribute vec4 aColour;
  centroid varying vec4 vPaint;
  centroid varying vec3 vSite;
  void main() {
    vSite = position;
    vPaint = vec4(aColour.rgb * aColour.rgb / 4.3, aColour.w);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;

const fragment = air + `
  uniform sampler2D uGrain;
  uniform float uTime;
  centroid varying vec4 vPaint;
  centroid varying vec3 vSite;
  void main() {
    vec3 p = vSite;
    vec2 q = vec2(p.x, -p.z);
    vec2 folded = vec2(.748*q.x+.663*q.y, -.663*q.x+.748*q.y);
    vec2 w = folded + vec2(.125, -.86) * p.y;
    vec2 broad = texture2D(uGrain,w/1624.73).rg;
    vec2 mottle = texture2D(uGrain,(q-uTime*vec2(-.526,.88))/641.21+vec2(.531,.267)).rg;
    float bank = smoothstep(.294,.75,.77*mottle.r+.23*broad.r)
      * (1.-smoothstep(51.,263.,p.y+117.*(broad.g-.5)));
    float rag = smoothstep(.257,.634,.467*mottle.y+.533*broad.g);
    vec3 sky = mix(vec3(.254,.313,.413),vec3(.084,.139,.264),uTwilight);
    vec3 direct = vec3(1.36,.677,.32)*(1.-.84*uTwilight)*vPaint.a;
    // Flecks of copper leaves, at the same metric scale on both banks.
    vec2 tips = texture2D(uGrain,(folded+vec2(.633,-.893)*p.y)/vec2(23.4,41.7)).rg;
    float blades = smoothstep(.268,.793,.42*tips.r+.58*tips.g);
    vec3 c = vPaint.rgb * (sky + direct) * mix(.66,1.83,blades);
    c += vec3(.017,.009,.003)*blades*blades*(1.-.79*uTwilight);
    gl_FragColor = vec4(inAir(c,p,.164+.692*bank,.314+.45*rag),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export async function foreshore(scene,shared) {
  const response = await fetch(asset('craft/foreshore.ray'));
  if (!response.ok) throw Error('湖岸地形数据缺失');
  const file = await response.arrayBuffer();
  const header = new DataView(file);
  const count = header.getUint32(4,true);
  if (header.getUint32(0,true)!==0x314d4952 || count<1 || count>6) throw Error('湖岸分区格式错误');
  const packed = new Blob([new Uint8Array(file,12)]);
  const stream = packed.stream().pipeThrough(new DecompressionStream('deflate'));
  const buffer = await new Response(stream).arrayBuffer();
  if (header.getUint32(8,true)!==buffer.byteLength) throw Error('湖岸数据长度不匹配');
  const view = new DataView(buffer);
  const material = new T.ShaderMaterial({
    name:'Loch · shore and wooded footslopes', uniforms:shared, vertexShader:vertex, fragmentShader:fragment
  });
  const group = new T.Group();
  group.name = 'Loch · foreshores';
  group.matrixAutoUpdate = false;
  let offset = 0;
  for (let i=0;i<count;i++) {
    const n = view.getUint32(offset,true);
    const f = view.getUint32(offset+4,true);
    offset += 8;
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(buffer,offset,n*3),3));
    offset += n*12;
    geometry.setAttribute('aColour',new T.BufferAttribute(new Uint8Array(buffer,offset,n*4),4,true));
    offset += n*4;
    geometry.setIndex(new T.BufferAttribute(new Uint16Array(buffer,offset,3*f),1));
    offset = (offset + 6*f + 3) & ~3;
    geometry.computeBoundingSphere();
    const mesh = new T.Mesh(geometry,material);
    mesh.name = 'Loch · shore ' + (i+1);
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  }
  if (offset!==buffer.byteLength) throw Error('湖岸三角索引不完整');
  group.dispose = () => {
    group.removeFromParent();
    for (const child of group.children) child.geometry.dispose();
    material.dispose();
  };
  scene.add(group);
  return group;
}
