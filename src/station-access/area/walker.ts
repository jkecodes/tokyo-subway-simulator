/**
 * Free walker of a station area (area/plan.ts): WASD in plan with the platform walker's speeds and body
 * radius (walker.ts BODY_RADIUS), standing only on the area's walkable floor. Movement is substepped (≤ 0.1 m)
 * so no wall, fence, pedestal or gate line can be jumped in a long frame; a blocked step slides along whichever
 * axis stays clear. Stairs climb (the floor height follows the stair); head room is kept (no floor of another
 * level within 2.05 m above the head's base). Gate lines are barriers in both directions: crossing one needs a
 * fresh tap at its reader (`tap`, then `onCross`, which is the world's crossGate: the same wallet check as every
 * other gate). Which side of the gates the walker is on is its fare zone: a paid walker stands only on paid
 * floor, an unpaid walker only on unpaid floor that no paid floor covers.
 */
import {BODY_RADIUS} from '../walker.ts'
import {AREA,heightOf,insidePoly,shaftPoly,type AreaPlan,type Gate,type Portal,type Shape,type XZ} from './plan.ts'

const CELL=4
export const AREA_WALK={substep:.1,
  /** Largest change of floor height between two substeps (a stair tread is ~0.06 per 0.1 m). */
  step:.45,
  /** Clear height above the floor a body needs (m). */
  headroom:2.05,
  /** Down a platform stair this far from its top (m along it), the platform scene takes over. */
  platformDepth:.6,
  /** Reader reach: along the gate line, and across from a lane's centre (as the platform walker's 1.55 / 0.72). */
  readerAlong:1.55,readerLane:.3,
  /** Doorway reach: this close to a portal's doorway line, the walker goes through. */
  portalReach:.7,
  /** This close to an exit top (m), the exit's street (or its end) is reached. */
  exitReach:.6,
  /** Lane guide (p67, JKE's choice after the p66 QA): walking toward a gate line within `guideReach` m of its pedestals'
   * ends, the step leans toward the nearest lane's centre, by at most `guideRate` m across per metre walked. Only the
   * direction of the step changes: every step is still the collision's and the gate line's (tap and fare) to allow. */
  guideReach:1,guideRate:.6} as const
export type AreaEvent=
  |{kind:'platform';face:string;depth:number}
  |{kind:'exit';exit:string}
  |{kind:'portal';portal:Portal}
/** A solid standing on the floor at height y (p65: a ticket machine, area/machines.ts): a plan rectangle round (x, z), its
 * half depth `hd` along (ux, uz) and half width `hw` across it. The walker's body keeps out of it. */
