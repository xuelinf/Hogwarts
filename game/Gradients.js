// All faces of a material, including GLTFLoader's UV variants, follow the
// same image tier. Never rebind a sampler that has already left the scene.
const key=url=>decodeURIComponent(new URL(url).pathname.split('/').pop());
const samplerFields=['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap'];
export class Gradients{
  constructor(campus){
    this.campus=campus;
    this.maps=campus.maps;
    this.levels=new WeakMap();this.sources=new WeakMap();
    this.active=new Map();this.issues=new Set();
    this.trails=new Map();this.replacements=new WeakMap();
  }
  async open(){
    const response=await fetch(this.campus.url('stream/maps/index.json'));
    if(!response.ok)throw Error('Missing previews');
    this.index=await response.json();
    this.maps.tiers=this;
  }
  async read(url){
    const row=this.index[key(url)];
    if(!row?.s)return this.maps.full(url);
    try{
      const t=await this.maps.full(this.campus.url(row.s));
      this.levels.set(t.image,0);this.sources.set(t.image,url);
      if(!this.maps.items.has(url))this.trails.set(url,t);
      return t;
    }catch(e){console.warn('Reading source texture',url,e);return this.maps.full(url)}
  }
  async promote(url,level){
    if(this.active.has(url))return this.active.get(url);
    if(this.issues.has(url))return;
    const job=this.replace(url,level).catch(e=>{
      this.issues.add(url);console.warn('Retaining texture preview',url,e);
    }).finally(()=>this.active.delete(url));
    this.active.set(url,job);return job;
  }
  refresh(t){
    let next=this.replacements.get(t.image);
    while(next&&this.replacements.has(next.image))next=this.replacements.get(next.image);
    if(!next||t===next)return;
    t.dispose();
    t.source=next.source;
    t.mipmaps=next.mipmaps;t.type=next.type;t.format=next.format;
    t.generateMipmaps=next.generateMipmaps;
    t.isCompressedTexture=!!next.isCompressedTexture;
    t.needsUpdate=true;
  }
  async replace(url,level){
    const {maps,campus}=this;
    const entry=maps.items.get(url);
    const current=entry?await entry.promise:this.trails.get(url);
    const image=current?.image;
    if(!image||(this.levels.get(image)??2)>=level||campus.closed)return;
    const row=this.index[key(url)];
    if(!row?.m)level=2;
    const next=await maps.full(level===2?url:campus.url(row.m));
    if(campus.closed||entry!==maps.items.get(url)||current.image!==image){
       next.dispose();next.image?.close?.();return;
    }
    const variants=maps.variants.get(image);
    const list=variants?[...variants.values()]:[];
    maps.variants.delete(image);
    this.replacements.set(image,next);
    for(const t of [current,...list])this.refresh(t);
    if(entry)entry.promise=Promise.resolve(next);
    this.levels.set(next.image,level);this.sources.set(next.image,url);
    for(const t of list)maps.reuse(t);
    image.close?.();
  }
  visible(orders,mode,strict=false){
    // First boost the nearest stone, timber and metal; normal maps are kept
    // with their colour counterparts. Distant roughness stays mip limited.
    const jobs=new Map(),camera=this.campus;
    const add=(url,img,level,q)=>{
       if(!url||this.issues.has(url)||this.active.has(url))return;
       if((this.levels.get(img)??2)>=level)return;
       const old=jobs.get(url);
       if(old){old.level=Math.max(old.level,level);old.q=Math.min(old.q,q)}
       else jobs.set(url,{url,level,q});
    };
    for(const [id,d]of orders){
      const z=camera.zones.get(id)??camera.zones.get('d'+id);
      if(!z?.group.visible)continue;
      const high=!strict&&d<(mode===2?.46:.25);
      for(const m of z.materials){
        let offset=0;
        for(const field of samplerFields){
          const image=m[field]?.image;
          if(image)add(this.sources.get(image),image,high?2:1,d+offset);
          offset+=.038;
        }
      }
    }
    for(const [url,t]of this.trails)add(url,t.image,strict?1:2,.018);
    return [...jobs.values()].sort((a,b)=>a.q-b.q);
  }
}
