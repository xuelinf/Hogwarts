import {verifyResources} from './Resources.js';
import {Reach} from './Reach.js';
import {World} from './World.js';
import {Acoustics} from './Acoustics.js';
import {Ground,navUrl} from './Ground.js';
import {Traveler,metres} from './Traveler.js';
import {Atlas} from './Atlas.js';
import {groundPicker} from './Point.js';
import {spaceAt} from '../src/Views.js';

const $=s=>document.getElementById(s),canvas=$('world');
const frame=()=>new Promise(requestAnimationFrame);
const stateKey='highland.college.3';
function read(){
  try{return JSON.parse(localStorage.getItem(stateKey))??{}}catch{return {}}
}
let noticeTimer,keysTimer;
function note(s){
  clearTimeout(noticeTimer);$('messages').textContent=s;
  noticeTimer=setTimeout(()=>$('messages').textContent='',2600);
}
function fatal(error){
  console.error(error);$('boot').classList.remove('gone');
  $('phase').textContent=error.message||String(error);
  $('boot').classList.add('blocked');
  $('lesson').textContent=error.hint||'请检查网络、浏览器硬件加速与可用内存。';
  $('retry').hidden=false;$('retry').onclick=()=>location.reload();
}
const ratio=(value,text)=>{
  $('bar').firstElementChild.style.width=(value*100).toFixed(1)+'%';
  $('phase').textContent=text;
};
function nearby(p,places){
  const space=spaceAt(p);
  const pick=id=>places.find(q=>q.id===id);
  if(p.y>58&&p.x>47&&p.x<80&&p.z> -25&&p.z< -1){
    if(p.y>134&&p.x>65)return pick('LANTERN');
    if(p.y>127&&p.x<65)return pick('SKY');
    return {name:'天文塔 · '+Math.min(15,1+Math.floor((p.y-55.57)/5.167))+' 层',english:'Astronomy Tower'};
  }
  if(p.y>64&&p.x<-43&&p.x> -64&&p.z< -50&&p.z> -78)return p.y>78?pick('GEARS'):{name:'钟楼旋梯',english:'Clock Tower'};
  if(p.y>80&&p.x>105&&p.x<120&&p.z>9&&p.z<25)return pick('BELLS');
  if(p.y>70&&p.x>5&&p.x<30&&p.z< -49&&p.z> -81)return pick('NORTH');
  if(p.y>86&&Math.hypot(p.x+27,p.z-5)<12.3){
    if(p.y>120)return pick('ROOF');
    return p.y>110?pick('WATCH'):{name:'主塔上层',english:'Upper Spiral'};
  }
  if(space==='hall')return pick('G');
  if(space==='library')return pick(p.y>58?'N':'C');
  if(space==='potions')return pick('D');
  if(space==='keeper')return pick(p.y>=60?'M':'E');
  if(space==='grand'){
    if(p.z< -6.5)return {name:'石砌长廊',english:'The Cloister'};
    if(p.y>76)return pick('U');
    if(p.y>59)return {name:'主塔环廊',english:'Stair Tower'};
    return pick('B');
  }
  if(p.y>53&&p.x<-8&&p.x>-70&&p.z>27&&p.z<47)return pick(Math.hypot(p.x+41.6,p.z-34.4)<6?'T':'A');
  if(p.x>-9&&p.x<44&&p.z>29&&p.z<42)return pick('BR');
  if(p.x<-86&&p.x>-166&&Math.abs(p.z+64)<4)return pick('WOOD');
  if(p.x<-242&&p.x>-260&&p.z< -105&&p.z> -118)return pick('HUT');
  if(p.x>185&&p.x<267&&p.z<-187&&p.z> -366)return pick('PITCH');
  if(p.x< -295&&p.z> -19&&p.z<4)return pick('OWL');
  if(p.y<46&&p.z>47&&p.z<82&&p.x>-77&&p.x< -24)return {name:'下湖石阶',english:'Cliff Stairs'};
  const closest=places.map(q=>[q,Math.hypot(p.x-q.x,p.z-q.z,1.6*(p.y-q.y))]).sort((a,b)=>a[1]-b[1])[0];
  if(closest[1]<17)return closest[0];
  if(p.z< -125&&p.x<80)return pick('FOR');
  if(p.z< -88&&p.x>77)return {name:'北山道',english:'Northern Road'};
  if(p.y<8)return {name:'黑湖岸边',english:'Black Lake'};
  return p.x<-90?{name:'西侧山道',english:'Highland Path'}:{name:'霍格沃茨',english:'Hogwarts'};
}
async function main(){
  await verifyResources();
  let state=read(),w=new World(canvas);
  const [g,places]=await Promise.all([Ground.open(),fetch(navUrl('places.json')).then(r=>r.json())]);
  const spawn={x:-53.05,y:53.98,z:39.45,heading:85,pitch:.19};
  const valid=state.pos&&Object.values(state.pos).every(Number.isFinite)&&g.fromPoint(state.pos)>=0;
  const t=new Traveler(g,valid?state.pos:spawn);
  const a=new Atlas(g,t,places);
  const audio=new Acoustics();
  const sound=$('sound');
  sound.onclick=async()=>{
    sound.disabled=true;
    try{
      const active=await audio.toggle();
      sound.querySelector('use').setAttribute('href',active?'#i-sound':'#i-mute');
      sound.setAttribute('aria-pressed',String(active));
      sound.classList.toggle('on',active);
      note(active?'环境声已打开':'已静音');
    }catch(error){
      audio.active=false;audio.sync();console.warn(error);note('当前浏览器无法播放环境声');
    }finally{sound.disabled=false}
  };
  const quality=$('quality'),field=$('field'),sway=$('sway'),radar=$('radar'),metrics=$('metrics');
  const lamp=$('lamp');lamp.value=state.lamp??'auto';
  quality.value=String(state.quality??1);field.value=String(state.fov??66);
  sway.checked=state.sway??true;radar.checked=state.radar??true;metrics.checked=state.metrics??false;
  const apply=()=>{
    w.cam.fov=+field.value;w.quality=+quality.value;w.lamp=lamp.value;t.sway=sway.checked;
    $('mini').hidden=!radar.checked;$('stats').hidden=!metrics.checked;
    $('fov').textContent=field.value+'°';w.size(innerWidth,innerHeight);
  };
  apply();for(const el of [quality,field,sway,radar,metrics,lamp])el.oninput=apply;
  const save=()=>{try{localStorage.setItem(stateKey,JSON.stringify({pos:t.snapshot(),lamp:w.lamp,quality:w.quality,fov:w.cam.fov,sway:t.sway,radar:radar.checked,metrics:metrics.checked}))}catch{}};
  const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
  let last=0,answer,current=0,modal='',drag=null,fetching=false,touchPoint=null,reach,spent=-900;
  let lastUI=-1,lastMap=-1,lastSaved=0,lastStats=0,paint=0,rate=0,paused=false;
  const resumeClock=()=>{lastStats=last=performance.now();paint=0};
  worker.onmessage=({data:d})=>{
    if(d.ok)return;
    if(!d.job&&d.error){console.error(d.error);return}
    if(!answer||d.job!==current)return;
    const callback=answer;answer=null;fetching=false;
    callback(d.error,d.points);
  };
  worker.onerror=e=>{note('寻路模块加载失败');console.error(e)};
  const plan=(p,cb)=>{
    const to=g.fromPoint(p);
    if(to<0){cb('无法到达这里');return}
    answer=cb;fetching=true;
    worker.postMessage({job:++current,from:t.cell,to});
  };
  const cancel=()=>{answer=null;fetching=false;current++};
  const hints=()=>{clearTimeout(keysTimer);$('keys').classList.remove('faint');keysTimer=setTimeout(()=>$('keys').classList.add('faint'),12000)};
  a.onPlan=plan;
  a.warn=s=>{cancel();a.target=null;a.points=null;
    for(const b of a.buttons.values())b.classList.remove('active');
    a.render();$('plan').hidden=false;$('destination').textContent='无法到达';$('length').textContent=s;$('guide').disabled=$('follow').disabled=true};
  const close=()=>{
    if(!modal)return;
    cancel();a.visible=false;modal='';$('options').hidden=$('atlas').hidden=true;
    $('hud').hidden=false;canvas.focus();t.release();resumeClock();save();
  };
  const open=(name,tab)=>{
    if(modal===name)return close();
    if(modal)close();
    if(document.pointerLockElement)document.exitPointerLock();
    document.body.classList.remove('clean');releaseLoupe();t.release();drag=null;
    $('hud').hidden=true;modal=name;$(name).hidden=false;
    if(name==='atlas')a.show(tab);
  };
  const go=(guide=false)=>{
    const to=a.target,path=a.points;
    if(!to||!path?.length)return;
    close();t.follow(path,to,guide);note(guide?'跟随金色方向标，自行步行':'按方向键随时接管，空格停止');
  };
  $('guide').onclick=()=>go(true);$('follow').onclick=()=>go(false);
  $('open').onclick=$('mini').onclick=()=>open('atlas');
  $('help').onclick=()=>open('options');
  $('back').onclick=$('close').onclick=$('resume').onclick=close;
  const full=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
    catch{note('当前窗口不支持全屏')}
  };
  $('full').onclick=full;
  $('drop').onclick=()=>t.stop();
  $('travel').onclick=()=>{
    if(!t.route)return;
    if(t.guiding){t.guiding=false;t.route.guide=true;return}
    const dest=t.route.target;
    plan(dest,(e,path)=>{if(e)note(e);else t.follow(path,dest)});
  };
  t.onStop=reason=>{cancel();$('trip').hidden=true;if(reason)note(reason)};
  t.onBlocked=note;t.onArrive=p=>{note('已到达　'+(p.routeName||p.name));$('trip').hidden=true;save()};
  let lastGuide=0,routePoint=null;
  function routeHud(){
    const r=t.route;
    $('trip').hidden=!r;
    if(!r)return;
    if(!t.guiding){
      while(r.at<r.points.length-1&&Math.hypot(metres(t.p,r.points[r.at]),t.p.y-r.points[r.at].y)<1.32)r.at++;
      const to=r.points[r.at];
      const d=Math.hypot(metres(t.p,to),t.p.y-to.y);
      r.remain=r.left[r.at]+d;
      if(r.remain<1){t.route=null;t.onArrive(r.target);return}
      if(!fetching&&!modal&&w.time-lastGuide>1.45&&(d>5||!routePoint||metres(t.p,routePoint)>3)){
        lastGuide=w.time;routePoint={...t.p};
        plan(r.target,(e,points)=>{
          if(e||r!==t.route||t.guiding)return;
          const left=new Float32Array(points.length);
          for(let j=points.length-2;j>=0;j--){
            const v=points[j],q=points[j+1];left[j]=left[j+1]+Math.hypot(metres(v,q),v.y-q.y);
          }
          Object.assign(r,{points,left,at:Math.min(1,points.length-1)});
        });
      }
    }
    $('goal').textContent=r.target.routeName||r.target.name;
    const rise=r.target.y-t.p.y;
    $('metres').textContent=Math.ceil(r.remain)+' m'+(Math.abs(rise)>4?'　'+(rise>0?'↑ ':'↓ ')+Math.round(Math.abs(rise))+' m':'');
    $('travel').textContent=t.guiding?'改为指路':'沿路前往';
    $('track').style.width=Math.max(0,100*(1-r.remain/Math.max(.01,r.total)))+'%';
  }
  let inspection=0,lensVelocity=0;
  const releaseLoupe=()=>{inspection=0;$('loupe').classList.remove('on')};
  const magnify=()=>{
    inspection=1;$('loupe').classList.add('on');
  };
  $('loupe').onpointerdown=e=>{e.preventDefault();$('loupe').setPointerCapture(e.pointerId);magnify()};
  $('loupe').onpointercancel=$('loupe').onpointerup=releaseLoupe;
  function lens(dt) {
    const cam=w.cam,prev=cam.zoom,target=1+2.413*inspection;
    if(prev===target&&lensVelocity===0)return;
    // Analytic critically damped response. The same easing at 24 and 120 Hz.
    const speed=target>1?15.8:18.2,delta=prev-target;
    const slope=lensVelocity+speed*delta;
    const weight=Math.exp(-speed*dt);
    cam.zoom=target+(delta+slope*dt)*weight;
    lensVelocity=(lensVelocity-slope*speed*dt)*weight;
    if(Math.abs(cam.zoom-target)<.001&&Math.abs(lensVelocity)<.012){cam.zoom=target;lensVelocity=0}
    cam.updateProjectionMatrix();
  }
  const dirs=new Set(['KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','ShiftLeft','ShiftRight','PageUp','PageDown']);
  addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.code==='Escape'){
      if(modal)close();else if(t.route&&!document.pointerLockElement)t.stop();
      document.body.classList.remove('clean');return;
    }
    if(e.target===$('filter'))return;
    if(e.code==='KeyJ'&&!e.repeat){e.preventDefault();open('atlas','journal');return}
    if(e.code==='KeyM'&&!e.repeat){e.preventDefault();open('atlas');return}
    if(e.code==='Slash'&&!e.repeat){open('options');return}
    if(modal)return;
    if(dirs.has(e.code)){
      e.preventDefault();t.keys.add(e.code);
      if(!e.repeat&&!e.code.startsWith('Shift')&&fetching&&!t.route)cancel();
      return;
    }
    if(e.repeat)return;
    switch(e.code){
      case 'KeyC':e.preventDefault();magnify();break;
      case 'KeyR':
        e.preventDefault();
        if(reach&&!reach.activate())note('靠近物件，望向出现的菱形标记');
        break;
      case 'KeyH':document.body.classList.toggle('clean');break;
      case 'KeyF':full();break;
      case 'KeyL':lamp.value=lamp.value==='auto'?'on':lamp.value==='on'?'off':'auto';w.lamp=lamp.value;note('随身提灯　'+lamp.selectedOptions[0].textContent);break;
      case 'KeyV':sound.click();break;
      case 'KeyP':metrics.checked=!metrics.checked;apply();break;
      case 'Space':e.preventDefault();t.stop();break;
    }
  });
  addEventListener('keyup',e=>{t.keys.delete(e.code);if(e.code==='KeyC')releaseLoupe()});
  addEventListener('blur',()=>{releaseLoupe();t.release();drag=null;save()});addEventListener('pagehide',save);
  addEventListener('resize',()=>{apply();a.resize()});
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerdown=e=>{
    if(e.button===2){
      if(document.pointerLockElement)document.exitPointerLock();
      else try{canvas.requestPointerLock()?.catch(()=>note('按住鼠标拖动也可以环顾'))}catch{}
      return;
    }
    if(e.button!==0)return;
    if(document.pointerLockElement){reach?.activate();return}
    touchPoint=[e.clientX,e.clientY,e.pointerId,performance.now()];
    drag=[e.clientX,e.clientY,e.pointerId];canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if(document.pointerLockElement||!drag||drag[2]!==e.pointerId||modal)return;
    const k=(e.pointerType==='touch'?2.7:2.12)/(innerHeight*w.cam.zoom);
    t.look((e.clientX-drag[0])*k,(e.clientY-drag[1])*k);
    drag[0]=e.clientX;drag[1]=e.clientY;
  };
  canvas.onpointercancel=()=>{drag=touchPoint=null};
  canvas.onpointerup=e=>{
     if(!modal&&touchPoint&&e.pointerId===touchPoint[2]&&performance.now()-touchPoint[3]<430&&Math.hypot(touchPoint[0]-e.clientX,touchPoint[1]-e.clientY)<6){
        if(reach?.activate(e.clientX,e.clientY))spent=performance.now();
     }
     drag=touchPoint=null;
  };
  document.addEventListener('pointerlockchange',()=>{drag=null;document.body.classList.toggle('lock',!!document.pointerLockElement)});
  document.addEventListener('mousemove',e=>{if(document.pointerLockElement&&!modal)t.look(e.movementX*.00218/w.cam.zoom,e.movementY*.00218/w.cam.zoom)});
  let pad=null;const joy=$('stick'),knob=joy.firstElementChild;
  joy.onpointerdown=e=>{pad=e.pointerId;joy.setPointerCapture(pad);joy.onpointermove(e)};
  joy.onpointermove=e=>{
    if(e.pointerId!==pad)return;
    const r=joy.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dz=e.clientY-r.top-r.height/2,k=Math.max(38,Math.hypot(dx,dz));
    t.stick=[dx/k,-dz/k];knob.style.transform='translate('+38*dx/k+'px,'+38*dz/k+'px)';
  };
  joy.onpointerup=joy.onpointercancel=()=>{pad=null;t.stick=[0,0];knob.style.transform=''};
  $('dash').onclick=()=>{t.run=!t.run;$('dash').classList.toggle('on',t.run)};
  await w.open(t,k=>ratio(k*.82,k<.27?'正在铺开山谷与湖岸':k<.72?'正在载入校舍与庭院':'正在准备附近的灯光与材质'));
  reach=new Reach(w,audio,a);
  a.bind(w.rooms,reach);
  const pick=groundPicker(w,g);
  canvas.ondblclick=e=>{
    if(modal||document.pointerLockElement||performance.now()-spent<424)return;
    const p=pick(e.clientX,e.clientY);
    if(!p){note('双击一处可站立的地面');return}
    t.stop();p.name='选定位置';
    plan(p,(err,path)=>{if(err)note(err);else t.follow(path,p)});
  };
  ratio(.82,'正在点亮庭院');
  await frame();w.draw(.017,true);await frame();
  await w.warm?.(r=>ratio(.82+.18*r,'正在准备附近通路'));
  if(document.hidden)await frame();
  ratio(1,'校园已就绪');
  $('boot').classList.add('gone');$('hud').hidden=false;
  hints();canvas.focus();resumeClock();
  const update=now=>{
    if(document.hidden){last=now;return}
    if(modal){last=now;return}
    const dt=Math.min(.079,Math.max((now-last)/1e3,.0005));last=now;
    lens(dt);t.tick(dt);w.draw(dt);reach.update();if(audio.active)audio.update(w,t);
    if(now-lastUI>48||lastUI<0){
      a.ribbon();routeHud();lastUI=now;
    }
    if(now-lastMap>122||lastMap<0){
      if(!radar.hidden&&radar.checked)a.dial();
      const row=w.rooms.now;
      let place=nearby(w.cam.position,places);
      if(row?.where&&row.xy<-.036&&row.dy<.37){
        const {where,house}=row;
        place={name:house.name+(house.floors.length>1?' · '+where.level+' 层':''),english:where.name};
      }
      if($('place').textContent!==place.name){$('place').textContent=place.name;$('english').textContent=place.english}
      lastMap=now;
    }
    if(now-lastSaved>2400){save();lastSaved=now}
    if(now-lastStats>650){
      rate=Math.round(paint*1000/(now-lastStats));paint=0;lastStats=now;
      if(metrics.checked){
        const s=w.stats;
        $('stats').textContent=rate+' FPS · '+s.width+'×'+s.height+'\n'+(s.triangles/1e6).toFixed(2)+' M · '+s.calls+' 次绘制';
      }
    }
    paint++;
  };
  const loop=now=>{try{if(!paused)update(now);requestAnimationFrame(loop)}catch(e){fatal(e)}};
  document.addEventListener('visibilitychange',()=>{audio.sync();resumeClock();t.release();save()});
  if(new URL(location.href).searchParams.has('audit')){
    window.walkAudit={g,t,w,a,audio,reach,places,plan,pick,get fps(){return rate},pause(b){paused=b;last=performance.now()},step(dt){update(last+dt*1000)}};
  }
  loop(performance.now());
}
main().catch(fatal);