export interface AreaSolid{x:number;z:number;y:number;ux:number;uz:number;hd:number;hw:number}
export class AreaIndex{
  private grid=new Map<number,number[]>()
  readonly shafts=new Map<number,XZ[][]>()
  readonly plan:AreaPlan
  /** Solids on the floors (p65: the ticket machines outside the gates). Empty unless the area places some. */
  readonly solids:AreaSolid[]=[]
  constructor(plan:AreaPlan){
    this.plan=plan
    for(const s of plan.shapes){
      const xs=s.poly.map(p=>p[0]),zs=s.poly.map(p=>p[1])
      for(let i=Math.floor(Math.min(...xs)/CELL);i<=Math.floor(Math.max(...xs)/CELL);i++)for(let j=Math.floor(Math.min(...zs)/CELL);j<=Math.floor(Math.max(...zs)/CELL);j++){
        const k=(i+32768)*65536+j+32768;let l=this.grid.get(k);if(!l)this.grid.set(k,l=[]);l.push(s.id)}
      if(s.shafts.length)this.shafts.set(s.id,s.shafts.map(id=>shaftPoly(plan.shapes[id])))
    }
  }
  /** Shapes whose plan polygon holds (x, z) (edges included), with their height there. Floors are left out
   * inside a stair shaft that passes through them. */
  at(x:number,z:number):{s:Shape;h:number}[]{
    const out:{s:Shape;h:number}[]=[],l=this.grid.get((Math.floor(x/CELL)+32768)*65536+Math.floor(z/CELL)+32768)
    if(!l)return out
    for(const id of l){
      const s=this.plan.shapes[id];if(!insidePoly(s.poly,x,z,-1e-6))continue
      if(this.shafts.get(id)?.some(p=>insidePoly(p,x,z,-1e-6)))continue
      out.push({s,h:heightOf(s,x,z)})
    }
    return out
  }
  gateAt(x:number,z:number,y:number):{g:Gate;along:number;lat:number}|undefined{
    for(const g of this.plan.gates){
      if(Math.abs(g.y-y)>1.2)continue
      const dx=x-g.x,dz=z-g.z,along=dx*g.ux+dz*g.uz,lat=dx*-g.uz+dz*g.ux
      if(Math.abs(along)<2.5&&Math.abs(lat)<g.half+.3)return {g,along,lat}
    }
  }
  /** The floor a body at (x, z), coming from height `h`, stands on in fare zone `paid`; undefined where it may not. */
  surface(x:number,z:number,h:number,paid:boolean):{s:Shape;h:number}|undefined{
    const here=this.at(x,z),gate=this.gateAt(x,z,h)
    const inGate=!!gate&&Math.abs(gate.along)<.9
    let best:{s:Shape;h:number}|undefined
    for(const c of here){
      if(Math.abs(c.h-h)>AREA_WALK.step)continue
      if(!inGate){
        if(paid&&c.s.zone!=='paid')continue
        if(!paid&&(c.s.zone!=='unpaid'||here.some(o=>o.s.zone==='paid'&&o.s.kind==='floor'&&Math.abs(o.h-c.h)<.05)))continue
      }
      if(!best||Math.abs(c.h-h)<Math.abs(best.h-h))best=c
    }
    if(!best)return
    // Head room: no floor or stair of another level just above.
    for(const o of here)if(o.s!==best.s&&o.h>best.h+.4&&o.h<best.h+AREA_WALK.headroom)return
    return best
  }
}
export class AreaWalker{
  x:number;z:number;y:number;paid:boolean
  /** +1: a tap on the paid side lets one crossing out; −1: on the unpaid side, one crossing in. */
  permit:0|1|-1=0
  notice:''|'tap'|'swiped'=''
  /** The world's gate check (crossGate): true lets the crossing happen. */
  onCross?:(enter:boolean,line:string)=>boolean
  readonly index:AreaIndex
  /** Shape the walker stands on. */
  shape:Shape
  /** Distance walked (m), for the HUD. */
  travel=0
  /** Plan direction of the last move (unit), for doorways: only walking into one goes through it. */
  heading:[number,number]=[0,0]
  constructor(index:AreaIndex,at:{x:number;z:number;y:number},paid:boolean){
    this.index=index;this.x=at.x;this.z=at.z;this.paid=paid
    const s=index.surface(at.x,at.z,at.y,paid)??index.at(at.x,at.z).sort((a,b)=>Math.abs(a.h-at.y)-Math.abs(b.h-at.y))[0]
    if(!s)throw Error('Not on the station area floor')
    this.y=s.h;this.shape=s.s
  }
  get plan(){return this.index.plan}
  get run(){const r=this.shape.run;return r===undefined?undefined:this.plan.runs[r]}
  /** Every body point (centre and a ring of 8) on floor of the same zone, within a step of the centre's floor. */
  private fits(x:number,z:number,paid:boolean,from:number){
    const c=this.index.surface(x,z,from,paid);if(!c)return
    const r=BODY_RADIUS
    for(let k=0;k<8;k++){const t=k/8*Math.PI*2,q=this.index.surface(x+Math.cos(t)*r,z+Math.sin(t)*r,c.h,paid);if(!q)return}
    for(const g of this.plan.gates){
      if(Math.abs(g.y-c.h)>1)continue
      const dx=x-g.x,dz=z-g.z,along=dx*g.ux+dz*g.uz,lat=dx*-g.uz+dz*g.ux
      if(Math.abs(along)>=AREA.pedestalDepth/2+r)continue
      for(const p of AREA.pedestals)if(Math.abs(lat-p)<AREA.pedestalWidth/2+r)return
    }
    // Solids standing on this floor (ticket machines): the body keeps its radius from their footprint.
    for(const o of this.index.solids){
      if(Math.abs(o.y-c.h)>1)continue
      const dx=x-o.x,dz=z-o.z,a=Math.abs(dx*o.ux+dz*o.uz)-o.hd,l=Math.abs(-dx*o.uz+dz*o.ux)-o.hw
      if(Math.hypot(Math.max(0,a),Math.max(0,l))<r)return
    }
    return c
  }
  /** One substep; false when blocked (nothing moved). */
  step(dx:number,dz:number):boolean{
    let x=this.x+dx,z=this.z+dz,paid=this.paid
    // Gate lines: crossing needs the permit of a fresh tap, and the world's fare check.
    const g0=this.index.gateAt(this.x,this.z,this.y),g1=this.index.gateAt(x,z,this.y)
    if(g0&&g1&&g0.g===g1.g&&Math.abs(g1.lat)<g1.g.half+.3&&(g0.along<0)!==(g1.along<0)){
      const out=g1.along>=0
      if(out!==this.paid)return false // on the wrong side of the line already (cannot happen); refuse
      const want=this.paid?1:-1
      if(this.permit===want&&(!this.onCross||this.onCross(!this.paid,g1.g.line))){paid=!this.paid;this.permit=0}
      else{this.permit=0;this.notice='tap';return false}
    }
    const c=this.fits(x,z,paid,this.y);if(!c)return false
    this.x=x;this.z=z;this.y=c.h;this.shape=c.s;this.paid=paid;this.travel+=Math.hypot(dx,dz)
    const g=this.index.gateAt(x,z,c.h);if(!g||Math.abs(g.along)>1.7)this.permit=0
    return true
  }
  /** Walk (dx, dz) in plan metres. */
  move(dx:number,dz:number){
    if(!Number.isFinite(dx)||!Number.isFinite(dz))return
    if(this.notice!=='swiped')this.notice=''
    const len=Math.hypot(dx,dz);if(len>1e-9)this.heading=[dx/len,dz/len]
    const n=Math.max(1,Math.ceil(len/AREA_WALK.substep))
    for(let i=0;i<n;i++){
      const [sx,sz]=this.guide(dx/n,dz/n)
      if(this.step(sx,sz))continue
      // Slide along whichever axis stays clear (never across a gate line without its tap).
      if(Math.abs(sx)>1e-9&&this.step(sx,0))continue
      if(Math.abs(sz)>1e-9)this.step(0,sz)
    }
  }
  /** The step (dx, dz) leaned toward the nearest lane's centre while walking toward a gate line, from `guideReach` m
   * before its pedestals' ends to the line (p66 QA: 0.3 m or more off a lane's centre, walking straight on met a pedestal's
   * end square on and stopped there; the 1.07 m lane and the 0.5 m body are unchanged). Elsewhere the step as given. */
  guide(dx:number,dz:number):[number,number]{
    const len=Math.hypot(dx,dz),g=len>1e-9?this.index.gateAt(this.x,this.z,this.y):undefined
    if(!g||Math.abs(g.lat)>=g.g.half)return [dx,dz]
    const {ux,uz}=g.g,toward=-(dx*ux+dz*uz)*Math.sign(g.along||1),across=dx*-uz+dz*ux
    // Toward the line, mostly straight at it, and not past it yet nor farther than the reach before the pedestals' ends.
    if(toward<=len*.5||Math.abs(g.along)>AREA.pedestalDepth/2+BODY_RADIUS+AREA_WALK.guideReach)return [dx,dz]
    const p=AREA.pedestals,lanes=p.slice(1).map((v,i)=>(v+p[i])/2)
    const lane=lanes.reduce((a,b)=>Math.abs(b-g.lat)<Math.abs(a-g.lat)?b:a)
    const max=toward*AREA_WALK.guideRate,lean=Math.max(-max,Math.min(max,lane-g.lat-across))
    return [dx+-uz*lean,dz+ux*lean]
  }
  get gate(){const g=this.index.gateAt(this.x,this.z,this.y);return g&&Math.abs(g.lat)<g.g.half?g:undefined}
  /** At a reader: within reach of a gate line, in one of its lanes. */
  get atReader(){
    const g=this.gate;if(!g||Math.abs(g.along)>AREA_WALK.readerAlong)return
    const p=AREA.pedestals,lanes=p.slice(1).map((v,i)=>(v+p[i])/2)
    return lanes.some(l=>Math.abs(g.lat-l)<AREA_WALK.readerLane)?g.g:undefined
  }
  tap(){if(!this.atReader)return false;this.permit=this.paid?1:-1;this.notice='swiped';return true}
  /** What the walker has reached: down a platform stair, an exit top, a doorway. */
  get event():AreaEvent|undefined{
    const r=this.run;if(!r)return
    if(r.kind==='stair'&&r.role&&'platform' in r.role){
      const depth=(this.x-r.a.x)*(r.b.x-r.a.x)/Math.hypot(r.b.x-r.a.x,r.b.z-r.a.z)+(this.z-r.a.z)*(r.b.z-r.a.z)/Math.hypot(r.b.x-r.a.x,r.b.z-r.a.z)
      if(depth>=AREA_WALK.platformDepth)return {kind:'platform',face:r.role.platform[0],depth}
    }
    if(r.kind==='platform'&&r.role&&'platform' in r.role)return {kind:'platform',face:r.role.platform[0],depth:99}
    if(r.role&&'exit' in r.role){
      const t=this.plan.exitTops[r.role.exit]
      if(t&&Math.hypot(this.x-t.x,this.z-t.z)<AREA_WALK.exitReach+BODY_RADIUS&&Math.abs(this.y-t.y)<.5)return {kind:'exit',exit:r.role.exit}
    }
    // A doorway: within reach of its door, in its stub, walking into it (whichever floor shape the walker stands on
    // there); of two, the one walked most squarely into.
    let door:Portal|undefined,best=.5
    for(const p of this.plan.portals){
      if(Math.abs(p.y-this.y)>.3||(p.zone==='paid')!==this.paid)continue
      const dx=this.x-p.x,dz=this.z-p.z,along=dx*p.ux+dz*p.uz,lat=-dx*p.uz+dz*p.ux,into=this.heading[0]*p.ux+this.heading[1]*p.uz
      if(along>-AREA_WALK.portalReach-BODY_RADIUS&&along<.5&&Math.abs(lat)<p.half-.2&&into>best){best=into;door=p}
    }
    if(door)return {kind:'portal',portal:door}
  }
  /** Floor label like the guided walk's (B1, 1F, B1 ↔ B2 on a stair). */
  get floor(){const h=this.y/4,label=(f:number)=>f<0?'B'+(-f):(f+1)+'F';const a=Math.floor(h+.0001),b=Math.ceil(h-.0001);return a===b?label(a):label(a)+' ↔ '+label(b)}
}
/** Where the walker stands just beyond the doorway it arrives through (facing out of it, into the area). */
export function arrival(p:Portal){return {x:p.x-p.ux*(AREA_WALK.portalReach+BODY_RADIUS+.6),z:p.z-p.uz*(AREA_WALK.portalReach+BODY_RADIUS+.6),y:p.y,ux:-p.ux,uz:-p.uz}}
/** Where the walker stands arriving up a platform stair (just onto its top landing), facing away from the stair. */
export function stairArrival(plan:AreaPlan,face:string,beyond=.05){
  const t=plan.stairTops[face];if(!t)return
  return {x:t.x-t.ux*beyond,z:t.z-t.uz*beyond,y:t.y,ux:-t.ux,uz:-t.uz}
}
/** Where the walker stands coming back down an exit (just below its top), facing down into the station. */
export function exitArrival(plan:AreaPlan,exit:string){
  const t=plan.exitTops[exit];if(!t)return
  const back=AREA_WALK.exitReach+BODY_RADIUS+.5
  // On the stair (or level corridor) just below the top: the height follows the stair.
  return {x:t.x+t.ux*back,z:t.z+t.uz*back,y:t.y,ux:t.ux,uz:t.uz}
}
