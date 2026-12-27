/**
 * What a doorway of the free-walk station area (a `Portal`, area/plan.ts) shows beyond its door line (p57).
 *
 * A doorway pair is a link the area cannot lay as floor (a transfer passage, a way round to an exit, the
 * 銀座線 platform-stair landing's way to its 中央改札 paid concourse 128 m off, …): walking into one door arrives
 * at the other. Until p56 the door wall had a 2.6 × 2.4 m panel of 0x242a30 in it, which in the browser read as a
 * black hole under the doorway's sign (QA, `ginza-free-paid`: "unlit passage, missing material or missing
 * geometry?"). It was none of the three: a closed door, drawn dark, on a passage that is never drawn.
 *
 * Now the doorway is open and shows the start of that passage: a short lit vestibule in the corridors' own
 * finishes (floor tiles, wall panels, a wall-tile end wall, ceiling panels and the same ceiling light strips as
 * the area's corridors), which turns at its end toward the side of the paired doorway, with a wall sign at the
 * turn naming where it leads and an arrow round the corner. Its depth, the turn and its side are schematic
 * (no survey of these passages): only as deep as the plan leaves clear beyond the door (no other floor, stair or
 * vestibule within reach of its walls), straight where no turn fits, a shallow recess with its sign, and where
 * another floor of the area lies right behind the door wall, a closed pair of stainless door leaves.
 * The walker never enters it (it goes through the doorway at the door line, area/walker.ts), so nothing here
 * changes where anyone can walk. Pure geometry (no three.js), shared by the view and the headless tests.
 */
import type {AreaPlan,Portal,WallSeg,XZ} from './plan.ts'
import {AREA,insidePoly} from './plan.ts'
import type {AreaIndex} from './walker.ts'

/** The vestibule's inside half-width and height; the turn's length across; the opening in the door wall. */
export const VESTIBULE={
  /** Inside half-widths tried: wider than the opening, then as wide as it (walls at the jamb posts). */
  halves:[1.6,1.3] as readonly number[],height:2.9,turn:2.6,
  /** Clear opening of the doorway (between the jamb posts): half-width and height, m. */
  openHalf:1.3,openHeight:2.5,
  /** Depths tried (m beyond the door line), deepest first; the last is the recess. */
  depths:[6,4.5,3.2,2.2,1.2] as readonly number[],
  /** A vestibule's walls keep this far off every other shape of the plan within its height band. */
  margin:.25} as const
/** Something else the view draws beyond the plan's own shapes (a platform slab with its track beds): plan polygon (CCW)
 * and its height range. */
export interface VBlock{poly:XZ[];y0:number;y1:number}
/** Colours (area/view.ts lays boxes in them; corridorFinish gives the textured finish for the first four). */
export const VESTIBULE_COLOUR={floor:0xcac7bc,wall:0xd5d1c5,end:0xd8d4ca,ceiling:0xe4e1d8,light:0xfffae2,
  /** A closed doorway's two leaves (brushed stainless, as the jamb posts 0xb8c0c2 a shade darker) and their seam. */
  leaf:0xa9b1b4,seam:0x6b7377} as const
