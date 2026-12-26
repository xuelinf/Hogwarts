import * as T from 'three';
export function groundPicker(world,ground){
  const {renderer:r,film,cam}=world;
  const target=new T.WebGLRenderTarget(1,1,{depthBuffer:false,magFilter:T.NearestFilter,minFilter:T.NearestFilter});
  const sampler=new T.ShaderMaterial({
    depthWrite:false,depthTest:false,blending:T.NoBlending,toneMapped:false,
    uniforms:{image:{value:film.main.depthTexture},at:{value:new T.Vector2()},range:{value:new T.Vector2(cam.near,cam.far)}},
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`uniform sampler2D image;
    uniform vec2 at,range;
    void main(){
      float z=texture2D(image,at).r;
      float d=range.x*range.y/(range.y*(1.-z)+range.x*z);
      float u=floor(min(d,1024.)*1000.+.5);
      gl_FragColor=vec4(mod(u,256.),mod(floor(u/256.),256.),floor(u/65536.),255.)/255.;
    }`
  });
  const tri=new T.Mesh(film.quad.geometry,sampler);tri.frustumCulled=false;
  const b=new Uint8Array(4);
  return (x,y)=>{
    const rect=world.canvas.getBoundingClientRect();
    const u=(x-rect.left)/rect.width,v=1-(y-rect.top)/rect.height;
    sampler.uniforms.at.value.set(u,v);
    const prev=r.getRenderTarget();r.setRenderTarget(target);
    r.render(tri,film.cam);r.readRenderTargetPixels(target,0,0,1,1,b);r.setRenderTarget(prev);
    const z=(b[0]+256*b[1]+65536*b[2])*.001;if(z>=360)return null;
    const m=cam.projectionMatrix.elements;
    const a=new T.Vector3((u*2-1)*z/m[0],(v*2-1)*z/m[5],-z).applyMatrix4(cam.matrixWorld);
    const id=ground.nearest(a.x,a.y,a.z,1.25,.52);
    return id<0?null:ground.point(id);
  };
}
