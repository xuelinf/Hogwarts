import {asset} from './Resources.js';
// The map is a second view of the walking surface. Every route starts at the current
// cell, including when the destination is on another level of the same tower.
import {drawPlan} from './Plan.js';
const $=id=>document.getElementById(id);
const {cos,sin,PI,abs,hypot,max,min,round}=Math;
const lines=s=>s.normalize('NFKC').toLowerCase().replace(/[ ·\-_｜层楼]/g,'');
const to=k=>k<10?'0'+k:''+k;
const create=(type,txt,css)=>{
 const el=document.createElement(type);
 if(css)el.className=css;
 if(txt!=null)el.textContent=txt;
 return el;
};
const button=(text,style,click)=>{
 const b=create('button',text,style);
 b.type='button';b.onclick=click;
 return b;
};
const areas=[
 ['主堡与南庭','H01 I01 I03 I04 I11 C01 C02'],
 ['钟楼西庭','C04 C05'],
 ['东桥与礼堂','C03 C08'],
 ['北堡与高桥','C10'],
 ['天文塔','C07'],
 ['东侧学舍','C09'],
 ['温室与林地','L10 L11 L12 L13 L14 L15 L16'],
 ['魁地奇球场','L17 L18']
];
const district=h=>areas.find(([_,zones])=>zones.split(' ').includes(h.zone))?.[0]||'山径与湖岸';
const names={herse:'铁闸绞盘',vespers:'烛火星仪',letters:'自动书写的羽毛笔',gambit:'沙漏与巫师棋',loan:'浮空书',post:'封蜡信笺',counter:'计分牌',valve:'喷淋阀',rise:'飞天扫帚',case:'行李箱',codex:'藏书',quill:'羽毛笔',light:'提灯',dial:'表盘',scope:'望远镜',press:'装订机',salute:'仪仗剑',swing:'钟摆',orb:'水晶球',globe:'星图球',orbit:'浑天仪',rune:'铭石',compass:'罗盘',fire:'炉火',stir:'汤锅',fork:'音叉',organ:'管风琴',winch:'绞盘',harp:'竖琴',bell:'铜钟',brew:'坩埚',gate:'木门',hatch:'百叶窗',drawer:'抽屉'};
const itemName=o=>o.title||(o.extra==='chest'?'球箱':o.extra==='phase'?'月相盘':names[o.kind])||o.label;
const byDist=(p,q)=>hypot(q.x-p.x,q.z-p.z,q.y-p.y);
const from=(h,p)=>min(...h.floors.map(f=>byDist(p,f)));
const labels='一二三四五六七八九';
function indexFor(f){
 let d=f.level,t=d<=9?labels[d-1]:d===10?'十':d<20?'十'+labels[d%10-1]:d;
 return lines(f.name+' '+d+'F '+t+' '+(f.keywords||''));
}
export class Directory{
 constructor(atlas,rooms,reach){
    this.a=atlas;this.rooms=rooms;this.reach=reach;
    this.draw=drawPlan;
    this.tab='rooms';this.modeMap='route';this.selectedFloor=null;
    this.guide=new Map();this.houses=rooms.houses;
    this.levels=this.houses.flatMap(h=>h.floors);
    const actions=[];
    for(const h of this.houses){
       h.area=district(h);h.keywords=lines(h.name+' '+h.code+' '+h.area);
       h.marker={...h.floors[0],x:h.center[0],z:h.center[1],branch:h,name:h.name};
       for(const f of h.floors){
          const at=rooms.all.get(f.id)?.actions||[];
          const list=at.map((a,j)=>({...a,key:f.id+'-'+j,action:true,x:a.focus[0],y:a.focus[1],z:a.focus[2],name:itemName(a)})).filter(a=>a.kind!=='tongue');
          this.guide.set(f.id,list);
          f.routeName=h.name+' · '+(h.floors.length>1?f.level+' 层 ':'')+f.name;
          f.keywords=list.map(a=>a.name+a.label+(a.kind==='light'?'点灯熄灯油灯':'')).join(' ');
          f.index=indexFor(f);
          f.long=lines(h.name)+f.index+lines(h.name+f.level+'层')+lines(h.name+f.name);
          actions.push(...list);
       }
    }
    this.devices=actions;this.pins=[];this.ready=false;
    this.sheets=new Map();
    this.entries=fetch(asset('navigation/stands.json')).then(r=>r.ok?r.json():{}).then(dict=>{
       for(const k of actions)if(dict[k.key]?.vis>0)k.spot=dict[k.key];
    }).catch(()=>{});
    for(const b of $('directory').children)b.onclick=()=>{
       if(this.tab===b.dataset.mode&&this.h==null&&!$('filter').value)return;
       $('filter').value='';
       this.tab=b.dataset.mode;this.h=null;this.modeMap='route';this.reset();
       this.rebuild();this.overview();this.a.render();
    };
    for(const b of $('mapmode').children)b.onclick=()=>this.change(b.dataset.map);
    $('filter').oninput=()=>{
       this.h=null;this.reset();
       this.rebuild();this.a.render()
    };
    $('filter').onkeydown=e=>{
      if(e.code==='Enter'){e.preventDefault();$('places').querySelector('button')?.click();$('filter').blur()}
    };
 }
 reset(){
    this.a.points=this.a.target=null;$('plan').hidden=true;
    this.selectedFloor=null;this.modeMap='route';
    this.title();$('places').scrollTop=0;
 }
 get place(){
    const r=this.rooms.now;
    return r&&r.xy<.1&&r.dy<.516?r:null;
 }
 opened(tab){
    this.tab=tab||'rooms';this.h=null;
    this.reset();this.dirty=false;$('filter').value='';
    this.rebuild();
 }
 rebuild(){
    const a=this.a,t=a.t,el=$('places'),section=$('chapter');
    const raw=$('filter').value.trim().normalize('NFKC');
    const query=raw.split(/[\s·、]+/).map(lines).filter(Boolean);
    const test=str=>query.every(k=>str.includes(k));
    const h0=this.h,current=this.place?.house;
    $ ('directory').querySelectorAll('button').forEach(b=>{
       b.setAttribute('aria-pressed',String(b.dataset.mode===this.tab));
    });
    el.replaceChildren();a.buttons=new Map();section.replaceChildren();
    section.hidden=!h0;this.pins=[];
    let count=0;
    const heading=txt=>el.append(create('h3',txt));
    const landmark=p=>{
       const d=byDist(t.p,p);
       const b=button(p.name,'landmark',()=>a.select(p,true));
       b.dataset.place=p.id;b.append(create('span',d<1?'在此':round(d)+' m'));
       if(a.target===p)b.classList.add('active');
       el.append(b);a.buttons.set(p.id,b);count++;
    };
    const row=(h,list,detail=false)=>{
       const d=round(from(h,t.p));
       const b=button(null,'block-row',()=>this.enter(h,list));
       b.dataset.building=h.code;
       const n=this.covered(h),currentHouse=h===current;
       const lead=create('i',null,'glyph'+(currentHouse?' current':n?' been':''));
       const name=create('strong',h.name);
       const floors=create('span',h.floors.length+' 层','levels');
       const away=create('span',currentHouse?'在此':d+' m','dist');
       b.append(lead,name,floors,away);
       if(detail&&list.length&&list.length<h.floors.length){
          b.append(create('em',list.slice(0,2).map(f=>f.level+'F '+f.name).join('　')+(list.length>2?' …':'')));
       }
       count++;el.append(b);
       this.pins.push(h.marker);
    };
    if(h0){
       const back=button('‹　'+(raw?'搜索结果':this.tab==='journal'?'足迹':'全部楼宇'),'prev-chapter',()=>{
         this.h=null;this.reset();this.rebuild();this.overview();a.render();
         const b=el.querySelector('[data-building="'+h0.code+'"]');
         if(b)b.scrollIntoView({block:'nearest'});
       });
       const name=create('div',h0.name);
       name.append(create('small',this.covered(h0)+' / '+h0.floors.length+' 层'));
       section.append(back,name);
       for(const f of h0.floors){
         const here=this.place?.where===f,seen=this.reach.visits.floors[f.id];
         const b=button(null,'landing',()=>this.level(f));
         b.dataset.place=f.id;b.dataset.floor=f.level;
         const folio=create('span',to(f.level),'folio'),name=create('strong',f.name);
         const tag=create('span',here?'在此':seen?'到过':this.guide.get(f.id).length?'◇':'','tag');
         b.append(folio,name,tag);
         if(a.target===f)b.classList.add('active');
         if(here)b.classList.add('present');
         el.append(b);a.buttons.set(f.id,b);count++;
       }
       $('here').textContent='楼层平面上可点选地面和物件';
    }else if(query.length){
       let first=true;
       const houses=this.houses.slice().sort((a,b)=>from(a,t.p)-from(b,t.p));
       for(const h of houses){
         const found=h.floors.filter(f=>test(h.keywords+' '+f.index+' '+f.long)||test(f.long));
         if(!found.length)continue;
         if(first){heading('楼宇与楼层');first=false}
         row(h,found,true);
       }
       first=true;
       for(const p of a.places){
         if(!test(lines(p.name+p.english+p.group)))continue;
         if(first){heading('地标');first=false}
         landmark(p);this.pins.push(p)
       }
       $('here').textContent='找到 '+count+' 处地点';
    }else if(this.tab==='landmarks'){
       let group='';
       for(const p of a.places){
         if(group!==p.group)heading(group=p.group);
         landmark(p);this.pins.push(p)
       }
       $('here').textContent='当前位置　'+$('place').textContent;
    }else if(this.tab==='journal'){
       const records=this.levels.filter(f=>this.reach.visits.floors[f.id]).sort((a,b)=>this.reach.visits.floors[b.id]-this.reach.visits.floors[a.id]);
       const works=this.devices.filter(o=>this.reach.visits.works[o.key.split('-')[0]]?.[o.key]).length;
       const enrolled=this.houses.filter(h=>this.covered(h));
       const report=create('div',null,'report');
       for(const [n,label]of [[enrolled.length,'楼宇'],[records.length,'楼层'],[works,'物件']]){
          const section=create('div',null);
          section.append(create('b',to(n)),create('span',label));report.append(section);
       }
       el.append(report);
       if(records.length)heading('已到访');
       for(const f of records){
          const obj=this.rooms.index.get(f.code);
          const b=button(null,'record',()=>this.enter(obj,[f]));
          b.dataset.note=f.id;
          const part=create('strong',obj.name+' · '+f.name);
          const past=Object.values(this.reach.visits.works[f.id]||{});
          b.append(part,create('span',past.join('　')||'第 '+f.level+' 层'));
          el.append(b);count++;
       }
       this.pins=enrolled.map(h=>h.marker);
       $('here').textContent='足迹保存在当前浏览器';
    }else{
       const sorted=this.houses.slice().sort((a,b)=>from(a,t.p)-from(b,t.p));
       const near=sorted.filter(h=>h===current||from(h,t.p)<56).slice(0,4);
       if(near.length){
          heading('你附近的楼宇');for(const h of near)row(h);
       }
       const groups=new Set([...areas.map(a=>a[0]),'山径与湖岸']);
       for(const group of groups){
          const list=this.houses.filter(h=>h.area===group&&!near.includes(h));
          if(!list.length)continue;
          heading(group);
          for(const h of list)row(h);
       }
       $('here').textContent=this.houses.length+' 个楼宇与分区　·　'+this.levels.length+' 处楼层与平台';
    }
    if(!count){
       el.append(create('p',query.length?'没找到这处地点，试试“阁楼”或“星图”。':'走进第一栋楼，足迹就会留在这里。','empty-route'));
    }
 }
 covered(h){return h.floors.reduce((n,p)=>n+Number(!!this.reach.visits.floors[p.id]),0)}
 nodes(s){
    const t=this.a.target;
    if(!this.h&&this.tab==='rooms'&&!$('filter').value){
       const nodes=(s<1.1?this.pins.filter(p=>p.branch?.floors.length>2||p.branch?.kind==='base'):this.pins.slice());
       for(const item of this.a.places)if(!nodes.some(q=>q.name===item.name||hypot(item.x-q.x,item.z-q.z)<11))nodes.push(item);
       if(t&&!nodes.includes(t))nodes.unshift(t);
       return nodes;
    }
    const list=this.h?this.a.places: this.pins;
    return t?[t,...list.filter(q=>q!==t&&byDist(t,q)>4)]:list.slice();
 }
 enter(h,list){
    if(this.tab!=='rooms'&&$('filter').value)this.tab='rooms';
    this.h=h;this.reset();this.rebuild();
    let focus=this.place?.where;
    if(!focus||h.code!==focus.code)focus=h.floors[0];
    const f=list?.length?list[0]:focus;
    this.level(f);
    this.a.buttons.get(f.id)?.scrollIntoView({block:'nearest'});
 }
 level(f){
    this.selectedFloor=f;this.modeMap='floor';
    if(!this.sheets.has(f.id))fetch(asset('navigation/floors/'+encodeURIComponent(f.id)+'.json')).then(r=>r.ok?r.json():null).then(data=>{
       if(!data||data.id!==f.id)return;
       const group=Array.from({length:4},()=>new Path2D());
       for(const [k,x,z,...xy] of data.p){
          const line=group[k];line.moveTo(x,z);
          for(let i=0;i<xy.length;i+=2)line.lineTo(xy[i],xy[i+1]);
          line.closePath();
       }
       this.sheets.set(f.id,{group,...data,p:null});
       if(this.selectedFloor===f)this.a.render();
    }).catch(()=>{});
    this.focus(false);this.a.select(f,false);
 }
 selected(f){
    const active=this.selectedFloor;
    if(active&&f.id!==active.id&&f.levelRef!==active.id){
       this.selectedFloor=null;this.modeMap='route';
       if(this.h){this.h=null;this.rebuild()}
    }
    $('tokens').replaceChildren();this.title();
    const list=this.guide.get(this.selectedFloor?.id)||[];
    const tokens=$('tokens');tokens.hidden=!list.length;
    const names=new Set();
    for(const o of list){
       if(names.has(o.name))continue;names.add(o.name);
       const chip=button(o.name,'',()=>this.object(o));
       chip.dataset.action=o.key;
       if(this.reach.visits.works[this.selectedFloor.id]?.[o.key])chip.classList.add('used');
       if(f.source===o.key)chip.classList.add('chosen');
       tokens.append(chip);
    }
 }
 title(){
    const f=this.selectedFloor,show=!!f;
    $('mapmode').hidden=!show;$('charttitle').hidden=!show||this.modeMap==='route';
    if(!show)return;
    for(const b of $('mapmode').children)b.setAttribute('aria-pressed',String(b.dataset.map===this.modeMap));
    const h=$('charttitle');h.textContent=this.h.name+'　/　'+to(f.level)+'F';
    h.append(create('span',this.modeMap==='floor'?f.name:'步行路线'));
 }
 overview(){
    const a=this.a;
    a.zoom=clamp(min(a.w/247,a.h/191),1.12,6);
    a.center={...a.t.p};
    if(abs(a.center.x)<131&&abs(a.center.z)<96){a.center.x=-1;a.center.z=-12}
 }
 change(dest){
    this.modeMap=dest;this.title();
    if(dest==='floor')this.focus();
    else if(this.a.points)this.a.fit(this.a.points);
    else this.overview();
    this.a.render();
 }
 focus(redraw=true){
    const h=this.h,a=this.a;
    if(!h||!a.visible)return;
    const rw=abs(h.c)*h.size[0]+abs(h.s)*h.size[1],rd=abs(h.c)*h.size[1]+abs(h.s)*h.size[0];
    const space=max(119,a.h-(a.h>570?367:a.h>421?275:233));
    a.zoom=clamp(min((a.w-92)/(rw+.911),space/(rd+.911)),3,104);
    a.center={x:h.center[0],z:h.center[1]+(a.h>570?10:8)/a.zoom};
    if(redraw)a.render();
 }
 pick(x,z){
    const a=this.a,f=this.selectedFloor;
    const k=a.g.nearest(x,f.elevation,z,clamp(11/a.zoom,.192,.482),.629);
    if(k<0)return;
    a.select({...a.g.point(k),name:'指定落点',levelRef:f.id,routeName:this.h.name+' · '+f.name},false);
 }
 object(o){
    const a=this.a,f=this.selectedFloor;
    const k=o.spot||this.spot(o);
    if(!k)return;
    a.select({...k,name:o.label,levelRef:f.id,routeName:this.h.name+' · '+o.name,source:o.key},false);
 }
 spot(o){
    const p=this.selectedFloor,a=this.a,g=a.g;
    let best,score=999;
    const x=o.x,z=o.z;
    for(let i=0;i<32;i++){
       const angle=i*PI/16;
       for(const r of [1.535,1.016,2.031,.824]){
          const k=g.nearest(x+r*sin(angle),p.elevation,z+r*cos(angle),.371,.408);
          if(k<0)continue;
          const v=g.point(k),r0=hypot(x-v.x,z-v.z);
          if(r0<.58)continue;
          const d=abs(r0-1.57)+.19*byDist(p,v)+abs(p.elevation-v.y)*1.4;
          if(d<score){score=d;best={...v,heading:Math.atan2(x-v.x,v.z-z)*180/PI,pitch:Math.atan2(o.y-v.y-g.eye,r0)}}
       }
    }
    return best;
 }
}
function clamp(v,a,b){return min(b,max(a,v))}