export interface VBox{x:number;y:number;z:number;w:number;h:number;d:number;col:number;yaw:number}
export interface Vestibule{
  portal:number
  /** 'passage': a vestibule 2.2 m deep or more; 'recess': 1.2 m with its sign; 'door': closed leaves in the door wall. */
  kind:'passage'|'recess'|'door'
  /** Depth beyond the door line (to the end wall's face), m. */
  depth:number
  /** Side of the turn: +1 the right of someone walking in, −1 the left, 0 straight (no turn fits). */
  turn:-1|0|1
  /** Inside half-width (VESTIBULE.halves), m; 0 for closed leaves. */
  half:number
  /** p58, for the audit (scripts/stations/doorway-audit.mjs) only: what stopped the fuller treatment. For closed leaves,
   * what stands in the 1.2 m recess; for a recess or a vestibule shallower than the deepest, what stands in the deepest
   * one (as wide as the opening); for a straight vestibule deep enough to turn, what stands where either turn would go.
   * 'floor': another floor of the area (its own height band), 'stair': a stair or slope, 'slab': a platform slab with
   * its track beds (drawn by the view), 'vestibule': a vestibule laid before this one. Absent: nothing was held back. */
  limit?:{by:('floor'|'stair'|'slab'|'vestibule')[];short:'depth'|'turn'}
  boxes:VBox[]
  /** The wall sign at the end: centre, yaw (three.js: its face looks along +z turned by yaw), and its arrow. */
  sign?:{x:number;y:number;z:number;yaw:number;arrow:''|'←'|'→'}
  /** Plan footprint (walls included), for the next vestibule's clearance. */
  foot:XZ[]
}
/** Local frame of a doorway: `u` along into it from the door line, `w` across (+ = the right walking in). */
function frame(p:Portal){
  const px=-p.uz,pz=p.ux
  const at=(u:number,w:number):XZ=>[p.x+p.ux*u+px*w,p.z+p.uz*u+pz*w]
  return {at,yaw:Math.atan2(p.ux,p.uz)}
}
/** Rectangle u0..u1 × w0..w1 of the doorway's frame, CCW in (x, z). */
function quad(at:(u:number,w:number)=>XZ,u0:number,u1:number,w0:number,w1:number):XZ[]{
  const q=[at(u0,w0),at(u1,w0),at(u1,w1),at(u0,w1)]
  // (x, z) with z up: CCW when the signed area is positive.
  let s=0;for(let i=0;i<4;i++){const [a,b]=q[i],[c,d]=q[(i+1)%4];s+=a*d-b*c}
  return s>0?q:q.reverse()
}
/**
 * The vestibule of doorway `p`, or a recess, or closed leaves where nothing fits. `taken` holds the footprints of the
 * vestibules already laid (the call adds this one's); `blocks`, what else the view draws outside the plan's shapes.
 */
