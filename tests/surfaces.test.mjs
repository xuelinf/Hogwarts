import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from '../vendor/three/build/three.module.js';
import {textile,napShader} from '../game/Nap.js';

// The app's import map only exists in the browser. Resolve the same two
// imports when exercising the actual vertex code in a bare Node checkout.
const here=path=>new URL('../'+path,import.meta.url);
const source=(await readFile(here('game/Quarries.js'),'utf8'))
  .replace("'three'",JSON.stringify(here('vendor/three/build/three.module.js').href))
  .replace("'./Resources.js'",JSON.stringify(here('game/Resources.js').href));
const {bevels,isQuarry}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));

function glazing(faces){
  const mesh=new THREE.BufferGeometry();
  // A rectangle and a clipped triangle sharing one position, not an edge.
  const xyz=new THREE.Float32BufferAttribute([
    0,0,0, 2,0,0, 2,3,0, 0,3,0, 2,3,0, 2,5,0, 4,3,0
  ],3);
  mesh.setAttribute('position',xyz);
  mesh.setIndex(faces);
  mesh.rotateY(.77).translate(11,54,-33);
  const original=xyz.array.slice();
  bevels(mesh);
  assert.deepEqual(xyz.array,original);
  const at=mesh.getAttribute('came');
  assert.equal(at.itemSize,4);
  assert.equal(at.count,7);
  bevels(mesh);
  assert.equal(at,mesh.getAttribute('came'));
  return at.array;
}
test('lead distances are independent of the triangulation of a rotated pane',()=>{
  const one=glazing([0,1,2,2,3,0,4,5,6]);
  const two=glazing([0,1,3,3,1,2,4,5,6]);
  assert.deepEqual(one,two);
  for(let j=0;j<4;j++){
    const lengths=one.slice(4*j,4*j+4).sort();
    [0,0,2,3].forEach((target,i)=>assert.ok(Math.abs(lengths[i]-target)<.00001));
  }
  for(let i=16;i<one.length;i+=4){
    const sides=one.slice(i,i+3).sort();
    assert.ok(sides[0]<.00001&&sides[1]<.00001&&sides[2]>1.4);
  }
});
test('the crown glass treatment leaves opaque stone alone',()=>{
  const material={userData:{surface:'glass'},name:'Folio • ruby'};
  assert.equal(isQuarry(material),true);
  assert.equal(isQuarry({...material,userData:{surface:'solid'}}),false);
  assert.equal(isQuarry({...material,name:'Glen • stone_old'}),false);
});
test('the woven carpet keeps its printed colour under directional pile',()=>{
  const m={name:'Folio • arras | low'};
  assert.equal(textile(m),'rug');
  assert.equal(textile({name:'Folio • velvet'}),'nap');
  assert.equal(textile({name:'Glen • wood'}),'');
  const s={uniforms:{},fragmentShader:THREE.ShaderLib.standard.fragmentShader};
  napShader(s,true,m);
  assert.ok(s.fragmentShader.includes('#include <map_fragment>'));
  assert.ok(s.fragmentShader.includes('pileSample('));
  assert.ok(!s.fragmentShader.includes('#include <normal_fragment_maps>'));
});
test('window, desk, low and full pile data are available without BC7',async()=>{
  const lock=JSON.parse(await readFile(here('assets.lock.json')));
  const core=new Set(lock.packs.filter(p=>!p.optional).flatMap(p=>p.files.map(row=>row[0])));
  for(const k of ['craft/inkstone.ray','craft/blown.png','craft/velour.ray',
                  'stream/grain/velour.ray','stream/zones/C14.bin','levels/C14.lod',
                  'distant/dC10.glb','stream/zones/dC10.bin','stream/zones/C10.bin'])
    assert.ok(core.has(k),k);
});
