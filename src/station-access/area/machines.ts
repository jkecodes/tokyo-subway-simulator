/**
 * Ticket machines (券売機・IC チャージ) on the unpaid side of every line's gate in the free-walk station area (p65, issue #17:
 * at 京成上野 outside the gates Y showed nothing, so a fare journey on the new private main lines could not start there).
 * The machines are the existing ticket machine model and its fare adapter (ticket-machine/, fares/adapter.ts
 * makeFareAdapter, kind 'local': ordinary tickets and IC top-up from the fare ledger); nothing about fares is decided here.
 *
 * Placement is geometry from the area plan alone (no three.js), so the view, the walker and the headless tests agree:
 * against the side wall of the line's own unpaid gate run (G–U), or of a corridor leaving its unpaid concourse U, the
 * nearest place past the gate's pedestals where
 *  - a wall of the area's edge stands behind the whole bank (never at a junction, a stair mouth or a doorway),
 *  - the floor under the bank and 0.9 m in front of it is level unpaid floor of that floor, with nothing over it,
 *  - it keeps clear of every gate line, doorway, platform stair top and exit top, and of the wall props already placed,
 *  - the gate's lanes and the corridor between the bank and the opposite wall stay open (the bank takes the outer
 *    0.75 m of a 4.4 m corridor: a lane's centre is 0.75 m from the axis, the bank's front 1.45 m).
 * Two machines side by side where the wall has room, else one. Each stands as an obstacle to the area walker
 * (AreaIndex.solids), the way the platform walker's TicketBank adds machineObstacles.
 */
import {AREA,type AreaPlan,type Run} from './plan.ts'
import type {AreaIndex,AreaSolid} from './walker.ts'
import type {MachineKind} from '../../ticket-machine/types.ts'

/** Sizes of the ticket machine model (ticket-machine/model.ts: 0.88 m wide, 0.355 m behind and 0.515 m in front of its
 * origin, 1.84 m high), drawn at the platform concourse's scale 0.82; the bank's pitch and the reach of the HUD's button. */
export const AREA_MACHINE={scale:.82,halfWidth:.37,back:.3,front:.43,height:1.52,
  /** Centre-to-centre of two machines side by side (m). */
  pitch:.8,
  /** Gap kept between a machine's back and the floor's edge (the wall's face stands 0.005 m outside it). */
  wallGap:.015,
  /** Clear floor kept in front of the bank (m). */
  frontClear:.9,
  /** From the gate line, the bank starts this far past the pedestals' depth (m): room to step out of a lane. */
  pastGate:.55,
  /** Furthest along a corridor from its start (the gate line, or U) a bank may stand (m). */
  reach:12,
  /** The walker is at a machine within this of the middle of its front face, on its floor (m). */
  use:1.25} as const

export interface MachinePlace{line:string;kind:MachineKind;
  /** The model's origin (floor level, centre of its plinth) and its yaw (its front, +Z turned by yaw, faces into the
   * corridor: front direction (sin yaw, cos yaw)). */
  x:number;y:number;z:number;yaw:number;
  /** Plan run it stands against. */
  run:number}
/** Box of the scenery in the way (concourse-props.ts Blocks: centre, size, yaw). */
type Blocks=(x:number,y:number,z:number,w:number,h:number,d:number,yaw:number)=>boolean
/** A wall prop's box as placed (concourse-props.ts PropPlace with its size). */
export type PropBox={x:number;y:number;z:number;w:number;h:number;d:number;yaw:number}

const dot=(ax:number,az:number,bx:number,bz:number)=>ax*bx+az*bz
/** Distance from (x, z) to segment a–b. */
function toSegment(x:number,z:number,a:readonly [number,number],b:readonly [number,number]){
  const ex=b[0]-a[0],ez=b[1]-a[1],l2=ex*ex+ez*ez||1,t=Math.max(0,Math.min(1,((x-a[0])*ex+(z-a[1])*ez)/l2))
  return Math.hypot(a[0]+ex*t-x,a[1]+ez*t-z)
}
/** Footprint of a machine in plan: centre, front direction and half sizes (along the wall, toward the front). */
export function machineSolid(p:MachinePlace):AreaSolid{
  const fx=Math.sin(p.yaw),fz=Math.cos(p.yaw),m=AREA_MACHINE,off=(m.front-m.back)/2
  return {x:p.x+fx*off,z:p.z+fz*off,y:p.y,ux:fx,uz:fz,hd:(m.front+m.back)/2,hw:m.halfWidth}
}
/** Middle of the machine's front face (where its screen and IC reader are). */
export const machineFront=(p:MachinePlace)=>({x:p.x+Math.sin(p.yaw)*AREA_MACHINE.front,z:p.z+Math.cos(p.yaw)*AREA_MACHINE.front,y:p.y})

/** Where the banks stand: `lines` are the plan lines (gate lines) that get one. `props` are the wall props placed
 * already (the bank keeps 0.25 m from each, edge to edge, where their heights meet); `solid` is the scenery test of the
 * view (nothing drawn may stand inside a machine), left out headless. */
