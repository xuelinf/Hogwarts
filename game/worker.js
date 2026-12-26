import {Paths} from './Paths.js';
const ready=Paths.open();
self.onmessage=async({data:d})=>{
  try {
    const paths=await ready;
    postMessage({job:d.job,...paths.solve(d.from,d.to)});
  } catch(e){postMessage({job:d.job,error:e.message})}
};
ready.then(()=>postMessage({ok:true})).catch(e=>postMessage({error:e.message}));