export function vestibuleFor(plan:AreaPlan,index:AreaIndex,p:Portal,taken:XZ[][],blocks:readonly VBlock[]=[]):Vestibule{
  const {at,yaw}=frame(p),V=VESTIBULE,m=V.margin,y=p.y
  const near=blocks.filter(b=>b.y1>y-.1&&b.y0<y+V.height+.3)
  /** Is a plan rectangle (u0..u1 × w0..w1, walls included) clear of every other shape in the height band, of what else
   * the view draws there and of other vestibules? */
  const clear=(u0:number,u1:number,w0:number,w1:number)=>{
    const nu=Math.max(1,Math.ceil((u1-u0)/.3)),nw=Math.max(1,Math.ceil((w1-w0)/.3))
    for(let i=0;i<=nu;i++)for(let j=0;j<=nw;j++){
      const [x,z]=at(u0+(u1-u0)*i/nu,w0+(w1-w0)*j/nw)
      if(index.at(x,z).some(o=>o.h>y-3.6&&o.h<y+3.4))return false
      if(taken.some(f=>insidePoly(f,x,z,-1e-6))||near.some(b=>insidePoly(b.poly,x,z,-1e-6)))return false
    }
    return true
  }
  /** What stands in that rectangle (every sample, every kind): the audit's reason, read only for a fallback. */
  const what=(u0:number,u1:number,w0:number,w1:number)=>{
    const by=new Set<'floor'|'stair'|'slab'|'vestibule'>()
    const nu=Math.max(1,Math.ceil((u1-u0)/.3)),nw=Math.max(1,Math.ceil((w1-w0)/.3))
    for(let i=0;i<=nu;i++)for(let j=0;j<=nw;j++){
      const [x,z]=at(u0+(u1-u0)*i/nu,w0+(w1-w0)*j/nw)
      for(const o of index.at(x,z))if(o.h>y-3.6&&o.h<y+3.4)by.add(o.s.kind==='slope'?'stair':o.s.slab?'slab':'floor')
      if(taken.some(f=>insidePoly(f,x,z,-1e-6)))by.add('vestibule')
      if(near.some(b=>insidePoly(b.poly,x,z,-1e-6)))by.add('slab')
    }
    return [...by].sort()
  }
  // The pair's side: the turn goes toward the doorway it leads to (schematic: the passage is not surveyed).
  const q=plan.portals[p.to],side=q?Math.sign((q.x-p.x)*-p.uz+(q.z-p.z)*p.ux):0
  const prefer=(side>=0?[1,-1]:[-1,1]) as (1|-1)[]
  const start=.45,T=.13
  let depth=0,turn:-1|0|1=0,hw=V.halves[0]
  pick:for(const D of V.depths)for(const h of V.halves){
    const W=h+T+m
    if(!clear(start,D+T+m,-W,W))continue
    if(D>=V.turn+1.4)for(const s of prefer){
      const lo=s>0?W:-(h+V.turn+T+m),hi=s>0?h+V.turn+T+m:-W
      if(clear(D-V.turn-T-m,D+T+m,lo,hi)){depth=D;turn=s;hw=h;break pick}
    }
    depth=D;turn=0;hw=h;break pick
  }
  const boxes:VBox[]=[],C=VESTIBULE_COLOUR,H=V.height
  if(!depth){
    // No room even for a recess (another floor of the area right behind the door wall, as round 銀座's crowded
    // concourses): the door wall stays whole, as before p57, and the doorway is a closed pair of brushed stainless
    // door leaves with a centre seam (not the dark panel): a door, walked through as before.
    const [x,z]=at(.2,0);boxes.push({x,y:y+1.35,z,w:(p.half+.25)*2,h:3.86,d:.14,col:C.wall,yaw})
    // p66: a cheek each side from the door line back to that wall's back face, past the corridor's side walls (which end
    // at the door line), so the 0.13 m between them is closed: a glancing look along the door wall (大手町's 千代田線 →
    // 半蔵門線 doorway, with the complex laid out in network order) met nothing beyond it.
    for(const s of [-1,1]){const [cx,cz]=at(.135,s*(p.half+.15));boxes.push({x:cx,y:y+1.35,z:cz,w:.3,h:3.86,d:.27,col:C.wall,yaw})}
    for(const s of [-1,1]){const [lx,lz]=at(.1,s*.65);boxes.push({x:lx,y:y+1.2,z:lz,w:1.27,h:2.4,d:.05,col:C.leaf,yaw})}
    const [cx,cz]=at(.09,0);boxes.push({x:cx,y:y+1.2,z:cz,w:.03,h:2.4,d:.06,col:C.seam,yaw})
    const W=V.halves.at(-1)!+T+m
    return {portal:p.id,kind:'door',depth:0,turn:0,half:0,boxes,foot:[],limit:{by:what(start,V.depths.at(-1)!+T+m,-W,W),short:'depth'}}
  }
  /** A box over u0..u1 × w0..w1 of the frame, from y0 to y1 above the floor. */
  const put=(u0:number,u1:number,w0:number,w1:number,y0:number,y1:number,col:number)=>{
    const [x,z]=at((u0+u1)/2,(w0+w1)/2);boxes.push({x,y:y+(y0+y1)/2,z,w:Math.abs(w1-w0),h:y1-y0,d:u1-u0,col,yaw})
  }
  const D=depth,hi=H+.12
  // The door wall (area/view.ts used to draw it whole, across the stub, with the dark panel in it): either side of the
  // opening and the lintel over it, the same 0.14 m wall at 0.2 m beyond the door line.
  const half=p.half+.25,o=V.openHalf
  put(.13,.27,-half,-o,-.58,3.28,C.wall);put(.13,.27,o,half,-.58,3.28,C.wall);put(.13,.27,-o,o,V.openHeight,3.28,C.wall)
  // The vestibule: floor, ceiling, light strip, side walls, end wall (closed: no sight line out of the area).
  const wl=-hw,wr=hw,tl=turn<0?-(hw+V.turn):wl,tr=turn>0?hw+V.turn:wr,cut=D-V.turn
  // (The floor from 0.4 m: up to there the view's sill over the door line, 0x8e8a80, is the floor.)
  put(.4,D+T,tl-T,tr+T,-.12,0,C.floor)
  put(.13,D+T,tl-T,tr+T,H,H+.12,C.ceiling)
  if(D>1.6)put(.6,D-.4,-.11,.11,H-.05,H-.01,C.light)
  for(const s of [-1,1] as const){
    const w0=s<0?wl-T:wr,w1=s<0?wl:wr+T
    put(.13,turn===s?cut:D+T,w0,w1,-.12,hi,C.wall)
    if(turn===s){
      // Round the corner: the turn's floor and ceiling are in the boxes above; its back wall, far wall and a light.
      put(cut-T,cut,s<0?tl-T:wr,s<0?wl:tr+T,-.12,hi,C.wall)
      put(cut-T,D+T,s<0?tl-T:tr,s<0?tl:tr+T,-.12,hi,C.wall)
      put(cut+V.turn/2-.11,cut+V.turn/2+.11,s<0?tl+.4:wr+.4,s<0?wl-.4:tr-.4,H-.05,H-.01,C.light)
    }
  }
  put(D,D+T,tl-T,tr+T,-.12,hi,C.end)
  const [sx,sz]=at(D-.02,turn<0?-.25:turn>0?.25:0)
  // (Read before this footprint joins `taken`, so a vestibule is never its own reason.)
  let limit:Vestibule['limit']
  if(D<V.depths[0]){const W=V.halves.at(-1)!+T+m;limit={by:what(start,V.depths[0]+T+m,-W,W),short:'depth'}}
  else if(!turn){const W=hw+T+m,R=hw+V.turn+T+m;limit={by:[...new Set([...what(D-V.turn-T-m,D+T+m,W,R),...what(D-V.turn-T-m,D+T+m,-R,-W)])].sort(),short:'turn'}}
  const foot=quad(at,.13,D+T,tl-T,tr+T);taken.push(foot)
  return {portal:p.id,kind:D>=V.depths.at(-2)!?'passage':'recess',depth:D,turn,half:hw,boxes,sign:{x:sx,y:y+1.85,z:sz,yaw:yaw+Math.PI,arrow:turn>0?'→':turn<0?'←':''},foot,...limit?{limit}:{}}
}
/** Nearest face of a doorway's door wall beyond its door line (m), and how far a drawn wall overhangs its segment. */
const DOOR_WALL=.13,OVERHANG=.07,STUB=.5
/**
 * The drawn centre line of a plan wall (outside its floor's edge, overhanging both ends so corners close), stopped
 * inside the door wall of any doorway it comes up to from behind; undefined where nothing of it is left (p58).
 *
 * A corridor that runs on behind a doorway has its walls cut where the doorway's floor begins, which is the door line:
 * the last 0.2 m came out through the door wall, the leaves and the sign, and read as a pillar standing in the
 * doorway (QA, 銀座 outside the 日比谷線 gate, 「出口 B2 方面・地下連絡通路」). Drawing only: no floor or edge moves.
 */
