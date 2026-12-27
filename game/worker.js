import {Paths} from './Paths.js';
import {Ground,unpack} from './Ground.js';
import {Junction} from './Crossings.js';
let source,ready,treads;
const atlas=()=>ready??=Promise.all([Ground.open(source),unpack('ways')])
 .then(([g,b])=>{const paths=new Junction(new Paths(g,b),treads);source=treads=null;return paths})
 .catch(e=>{ready=null;throw e});
self.onmessage=async({data:d})=>{
  if(d.source){source=d.source;treads=d.treads;return}
  try{
    const paths=await atlas();
    if(d.prime){postMessage({ok:true});return}
    postMessage({job:d.job,...paths.solve(d.from,d.to,d.stop)});
  }catch(e){postMessage({job:d.job,error:e.message})}
};
