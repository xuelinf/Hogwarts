/** Standalone binary extraction with the host project's copy of Three.js. */
import { Box3, Vector3, Matrix4, Quaternion } from 'three';
import { extract } from './ExtractCore.js';
export { ZoneBytes } from './ExtractCore.js';
const math={Box3,Vector3,Matrix4,Quaternion};
export function extractGLB(campus,zone,options={}){ return extract(math,campus,zone,options); }
