// Fully link the materials specific to the nursery and pitch. A first
// draw on the actual target format also warms the native graphics pipeline.
// The normal distant meshes and their material closures remain untouched.
import * as T from 'three';
import {finishSward} from './Sward.js';
import {housePlant} from './Nursery.js';

function face(source){
  const g=new T.BufferGeometry();
  for(const [key,a] of Object.entries(source.attributes)){
    const n=a.itemSize,b=new a.array.constructor(n*3);
    const stride=a.data?.stride??n, offset=a.offset??0;
    for(let i=0;i<3;i++){
      const j=(source.index?.getX(i)??i)*stride+offset;
      b.set(a.array.subarray(j,j+n),i*n);
    }
    g.setAttribute(key,new T.BufferAttribute(b,n,a.normalized));
  }
  g.setIndex([0,1,2]);
  return g;
}

export function fieldSamples(world,tray){
  const shell=world.campus.zones.get('L17');
  if(!shell)return;
  const sources=new Map(),pitch=[],house=[],plants=[],samples=[];
  shell.group.traverse(o=>{
    if(o.isMesh&&!sources.has(o.material.name))sources.set(o.material.name,o);
  });
  const put=(name,rename=null,plant=null)=>{
    const o=sources.get(name);
    if(!o)return;
    const m=o.material.clone(),g=face(o.geometry);
    const item=(plant||o.isInstancedMesh)?new T.InstancedMesh(g,m,1):new T.Mesh(g,m);
    item.frustumCulled=false;tray.add(item);samples.push(item);
    if(rename){
      m.name=rename;
      house.push(m);
      if(plant){
        g.setAttribute('aBlade',new T.Float32BufferAttribute(new Float32Array(12),4));
        plants.push([m,plant]);
      }
    }else{
      m.onBeforeCompile=o.material.onBeforeCompile;
      m.customProgramCacheKey=o.material.customProgramCacheKey;
      pitch.push(m);
    }
  };
  // A save point inside the pitch opens with the detailed zone. Do not
  // decorate it twice. Its oak and metal can still supply nursery samples.
  if(shell.meta.shell){
    for(const name of ['Pitch · folded grass and worn turf','Loch · Leaf litter on beaten gravel',
                      'Glen • oak','Glen • brass','Glen • bark','Pitch · rush 0'])put(name);
    // These samplers only need the right texture target. Neither new
    // geometry downloads nor ground texture requests belong at startup.
    const {uGrain,uRayDepth}=world.look.uniforms,seed=uGrain.value;
    finishSward(pitch,[seed,seed,seed,seed,seed,uRayDepth.value]);
  }
  put('Glen • oak','Glen • table');put('Glen • oak','Glen • wood');
  put('Glen • brass','Glen • lead');
  put('Glen • brass','Loch · Clay 1','clay');
  put('Glen • brass','Loch · Herbage 0.0','leaf');
  const bay={id:'L12',group:new T.Group(),materials:house};
  world.look.dress(bay);
  world.look.forget(bay);
  for(const [m,kind] of plants)housePlant(m,kind);
  // Keep only the program references until the real materials are live.
  world.stream.trials=new Map([['L12',house]]);
  if(pitch.length)world.stream.trials.set('L17',pitch);
  // L18 uses both the static ties and the two existing position channels
  // on the wind-driven canvas. Link each layout on a single unseen face.
  if(!world.campus.zones.has('L18')){
    const cloth=[];
    for(const breathing of [false,true]){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute([0,0,0,.01,0,0,.01,.01,0],3));
      g.setAttribute('normal',new T.Float32BufferAttribute([0,0,1,0,0,1,0,0,1],3));
      g.setAttribute('color',new T.Uint16BufferAttribute(new Uint16Array(12).fill(65535),4,true));
      for(const k of ['_light','_surface'])g.setAttribute(k,new T.Uint8BufferAttribute(new Uint8Array(12),4,true));
      g.setIndex([0,1,2]);
      if(breathing){
        g.morphTargetsRelative=true;
        g.morphAttributes.position=[0,1].map(()=>new T.Float32BufferAttribute(new Float32Array(9),3));
      }
      const m=new T.MeshStandardMaterial({name:'Pitch · sample · warp',side:T.DoubleSide,vertexColors:true,roughness:.672});
      m.userData.surface='solid';
      const item=new T.Mesh(g,m);
      item.frustumCulled=false;tray.add(item);samples.push(item);cloth.push(m);
    }
    const gallery={id:'L18',group:new T.Group(),materials:cloth};
    world.look.dress(gallery);
    world.look.forget(gallery);
    world.stream.trials.set('L18',cloth);
  }
  // The first gate is only a short walk from the opening position.
  // Submit a single triangle for each of the library's uncommon layouts.
  // The final lens still refracts the current frame through the real optics.
  const primer=(id,specimens)=>{
    const materials=[],seed=world.look.uniforms.uGrain.value;
    if(world.campus.zones.get(id)?.meta.shell===false)return;
    for(const [name,role,terms,tangent] of specimens){
       const m=new T.MeshStandardMaterial({name,side:T.DoubleSide,vertexColors:true,
         transparent:role!=='solid',roughness:.74});
       m.userData.surface=role;
       for(const key of terms)m[key]=seed;
       const g=new T.BufferGeometry();
       g.setAttribute('position',new T.Float32BufferAttribute([0,0,0,.02,0,0,0,.02,0],3));
       g.setAttribute('normal',new T.Float32BufferAttribute([0,0,1,0,0,1,0,0,1],3));
       if(tangent)g.setAttribute('tangent',new T.Float32BufferAttribute([1,0,0,1,1,0,0,1,1,0,0,1],4));
       g.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,0,1],2));
       g.setAttribute('color',new T.Uint16BufferAttribute(new Uint16Array(12),4,true));
       for(const key of ['_light','_surface'])g.setAttribute(key,new T.Uint8BufferAttribute(new Uint8Array(12),4,true));
       if(name==='Folio • oils')g.setAttribute('_gallery',new T.Float32BufferAttribute([0,0,1,0,0,1],2));
       g.setIndex([0,1,2]);
       const item=new T.Mesh(g,m);
       item.frustumCulled=false;
       tray.add(item);samples.push(item);materials.push(m);
    }
    const sample={id,group:new T.Group(),materials};
    world.look.dress(sample);world.look.forget(sample);
    world.stream.trials.set(id,materials);
  };
  const relief=['normalMap','roughnessMap','metalnessMap'];
  primer('I07',[['Range • brass','solid',[]]]);
  primer('I08',[['magnifying_glass_01_lense','glass',relief,true],['Folio • laid writing paper','solid',['map']]]);
  primer('H06',[['H • Hearth | Spent ash','solid',relief,true],['H • Ember behind ash','solid',[]]]);
  primer('I09',[['Folio • oils','solid',['map']]]);
  const clear=()=>{
    tray.removeEventListener('removed',clear);
    for(const item of samples){
      item.geometry.dispose();
      if(item.isInstancedMesh)item.dispose();
    }
  };
  tray.addEventListener('removed',clear);

  // Submit these programs alongside the initial scene. On implementations
  // with a parallel linker the CPU can continue setting up the other zones.
  const r=world.renderer,previous=r.getRenderTarget();
  try{
    r.setRenderTarget(world.film.main);
    r.compile(tray,world.cam,world.scene);
  }finally{r.setRenderTarget(previous)}
}