export function placeAreaMachines(plan:AreaPlan,index:AreaIndex,lines:Iterable<string>,props:readonly PropBox[]=[],solid?:Blocks):MachinePlace[]{
  const out:MachinePlace[]=[],m=AREA_MACHINE,want=new Set(lines)
  const solids=()=>out.map(machineSolid)
  for(const g of plan.gates){
    if(!want.has(g.line))continue
    const U=plan.nodes['U:'+g.line];if(!U)continue
    // The gate run's unpaid half first (from the gate line), then the unpaid corridors met walking on from the unpaid
    // concourse U, nearest first (from the end nearer the gate), up to `reach` m of walk from the gate line.
    const own=plan.runs.find(r=>r.zone==='unpaid'&&r.kind==='corridor'&&r.from==='G:'+g.line&&r.to==='U:'+g.line)
    const tries:{run:Run;start:'a'|'b';min:number;max:number}[]=[]
    if(own)tries.push({run:own,start:'a',min:AREA.pedestalDepth/2+m.pastGate+m.halfWidth,max:m.reach})
    const level=plan.runs.filter(r=>r!==own&&r.zone==='unpaid'&&r.kind==='corridor'&&Math.abs(r.a.y-r.b.y)<.01&&Math.abs(r.a.y-U.y)<.05)
    const dist=new Map<string,number>([['U:'+g.line,own?Math.hypot(U.x-g.x,U.z-g.z):0]]),queue=['U:'+g.line],used=new Set<Run>()
    while(queue.length){
      queue.sort((p,q)=>dist.get(p)!-dist.get(q)!);const n=queue.shift()!,d=dist.get(n)!
      for(const r of level){
        if(used.has(r)||(r.from!==n&&r.to!==n))continue
        used.add(r);const len=Math.hypot(r.b.x-r.a.x,r.b.z-r.a.z),o=r.from===n?r.to:r.from
        if(d<m.reach)tries.push({run:r,start:r.from===n?'a':'b',min:m.halfWidth+1,max:m.reach-d})
        if(!dist.has(o)||dist.get(o)!>d+len){dist.set(o,d+len);queue.push(o)}
      }
    }
    let placed:MachinePlace[]|undefined
    for(const t of tries){
      const A=t.start==='a'?t.run.a:t.run.b,B=t.start==='a'?t.run.b:t.run.a,len=Math.hypot(B.x-A.x,B.z-A.z)
      if(len<1e-6||Math.abs(A.y-B.y)>.01)continue
      const ux=(B.x-A.x)/len,uz=(B.z-A.z)/len
      for(let u=t.min;u<=Math.min(len,t.max)-m.halfWidth-.1&&!placed;u+=.1){
        for(const side of [1,-1]){
          // Left of the run (side 1) is (−uz, ux). The wall-side normal points out of the corridor.
          const nx=-uz*side,nz=ux*side,edge=t.run.half-m.wallGap-m.back
          const bank=(k:number)=>Array.from({length:k},(_,i)=>{const s=u+i*m.pitch;return {line:g.line,kind:'local' as MachineKind,
            x:A.x+ux*s+nx*edge,y:A.y,z:A.z+uz*s+nz*edge,yaw:Math.atan2(-nx,-nz),run:t.run.id}})
          for(const k of [2,1]){
            const ps=bank(k)
            if(u+(k-1)*m.pitch>Math.min(len,t.max)-m.halfWidth-.1)continue
            if(ps.every(p=>fits(plan,index,p,[...solids()],props,solid))){placed=ps;break}
          }
          if(placed)break
        }
      }
      if(placed)break
    }
    if(placed)out.push(...placed)
  }
  return out
}
/** One machine where it would stand: wall behind, floor under and in front, nothing in the way. */
function fits(plan:AreaPlan,index:AreaIndex,p:MachinePlace,others:readonly AreaSolid[],props:readonly PropBox[],solid?:Blocks){
  const m=AREA_MACHINE,fx=Math.sin(p.yaw),fz=Math.cos(p.yaw),wx=fz,wz=-fx
  const at=(along:number,out:number)=>({x:p.x+wx*along+fx*out,z:p.z+wz*along+fz*out})
  // A wall of the area's edge (not a fare fence or a shaft) behind both ends and the middle of the machine.
  const back=[-m.halfWidth,0,m.halfWidth].map(a=>at(a,-m.back-m.wallGap))
  for(const q of back)if(!plan.walls.some(w=>w.kind==='wall'&&Math.abs(w.y-p.y)<.05&&toSegment(q.x,q.z,w.a,w.b)<.05))return false
  // Under it and in front of it: level unpaid floor of this floor (no stair, no other floor within head room above).
  for(let a=-m.halfWidth+.03;a<=m.halfWidth-.03+1e-9;a+=(m.halfWidth-.03)/2)for(const o of [-m.back+.03,0,m.front,m.front+m.frontClear/2,m.front+m.frontClear]){
    const q=at(a,o),here=index.at(q.x,q.z)
    if(!here.some(c=>c.s.kind==='floor'&&c.s.zone==='unpaid'&&Math.abs(c.h-p.y)<.02))return false
    if(here.some(c=>c.s.zone==='paid'&&c.s.kind==='floor'&&Math.abs(c.h-p.y)<.05))return false
    if(here.some(c=>c.s.kind==='slope'||c.h>p.y+.1&&c.h<p.y+AREA.ceiling))return false
  }
  const s=machineSolid(p),corner=Math.hypot(s.hd,s.hw)
  // Clear of every gate line (its pedestals and the lanes' approaches: 1.2 m beyond its depth), doorway and stair top.
  for(const g of plan.gates){
    if(Math.abs(g.y-p.y)>1.2)continue
    for(const c of [[-1,-1],[-1,1],[1,-1],[1,1],[0,0]]){
      const x=s.x+s.ux*s.hd*c[0]+s.uz*s.hw*c[1],z=s.z+s.uz*s.hd*c[0]-s.ux*s.hw*c[1],dx=x-g.x,dz=z-g.z
      const along=dot(dx,dz,g.ux,g.uz),lat=dot(dx,dz,-g.uz,g.ux)
      if(Math.abs(along)<AREA.pedestalDepth/2+m.pastGate&&Math.abs(lat)<g.half+.3)return false
      if(Math.abs(along)<AREA.pedestalDepth/2+1.2&&Math.abs(lat)<1.25)return false
    }
  }
  for(const d of plan.portals)if(Math.abs(d.y-p.y)<1&&Math.hypot(d.x-s.x,d.z-s.z)<d.half+corner+1)return false
  for(const t of [...Object.values(plan.stairTops),...Object.values(plan.exitTops)])if(Math.abs(t.y-p.y)<1&&Math.hypot(t.x-s.x,t.z-s.z)<AREA.stairHalf+corner+1.5)return false
  // Not on another machine, nor on a wall prop (0.25 m apart edge to edge where their heights meet).
  for(const o of others)if(Math.abs(o.y-p.y)<.5&&Math.hypot(o.x-s.x,o.z-s.z)<corner+Math.hypot(o.hd,o.hw)-.01&&overlap(s,o,.02))return false
  for(const q of props){
    if(q.y-q.h/2>p.y+m.height+.05||q.y+q.h/2<p.y)continue
    const qs:AreaSolid={x:q.x,z:q.z,y:p.y,ux:Math.sin(q.yaw),uz:Math.cos(q.yaw),hd:q.d/2,hw:q.w/2}
    if(overlap(s,qs,.25))return false
  }
  // Nothing of the scenery inside it (another corridor's wall at a turn, a stair's flight, a gate pedestal).
  if(solid&&solid(s.x,p.y+.03+m.height/2,s.z,2*s.hw-.004,m.height-.004,2*s.hd-.004,p.yaw))return false
  return true
}
/** Two plan rectangles closer than `gap` (separating axis test on rectangles grown by gap / 2 each). */
function overlap(a:AreaSolid,b:AreaSolid,gap:number){
  const axes=[[a.ux,a.uz],[-a.uz,a.ux],[b.ux,b.uz],[-b.uz,b.ux]]
  const ext=(r:AreaSolid,x:number,z:number)=>Math.abs(dot(r.ux,r.uz,x,z))*(r.hd+gap/2)+Math.abs(dot(-r.uz,r.ux,x,z))*(r.hw+gap/2)
  for(const [x,z] of axes)if(Math.abs(dot(b.x-a.x,b.z-a.z,x,z))>=ext(a,x,z)+ext(b,x,z))return false
  return true
}
/** The machine the walker stands at: outside the gates, on its floor, within reach of the middle of its front face and
 * in front of it (not beside or behind it). The nearest of them. */
export function machineAt(places:readonly MachinePlace[],w:{x:number;z:number;y:number;paid:boolean}){
  if(w.paid)return
  let best:MachinePlace|undefined,bd=Infinity
  for(const p of places){
    if(Math.abs(p.y-w.y)>.3)continue
    const f=machineFront(p),d=Math.hypot(w.x-f.x,w.z-f.z),ahead=dot(w.x-f.x,w.z-f.z,Math.sin(p.yaw),Math.cos(p.yaw))
    if(d<AREA_MACHINE.use&&ahead>0&&d<bd){bd=d;best=p}
  }
  return best
}
/** A box of a shop front (shopfronts.ts: centre, size, yaw) that would stand on a machine or within 0.25 m of it. */
export function shopOnMachine(places:readonly MachinePlace[],b:{x:number;y:number;z:number;w:number;h:number;d:number;yaw:number}){
  for(const p of places){
    if(b.y-b.h/2>p.y+AREA_MACHINE.height+.05||b.y+b.h/2<p.y)continue
    if(overlap(machineSolid(p),{x:b.x,z:b.z,y:p.y,ux:Math.sin(b.yaw),uz:Math.cos(b.yaw),hd:b.d/2,hw:b.w/2},.25))return true
  }
  return false
}
