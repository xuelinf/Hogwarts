// Single pre-glass HDR resolve for the closest hand-blown vessels.
// The projection and opaque scene are those of this frame, not the previous
// view. A mirrored lake camera and the material warmup never take a copy.
import * as T from 'three';
import {isQuarry,bevels,kiln,sheetKit} from './Quarries.js';
const U=value=>({value});
export function optic(m){
   const name=m.name;
   if(isQuarry(m))return 'quarry';
   if(name==='magnifying_glass_01_lense')return 'reading';
   if(name.includes('Phial • tincture of'))return 'fluid';
   if(name.includes('Range • Phial •')||name==='Folio • flint')return 'bottle';
   if(name==='Loch · Seeded glass, breath and droplets')return 'breath';
   if(name==='Glen • glass')return 'crown';
   return '';
}
export function glasswork(r,uniforms){
   const gl=r.getContext(),kit=sheetKit();
   Object.assign(uniforms,kit.uniforms);
   const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
   target.texture.name='View through crown glass';
   Object.assign(uniforms,{uPrior:U(target.texture),uThrough:U(new T.Vector2()),uPane:U(0)});
   let active=null,copied=false,inside=false,weight=1;
   const frame=(buffer,cam)=>{
      copied=false;active=null;uniforms.uPane.value=0;
      const p=cam.position;
      inside=p.y>52.3&&p.y<62&&p.x< -11&&p.x> -47&&p.z> -47&&p.z< -8;
      if(!inside&&p.y>61&&p.y<84.5&&Math.hypot(p.x+17.5,p.z+40.5)<7.2)inside=true;
      const dock=p.x> -103&&p.x< -67&&p.z>58&&p.z<97&&p.y<20;
      const lodge=p.x< -243&&p.x> -263&&p.z< -101&&p.z> -126;
      const fountain=p.y>53&&p.y<61&&Math.abs(p.x+41.62)<8.43&&Math.abs(p.z-34.46)<8.43;
      // Copy before the first pane. The curved nave and the long iron
      // ranges overlap in projection; keep the same resolve across doorways.
      const garden=Math.max(Math.abs(p.x-104.26)-18.87,Math.abs(p.z+45.35)-19.87,Math.abs(p.y-58.3)-6.6);
      const palms=Math.max(Math.abs(p.x-87.4)-26.,Math.abs(p.z-56.2)-10.,Math.abs(p.y-57.)-7.);
      weight=inside||dock||lodge||fountain?1:1-T.MathUtils.smoothstep(Math.min(garden,palms),.0,6.);
      if(weight<=0.)return;
      target.setSize(buffer.width,buffer.height);
      r.initRenderTarget(target);
      uniforms.uThrough.value.set(1/buffer.width,1/buffer.height);
      active=buffer;
   };
   const take=()=>{
     if(!active||copied||r.getRenderTarget()!==active)return;
     copied=true;
     // r188 main is an RGBA16F MSAA render target. Only the draw binding
     // changes; the renderer continues to own both FBOs and the read binding.
     const m=r.properties.get(active);
     const src=m.__webglMultisampledFramebuffer??m.__webglFramebuffer;
     const dst=r.properties.get(target).__webglFramebuffer;
     if(!src||!dst||src===dst)return;
     const w=target.width,h=target.height;
     gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,dst);
     gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST);
     gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,src);
     uniforms.uPane.value=weight;
   };
   return {frame,take,attach(o){
      const what=optic(o.material);if(!what)return;
      if(what==='quarry'){bevels(o.geometry);kit.load()}
      const was=o.onBeforeRender,order=o.renderOrder;
      if(what!=='fluid')o.onBeforeRender=function(...args){
         was.apply(this,args);
         take();
      };
      return ()=>{o.onBeforeRender=was;o.renderOrder=order};
   },finish(){active=null;uniforms.uPane.value=0},dispose(){kit.dispose();target.dispose()}};
}
export function glaze(s,type){
  if(type==='quarry'){kiln(s);return}
  // Cut liquid menisci render before their glass envelopes.
  if(type==='fluid'){
     s.fragmentShader=s.fragmentShader.replace('outgoingLight=aerial(outgoingLight,vCampus);',`
        float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        outgoingLight=outgoingLight*(.716+.191*edge)+.012*sqrt(max(vec3(.0),diffuseColor.rgb));
        outgoingLight=aerial(outgoingLight,vCampus);
     `);
     return;
  }
  const lens=type==='reading',phial=type==='bottle',mist=type==='breath';
  if(lens){
    s.vertexShader='centroid varying vec4 vLoupe;\n'+s.vertexShader.replace('vTrait=_surface;',`
      vTrait=_surface;
      vec3 origin=vec3(-.00001,.205513,.0);
      vec4 middle=projectionMatrix*modelViewMatrix*vec4(origin,1.);
      vLoupe=vec4(.5*(1.+middle.xy/middle.w),(position.xy-origin.xy)/.0652);
    `);
  }
  const lense=`
      float rim=smoothstep(.845,.98,length(vLoupe.zw));
      vec2 offset=(vLoupe.xy-viewUv)*(.284+.031*nv);
      vec3 transmitted=texture2D(uPrior,clamp(viewUv+offset,vec2(.001),vec2(.999))).rgb*vec3(.916,.974,.957);
      float fres=.043+.824*fall;
      vec3 gleam=min(vec3(2.36),highlight)*(.602+.257*fall);
      vec3 clear=transmitted*(1.-fres)+gleam+fres*vec3(.21,.26,.272);
      clear*=1.-.38*rim;
  `;
  const vial=`
      float thickness=.031+.036*(1.-nv);
      vec2 shift=normal.xy*thickness*vec2(aspect,1.)/max(.63,length(vViewPosition));
      vec2 dest=clamp(viewUv-shift,vec2(.001),vec2(.999));
      vec3 sample0=texture2D(uPrior,dest).rgb;
      vec3 tint=sqrt(max(diffuseColor.rgb,vec3(.009)));
      float fres=.049+.914*fall;
      vec3 trans=exp(-(.962-.76*tint)*(.773+.973*(1.-nv)));
      vec3 gleam=highlight*(.817+1.12*fall);
      // Thick handblown foot, which transmits less than the neck and shoulder.
      vec2 bed=abs(vCampus.xz+vec2(17.5,17.5));
      float foot=(1.-smoothstep(.002,.046,abs(vCampus.y-54.812)))*step(max(bed.x/1.91,bed.y/.932),1.);
      vec3 clear=sample0*trans*(1.-fres)+min(vec3(1.67),gleam)+.142*outgoingLight+.071*fres*vec3(1.02,.89,.713);
      clear*=vec3(1.)-vec3(.568,.527,.473)*foot;
  `;
  const pane=`
      vec3 glassN=nonPerturbedNormal*mat3(viewMatrix);
      // Use the tangent of each pane; a fixed projection stretches the
      // condensation into broad stripes on the eastern curve of the dome.
      vec2 axis=vec2(-glassN.z,glassN.x);
      vec2 trackUv=mix(vCampus.xz,vec2(dot(vCampus.xz,axis),vCampus.y),smoothstep(.04,.35,dot(axis,axis)));
      vec2 tint=texture2D(uGrain,trackUv*vec2(1.776,.416)).rg;
      vec2 fine=texture2D(uGrain,trackUv*vec2(6.77,4.53)).rg;
      float water=smoothstep(.637,.827,.715*tint.g+.285*fine.r);
      vec2 bent=(tint-.5)*.0041+(fine-.5)*.0013;
      // The rebates on the lake house hold 5.8 mm glazing. Keep small
      // irregularities on the surface without smearing the outer glazing bar.
      float dockLight=(1.-smoothstep(6.1,6.56,abs(vCampus.x+84.)))*(1.-smoothstep(10.16,10.67,abs(vCampus.z-79.)))*(1.-smoothstep(7.51,8.37,vCampus.y));
      bent*=1.-.678*dockLight;
      float scatter=1.;
      ${mist?`
      // Small lenses held on rain runs. The droplet radii are 1-3 mm.
      vec2 beadUv=trackUv*vec2(58.,41.);
      float nearDrop=1.-smoothstep(.31,1.24,max(fwidth(beadUv.x),fwidth(beadUv.y)));
      vec2 cell=floor(beadUv);
      vec3 seed=fract(vec3(cell.xyx)*vec3(.11369,.13787,.09987));
      seed+=dot(seed,seed.yzx+19.19);
      seed=fract((seed.xxy+seed.yzz)*seed.zyx);
      vec2 q=(fract(beadUv)-.5-(seed.xy-.5)*.559);
      float t=dot(q,q)/(.0071+.034*seed.z*seed.z);
      float drop=(1.-smoothstep(.43,1.14,t))*nearDrop*smoothstep(.612,.855,seed.z+.27*water);
      bent+=q*drop*.043;
      scatter=.51+.387*water+.124*drop;
      `:''}

      vec2 dest=clamp(viewUv+bent*vec2(aspect,1.)/max(.866,length(vViewPosition)*.315),vec2(.001),vec2(.999));
      vec3 beyond=texture2D(uPrior,dest).rgb;
      vec3 distant=beyond*vec3(.861,.906,.924);
      float fres=.046+.851*fall;
      float roughGlint=1.-.372*water;
      // High-frequency roughness turns distant point glare into a scattered
      // highlight. It should never show as identical white spots on each pane.
      float peak=max(highlight.r,max(highlight.g,highlight.b));
      vec3 gleam=highlight/(1.+peak*12.1)*roughGlint*scatter;
      vec3 haze=vec3(.036,.047,.058)*(.437+.438*tint.g);
      haze*=1.-.612*dockLight;
      vec3 clear=distant*(1.-fres)+haze*(.154+.87*fres+.329*water)+gleam;
  `;
  s.fragmentShader=(lens?'centroid varying vec4 vLoupe;\n':'')+(!phial&&!lens?'uniform sampler2D uGrain;\n':'')+
    'uniform sampler2D uPrior;uniform vec2 uThrough;uniform float uPane;\n'+s.fragmentShader;
  s.fragmentShader=s.fragmentShader.replace('outgoingLight=aerial(outgoingLight,vCampus);',`
      vec2 viewUv=gl_FragCoord.xy*uThrough;
      float aspect=uThrough.x/max(.00001,uThrough.y);
      float nv=clamp(dot(normal,normalize(vViewPosition)),.0,1.);
      float fall=pow(1.-nv,4.72);
      vec3 highlight=reflectedLight.indirectSpecular+reflectedLight.directSpecular;
      ${lens?lense:phial?vial:pane}
      float blend=smoothstep(.0,.026,min(min(viewUv.x,viewUv.y),min(1.-viewUv.x,1.-viewUv.y)))*uPane;
      ${mist?'clear+=.119*min(vec3(.132),.171*outgoingLight)+vec3(.007,.009,.008)+drop*max(.0,q.y)*vec3(.37,.28,.225);':''}
      vec3 safe=${mist?'outgoingLight/(1.+outgoingLight*6.76)':'min(vec3(.381),outgoingLight)'};
      outgoingLight=mix(aerial(safe,vCampus),clear,blend);
      diffuseColor.a=mix(.334+.39*fall,1.,blend);
  `);
}
