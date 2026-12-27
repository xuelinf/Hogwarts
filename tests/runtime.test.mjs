import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {edition} from '../game/Edition.js';
import {asset,assetRoot} from '../game/Resources.js';
import {Ground,navUrl} from '../game/Ground.js';
import {angle} from '../game/Traveler.js';

const root = new URL('../',import.meta.url);
const read = name=>readFile(new URL(name,root));
const manifest=JSON.parse(await read('assets.lock.json'));

test('runtime and packs share a pinned immutable edition',()=>{
  assert.equal(edition.id,manifest.id);
  assert.equal(edition.digest,manifest.digest);
  assert.equal(edition.files,manifest.files);
  assert.deepEqual(edition.packs,manifest.packs.filter(p=>!p.optional).map(p=>p.key));
  assert.ok(assetRoot.pathname.endsWith('/'+manifest.id+'/'));
  assert.equal(asset('navigation/places.json').href,navUrl('places.json').href);
  const list=[],sources=new Set();
  for(const p of manifest.packs){
    assert.ok(p.bytes>0 && p.bytes<200000000);
    assert.equal(p.archive,p.key+'-'+p.sha256.slice(0,12)+'.zip');
    for(const [name,n,sha] of p.files){
      assert.match(sha,/^[0-9a-f]{64}$/);
      assert.equal(sources.has(name),false);
      assert.ok(n>0);
      sources.add(name);
      list.push([p.key,name,n,sha].join('\t')+'\n');
    }
  }
  assert.equal(createHash('sha256').update(list.sort().join('')).digest('hex'),edition.digest);
  assert.equal(sources.size,edition.files);
  for(const name of ['campus.json','craft/catalog.json','navigation/land.deflate','craft/rooms/library01.hall'])assert.ok(sources.has(name),name);
});
test('floor addressing keeps a bridge and the path below separate',()=>{
  // Two cells. Low heights are delta-packed; cell 0 also has a high floor.
  const words=new Uint32Array(3);
  new Uint16Array(words.buffer,0,2).set([100,2]);words.set([0,510],1);
  const floor=new Ground({width:2,height:1,left:0,near:0,cell:1,units:100,stepUnits:22},words.buffer);
  assert.equal(floor.get(0),100);assert.equal(floor.get(1),102);assert.equal(floor.get(2),510);
  assert.equal(floor.at(0,506),2);assert.equal(floor.at(0,108),0);assert.equal(floor.at(0,320),-1);
  assert.equal(floor.index(-.4,.01),-1);
  assert.deepEqual(floor.point(2),{x:.5,y:5.1,z:.5});
  assert.ok(Math.abs(angle(Math.PI*4+.25)-.25)<1e-6);
});
test('the conservative occlusion kernel instantiates without network or imports',async()=>{
  const {instance}=await WebAssembly.instantiate(await read('game/walls.wasm'));
  for(const k of ['install','build','box','ball','settings','store'])assert.equal(typeof instance.exports[k],'function');
});
test('all static import map targets and shipped media resolve',async()=>{
  const html=String(await read('index.html'));
  const im=JSON.parse(html.match(/<script type="importmap">(.+?)<\/script>/)[1]);
  for(const p of Object.values(im.imports))assert.ok(await stat(new URL(p,root)));
  for(const file of ['README.md','docs/release-2.3.md','docs/english.md','docs/development.md','docs/hosting.md','CREDITS.md']){
    for(const [,s] of String(await read(file)).matchAll(/\]\(([^)]+?)\)/g)){
      if(s.startsWith('http')||s.startsWith('#'))continue;
      assert.ok(await stat(new URL(s,new URL(file,root))));
    }
  }
});

test('the campus album covers all navigable floors with pinned photos',async()=>{
  const gallery=String(await read('ui/album.html'));
  const list=JSON.parse(gallery.match(/^const all=(\[.*\]);$/m)[1]);
  const required=manifest.packs.filter(p=>!p.optional).flatMap(p=>p.files.map(f=>f[0]));
  const frames=new Set(required.filter(f=>f.startsWith('craft/views/')&&f.endsWith('.jpg')));
  const floors=list.filter(x=>x.code);
  assert.equal(new Set(list.map(x=>x.id)).size,list.length);
  assert.equal(new Set(floors.map(x=>x.code)).size,100);
  assert.equal(floors.length,409);
  assert.equal(list.length-floors.length,44);
  for(const x of list){
    assert.match(x.id,/^[a-zA-Z0-9_-]+$/);
    assert.equal(x.pos.length,3);
    assert(x.pos.every(Number.isFinite));
    assert.ok(x.frame[0]>0&&x.frame[1]>0&&x.floor>=0&&x.floor<=x.total);
    assert.ok(frames.delete('craft/views/'+x.id+'.jpg'),x.id);
  }
  assert.equal(frames.size,0);
  for(const name of ['craft/spurs.png','craft/ticking.png','craft/portico.ray','craft/soundings.ray','stream/grain/specimens.bin']){
    assert.ok(required.includes(name),name);
  }
});
