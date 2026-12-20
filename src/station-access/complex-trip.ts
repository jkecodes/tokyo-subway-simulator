import {ComplexWalk,complexPaidNode,staysBelow,type Complex} from './complex.ts'
import {GuidedView,type Sign,type Slab} from './guided-view.ts'
import {ExitStreetView} from './exit-street-view.ts'
import {provisionalHouse,styleFor,type ExitStreet,type Ground,type Headhouse} from './exit-street.ts'
import type {RealExit} from './exits.ts'
import type {HouseStyle} from './headhouse-style.ts'
import type {Light} from './exit-scene.ts'

export type ComplexTarget={kind:'face';face:string}|{kind:'exit';exit:string}
export const targetValue=(t:ComplexTarget)=>t.kind+':'+(t.kind==='face'?t.face:t.exit)
export function parseComplexTarget(v:string):ComplexTarget|undefined{
  const i=v.indexOf(':'),kind=v.slice(0,i),id=v.slice(i+1)
  return !id?undefined:kind==='face'?{kind,face:id}:kind==='exit'?{kind,exit:id}:undefined
}
export type TripPhase='inside'|'street'|'return'
export interface TripContext{
  onCross:(entering:boolean,line:string)=>void|boolean
  /** Direction board for a destination: a face (transfer) or an exit. */
  label:(t:ComplexTarget)=>Sign
  /** Fare gate sign for a line's gate. */
  gate:(line:string)=>Sign
  exitLabel:(e:RealExit)=>{title:string;sub:string}
  ground:Ground
  /** Game light (day, dusk, night) for the street and the light down the exit stairs. */
  light?:Light
  /** Station or line code of the line an exit's corridor leaves from (operator of its headhouse). */
  code?:(e:RealExit)=>string
}
/** One excursion in a generic complex: platform → other platform (transfer), or concourse →
 * real exit → street → (another exit →) back to where it started. Same reader rules as the
 * platform walker: one tap passes one gate, either direction. */
