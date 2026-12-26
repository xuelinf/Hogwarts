// Trail occlusion is packed as linear R8, with south at the first row.
// The matching ENU rectangles are in college/trail_contact.py.
import * as T from 'three';
import {asset} from './Resources.js';

export async function contactTexture() {
  const response = await fetch(asset('craft/contact.ray'));
  if (!response.ok) throw Error('林道接触阴影数据不可用');
  const data = await response.arrayBuffer();
  const header = new DataView(data);
  const w = header.getUint32(0,true), h = header.getUint32(4,true);
  if (w !== 4096 || h !== 3840) throw Error('林道接触阴影尺寸不符');
  const bytes = new Blob([new Uint8Array(data,8)]).stream()
    .pipeThrough(new DecompressionStream('deflate'));
  const pixels = new Uint8Array(await new Response(bytes).arrayBuffer());
  if (pixels.length !== w*h) throw Error('林道接触阴影数据不完整');
  const map = new T.DataTexture(pixels,w,h,T.RedFormat,T.UnsignedByteType);
  map.name = 'Trail contact';
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.anisotropy = 4;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

export const contactGLSL = `
uniform sampler2D uContact;
float trailContact(vec2 district) {
  // Derivatives have to be evaluated before any per-fragment early return.
  const vec2 extent = vec2(64.,60.);
  vec2 dx = dFdx(district)/extent, dy = dFdy(district)/extent;
  vec2 offset = district-vec2(cameraPosition.x,-cameraPosition.z);
  float dist2 = dot(offset,offset);
  if (dist2 >= 225.) return 1.;
  vec2 local, span, origin;
  if (district.x > 0.) {
    local = district-vec2(61.,79.);
    span = vec2(38.,34.);
    origin = vec2(0.);
  } else if (district.x > -230.) {
    local = district-vec2(-202.5,51.);
    span = vec2(38.,26.);
    origin = vec2(0.,34.);
  } else {
    local = district-vec2(-284.,90.);
    span = vec2(26.,54.);
    origin = vec2(38.,0.);
  }
  if (any(lessThan(local,vec2(0.))) || any(greaterThanEqual(local,span))) return 1.;
  float loss = textureGrad(uContact,(local+origin)/extent,dx,dy).r;
  return 1.-loss*(1.-smoothstep(23.,225.,dist2));
}
`;
