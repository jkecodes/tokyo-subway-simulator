import {arcade,arcadeStep,usesArcade} from './ginza-arcade.ts'
import type {PassageEdge} from './passages.ts'
import {passageNodes,passages} from './passages.ts'

const bound=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x))
export type Stair={d:number;x:number;width:number;floor:number;rise:number;run:number}
type Apron={minD:number;maxD:number;minX:number;maxX:number}
export const flight={gate:4.6,branch:8.2,exit:12,steps:18,tread:.29,riser:.16,landing:1.8}
export const endOfExit=flight.exit+flight.steps*flight.tread+flight.landing
export const passageLength=18 // illustrative walkable units per link, not surveyed distance
/** An access point denotes an unpaid SIDE of a station. Do not merge every Tokyo exit. */
export function passageStart(name:string,code:string):string|undefined{
  if(name==='東京')return code==='JE'?'tokyo-keiyo':code==='M'?'tokyo-marunouchi-metro':/^(J|JK|JC|JO|JT|JW)$/.test(code)?'tokyo-marunouchi-central':undefined
  if(name==='大手町'&&code==='T')return 'otemachi-tozai'
  if(name==='有楽町'&&code==='Y')return 'yurakucho-d5'
  if(name==='二重橋前'&&code==='C')return 'nijubashi-7'
  return ({'日比谷':'hibiya-unpaid','銀座':'ginza-unpaid','東銀座':'higashi-ginza-unpaid','虎ノ門':'toranomon-unpaid','虎ノ門ヒルズ':'toranomon-hills-unpaid'} as Record<string,string>)[name]
}
export function openAt(phase:string,speed:number,doors:number,side:number,toward:number){
  return (phase==='open'||phase==='end')&&Math.abs(speed)<.02&&doors>=.99&&side===toward
}
/** Floor-standing platform fittings stop the walker: their drawn plan footprint (d along the
 * track, x across, as StationFurniture.solids records it) grown by this body radius in metres.
 * docs/platform-fixes.md. The edge strip, the stair landing and a 0.9 m walkway are kept free of
 * every footprint by the clearance audit, so doors, stairs and gates stay reachable. */
export const BODY_RADIUS=.25
export type Footprint={d0:number;d1:number;x0:number;x1:number}
export function blockedBy(solids:readonly Footprint[],d:number,x:number,r=BODY_RADIUS){
  for(const s of solids)if(d>s.d0-r&&d<s.d1+r&&x>s.x0-r&&x<s.x1+r)return true
  return false
}
export function doorAt(z:number,doors:readonly number[],width:number){
  return doors.find(d=>Math.abs(d-z)<=width/2-.18)
}
/** A station traveller owns a fixed platform, independent of train motion. Movement is
 * substepped in metres; jumping a rail, barrier or intermediate floor in a long frame is impossible. */
