import {assetBase,delivery} from '../site.config.js';
import {edition} from './Edition.js';

// Same module in the window, the routing worker and the geometry worker.
// Scripts and WebAssembly always stay with the code, never at the asset host.
const website=new URL('../',import.meta.url);
const host=new URL(edition?assetBase.replace(/\/?$/,'/'):'./',website);
export const assetRoot=edition?new URL(edition.id+'/',host):host;
export const asset=path=>new URL(path,assetRoot);
export const split=!!edition;
export let gpuPack=!edition;
export const remote=assetRoot.origin!==website.origin;
export const requestedDelivery=delivery;
const local=/^(localhost|127\.0\.0\.1|\[::1\])$/.test(website.hostname);
const requested=typeof location==='object'?new URL(location.href).searchParams.get('delivery'):null;
export const streaming= requested==='stream'||(requested!=='local'&&(delivery==='stream'||(delivery==='auto'&&(!local||remote))));
const setup='请按部署说明校验资源，再重新载入。';
export class AssetError extends Error{
  constructor(message,hint=setup){super(message);this.name='AssetError';this.hint=hint}
}
export async function verifyResources(){
  if(!edition)return;
  if(host.username||host.password||host.search||host.hash||!['http:','https:'].includes(host.protocol))
     throw new AssetError('资源地址格式有误','请在 site.config.js 中填写目录地址，不包含凭据和查询参数。');
  if(website.protocol==='https:'&&host.protocol!=='https:')throw new AssetError('资源服务需要 HTTPS');
  let manifest;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),14000);
  try{
     const res=await fetch(asset('ready.json'),{credentials:'omit',signal:controller.signal});
     if(!res.ok)throw new AssetError('缺少对应版本的校园资源',local?'在项目目录运行 python3 tools/assets.py verify，或检查 site.config.js。':'请稍后重试，或联系站点维护者检查资源版本。');
     manifest=await res.json();
  }catch(e){
     if(e instanceof AssetError)throw e;
     throw new AssetError('无法连接校园资源服务',local?'请检查本机资源目录。若已分开部署，请检查资源地址与跨域设置。':'请检查网络，稍后重试。');
  }finally{clearTimeout(timer)}
  if(manifest.id!==edition.id||manifest.digest!==edition.digest||manifest.files!==edition.files)
     throw new AssetError('网页与资源版本不一致',local?'请切换到配套资源目录 '+edition.id+' 并校验文件。':'请刷新页面，或联系站点维护者更新资源。');
  gpuPack=manifest.gpu===true;
  if(local&&!remote){
    // Catch a manually removed pack before doing any heavy lifting.
    await Promise.all(edition.packs.map(async k=>{
      const r=await fetch(asset('packs/'+k+'.json'));
      if(!r.ok||await r.json().then(o=>o.id!==edition.id||o.key!==k).catch(()=>true))
        throw new AssetError('缺少分包 '+k,'请在项目目录运行 python3 tools/assets.py verify，补齐缺失分包。');
    }));
  }
}
