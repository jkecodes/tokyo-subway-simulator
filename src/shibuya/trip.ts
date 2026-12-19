import type {PlatformFootprint} from '../station-access/atlas.ts'
import type {StreetTile} from '../streets/geometry.ts'
import {ShibuyaWalk,shibuyaExits,shibuyaFaces,shibuyaNet,type ShibuyaExit,type ShibuyaFace,type ShibuyaTarget} from './plan.ts'
import {ShibuyaView,type Sign} from './view.ts'
import {ShibuyaStreetView,shibuyaStreet,shibuyaHouse,groundOf,exitXY,type Sampler} from './street.ts'
import type {Light} from '../station-access/exit-scene.ts'

export const otherExit=(e:ShibuyaExit):ShibuyaExit=>e==='A8'?'A6b':'A8'
export type TripPhase='inside'|'street'|'return'
type Context={platforms:PlatformFootprint[];cells?:Record<string,StreetTile>;ground:Sampler;onCross:(entering:boolean)=>void;
  label:(t:ShibuyaTarget)=>Sign;exitLabel:(e:ShibuyaExit)=>{ja:string;en:string};light?:Light}
/** One Shibuya excursion from a platform face: to another platform (paid, no gates), or out
 * through a gate to a mapped exit, along the street to a second exit, and back in to the face. */
export class ShibuyaTrip{
  phase:TripPhase='inside'
  readonly origin:ShibuyaFace;readonly target:ShibuyaTarget
  inside:ShibuyaView;street?:ShibuyaStreetView;back?:ShibuyaView
  private ctx:Context
  constructor(origin:ShibuyaFace,target:ShibuyaTarget,ctx:Context){
    this.origin=origin;this.target=target;this.ctx=ctx
    const to=target.kind==='face'?target.face:shibuyaNet.exits[target.exit]
    this.inside=this.view(origin,to)
    if(ctx.cells&&target.kind==='exit')this.top(this.inside,target.exit)
  }
  /** The top of the exit stair: the same street, terrain and headhouse as the street walk. */
  private top(view:ShibuyaView,e:ShibuyaExit){
    const cells=this.ctx.cells;if(!cells)return
    try{
      const m=shibuyaStreet(cells,e,otherExit(e)),ground=groundOf(this.ctx.ground,19.4),[x,z]=exitXY(e),g0=ground(x,z)
      const rel=(px:number,pz:number)=>ground(px,pz)-g0
      const houses=([e,otherExit(e)] as const).map(q=>({...shibuyaHouse(q,m.buildings,m.ways,ground),label:{title:q,sub:this.ctx.exitLabel(q).ja}}))
      view.exitTop([x,z],{houses,ways:m.ways,buildings:m.buildings,path:[[x,z]]},rel)
    }catch{/* no mapped structure: the opening keeps the sky and daylight */}
  }
  private view(from:string,to:string){
    const walk=new ShibuyaWalk(from,to);walk.onCross=this.ctx.onCross
    const exit=shibuyaExits.find(e=>shibuyaNet.exits[e.id]===from||shibuyaNet.exits[e.id]===to)
    const face=shibuyaFaces.find(f=>f.id===to)
    const toward=face?this.ctx.label(this.target.kind==='face'&&this.target.face===face.id?this.target:{kind:'face',face:face.id,code:face.departs[0][0],dir:face.departs[0][1]}):this.ctx.label({kind:'exit',exit:exit!.id})
    const gate=exit&&{ja:exit.gate,en:exit.gateEn,accent:'#d8a23a'}
    return new ShibuyaView(walk,{toward,gate},this.ctx.platforms,this.ctx.light)
  }
  get exit(){return this.target.kind==='exit'?this.target.exit:undefined}
  /** The view that receives walking, looking and rendering. */
  get current(){return this.phase==='street'?this.street!:this.phase==='return'?this.back!:this.inside}
  get walk(){return this.current.walk}
  get streetReady(){return !!this.ctx.cells}
  /** Mapped platform outlines the guided view draws (also drawn by the "You are here" inset). */
  get platforms(){return this.ctx.platforms}
  set cells(c:Record<string,StreetTile>){const had=!!this.ctx.cells;this.ctx.cells=c;if(!had&&this.target.kind==='exit')this.top(this.inside,this.target.exit)}
  /** F at the end of the exit walk: step out onto the street. */
  toStreet(){
    const e=this.exit
    if(this.phase!=='inside'||!e||!this.inside.walk.end||this.inside.walk.paid||!this.ctx.cells)return false
    if(!this.street){
      const model=shibuyaStreet(this.ctx.cells,e,otherExit(e))
      this.street=new ShibuyaStreetView(model,e,otherExit(e),this.ctx.ground,{[e]:this.ctx.exitLabel(e),[otherExit(e)]:this.ctx.exitLabel(otherExit(e))} as Record<ShibuyaExit,{ja:string;en:string}>,this.ctx.light)
    }
    this.street.walk.distance=0;this.phase='street';return true
  }
  /** F at the far exit: go down into the station toward the original platform. */
  reenter(){
    if(this.phase!=='street'||!this.street?.walk.atEnd)return false
    if(!this.back){this.back=this.view(shibuyaNet.exits[this.street.to],this.origin);this.top(this.back,this.street.to)}
    this.back.walk.distance=0;this.phase='return';return true
  }
  /** F at the start of a leg: return to where the previous leg ended. */
  stepBack(){
    if(this.phase==='street'&&this.street!.walk.atStart){this.phase='inside';return true}
    if(this.phase==='return'&&this.back!.walk.distance<=.05){this.phase='street';this.street!.walk.distance=this.street!.walk.length;return true}
    return false
  }
  /** Reached the original platform face, paid again. */
  get home(){return this.phase==='return'&&!!this.back?.walk.end&&this.back.walk.paid}
  tick(dt:number){if(this.phase==='inside')this.inside.walk.tick(dt);else if(this.phase==='return')this.back!.walk.tick(dt)}
  tap(){return this.phase==='inside'?this.inside.walk.tap():this.phase==='return'?this.back!.walk.tap():false}
  move(m:number){this.current.walk.move(m)}
  dispose(){this.inside.dispose();this.street?.dispose();this.back?.dispose()}
}