export class Walker{
  onCross?:(enter:boolean)=>boolean
  /** Nearest furniture face + walking clearance on the concourse. */
  machineObstacles:{u:number;half:number}[]=[]
  /** Footprints of the fittings standing on this platform (only blocks on the platform floor). */
  solids:readonly Footprint[]=[]
  upper=false
  paid=true
  permit=0
  notice:''|'tap'|'swiped'|'top'=''
  publicTrail:string[]=[]
  onChoice?:()=>void
  choice=0
  d:number; x:number; readonly apron:Apron; readonly stair:Stair
  constructor(d:number,x:number,apron:Apron,stair:Stair,origin?:string){this.d=d;this.x=x;this.apron=apron;this.stair=stair;if(origin)this.publicTrail=[origin]}
  get top(){return this.stair.d+this.stair.run}
  get u(){return this.d-this.top}
  get lateral(){return this.x-this.stair.x}
  get height(){
    const s=this.stair
    if(!this.upper)return s.floor
    if(this.arcadeRoute&&this.inPassage)return s.floor+s.rise+.36
    const landed=s.floor+s.rise*bound((this.d-s.d)/s.run,0,1)
    if(s.rise<0)return landed
    return landed+.36*bound(this.u/1.2,0,1)+flight.steps*flight.riser*bound((this.u-flight.exit)/(flight.steps*flight.tread),0,1)
  }
  get inPassage(){return this.upper&&this.lateral>1.25}
  get positionName(){return !this.upper?'platform':this.inPassage?'public-passage':this.d<this.top?'platform-stairs':this.paid?'paid-concourse':this.u>=endOfExit-.10?'exit-top':this.u>flight.exit&&this.stair.rise>=0?'exit-stairs':'unpaid-concourse'}
  get atReader(){return this.upper&&!this.inPassage&&Math.abs(this.u-flight.gate)<=1.55&&Math.abs(this.lateral)<.72}
  tap(){
    if(!this.atReader)return false
    this.permit=this.paid?1:-1;this.notice='swiped';return true
  }
  get hub(){return this.publicTrail.at(-1)}
  get options(){return passages.filter(([a,b])=>(a===this.hub&&!this.publicTrail.includes(b))||(b===this.hub&&!this.publicTrail.includes(a))).map(([a,b,e]:PassageEdge)=>({node:a===this.hub?b:a,source:e}))}
  get intersection(){return 1.24+(this.publicTrail.length-1)*passageLength}
  get arcadeRoute(){return this.publicTrail[0]==='ginza-unpaid'&&usesArcade(this.publicTrail,this.destination)}
  get nearJunction(){if(this.arcadeRoute&&this.publicTrail.length===1&&this.inPassage)return false
    if(this.arcadeRoute&&this.publicTrail.length>1)return !this.paid&&this.inPassage&&Math.abs(this.u-flight.branch-(this.publicTrail.length-1)*passageLength)<1.3
    return !!this.hub&&!this.paid&&this.upper&&Math.abs(this.u-flight.branch)<1.05&&Math.abs(this.lateral-this.intersection)<1.3}
  choose(){if(this.nearJunction&&this.options.length){this.choice=(this.choice+1)%this.options.length;this.onChoice?.();return true}return false}
  get destination(){return this.options[this.choice]?.node}
  get passageLabel(){return this.hub?passageNodes[this.hub].label:''}
  move(along:number,across:number){
    this.notice='';const count=Math.max(1,Math.ceil(Math.hypot(along,across)/.14))
    for(let i=0;i<count;i++){this.step(along/count,across/count)}
  }
  private step(along:number,across:number){
    const s=this.stair,a=this.apron,r=s.width/2-.19
    const previousD=this.d,previousX=this.x
    let d=this.d+along,x=this.x+across
    if(!this.upper){
      d=bound(d,a.minD,a.maxD);x=bound(x,a.minX,a.maxX)
      if(d>=s.d&&d<=this.top+.1&&Math.abs(x-s.x)<s.width/2+.12){
        if(previousD<=s.d+.001&&along>0&&Math.abs(x-s.x)<=r)this.upper=true
        else if(previousD<s.d)d=s.d-.002
        else if(previousD>this.top)d=this.top+.11
        else x=previousX<s.x?s.x-s.width/2-.13:s.x+s.width/2+.13
      }
      if(!this.upper){
        x=bound(x,a.minX,a.maxX)
        // Slide along a fitting: keep whichever axis of the step stays clear. Never step into
        // the stair's side walls while sliding. A walker already overlapping one (no spawn point
        // does) may move freely until clear.
        const stairBox=(dd:number,xx:number)=>dd>=s.d&&dd<=this.top+.1&&Math.abs(xx-s.x)<s.width/2+.12
        if(blockedBy(this.solids,d,x)&&!blockedBy(this.solids,previousD,previousX)){
          if(!blockedBy(this.solids,d,previousX)&&!stairBox(d,previousX))x=previousX
          else if(!blockedBy(this.solids,previousD,x)&&!stairBox(previousD,x))d=previousD
          else{d=previousD;x=previousX}
        }
        this.d=d;this.x=x;return
      }
    }
    if(d<s.d){this.upper=false;this.d=s.d-.02;this.x=bound(x,a.minX,a.maxX);return}
    let u=d-this.top,lat=x-s.x
    if(this.arcadeRoute&&!this.paid&&(this.inPassage||(lat>1.25&&Math.abs(this.u-flight.branch)<.8))){
      const n=this.publicTrail.length,limit=(n-1+(this.destination?1:0))*passageLength
      const p=arcadeStep(this.lateral,this.u-flight.branch,across,along,limit)
      if(p.z>=limit-.001&&this.destination){this.publicTrail.push(this.destination);this.choice=0}
      else if(n>1&&p.z<=(n-2)*passageLength+.02&&(n>2||p.x<arcade.near)){this.publicTrail.pop();this.choice=0}
      this.d=this.top+flight.branch+p.z;this.x=s.x+p.x;return
    }
    if(this.lateral>1.25){
      u=bound(u,flight.branch-.76,flight.branch+.76);d=this.top+u
    }
    const access=!!this.hub&&!this.paid&&Math.abs(u-flight.branch)<.8
    if(access){
      let limit=this.intersection+(this.destination?passageLength:0)
      if(lat>=limit&&this.destination){this.publicTrail.push(this.destination);this.choice=0;limit=this.intersection}
      else if(this.publicTrail.length>1&&lat<this.intersection-passageLength+.02){this.publicTrail.pop();this.choice=0}
      lat=bound(lat,-.99,Math.max(1.24,limit))
    }else lat=bound(lat,-(u<0?r:.99),u<0?r:.99)
    // Gate lane is confined between pedestals. Only a fresh tap from the present zone authorizes one crossing.
    const insideGate=Math.abs(u-flight.gate)<.88
    if(this.machineObstacles.some(k=>Math.abs(u-k.u)<k.half+.19))lat=Math.max(lat,-.53)
    if(insideGate)lat=bound(lat,-.47,.47)
    if(this.paid&&u>=flight.gate){if(this.permit===1&&(!this.onCross||this.onCross(false))){this.paid=false;this.permit=0}else{u=flight.gate-.025;this.permit=0;this.notice='tap'}}
    if(!this.paid&&u<flight.gate){if(this.permit===-1&&(!this.onCross||this.onCross(true))){this.paid=true;this.permit=0}else{u=flight.gate+.025;this.permit=0;this.notice='tap'}}
    if(Math.abs(u-flight.gate)>1.7)this.permit=0
    if(u>=endOfExit){u=endOfExit;this.notice='top'}
    this.d=this.top+u;this.x=s.x+lat
  }
}