export class ComplexTrip{
  phase:TripPhase='inside'
  readonly complex:Complex;readonly origin:string;readonly target:ComplexTarget
  inside:GuidedView;street?:ExitStreetView;back?:GuidedView
  private street_?:ExitStreet
  /** Street model for the exit, once its map data and track envelopes are loaded. Setting it
   * also shows that street, terrain and headhouse at the top of the exit stair. */
  get model(){return this.street_}
  set model(m:ExitStreet|undefined){
    this.street_=m;if(!m)return
    this.top(this.inside,m.exit,m.house,m.style,m)
  }
  private ctx:TripContext
  constructor(complex:Complex,origin:string,target:ComplexTarget,ctx:TripContext){
    this.complex=complex;this.origin=origin;this.target=target;this.ctx=ctx
    this.inside=this.view(origin,target.kind==='face'?'P:'+target.face:'E:'+target.exit,target)
    // Until the street data is in: the headhouse the exit would get with no map data around it.
    const e=this.exit
    if(e&&!this.sealed){const h=provisionalHouse(e,complex.inward.get(e.key)??[1,0],this.rises(e));this.top(this.inside,e,h,styleFor(e,h,this.rises(e),this.code(e),undefined))}
  }
  private rises(e:RealExit){return !staysBelow(e)&&(this.complex.net.nodes['F:'+e.key]?.[2]??0)<0}
  private code(e:RealExit){return this.ctx.code?.(e)??this.complex.plan.faces.find(f=>f.line===this.complex.exitLine.get(e.key))?.code??'G'}
  /** The exit top of `view` at exit `e`: the same houses, ways and buildings as the street walk. */
  private top(view:GuidedView,e:RealExit,house:Headhouse,style:HouseStyle,m?:ExitStreet){
    const g0=this.ctx.ground(e.x,e.z),rel:Ground=(x,z)=>this.ctx.ground(x,z)-g0
    const houses=[{exit:e,house,style,label:this.ctx.exitLabel(e)}]
    // The other headhouse of the street walk, if it stands near enough to be seen.
    if(m?.target&&m.target.exit.key!==e.key&&Math.hypot(m.target.exit.x-e.x,m.target.exit.z-e.z)<70)houses.push({exit:m.target.exit,house:m.target.house,style:m.target.style,label:this.ctx.exitLabel(m.target.exit)})
    if(m?.exit&&m.exit.key!==e.key&&Math.hypot(m.exit.x-e.x,m.exit.z-e.z)<70)houses.push({exit:m.exit,house:m.house,style:m.style,label:this.ctx.exitLabel(m.exit)})
    view.exitTop([e.x,e.z],{houses,ways:m?.ways??[],buildings:m?.buildings??[],path:[[e.x,e.z]],shops:m?.shops},m?rel:()=>0)
  }
  private view(from:string,to:string,toward:ComplexTarget){
    const walk=new ComplexWalk(this.complex,from,to)
    const c=this.complex,gates=walk.path.filter(n=>n.startsWith('G:'))
    walk.onCross=(enter,i)=>this.ctx.onCross(enter,gates[i].slice(2))
    const slabs:Slab[]=[from,to].filter(n=>n.startsWith('P:')).map(n=>{const f=c.face(n.slice(2))!;return {x:f.x,z:f.z,floor:f.floor,ax:f.ax,az:f.az,length:60,width:7,track:f.side,island:f.side>0}})
    const openings=[from,to].filter(n=>n.startsWith('E:')).map(n=>c.exit(n.slice(2))!).filter(e=>!staysBelow(e)).map(e=>[e.x,e.z] as [number,number])
    return new GuidedView(walk,{toward:this.ctx.label(toward),gate:gates.length?this.ctx.gate(gates[0].slice(2)):undefined},[],openings,slabs,this.ctx.light)
  }
  get walk(){return this.current.walk}
  get exit(){return this.target.kind==='exit'?this.complex.exit(this.target.exit):undefined}
  /** The exit leads somewhere that is not the street (building, underground mall…): the walk ends there. */
  get sealed(){const e=this.exit;return !!e&&e.connects!=='street'}
  get current(){return this.phase==='street'?this.street!:this.phase==='return'?this.back!:this.inside}
  get streetReady(){return !!this.model}
  /** F at the top of the exit: out onto the street. */
  toStreet(){
    if(this.phase!=='inside'||!this.exit||this.sealed||!this.inside.walk.end||this.inside.walk.paid||!this.model)return false
    this.street??=new ExitStreetView(this.model,this.ctx.ground,this.ctx.exitLabel,this.ctx.light)
    this.street.walk.distance=0;this.phase='street';return true
  }
  /** F at the far exit: go down there and walk back to where the trip began. */
  reenter(){
    const t=this.model?.target
    if(this.phase!=='street'||!t||!this.street?.walk.atEnd)return false
    if(!this.back){this.back=this.view('E:'+t.exit.key,this.origin,{kind:'exit',exit:t.exit.key});this.top(this.back,t.exit,t.house,t.style,this.model)}
    this.back.walk.distance=0;this.phase='return';return true
  }
  /** F at the start of a leg: back to where the previous leg ended. */
  stepBack(){
    if(this.phase==='street'&&this.street!.walk.atStart){this.phase='inside';return true}
    if(this.phase==='return'&&this.back!.walk.distance<=.05){this.phase='street';this.street!.walk.distance=this.street!.walk.length;return true}
    return false
  }
  /** Back where the trip began, in the same fare zone. */
  get home(){return this.phase==='return'&&!!this.back?.walk.end&&this.back.walk.paid===complexPaidNode(this.origin)}
  /** Arrived on the other line's platform, inside the gates. */
  get transferred(){return this.phase==='inside'&&this.target.kind==='face'&&this.inside.walk.end&&this.inside.walk.paid}
  private get guided(){return this.phase==='inside'?this.inside.walk:this.phase==='return'?this.back!.walk:undefined}
  tick(dt:number){this.guided?.tick(dt)}
  tap(){return this.guided?.tap()??false}
  move(m:number){this.current.walk.move(m)}
  dispose(){this.inside.dispose();this.street?.dispose();this.back?.dispose()}
}
