// Short, spatially panned, non-looping physical responses to direct contact.
// Modes are inharmonic partials of a single struck object, unrelated to the score.
import {Vector3} from 'three';
const soft=new Set(['loan','letters','post','case','codex','leaf','drawer','quill','hatch']);
const bronze=new Set(['vespers','bell','tongue','fork','harp','organ']);
const spinning=new Set(['counter','rise','sluice','winch','rune','press','orbit','globe','dial','compass','salute','scope','swing']);
const pos=new Vector3();
const clamp=v=>Math.max(-1,Math.min(1,v));
export function foley(audio,g,cam){
 if(!audio?.active||!audio.ctx||!audio.master||!audio.send)return;
 const c=audio.ctx,k=g.kind;
 pos.copy(g.focus).applyMatrix4(g.m.matrix).applyMatrix4(cam.matrixWorldInverse);
 const pan=clamp(pos.x/Math.max(.43,Math.hypot(pos.x,pos.z)));
 const dir=c.createStereoPanner(),amp=c.createGain();
 dir.pan.value=pan;
 amp.gain.value=.51/(1.+.113*pos.lengthSq());dir.connect(amp);amp.connect(audio.master);amp.connect(audio.send);
 const start=c.currentTime+.006;
 let until=.2;
 function impact(after,hz,volume,d,attack=.004,slide=1){
    const o=c.createOscillator(),v=c.createGain(),at=start+after;
    v.gain.setValueAtTime(.000001,at);
    v.gain.exponentialRampToValueAtTime(volume,at+attack);
    v.gain.exponentialRampToValueAtTime(.00001,at+d);
    o.frequency.setValueAtTime(hz,at);o.frequency.exponentialRampToValueAtTime(hz*slide,at+d);
    o.connect(v).connect(dir);o.start(at);o.stop(at+d+.026);
    until=Math.max(until,d+after+.046);
 }
 function noise(after,d,amp,cutoff,down=.62,attack=.011){
    const b=c.createBuffer(1,Math.max(2,Math.floor(c.sampleRate*d)),c.sampleRate);
    const a=b.getChannelData(0);
    for(let j=0;j<a.length;j++)a[j]=(Math.random()*2-1)*Math.min(1,j/c.sampleRate/attack)*(1-j/a.length)**1.48;
    const o=c.createBufferSource(),filter=c.createBiquadFilter(),v=c.createGain(),at=start+after;
    filter.type='bandpass';filter.Q.value=.71;
    filter.frequency.setValueAtTime(cutoff,at);filter.frequency.exponentialRampToValueAtTime(cutoff*down,at+d);
    o.buffer=b;v.gain.value=amp;o.connect(filter).connect(v).connect(dir);o.start(at);
    until=Math.max(until,d+after+.056);
 }
 if(bronze.has(k)){
    const bell=k==='bell'||k==='tongue';
    const f=bell?Math.min(424,196/Math.max(.45,g.scale)):k==='fork'?731:k==='organ'?156:351;
    noise(.0,.089,.28,1650);
    if(bell){
       for(const [t,scale] of [[.16,1.],[.813,.43],[1.464,.182]]){
          for(const [ratio,v,tail]of [[.494,.15,4.76],[1,.24,4.25],[1.196,.081,2.98],[1.506,.033,1.97],[2.027,.056,2.61],[2.667,.029,1.371],[3.326,.016,.957]])
            impact(t,f*ratio,v*scale,tail,.007);
       }
    }else if(k==='organ'){
       noise(.02,.912,.327,414,.81,.167);
       impact(.067,f,.086,.913,.1);impact(.088,f*2.017,.036,.781,.069);
    }else{
       impact(.03,f,.226,1.827);impact(.036,f*2.053,.072,1.461);impact(.035,f*4.739,.023,.683);
    }
 }else if(soft.has(k)){
    if(k==='case'||k==='drawer'||k==='hatch'){
       noise(.011,.175,.321,2264);impact(.015,301,.106,.197,.009,.87);
       noise(.14,.359,.31,492,1.32);impact(.122,488,.039,.434,.07,.71);
       noise(.528,.243,.544,539);impact(.533,96,.38,.279);
    }else if(k==='quill'||k==='letters'){
       for(let j=0;j<14;j++)noise(j*.327,.176+Math.random()*.121,.119,1880+367*Math.random(),1.241);
    }else{noise(.0,.632,.512,1466,2.113,.178);noise(.327,.194,.227,2411)}
 }else if(k==='gambit'){
    impact(.31,764,.143,.259);impact(.426,398,.056,.241);
    noise(.63,.317,.186,743);impact(1.417,417,.239,.141);impact(1.436,203,.17,.157);
 }else if(k==='herse'){
    noise(.086,3.61,.326,623,.723,.831);
    noise(.241,3.092,.14,2481,.611,.671);
    for(let j=0;j<21;j++){
       const f=(j+.29)/21.,t=1.909+1.762*Math.asin(2*f-1)/1.57;
       noise(t+.02,.119,.133,1153);
       impact(t,116+j%3*41,.098,.283);
       impact(t+.051,447+(j%3)*64,.037,.371);
    }
    noise(3.611,.483,.571,927,.411);
    impact(3.618,59,.171,.677,.011,.827);
    impact(3.651,183,.116,.612);
 }else if(k==='valve'){
    noise(.05,.459,.318,513,1.7,.047);
    impact(.0,139,.14,.201);impact(.817,321,.11,.171);
    if(g.goal)noise(.26,6.782,.23,3417,.918,.71);
    else noise(.086,.86,.131,4168,.776,.032);
 }else if(spinning.has(k)){
    const n=k==='winch'?15:k==='swing'?6:9;
    for(let j=0;j<n;j++){
       const t=k==='swing'?j*.567:(k==='orbit'?.351:.186)*(j+.073*Math.sin(j*2.66));
       noise(t,.101,.211,1191);
       impact(t+.012,413+(j%2)*279,.066,.147);
       impact(t+.019,197,.137,.138);
    }
 }else if(k==='light'){
    impact(.0,1537,.071,.29);impact(.0,913,.044,.148);
    noise(.02,.46,.197,1627,.4,.06);
 }else if(k==='stir'||k==='brew'){
    noise(0,1.53,.651,539,1.22,.119);
    for(let i=0;i<9;i++)impact(.07+i*.198,314+Math.random()*378,.066,.097,.012,1.69);
 }else{
    noise(.011,.161,.473,731);noise(.036,1.787,.391,1318,.357,.276);
    impact(.027,167,.134,1.23,.078,.58);
 }
 setTimeout(()=>{dir.disconnect();amp.disconnect()},Math.ceil(1000*until+500));
}
