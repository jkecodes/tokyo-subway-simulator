import {endOfExit,type Walker} from '../station-access/walker.ts'

/** Fictional metric geometry; entrances and served floor *pairs* are sourced in docs. */
export type Facility='platform-lift'|'A5-lift'|'A6-escalators'
export type Floor=0|1
export const liftRise=(id:Facility)=>id==='platform-lift'?6.6:3.4
export const flights=[{a:0,b:4.8,lane:-.88},{a:7.4,b:12.2,lane:.88}] as const
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x))
const other=(f:Floor):Floor=>f===0?1:0
export const levelAt=(s:number)=>flights.reduce((h,f)=>h+clamp((s-f.a)/(f.b-f.a),0,1)*1.7,0)
export function entries(code:string,station:string,w:Walker):Partial<Record<Facility,Floor>>{
  if(code!=='E11'||station!=='蔵前'||w.inPassage)return {}
  if(!w.upper&&w.paid&&Math.abs(w.d-(w.stair.d-1.3))<1.9&&Math.abs(w.lateral)<1.3)return {'platform-lift':0}
  if(w.upper&&w.paid&&Math.abs(w.u-2.1)<1.15)return {'platform-lift':1}
  if(w.upper&&!w.paid&&Math.abs(w.u-10)<1.6)return {'A5-lift':0,'A6-escalators':0}
  if(w.upper&&!w.paid&&w.u>endOfExit-.7)return {'A6-escalators':1}
  return {}
}
export type LiftPhase='shut'|'opening'|'open'|'closing'|'moving'
export class VerticalSession{
  readonly id:Facility; floor:Floor; car:number; target:Floor; phase:LiftPhase='shut'
  door=0; x=0;s=-1.25; beltTime=0
  constructor(id:Facility,entry:Floor,parked:Floor=0){
    this.id=id;this.floor=entry;this.car=this.target=parked
    if(id==='A6-escalators'){this.s=entry===0?-1.4:13.6;this.x=-.88}
  }
  get escalator(){return this.id==='A6-escalators'}
  get aboard(){return !this.escalator&&this.s>.10}
  get level(){return this.escalator?levelAt(this.s):liftRise(this.id)*(this.aboard?this.car:this.floor)}
  get endpoint():Floor|undefined{
    if(this.escalator)return this.s<-.85?0:this.s>13.1?1:undefined
    // A5 is a distinct bounded surface landing, not the A6 street-transfer route.
    return this.s<-2.35&&!(this.id==='A5-lift'&&this.floor===1)?this.floor:undefined
  }
  get liftAction():'call'|'select'|undefined{
    if(this.escalator||this.phase==='moving'||this.phase==='closing'||this.phase==='opening')return
    if(this.s>=.55&&this.phase==='open')return 'select'
    if(this.s>=-2.35&&this.s<-.1&&this.phase==='shut')return 'call'
  }
  use(){
    const action=this.liftAction
    if(action==='call'){this.target=this.floor;this.phase=this.car===this.floor?'opening':'moving'}
    else if(action==='select'){this.target=other(this.floor);this.phase='closing'}
  }
  tick(dt:number){
    if(!Number.isFinite(dt)||dt<=0)return
    if(this.escalator){
      this.beltTime=(this.beltTime+dt)%300
      for(const f of flights)if(this.s>=f.a&&this.s<f.b&&this.x*f.lane>0){this.s=Math.min(f.b+.05,this.s+dt*.7);break}
      return
    }
    if(this.phase==='opening'){this.door=Math.min(1,this.door+dt*1.6);if(this.door===1)this.phase='open'}
    else if(this.phase==='closing'){this.door=Math.max(0,this.door-dt*1.6);if(this.door===0)this.phase='moving'}
    else if(this.phase==='moving'){
      const dir=this.target>this.car?1:-1
      this.car+=dir*Math.min(dt*1.3/liftRise(this.id),Math.abs(this.target-this.car))
      if(this.car===this.target){if(this.aboard)this.floor=this.target;this.phase='opening'}
    }
  }
  move(forward:number,side:number){
    const n=Math.max(1,Math.ceil(Math.hypot(forward,side)/.09))
    for(let i=0;i<n;i++){
      if(this.escalator){
        let next=clamp(this.s+forward/n,-2.55,14.75),x=clamp(this.x+side/n,-1.62,1.62)
        for(const f of flights){
          const on=this.s>f.a&&this.s<f.b,enter=next>f.a&&next<f.b
          if(!on&&!enter)continue
          if(on){const sign=this.x<0?-1:1;x=sign*clamp(sign*x,.20,1.62)}
          if(enter&&Math.abs(x)<.20){next=this.s;continue}
          // No walking down an ascending moving lane. Adjacent fixed staircase is always reversible.
          if(x*f.lane>0&&next<this.s)next=this.s
        }
        this.s=next;this.x=x;continue
      }
      let next=clamp(this.s+forward/n,-3.2,1.65)
      const open=this.phase==='open'&&this.car===this.floor
      if(!open){next=this.aboard?Math.max(.4,next):Math.min(-.12,next)}
      this.x=clamp(this.x+side/n,-.78,.78);this.s=next
    }
  }
}
/** Only a mapped landing on the SAME side of the fare gate can rejoin the station scene. */
export function rejoin(w:Walker,v:VerticalSession):boolean{
  const end=v.endpoint;if(end===undefined||w.paid!==(v.id==='platform-lift'))return false
  w.upper=!(v.id==='platform-lift'&&end===0);w.x=w.stair.x
  w.d=!w.upper?w.stair.d-1.3:w.top+(v.id==='platform-lift'?2.1:end===0?10:endOfExit)
  w.permit=0;return true
}