export function drawnWall(portals:readonly Portal[],w:WallSeg):{a:XZ;b:XZ}|undefined{
  const l=Math.hypot(w.b[0]-w.a[0],w.b[1]-w.a[1]);if(l<.02)return undefined
  const ux=(w.b[0]-w.a[0])/l,uz=(w.b[1]-w.a[1])/l,out=w.kind==='shaft'?0:AREA.wallOff,ox=w.a[0]+uz*out,oz=w.a[1]-ux*out
  const from=-OVERHANG,to=l+OVERHANG
  let lo=from,hi=to
  if(w.kind==='wall')for(const p of portals){
    if(Math.abs(p.y-w.y)>.5)continue
    // Along the wall at t: `into` the doorway from its door line, `across` it.
    const i0=(ox-p.x)*p.ux+(oz-p.z)*p.uz,di=ux*p.ux+uz*p.uz,c0=(ox-p.x)*-p.uz+(oz-p.z)*p.ux,dc=ux*-p.uz+uz*p.ux
    const near=Math.min(i0+di*from,i0+di*to),far=Math.max(i0+di*from,i0+di*to)
    // Inside the door wall with the whole of the wall's thickness.
    const stop=DOOR_WALL+AREA.wallThick/2*Math.abs(dc)
    if(near<-.2||near>=stop)continue
    // A stub on the door line itself, where the corners of two corridors behind it meet (p60: 銀座, the post in the
    // middle of 「赤坂線 のりば」): the door wall stands there.
    if(far<=DOOR_WALL){if(l<STUB&&Math.abs(c0+dc*from)<=p.half+.25&&Math.abs(c0+dc*to)<=p.half+.25)return undefined;continue}
    const end=di>0?from:to,t=(stop-i0)/di
    // Only what the door wall itself covers is cut (a wall nearly along it that reaches past its end stays: no gap).
    const covered=(at:number)=>Math.abs(c0+dc*at)<=p.half+.25
    if(!covered(end)||!covered(far<=stop?(di>0?to:from):t))continue
    if(far<=stop)return undefined
    if(di>0)lo=Math.max(lo,t);else hi=Math.min(hi,t)
  }
  if(hi-lo<.02)return undefined
  return {a:[ox+ux*lo,oz+uz*lo],b:[ox+ux*hi,oz+uz*hi]}
}
