/**
 * Couple the close-up hardware to the campus' own action tracks. These clocks
 * are independent of the 60 second environment loop. If someone leaves a
 * room, the desk stays written and the pieces stay on the last played square.
 */
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>t*t*(3-2*t);
const key='college.salon.1';
const moves=[[244,289,'白车走到 e1'],[490,552,'黑后走到 h5'],[729,762,'白车走到 e2'],[884,929,'黑王走到 h7'],[1037,1069,'白兵走到 h3'],[1172,1215,'黑兵走到 g5'],[1346,1393,'白象走到 g3']];
const cycle=2*Math.PI/.02331*4;
export class WestWing{
  constructor(campus,devices){
    this.c=campus;devices.salon=this;
    let data;
    try{data=JSON.parse(localStorage.getItem(key))}catch{}
    this.round=Number.isInteger(data?.round)&&data.round>=0&&data.round<=moves.length?data.round:0;
    this.written=!!data?.written;
    this.vespers=-1.e5;this.press=-1.e4;this.elixir=-1.e4;this.move=-1.e4;this.angle=72;this.t=0;
    this.ink=this.written?943:722;
    this.piece=this.round?moves[this.round-1][1]+1:242;
    this.final=this.piece;
    this.prime();
  }
  save(){
    try{localStorage.setItem(key,JSON.stringify({round:this.round,written:this.written}))}catch{}
  }
  prime(){
    this.c.pinZoneFrame('I08',this.ink);
    this.c.pinZoneFrame('I12',this.piece);
    this.c.pinZoneFrame('I10',this.angle);
  }
  next(){
    return moves[this.round]?.[2]||'复原残局';
  }
  play(g,t){
    switch(g.kind){
      case 'vespers':this.vespers=t;this.wax=g.item.raw.emit.filter(s=>s.k==='wax'||s.k==='liturgy');break;
      case 'letters':
        this.press=t;this.written=true;this.save();
        break;
      case 'gambit':
        this.move=t;
        this.initial=moves[this.round]?.[0]??1394;
        this.final=(moves[this.round]?.[1]??241)+1;
        this.round=(this.round+1)%(moves.length+1);this.save();
        break;
      case 'brew':
        this.elixir=t;this.broth=g.item.raw.emit.find(s=>s.k==='brew');break;
    }
  }
  update(t){
    const dt=Math.min(.1,Math.max(0,t-this.t));this.t=t;
    const v=t-this.vespers;
    this.c.vespersElapsed=v;
    if(this.wax){
      for(const lamp of this.wax){
        const k=v-(18.73-lamp.p[2])*.084;
        lamp.factor=1+2.9*ease(clamp(k))*ease(clamp((10.5-k)*.233));
      }
      if(v>16.1)this.wax=null;
    }
    const x=clamp((t-this.move-.237)/(this.final>this.initial?1.29:2.33));
    const n=clamp((t-this.press-.37)/7.54);
    const boil=clamp((t-this.elixir)/6.53);
    const lift=Math.sin(Math.PI*boil);
    if(this.broth)this.broth.factor=1.+lift*lift*(2.42+.49*Math.cos(37*t));
    this.piece=x>=1?this.final:this.initial+(this.final-this.initial)*x;
    if(this.written)this.ink=720+223*n;
    // Four complete rotations on the original copper-stirrer drivers.
    this.angle=72+(this.angle-72+dt*(9.78+133*lift*lift))%cycle;
    const frames=this.c.pinnedFrames;
    frames.set('I12',this.piece);
    frames.set('I08',this.ink);
    frames.set('I10',this.angle);
  }
}
