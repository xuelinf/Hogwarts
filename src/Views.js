/** Curated, freely movable start positions alongside the 54 Blender survey stations. */
export const features = [
 {id:'V01',title:'黑湖暮色',name:'The Black Lake',eye:[-208,23.2,468],to:[-14,52.3,-2],lens:29.6,preset:'crown',frame:791,exposure:1.32},
 {id:'S23',title:'天文塔',name:'Astronomy Tower'},
 {id:'S39',title:'钟楼庭院',name:'Clock Tower Courtyard'},
 {id:'S09',title:'礼堂南门',name:'The South Entrance'},
 {id:'S14',title:'大礼堂',name:'The Great Hall'},
 {id:'S15',title:'长桌晚宴',name:'At the High Table'},
 {id:'S10',title:'旋转楼梯',name:'Grand Staircase'},
 {id:'S11',title:'图书馆',name:'The Library'},
 {id:'S13',title:'魔药教室',name:'Potions Classroom'},
 {id:'S12',title:'格兰芬多休息室',name:'Gryffindor Common Room'},
 {id:'S17',title:'海格的小屋',name:'The Gamekeeper’s Hut'},
 {id:'S19',title:'草药学温室',name:'Herbology Greenhouses'},
 {id:'S20',title:'魁地奇球场',name:'Quidditch Pitch'},
 {id:'S05',title:'船屋码头',name:'The Boathouse'},
 {id:'S22',title:'夜色降临',name:'Nightfall'}
];
export const interiors=new Set(['hall','library','potions','grand','keeper']);
export const viewsById=stations=>{
 const result=new Map(stations.positions.map(s=>[s.id,{...s}]));
 for(const v of features){
   if(v.eye){
     const dir=v.to.map((e,i)=>e-v.eye[i]),len=Math.hypot(...dir);
     result.set(v.id,{...v,position:v.eye,direction:dir.map(x=>x/len),focus:len,fstop:5.6,ev:0});
   }else Object.assign(result.get(v.id),v);
 }
 return result;
};
export const exposureOf=s=> s.exposure??({
 hall:1.48,potions:1.75,library:1.67,keeper:1.55,grand:1.78,
 crown:1.25,forest:1.13,green:1.03,observatory:1.17,arena:1.11,lake:1.24,clock:1.17
}[s.preset]||1.28);
export const walkAreas={
 W01:['hall'],W02:['grand','hall'],W03:['grand','library'],W04:['library','potions'],
 W05:['potions','keeper'],W06:['keeper','clock'],W07:['clock'],W08:['clock'],
 W09:['green'],W10:['green'],W11:['crown'],W12:['crown'],W13:['keeper'],
 W14:['library','clock'],W15:['lake'],W16:['lake'],W17:['lake'],W18:['lake']
};
export function spaceAt(pos) {
 const {x,y,z}=pos;
 if (x>-65.7&&x< -48.29&&y>53.3&&y<82&&z>-23.28&&z<20.32)return 'hall';
 if (x>-43.1&&x<-30.44&&y>53.4&&y<67.5&&z< -7.97&&z> -47.42)return 'library';
 if (x>-23.71&&x< -10.6&&y>53.7&&y<60.9&&z< -7.98&&z> -34.06)return 'potions';
 if (x>-23.6&&x< -10.45&&y>53.6&&y<76&&z< -34.06&&z> -47.21)return 'keeper';
 if ((x+27)**2+(z-5)**2<11.8**2 && y>=53.3&&y<86)return 'grand';
 if (x> -30.5&&x< -23.6&&y>53.2&&y<65&&z< -6.4&&z> -47.8)return 'grand';
 return 'crown';
}
