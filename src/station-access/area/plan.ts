/**
 * Free-walk station area (p50): the whole network of a generic complex (complex.ts, Complex.net) laid out as ONE
 * walkable 2.5-D floor, instead of the 1-D guided walk along one menu-chosen route. Pure geometry, no three.js
 * (shared by the view, the walker and the headless tests).
 *
 * From the complex network (its nodes are kept where complex.ts puts them):
 *  - Paid side of each line: its platform stairs (P–S, one per face), the paid concourse S–K, the gate run K–G.
 *  - Gate: the line K–G–U; at G a gate line with pedestals and two lanes (the IC tap decides, as everywhere).
 *  - Unpaid side: G–U, the unpaid concourse node U, and every exit: its stair F–E (or level end at E) and the
 *    corridor from the U of its line (Complex.exitLine) to the stair.
 *  - Links between lines: an unpaid one (complex.ts lays U–U between every pair) is a corridor along a spanning
 *    tree of the lines' U nodes; a paid one (a surveyed in-gate transfer: K–K, or a platform-level cross / stairs
 *    link) is a transfer passage that leaves each line's paid concourse through a doorway (`Portal`), walked
 *    through like an area edge, so the paid and the unpaid networks never have to cross on one floor.
 * The schematic corridors of complex.ts were only ever drawn one route at a time; drawn together they ran over
 * platform stairs and through other lines' paid concourses. Here the unpaid corridors are re-laid (shortest way
 * round, `route`) clear of every line's paid area and of every stair that passes through their floor, from U to
 * each exit's stair landing. Surveyed walkways (Complex.realRoute) are kept as they are. Where a stair still
 * passes through a floor, the floor has a shaft round it (walls; no floor, ceiling or footing inside).
 * Level runs are corridors 4.4 m wide (guided-view.ts: walls at ±2.27); stairs 2.6 m wide (walls at ±1.42), each
 * with a straight landing in line at its level end. Widths, heights, landings and routes are schematic, as in the
 * guided walk.
 */
import type {Complex} from '../complex.ts'
import {staysBelow} from '../complex.ts'

export type Zone='paid'|'unpaid'
export type XZ=[number,number]
export interface V3{x:number;y:number;z:number}
export const AREA={corridorHalf:2.2,stairHalf:1.3,wallOff:.07,stairWallOff:.12,wallThick:.13,ceiling:3.1,stairCeiling:3.3,
  /** Landing in line with a stair at its level end (m). */
  landing:2.6,
  /** Joint polygon sides. */
  facets:16,
  /** Gate line: pedestals across the corridor (lateral offsets, m), 1.55 m deep, 0.43 m wide; lanes between them. */
  pedestals:[-1.5,0,1.5] as readonly number[],pedestalDepth:1.55,pedestalWidth:.43,
  /** Bottom landing of a platform stair, on the platform (the platform scene takes over before it): length, m. */
  platformLanding:3,
  /** A routed corridor keeps this clear of other shapes (its half-width plus two walls and a gap). */
  clearance:2.75,
  /** Transfer passage stub from a paid concourse to its doorway, m. */
  stub:7,
  /** Vertical band round a floor at y in which a stair at height h passes through it (a shaft): y − 3.6 < h < y + 3.4. */
  shaftBelow:3.6,shaftAbove:3.4} as const
export type RunKind='corridor'|'stair'|'landing'|'platform'
export interface Run{
  id:number;kind:RunKind;zone:Zone
  from:string;to:string;a:V3;b:V3;half:number
  /** Line whose concourse the run belongs to (unpaid links: the line at `from`). */
  line?:string
  role?:{platform:string[]}|{exit:string}|{gate:string}|{portal:number}
}
export interface Shape{
  id:number;kind:'floor'|'slope';zone:Zone
  /** Convex, counter-clockwise in (x, z) (x right, z up). */
  poly:XZ[]
  /** floor: y0 = y1. slope: the height runs from y0 at `o` to y1 at `o + axis·len`. */
  y0:number;y1:number;ox:number;oz:number;ax:number;az:number;len:number
  run?:number;joint?:string
  /** Edge i (poly[i] → poly[i+1]): 'open' (a stair mouth, a street opening, the platform), 'gate' (the gate line),
   * 'portal' (a doorway), or undefined (a wall wherever no other floor of the level covers it). */
  edges:('open'|'gate'|'portal'|undefined)[]
  /** A platform slab: open floor (the platform scene beyond), no walls. */
  slab?:boolean
  /** Slopes passing through this floor (shapes ids): no floor inside them (a shaft with walls). */
  shafts:number[]
}
export interface Gate{line:string;node:string;x:number;y:number;z:number;
  /** Unit plan direction from the paid side (K) to the unpaid side (U). */
  ux:number;uz:number;half:number}
/** A doorway at the end of a transfer passage stub: walking into it arrives at `to`, facing out of that doorway. */
export interface Portal{id:number;x:number;y:number;z:number;
  /** Unit plan direction into the doorway (out of the area). */
  ux:number;uz:number;half:number;zone:Zone;line:string;to:number;
  /** The line whose concourse the doorway leads to. */
  toLine:string}
export interface WallSeg{a:XZ;b:XZ;y:number;zone:Zone;
  /** 'wall': the area's edge; 'fence': between the paid and the unpaid area; 'shaft': round a stair through the floor. */
  kind:'wall'|'fence'|'shaft';shape:number}
export interface AreaPlan{
  station:string;runs:Run[];shapes:Shape[];gates:Gate[];portals:Portal[];walls:WallSeg[]
  nodes:Record<string,V3>
  /** Platform stair top (concourse end) of each face, and the plan direction from it down the stair. */
  stairTops:Record<string,{x:number;y:number;z:number;ux:number;uz:number;run:number;line:string}>
  /** Exit top of each exit: where it meets the street (or ends inside), the plan direction into the station. */
  exitTops:Record<string,{x:number;y:number;z:number;ux:number;uz:number;street:boolean;below:boolean;line:string}>
  /** Exits whose corridor could not be laid clear of other shapes (it keeps the straight line). */
  unrouted:string[]
  /** Exits whose stair was turned about its top (it stood on a concourse or gate node, or a platform stair). */
  turned:string[]
}
const unit=(x:number,z:number):XZ=>{const l=Math.hypot(x,z);return l>1e-9?[x/l,z/l]:[1,0]}
const cross=(ax:number,az:number,bx:number,bz:number)=>ax*bz-az*bx
/** Rectangle from a to b, half-width h, CCW. Edges: 0 = right side a→b, 1 = end at b, 2 = left side, 3 = end at a. */
function rect(a:{x:number;z:number},b:{x:number;z:number},h:number,extend=0):XZ[]{
  const [ux,uz]=unit(b.x-a.x,b.z-a.z),ax=a.x-ux*extend,az=a.z-uz*extend,bx=b.x+ux*extend,bz=b.z+uz*extend
  return [[ax+uz*h,az-ux*h],[bx+uz*h,bz-ux*h],[bx-uz*h,bz+ux*h],[ax-uz*h,az+ux*h]]
}
/** Convex hull (CCW), Andrew's monotone chain. */
export function hull(points:readonly XZ[]):XZ[]{
  const p=[...points].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);if(p.length<3)return p
  const turn=(o:XZ,a:XZ,b:XZ)=>cross(a[0]-o[0],a[1]-o[1],b[0]-o[0],b[1]-o[1])
  const lo:XZ[]=[],hi:XZ[]=[]
  for(const q of p){while(lo.length>=2&&turn(lo.at(-2)!,lo.at(-1)!,q)<=1e-9)lo.pop();lo.push(q)}
  for(const q of [...p].reverse()){while(hi.length>=2&&turn(hi.at(-2)!,hi.at(-1)!,q)<=1e-9)hi.pop();hi.push(q)}
  return [...lo.slice(0,-1),...hi.slice(0,-1)]
}
/** A convex polygon grown by `d` (rounded with 8 directions per vertex). */
export function inflate(poly:readonly XZ[],d:number):XZ[]{
  const pts:XZ[]=[];for(const [x,z] of poly)for(let k=0;k<8;k++){const t=k/8*Math.PI*2+Math.PI/8;pts.push([x+Math.cos(t)*d/Math.cos(Math.PI/8),z+Math.sin(t)*d/Math.cos(Math.PI/8)])}
  return hull(pts)
}
/** Inside a convex CCW polygon by more than `eps` from every edge. */
export function insidePoly(poly:readonly XZ[],x:number,z:number,eps=1e-4){
  for(let i=0;i<poly.length;i++){
    const [x0,z0]=poly[i],[x1,z1]=poly[(i+1)%poly.length],ex=x1-x0,ez=z1-z0,l=Math.hypot(ex,ez)
    if(l<1e-9)continue
    if(cross(ex,ez,x-x0,z-z0)/l<=eps)return false
  }
  return true
}
/** Parameter interval (t0, t1) of segment p→q strictly inside a convex CCW polygon (Cyrus–Beck), or undefined. */
export function clipInside(poly:readonly XZ[],p:XZ,q:XZ,eps=1e-4):[number,number]|undefined{
  let t0=0,t1=1;const dx=q[0]-p[0],dz=q[1]-p[1]
  for(let i=0;i<poly.length;i++){
    const [x0,z0]=poly[i],[x1,z1]=poly[(i+1)%poly.length],ex=x1-x0,ez=z1-z0,l=Math.hypot(ex,ez)
    if(l<1e-9)continue
    const f0=cross(ex,ez,p[0]-x0,p[1]-z0)/l-eps,df=cross(ex,ez,dx,dz)/l
    if(Math.abs(df)<1e-12){if(f0<=0)return;continue}
    const t=-f0/df
    if(df>0)t0=Math.max(t0,t);else t1=Math.min(t1,t)
    if(t0>=t1)return
  }
  return [t0,t1]
}
/** Convex polygon cut by a half-plane: keeps the side where cross(e, p − a) ≥ 0 (left of a→b) when `left`. */
function cutHalf(poly:readonly XZ[],a:XZ,b:XZ,left:boolean):XZ[]{
  const ex=b[0]-a[0],ez=b[1]-a[1],side=(p:XZ)=>(left?1:-1)*cross(ex,ez,p[0]-a[0],p[1]-a[1]),out:XZ[]=[]
  for(let i=0;i<poly.length;i++){
    const p=poly[i],q=poly[(i+1)%poly.length],sp=side(p),sq=side(q)
    if(sp>=0)out.push(p)
    if((sp>=0)!==(sq>=0)){const t=sp/(sp-sq);out.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t])}
  }
  return out
}
/** Convex A minus convex B (both CCW): convex pieces. */
export function subtractPoly(A:readonly XZ[],B:readonly XZ[]):XZ[][]{
  const out:XZ[][]=[];let rest:XZ[]=[...A]
  for(let i=0;i<B.length&&rest.length>=3;i++){
    const a=B[i],b=B[(i+1)%B.length]
    const outside=cutHalf(rest,a,b,false);if(outside.length>=3&&area(outside)>1e-4)out.push(outside)
    rest=cutHalf(rest,a,b,true)
  }
  return out
}
export const area=(p:readonly XZ[])=>{let s=0;for(let i=0;i<p.length;i++){const [x0,z0]=p[i],[x1,z1]=p[(i+1)%p.length];s+=x0*z1-x1*z0}return s/2}
function subtract(list:[number,number][],cut:[number,number]){
  const out:[number,number][]=[]
  for(const [a,b] of list){
    if(cut[1]<=a||cut[0]>=b){out.push([a,b]);continue}
    if(cut[0]>a)out.push([a,cut[0]]);if(cut[1]<b)out.push([cut[1],b])
  }
  return out
}
/** Height of a shape at (x, z) (no inside test). */
export function heightOf(s:Shape,x:number,z:number){
  if(s.kind==='floor')return s.y0
  const t=Math.max(0,Math.min(1,((x-s.ox)*s.ax+(z-s.oz)*s.az)/(s.len||1)))
  return s.y0+(s.y1-s.y0)*t
}
/** Does slope `s` pass through the floor at height y somewhere (its height range meets the shaft band)? */
const passes=(s:{y0:number;y1:number},y:number)=>Math.min(s.y0,s.y1)<y+AREA.shaftAbove&&Math.max(s.y0,s.y1)>y-AREA.shaftBelow
type Door={x:number;z:number;ux:number;uz:number}
/** The mouth of a doorway at (x, z) facing (ux, uz), grown by `grow`: where a walker going its way goes through it (walker.ts
 * `event`: its reach and a body's radius before the door line, 0.2 m in from the corridor's sides). */
const doorMouth=(p:Door,grow=0)=>rect({x:p.x-p.ux*(.95+grow),z:p.z-p.uz*(.95+grow)},{x:p.x+p.ux*(.5+grow),z:p.z+p.uz*(.5+grow)},AREA.corridorHalf-.2+grow)
/** Does walking down the middle from a to b, either way, go through that doorway (within 60° of its way, as `event`)? */
const throughDoor=(p:Door,a:XZ,b:XZ)=>{const [ux,uz]=unit(b[0]-a[0],b[1]-a[1]);return Math.abs(ux*p.ux+uz*p.uz)>.5&&!!clipInside(doorMouth(p),a,b)}
type Obstacle={poly:XZ[];box:[number,number,number,number]}
const boxOf=(poly:readonly XZ[]):[number,number,number,number]=>{let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;for(const [x,z] of poly){x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z)}return [x0,z0,x1,z1]}
/** Shortest plan polyline from a to b that keeps out of every obstacle (visibility graph over their corners).
 * Obstacles holding a or b are left out (nothing can keep clear of them). Undefined when no way round is found. */
export function route(a:XZ,b:XZ,obstacles:readonly Obstacle[],window=90):XZ[]|undefined{
  const x0=Math.min(a[0],b[0])-window,x1=Math.max(a[0],b[0])+window,z0=Math.min(a[1],b[1])-window,z1=Math.max(a[1],b[1])+window
  const obs=obstacles.filter(o=>o.box[2]>=x0&&o.box[0]<=x1&&o.box[3]>=z0&&o.box[1]<=z1&&!insidePoly(o.poly,a[0],a[1],-1e-3)&&!insidePoly(o.poly,b[0],b[1],-1e-3))
  const free=(p:XZ,q:XZ)=>{
    const bx0=Math.min(p[0],q[0]),bx1=Math.max(p[0],q[0]),bz0=Math.min(p[1],q[1]),bz1=Math.max(p[1],q[1])
    for(const o of obs){if(o.box[2]<bx0||o.box[0]>bx1||o.box[3]<bz0||o.box[1]>bz1)continue;if(clipInside(o.poly,p,q,1e-3))return false}
    return true
  }
  if(free(a,b))return [a,b]
  const pts:XZ[]=[a,b]
  for(const o of obs){const big=inflate(o.poly,.06);for(const p of big)if(p[0]>=x0&&p[0]<=x1&&p[1]>=z0&&p[1]<=z1&&!obs.some(q=>q!==o&&insidePoly(q.poly,p[0],p[1],-1e-3)))pts.push(p)}
  if(pts.length>900)return
  const dist=pts.map(()=>Infinity),prev=pts.map(()=>-1),done=pts.map(()=>false);dist[0]=0
  for(;;){
    let v=-1;for(let i=0;i<pts.length;i++)if(!done[i]&&dist[i]<Infinity&&(v<0||dist[i]<dist[v]))v=i
    if(v<0)return
    if(v===1)break
    done[v]=true
    for(let w=0;w<pts.length;w++){
      if(done[w])continue
      const d=dist[v]+Math.hypot(pts[w][0]-pts[v][0],pts[w][1]-pts[v][1]);if(d>=dist[w])continue
      if(free(pts[v],pts[w])){dist[w]=d;prev[w]=v}
    }
  }
  const path:XZ[]=[];for(let v=1;v>=0;v=prev[v])path.unshift(pts[v])
  return path
}
/** A platform stair whose top lies within this (m, plan) of its line's paid concourse K slides along its platform to
 * keep off the surveyed walkways too. */
const WAY_REACH=30
/** Paid concourses of lines with surveyed gates this close (m, plan) share one floor: joined by a corridor, no doorways. */
const SHARED_K=12
/** `passage`: the line whose unpaid concourse has a doorway to the station's public underground passages
 * (passages.ts, walked in the platform scene's schematic passage): a portal with `to` −1 and `toLine` 'passage'.
 * `shops` (p69, 新宿): lines whose unpaid concourse has a doorway into the commerce site the line's gate opens on
 * (commerce/registry.ts), each a portal with `to` −1 and `toLine` 'shop:<line>', laid in the order given; they are there
 * whichever line the player arrives on, so the station is the same plan each time. */
export function buildArea(c:Complex,opts:{passage?:string;shops?:readonly string[]}={}):AreaPlan{
  const nodes:Record<string,V3>={}
  for(const [id,[x,z,f]] of Object.entries(c.net.nodes))if(!/^[XY]:/.test(id))nodes[id]={x,y:f*4,z}
  const runs:Run[]=[],portals:Portal[]=[],unrouted:string[]=[],turned:string[]=[]
  // An exit stair that would stand on a line's own concourse, gate or unpaid concourse node, or on a platform stair
  // (complex.ts leaves a few: 銀座 B5 by the 日比谷線 U, C4 by the 丸ノ内線 concourse) is turned about its exit top to
  // the nearest direction where it stands clear; the exit top (the real exit position) stays.
  {
    const hubs=Object.entries(nodes).filter(([k])=>/^[KGU]:/.test(k)).map(([,v])=>v)
    // p54: the surveyed walkways of the other exits (kept as surveyed below, unless a stair stands across one): a stair
    // turned so that its flight clipped one had its landing in that corridor and its mouth on the corridor's edge, the
    // flight leaving through the corridor's wall (銀座 B5 on the A8 walkway, seen from the 丸ノ内線 gate as a stair
    // floating at the far side of a corridor). Only in choosing the turn: an exit that needs no turn keeps its stair as
    // complex.ts places it, walkway or not.
    const ways=c.plan.exits.filter(e=>c.realRoute.has(e.key)).flatMap(e=>{
      const ids=['U:'+c.exitLine.get(e.key),...Object.keys(nodes).filter(k=>k.startsWith(`A:${e.key}:`)).sort((p,q)=>Number(p.split(':').at(-1))-Number(q.split(':').at(-1)))]
      const out:{key:string;y:number;poly:XZ[];pts:XZ[]}[]=[]
      for(let i=1;i<ids.length;i++){
        const a=nodes[ids[i-1]],b=nodes[ids[i]];if(!a||!b||Math.abs(a.y-b.y)>=.05)continue
        const l=Math.hypot(b.x-a.x,b.z-a.z);if(l<=.05)continue
        // The points `blocked` looks at along it: every half metre, on its centre line and 1.2 m to each side.
        const pts:XZ[]=[],n=Math.max(1,Math.ceil(l/.5)),px=-(b.z-a.z)/l,pz=(b.x-a.x)/l
        for(let k=0;k<=n;k++)for(const o of [-1.2,0,1.2])pts.push([a.x+(b.x-a.x)*k/n+px*o,a.z+(b.z-a.z)*k/n+pz*o])
        out.push({key:e.key,y:a.y,poly:rect(a,b,AREA.corridorHalf),pts})
      }
      return out
    })
    const pstairs=c.plan.faces.map(f=>nodes['P:'+f.id]&&nodes['S:'+f.id]?rect(nodes['S:'+f.id],nodes['P:'+f.id],AREA.stairHalf+.4):undefined).filter((p):p is XZ[]=>!!p)
    for(const e of c.plan.exits){
      const E=nodes['E:'+e.key],F=nodes['F:'+e.key];if(!E||!F||Math.abs(E.y-F.y)<.05)continue
      const run=Math.hypot(F.x-E.x,F.z-E.z),[ix,iz]=unit(F.x-E.x,F.z-E.z)
      // Another exit's flight through this one (p59, 新橋: exit A2's stands across the foot of exit 1B's, so 1B could not be
      // walked to): as placed so far, the exits before this one already turned.
      const flights=c.plan.exits.flatMap(q=>{const E2=nodes['E:'+q.key],F2=nodes['F:'+q.key]
        return q===e||!E2||!F2||Math.abs(E2.y-F2.y)<.05||Math.min(E2.y,F2.y)>=Math.max(E.y,F.y)-.05||Math.max(E2.y,F2.y)<=Math.min(E.y,F.y)+.05?[]:[rect(F2,E2,AREA.stairHalf+AREA.stairWallOff)]})
      const conflicts=(ux:number,uz:number)=>{
        const f={x:E.x+ux*run,z:E.z+uz*run},poly=rect({x:f.x+ux*(AREA.landing+1),z:f.z+uz*(AREA.landing+1)},E,AREA.stairHalf+1.2),big=inflate(poly,1.5)
        const level=hubs.filter(h=>Math.abs(h.y-F.y)<.05)
        return level.filter(h=>insidePoly(poly,h.x,h.z)).length*10+level.filter(h=>insidePoly(big,h.x,h.z)).length*2+pstairs.filter(p=>overlaps(p,poly)).length*5
          +flights.filter(p=>overlaps(p,rect(f,E,AREA.stairHalf+AREA.stairWallOff))).length*3
      }
      // A flight that clips a walkway without standing across it: one across it (on the samples `blocked` takes, below) has
      // that walkway laid round the stairs instead, as before; one that only clips it leaves it kept as surveyed, with
      // the stair's mouth in its corridor (銀座 B5's corner on the A8 corridor).
      const onWays=(ux:number,uz:number)=>{
        const poly=rect({x:E.x+ux*run,z:E.z+uz*run},E,AREA.stairHalf+AREA.stairWallOff+AREA.wallThick)
        const keys=new Set(ways.filter(w=>w.key!==e.key&&Math.abs(w.y-F.y)<.05).map(w=>w.key))
        let n=0
        for(const k of keys){
          const segs=ways.filter(w=>w.key===k&&Math.abs(w.y-F.y)<.05)
          if(segs.some(w=>w.pts.some(([x,z])=>insidePoly(poly,x,z))))continue
          if(segs.some(w=>overlaps(w.poly,poly)))n++
        }
        return n
      }
      let best=conflicts(ix,iz),dir:XZ=[ix,iz]
      if(best){
        best=best*10+onWays(ix,iz)
        for(const deg of [90,-90,45,-45,135,-135,180]){
          const t=deg*Math.PI/180,ux=ix*Math.cos(t)-iz*Math.sin(t),uz=ix*Math.sin(t)+iz*Math.cos(t),k=conflicts(ux,uz)*10+onWays(ux,uz)
          if(k<best){best=k;dir=[ux,uz];if(!k)break}
        }
      }
      if(dir[0]!==ix||dir[1]!==iz){nodes['F:'+e.key]={x:E.x+dir[0]*run,y:F.y,z:E.z+dir[1]*run};turned.push(e.key)}
    }
  }
  const add=(kind:RunKind,from:string,to:string,half:number,zone:Zone,line?:string,role?:Run['role'])=>{
    const r:Run={id:runs.length,kind,zone,from,to,a:nodes[from],b:nodes[to],half,line,role};runs.push(r);return r}
  const node=(id:string,x:number,y:number,z:number)=>{nodes[id]={x,y,z};return id}
  const lines=c.lines,faces=c.plan.faces
  /** A stair from its level end N; its landing in line (N' = N − u·landing), or, where that landing would run into
   * one of `avoid` (another exit's stair beside or behind this one), a short landing and a stair-wide side passage
   * to the left or right. Returns the node the concourse joins: the landing's end, or the side passage's. */
  const stair=(top:string,other:string,zone:Zone,line:string,role:Run['role'],avoid:XZ[][]=[],chosen?:XZ[][])=>{
    const N=nodes[top],O=nodes[other],[ux,uz]=unit(O.x-N.x,O.z-N.z),px=-uz,pz=ux
    const clear=(poly:XZ[])=>!avoid.some(o=>overlaps(o,poly))
    const inLine=rect({x:N.x-ux*(AREA.landing+AREA.corridorHalf),z:N.z-uz*(AREA.landing+AREA.corridorHalf)},N,AREA.stairHalf+.3)
    let end:string
    if(!avoid.length||clear(inLine)){
      end=node('L:'+top,N.x-ux*AREA.landing,N.y,N.z-uz*AREA.landing);add('landing',end,top,AREA.stairHalf,zone,line);chosen?.push(inLine)
    }else{
      const M={x:N.x-ux*AREA.stairHalf,z:N.z-uz*AREA.stairHalf}
      const side=[1,-1].find(k=>clear(rect(M,{x:M.x+px*k*(3+AREA.corridorHalf),z:M.z+pz*k*(3+AREA.corridorHalf)},AREA.stairHalf+.3)))
      if(side===undefined){end=node('L:'+top,N.x-ux*AREA.landing,N.y,N.z-uz*AREA.landing);add('landing',end,top,AREA.stairHalf,zone,line);chosen?.push(inLine)}
      else{
        const m=node('M:'+top,M.x,N.y,M.z);add('landing',m,top,AREA.stairHalf,zone,line)
        end=node('L:'+top,M.x+px*side*3,N.y,M.z+pz*side*3);add('corridor',end,m,AREA.stairHalf,zone,line,role)
        chosen?.push(rect(M,{x:M.x+px*side*(3+AREA.corridorHalf),z:M.z+pz*side*(3+AREA.corridorHalf)},AREA.stairHalf+.3))
      }
    }
    add('stair',top,other,AREA.stairHalf,zone,line,role)
    return end
  }
  let seq=0
  /** Lay a corridor along `pts` from node `from` to node `to` (new nodes R:n at the bends). */
  const layPts=(from:string,to:string,pts:XZ[],zone:Zone,line:string,role?:Run['role'])=>{
    const y=nodes[from].y;let prev=from
    for(let i=1;i<pts.length;i++){
      const id=i===pts.length-1?to:node('R:'+(seq++),pts[i][0],y,pts[i][1])
      if(Math.hypot(nodes[id].x-nodes[prev].x,nodes[id].z-nodes[prev].z)<.05){prev=id;continue}
      add('corridor',prev,id,AREA.corridorHalf,zone,line,role);prev=id
    }
  }
  const range=(r:Run)=>r.a.y<r.b.y?{y0:r.a.y,y1:r.b.y}:{y0:r.b.y,y1:r.a.y}
  // ---- Exit stairs, as placed (complex.ts: the real exit, the stair the street data turns it to), each with its
  // landing in line, or beside it where another exit's stair is behind it.
  const exitStairRects=c.plan.exits.filter(e=>nodes['E:'+e.key]&&nodes['F:'+e.key]&&Math.abs(nodes['E:'+e.key].y-nodes['F:'+e.key].y)>.05)
    .map(e=>({key:e.key,poly:rect(nodes['F:'+e.key],nodes['E:'+e.key],AREA.stairHalf+AREA.stairWallOff+AREA.wallThick)}))
  const landed:XZ[][]=[]
  const exitStair=new Map<string,{landing:string;foot:string}>()
  for(const e of c.plan.exits){
    const E='E:'+e.key,F='F:'+e.key,line=c.exitLine.get(e.key)!
    if(!nodes[E]||!nodes[F])continue
    if(Math.abs(nodes[E].y-nodes[F].y)>.05)exitStair.set(e.key,{landing:stair(F,E,'unpaid',line,{exit:e.key},[...exitStairRects.filter(r=>r.key!==e.key).map(r=>r.poly),...landed],landed),foot:F})
    else exitStair.set(e.key,{landing:F,foot:F})
  }
  // What a platform stair keeps clear of: each exit stair with its landing, and a margin.
  const exitRects:XZ[][]=[...exitStairRects.map(r=>inflate(r.poly,1)),...landed.map(r=>inflate(r,.6))]
  const exitObstacles:Obstacle[]=exitRects.map(r=>{const p=inflate(r,AREA.clearance-1.2);return {poly:p,box:boxOf(p)}})
  // Surveyed exit walkways (complex.ts realRoute) are kept as they are when the unpaid corridors are laid below, so a
  // platform stair slid along its platform keeps off them already (p52: at 銀座 the 日比谷線 stair slid onto the MLIT
  // passage from the 中央改札 toward 数寄屋橋, its paid landing cutting the way to exits C4, C5, C7).
  const surveyedWays:{y:number;poly:XZ[]}[]=c.plan.exits.filter(e=>c.realRoute.has(e.key)).flatMap(e=>{
    const ids=['U:'+c.exitLine.get(e.key),...Object.keys(nodes).filter(k=>k.startsWith(`A:${e.key}:`)).sort((p,q)=>Number(p.split(':').at(-1))-Number(q.split(':').at(-1)))]
    const out:{y:number;poly:XZ[]}[]=[]
    for(let i=1;i<ids.length;i++){const a=nodes[ids[i-1]],b=nodes[ids[i]];if(a&&b&&Math.abs(a.y-b.y)<.05&&Math.hypot(b.x-a.x,b.z-a.z)>.05)out.push({y:a.y,poly:rect(a,b,AREA.corridorHalf+.3)})}
    return out
  })
  // A line with surveyed gates on a paid floor it shares with other lines (銀座: the three 中央改札 gate lines round one
  // paid concourse), whose platforms lie two floors (8 m) or more below that floor, gets a paid mezzanine of its own one
  // floor below it (p52, 銀座 日比谷線: its platforms lie under the surveyed unpaid walkways toward the A and B exits, so
  // its stair tops on the shared floor had no place clear of them, and the 日比谷線 H− landing could be left only back
  // over its own stair). Its platform stairs come up to the mezzanine (shortened to the one-floor rise), a paid corridor
  // there joins their landings, and one doorway pair joins the mezzanine to the line's paid concourse (the stair between
  // the two floors is not modelled as floor, as for any doorway pair). The mezzanine, its floor and its corridors are
  // schematic: the depth and the layout of the real 日比谷線 銀座 station below the 銀座線 floor are not in the survey.
  const mezz=new Map<string,number>()
  for(const line of lines){
    const K=nodes['K:'+line];if(!K||!c.realGate.has(line))continue
    if(!lines.some(l=>l!==line&&c.realGate.has(l)&&nodes['K:'+l]&&Math.abs(nodes['K:'+l].y-K.y)<.05&&Math.hypot(nodes['K:'+l].x-K.x,nodes['K:'+l].z-K.z)<=SHARED_K))continue
    const fs=faces.filter(f=>f.line===line&&nodes['P:'+f.id]&&nodes['S:'+f.id])
    if(!fs.length||fs.some(f=>nodes['P:'+f.id].y>K.y-8+.05||Math.abs(nodes['S:'+f.id].y-K.y)>.05))continue
    const ym=K.y-4;mezz.set(line,ym)
    for(const f of fs){const P=nodes['P:'+f.id],S=nodes['S:'+f.id],r=(ym-P.y)/(S.y-P.y);nodes['S:'+f.id]={x:P.x+(S.x-P.x)*r,y:ym,z:P.z+(S.z-P.z)*r}}
  }
  const placed:XZ[][]=[]
  const toConcourse:[string,string][]=[]
  /** Door sector of each line on a shared paid floor (filled below, once the K–K corridors are laid). */
  const sector=new Map<string,number>()
  // ---- Paid side of every line: platform stairs (slid clear of the exits), their landings, the gate run.
  for(const line of lines){
    for(const f of faces.filter(f=>f.line===line)){
      const P='P:'+f.id,S='S:'+f.id
      if(!nodes[P]||!nodes[S])continue
      // The platform stair's place along the platform is schematic (complex.ts: at the stop's centre): slide it
      // along the platform, up to 60 m, to the nearest place clear of the exit stairs and the stairs placed so far.
      {
        const p0=nodes[P],s0=nodes[S],[ux,uz]=unit(s0.x-p0.x,s0.z-p0.z)
        let best=0,bestHits=Infinity
        // Up to 60 m; at a station with surveyed gates (their walkways spread over the platforms there), up to 120 m.
        const SLIDE_MAX=c.realGate.has(line)?120:60
        const K=nodes['K:'+line],G=nodes['G:'+line],[kx,kz]=G&&K?unit(G.x-K.x,G.z-K.z):[0,0]
        for(const t of [0,...Array.from({length:SLIDE_MAX/3*2},(_,i)=>(i%2?-1:1)*3*Math.ceil((i+1)/2))]){
          const a={x:s0.x+f.ax*t+ux*(AREA.landing+.5),z:s0.z+f.az*t+uz*(AREA.landing+.5)},b={x:p0.x+f.ax*t,z:p0.z+f.az*t},poly=rect(a,b,AREA.stairHalf+.6)
          // Never past the paid concourse toward the gate (its corridor would then run back across the gate).
          if(t&&K&&((a.x-K.x)*kx+(a.z-K.z)*kz>.5||(b.x-K.x)*kx+(b.z-K.z)*kz>.5))continue
          // Its way on to the paid concourse too (straight, as it is laid where nothing is in the way).
          const land={x:a.x-ux*.5,z:a.z-uz*.5},way=K?rect(land,K,AREA.corridorHalf+.3):undefined
          // Other lines' concourse, gate and unpaid nodes on the stair's floor, and their gate runs.
          const hubs=lines.filter(l=>l!==line).flatMap(l=>['K:','G:','U:'].map(k=>nodes[k+l]).filter(h=>h&&Math.abs(h.y-s0.y)<.05).map(h=>jointPoly(h,AREA.corridorHalf+.8)))
          // Surveyed walkways count only for a stair near its own gates (WAY_REACH): one that leads to a paid concourse
          // far off is joined to it through a doorway pair in any case, and sliding it would only move that doorway. Where
          // the line's gate is a surveyed one they always count (p52, 銀座: a 日比谷線 landing slid onto the walkway toward
          // the A exits, 43 m from its gates).
          const onWays=K&&(c.realGate.has(line)||Math.hypot(s0.x-K.x,s0.z-K.z)<WAY_REACH)?surveyedWays.filter(w=>Math.abs(w.y-s0.y)<.05&&overlaps(w.poly,poly)).length:0
          // At a station with surveyed gates (their unpaid concourses stand close round one paid area): the unpaid side of
          // every gate run, with room for a corridor between, kept clear by the stair and its landing too (p52, 銀座: a
          // 日比谷線 stair slid beside the 銀座線 unpaid concourse, its landing then reachable only through a doorway).
          const gateSides=c.realGate.size?lines.filter(l=>nodes['G:'+l]&&nodes['U:'+l]&&Math.abs(nodes['U:'+l].y-s0.y)<.05).map(l=>inflate(rect(nodes['G:'+l],nodes['U:'+l],AREA.corridorHalf),AREA.clearance)):[]
          // A stair up to its line's own mezzanine (below the exits' floor and the walkways) keeps clear of the other
          // platform stairs only.
          const hits=mezz.has(line)?placed.filter(o=>overlaps(o,poly)).length*2:[...exitRects,...placed,...hubs,...gateSides].filter(o=>overlaps(o,poly)).length*2+(way?exitRects.filter(o=>overlaps(o,way)).length:0)+onWays*(c.realGate.has(line)?2:1)
            +exitObstacles.filter(o=>insidePoly(o.poly,land.x,land.z,-1e-3)).length*2
          if(hits<bestHits){bestHits=hits;best=t;if(!hits)break}
          if(Math.abs(t)>=SLIDE_MAX)break
        }
        nodes[P]={x:p0.x+f.ax*best,y:p0.y,z:p0.z+f.az*best};nodes[S]={x:s0.x+f.ax*best,y:s0.y,z:s0.z+f.az*best}
        placed.push(rect({x:nodes[S].x+ux*(AREA.landing+.5),z:nodes[S].z+uz*(AREA.landing+.5)},nodes[P],AREA.stairHalf+.6))
      }
      toConcourse.push([stair(S,P,'paid',line,{platform:[f.id]}),line])
      // The bottom landing on the platform, beyond the stair's platform end.
      const p=nodes[P],s=nodes[S],[ux,uz]=unit(p.x-s.x,p.z-s.z)
      node('Q:'+f.id,p.x+ux*AREA.platformLanding,p.y,p.z+uz*AREA.platformLanding)
      add('platform',P,'Q:'+f.id,AREA.stairHalf+.5,'paid',line,{platform:[f.id]})
    }
    if(nodes['G:'+line]){add('corridor','K:'+line,'G:'+line,AREA.corridorHalf,'paid',line,{gate:line});add('corridor','G:'+line,'U:'+line,AREA.corridorHalf,'unpaid',line,{gate:line})}
  }
  const stairPolys=()=>runs.filter(r=>r.kind==='stair').map(r=>({r,poly:rect(r.a,r.b,AREA.stairHalf+AREA.stairWallOff+AREA.wallThick)}))
  const runPoly=(r:Run)=>rect(r.a,r.b,r.half+AREA.wallOff+AREA.wallThick)
  /** A line's paid core: its platform stairs, their landings, the paid concourse K, the gate run, and the straight
   * way from each landing to K (the paid corridors are laid after the unpaid ones, round them where they must). */
  const paidCore=(line:string)=>{
    const K=nodes['K:'+line];if(!K)return []
    // (A line with a mezzanine: only its runs on the concourse floor; its stairs and landings are a floor below.)
    const pts=runs.filter(r=>r.line===line&&r.zone==='paid'&&r.kind!=='platform'&&(!mezz.has(line)||Math.abs(r.a.y-K.y)<.05&&Math.abs(r.b.y-K.y)<.05)).flatMap(r=>runPoly(r))
    if(!mezz.has(line))for(const [l,ln] of toConcourse)if(ln===line)pts.push(...rect(nodes[l],K,AREA.corridorHalf+AREA.wallOff+AREA.wallThick))
    // A mezzanine's doorway stub off the shared floor, in the line's own sector (laid last, below): kept clear by the
    // unpaid corridors laid before it.
    const sd=mezz.has(line)?sector.get(line):undefined
    if(sd!==undefined)pts.push(...rect(K,{x:K.x+Math.cos(sd)*(AREA.stub+.3),z:K.z+Math.sin(sd)*(AREA.stub+.3)},AREA.corridorHalf+AREA.wallOff+AREA.wallThick))
    return hull([...pts,...jointPoly(K,AREA.corridorHalf+AREA.wallOff+AREA.wallThick)])
  }
  /** A straight corridor a–b (one level) crosses no floor of the other zone laid so far and no stair through that floor. */
  const floorClear=(a:V3,b:V3,zone:Zone)=>{
    const other=runs.filter(r=>r.zone!==zone&&r.kind!=='stair'&&Math.abs(r.a.y-a.y)<.05).map(r=>rect(r.a,r.b,r.half+.2))
    const st=runs.filter(r=>r.kind==='stair'&&passes(range(r),a.y)).map(r=>rect(r.a,r.b,AREA.stairHalf+AREA.stairWallOff+AREA.wallThick))
    const l=Math.hypot(b.x-a.x,b.z-a.z),n=Math.max(1,Math.ceil(l/.5))
    for(let k=0;k<=n;k++)for(const o of [-1.2,0,1.2]){
      const x=a.x+(b.x-a.x)*k/n-(b.z-a.z)/(l||1)*o,z=a.z+(b.z-a.z)*k/n+(b.x-a.x)/(l||1)*o
      if(other.some(r=>insidePoly(r,x,z))||st.some(r=>insidePoly(r,x,z)))return false
    }
    return true
  }
  // Paid links between lines (in-gate transfers: K–K, or a platform-level link): a transfer passage doorway each way.
  const paidPairs=new Set<string>()
  for(const l of c.plan.links){
    if(!l.paid)continue
    const a=c.face(l.a),b=c.face(l.b);if(!a||!b||a.line===b.line)continue
    paidPairs.add([a.line,b.line].sort().join('|'))
  }
  for(const pair of paidPairs){
    const [A,B]=pair.split('|'),KA=nodes['K:'+A],KB=nodes['K:'+B];if(!KA||!KB)continue
    // Lines whose surveyed gates open off one paid area (銀座: the three 中央改札 gate lines round one paid concourse,
    // their paid concourses K a few metres apart): the in-gate transfer is that concourse floor itself, a straight
    // corridor K–K, not a passage through doorways. Doorway stubs crowded round K ran over the other lines' paid
    // concourses there, and a walker heading for its own gate went through one (p52).
    if(c.realGate.has(A)&&c.realGate.has(B)&&Math.abs(KA.y-KB.y)<.05&&Math.hypot(KA.x-KB.x,KA.z-KB.z)<=SHARED_K&&floorClear(KA,KB,'paid')){
      add('corridor','K:'+A,'K:'+B,AREA.corridorHalf,'paid',A);continue
    }
    const ids:number[]=[]
    for(const [line,K,O,toLine] of [[A,KA,KB,B],[B,KB,KA,A]] as const){
      // The stub leaves K toward the other line, turned as little as needed to keep clear of every other shape
      // (stubs already laid at this K included); at least 50° from this line's own runs at K.
      const own=runs.filter(r=>r.line===line&&(r.from==='K:'+line||r.to==='K:'+line)).map(r=>{const o=r.from==='K:'+line?r.b:r.a;return Math.atan2(o.z-K.z,o.x-K.x)})
      const shapes=[...runs.filter(r=>!(r.from==='K:'+line||r.to==='K:'+line)&&(Math.abs(r.a.y-K.y)<3.5||Math.abs(r.b.y-K.y)<3.5)).map(r=>r.kind==='stair'?inflate(rect(r.a,r.b,AREA.stairHalf+.3),1):rect(r.a,r.b,r.half+.5)),
        ...exitRects,...lines.filter(l=>l!==line&&Math.abs((nodes['K:'+l]?.y??NaN)-K.y)<.05).map(paidCore).filter(p=>p.length>=3).map(p=>inflate(p,1))]
      const base=Math.atan2(O.z-K.z,O.x-K.x),gap=(a:number,b:number)=>Math.abs(((a-b+Math.PI*3)%(Math.PI*2))-Math.PI)
      // Never along the whole stub: unpaid floor on this level (it would be cut), an exit's stair or landing, a stair
      // through this floor (its shaft would cut the stub).
      const foreign=[...runs.filter(r=>r.zone==='unpaid'&&r.kind!=='stair'&&Math.abs(r.a.y-K.y)<.05).map(r=>rect(r.a,r.b,r.half+.3)),...exitRects,
        ...runs.filter(r=>r.kind==='stair'&&passes(range(r),K.y)).map(r=>rect(r.a,r.b,AREA.stairHalf+AREA.stairWallOff+AREA.wallThick+.3))]
      let best=base,bestScore=Infinity
      for(let k=0;k<24;k++){
        const t=base+(k%2?1:-1)*Math.ceil(k/2)*Math.PI/12
        // Clear of this line's own runs at K (50°), and away from the gate: the transfer passage leaves the paid
        // concourse on the platform side, not toward U (110°). Where no direction keeps both, the least bad one.
        const G=nodes['G:'+line],penalty=(own.some(o=>gap(o,t)<Math.PI*50/180)?1e6:0)+(G&&gap(Math.atan2(G.z-K.z,G.x-K.x),t)<Math.PI*110/180?2e6:0)
        const tip=rect({x:K.x+Math.cos(t)*(AREA.corridorHalf+.5),z:K.z+Math.sin(t)*(AREA.corridorHalf+.5)},{x:K.x+Math.cos(t)*AREA.stub,z:K.z+Math.sin(t)*AREA.stub},AREA.corridorHalf+.3)
        const whole=rect({x:K.x+Math.cos(t)*AREA.corridorHalf,z:K.z+Math.sin(t)*AREA.corridorHalf},{x:K.x+Math.cos(t)*(AREA.stub+.3),z:K.z+Math.sin(t)*(AREA.stub+.3)},AREA.corridorHalf)
        // Never on the spot of another doorway of this floor (p55, 新橋 2F: the 山手線 paid concourse's doorways to the
        // 京浜東北線 and to the 横須賀線 2.4 m apart, each door wall and its sign through the other's): worse than running
        // close to this line's own runs at K, not as bad as leaving toward the gate.
        const end={x:K.x+Math.cos(t)*AREA.stub,z:K.z+Math.sin(t)*AREA.stub}
        const crowd=portals.filter(q=>Math.abs(q.y-K.y)<.5&&Math.hypot(q.x-end.x,q.z-end.z)<2*AREA.corridorHalf+.4).length*1.5e6
        const score=penalty+crowd+foreign.filter(o=>overlaps(o,whole)).length*1e7+shapes.filter(o=>overlaps(o,tip)).length*1000+gap(t,base);if(score<bestScore){bestScore=score;best=t}
      }
      const id=portals.length,door=node(`D:${line}:${toLine}`,K.x+Math.cos(best)*AREA.stub,K.y,K.z+Math.sin(best)*AREA.stub)
      add('corridor','K:'+line,door,AREA.corridorHalf,'paid',line,{portal:id})
      portals.push({id,x:nodes[door].x,y:K.y,z:nodes[door].z,ux:Math.cos(best),uz:Math.sin(best),half:AREA.corridorHalf,zone:'paid',line,to:-1,toLine})
      ids.push(id)
    }
    portals[ids[0]].to=ids[1];portals[ids[1]].to=ids[0]
  }
  // Lines on one paid floor round their surveyed gates (K–K corridors above): each line's doorway off it leaves in a sector
  // of its own between the gate lines (the free directions round the K nodes' centre, one per line, the nearest to the
  // line's platforms first), so no door stands by another line's gate or on another door (p52, 銀座). Which line gets
  // which sector is schematic.
  {
    const shared=lines.filter(l=>c.realGate.has(l)&&nodes['K:'+l]&&nodes['G:'+l]&&runs.some(r=>r.zone==='paid'&&r.kind==='corridor'&&r.from.startsWith('K:')&&r.to.startsWith('K:')&&(r.from==='K:'+l||r.to==='K:'+l)))
    if(shared.length>=2){
      const cx=shared.reduce((a,l)=>a+nodes['K:'+l].x,0)/shared.length,cz=shared.reduce((a,l)=>a+nodes['K:'+l].z,0)/shared.length,TAU=Math.PI*2
      const gates=shared.map(l=>Math.atan2(nodes['G:'+l].z-cz,nodes['G:'+l].x-cx)).sort((a,b)=>a-b)
      const free=gates.map((g,i)=>{const h=i+1<gates.length?gates[i+1]:gates[0]+TAU;return g+(h-g)/2})
      const towards=(l:string)=>{const fs=faces.filter(f=>f.line===l),x=fs.reduce((a,f)=>a+f.x,0)/fs.length,z=fs.reduce((a,f)=>a+f.z,0)/fs.length;return Math.atan2(z-cz,x-cx)}
      const gapOf=(a:number,b:number)=>Math.abs(((a-b+Math.PI*3)%TAU)-Math.PI)
      const left=[...free],pairs=shared.flatMap(l=>free.map(f=>({l,f,d:gapOf(f,towards(l))}))).sort((a,b)=>a.d-b.d)
      for(const q of pairs)if(!sector.has(q.l)&&left.includes(q.f)){sector.set(q.l,q.f);left.splice(left.indexOf(q.f),1)}
    }
  }
  // ---- Unpaid corridors, laid before the paid ones: clear of every line's paid core and every stair through their floor.
  const obstaclesAt=(y:number)=>{
    const out:Obstacle[]=[]
    for(const line of lines){if(Math.abs((nodes['K:'+line]?.y??NaN)-y)>.05)continue;const core=paidCore(line);if(core.length<3)continue;const p=inflate(core,AREA.clearance-AREA.wallOff-AREA.wallThick);out.push({poly:p,box:boxOf(p)})}
    for(const {r} of stairPolys())if(passes(range(r),y))out.push(stairObstacle(r))
    return out
  }
  /** Out of the obstacles from `p` along `dir` (up to 40 m): the corridor leaves a node that stands in one (U next to
   * its own paid area, a landing beside another stair) straight along that direction first. */
  const escape=(p:XZ,dir:XZ,obs:readonly Obstacle[],y:number):XZ[]=>{
    if(!obs.some(o=>insidePoly(o.poly,p[0],p[1],-1e-3)))return [p]
    // Straight on first; else turned up to 90° either way, whichever gets out soonest without crossing a stair.
    let best:XZ[]|undefined,bl=Infinity
    for(const deg of [0,30,-30,60,-60,90,-90]){
      const a=deg*Math.PI/180,dx=dir[0]*Math.cos(a)-dir[1]*Math.sin(a),dz=dir[0]*Math.sin(a)+dir[1]*Math.cos(a)
      for(let t=.5;t<=40&&t<bl;t+=.5){
        const q:XZ=[p[0]+dx*t,p[1]+dz*t];if(obs.some(o=>insidePoly(o.poly,q[0],q[1],-1e-3)))continue
        if(!blocked([p,q],y,'unpaid',true)){best=[p,q];bl=t+(deg?3:0)}
        break
      }
    }
    return best??[p]
  }
  /** Direction a corridor leaves node `id` by: U along its gate (away from K), a landing end away from its stair. */
  const outward=(id:string):XZ|undefined=>{
    if(id.startsWith('U:')){const K=nodes['K:'+id.slice(2)],U=nodes[id];return K&&unit(U.x-K.x,U.z-K.z)}
    if(id.startsWith('L:')){const N=nodes['M:'+id.slice(2)]??nodes[id.slice(2)],L=nodes[id];return N&&unit(L.x-N.x,L.z-N.z)}
  }
  /** Does a corridor along `pts` (at floor y) run into floor of the other zone, or a stair through that floor? */
  const blocked=(pts:XZ[],y:number,zone:Zone,stairsOnly=false)=>{
    const other=stairsOnly?[]:[...runs.filter(r=>r.zone!==zone&&r.kind!=='stair'&&Math.abs(r.a.y-y)<.05).map(r=>rect(r.a,r.b,r.half+.2)),
      ...(zone==='unpaid'?lines.map(l=>nodes['K:'+l]).filter(K=>K&&Math.abs(K.y-y)<.05).map(K=>jointPoly(K,AREA.corridorHalf+.2)):[])]
    const st=runs.filter(r=>r.kind==='stair'&&passes(range(r),y)).map(r=>rect(r.a,r.b,AREA.stairHalf+AREA.stairWallOff+AREA.wallThick))
    for(let i=1;i<pts.length;i++){
      const [p,q]=[pts[i-1],pts[i]],l=Math.hypot(q[0]-p[0],q[1]-p[1]),n=Math.max(1,Math.ceil(l/.5))
      for(let k=0;k<=n;k++){const f=k/n,x=p[0]+(q[0]-p[0])*f,z=p[1]+(q[1]-p[1])*f
        for(const o of [-1.2,0,1.2]){const ox=x-(q[1]-p[1])/(l||1)*o,oz=z+(q[0]-p[0])/(l||1)*o
          if(other.some(r=>insidePoly(r,ox,oz))||st.some(r=>insidePoly(r,ox,oz)))return true}}
    }
    return false
  }
  /** Two doorways for a link that cannot be laid as floor: off `from` and off `to`, each on a short stub clear of the
   * shapes there (a landing's stub runs straight on from the landing, away from its stair). */
  // (The surveyed walkways, which stay where they are, count before they are laid too: the way to exit B10 at 銀座.)
  const surveyedWay=(key:string)=>c.realRoute.has(key)?Object.keys(nodes).filter(k=>k.startsWith(`A:${key}:`)).sort((p,q)=>Number(p.split(':').at(-1))-Number(q.split(':').at(-1))):undefined
  const surveyedLegs=():{a:V3;b:V3}[]=>c.plan.exits.flatMap(e=>{
    const s=exitStair.get(e.key),U=nodes['U:'+c.exitLine.get(e.key)],keep=surveyedWay(e.key);if(!s||!U||!keep)return []
    const way=[U,...keep.map(k=>nodes[k]),nodes[s.landing]];return way.slice(1).map((b,i)=>({a:way[i],b}))
  })
  const doorways=(from:string,to:string,line:string,zone:Zone,label:(other:string)=>string)=>{
    const ids:number[]=[]
    for(const [end,other] of [[from,to],[to,from]] as const){
      const E=nodes[end],O=nodes[other],out=outward(end),y=E.y
      const own0=end.startsWith('K:')&&zone==='paid'?sector.get(end.slice(2)):undefined
      const base=own0??(out?Math.atan2(out[1],out[0]):Math.atan2(O.z-E.z,O.x-E.x))
      const shapes=runs.filter(r=>Math.abs(r.a.y-y)<3.5||Math.abs(r.b.y-y)<3.5).map(r=>rect(r.a,r.b,r.half+.4))
      // Other doorways' stubs: never share one (two doors in one place).
      const doors=runs.filter(r=>r.role&&'portal' in r.role&&Math.abs(r.a.y-y)<.5).map(r=>rect(r.a,r.b,r.half+.6))
      // Floor of the other fare zone and stairs through this floor are never crossed by the whole stub (it would
      // cut that floor, or be cut by the stair's shaft); a paid concourse's stub leaves away from its gate.
      const foreign=[...runs.filter(r=>r.zone!==zone&&r.kind!=='stair'&&Math.abs(r.a.y-y)<.05&&Math.abs(r.b.y-y)<.05).map(r=>rect(r.a,r.b,r.half+.3)),
        ...runs.filter(r=>r.kind==='stair'&&passes(range(r),y)).map(r=>rect(r.a,r.b,AREA.stairHalf+AREA.stairWallOff+AREA.wallThick+.3))]
      const G=end.startsWith('K:')?nodes['G:'+end.slice(2)]:undefined,gap=(a:number,b:number)=>Math.abs(((a-b+Math.PI*3)%(Math.PI*2))-Math.PI)
      // The stub's far part (and its door) must not lie in any other shape: a direction, and a length up to 13 m.
      // (A mezzanine's door off the shared paid floor leaves its line's sector rather than cross unpaid floor or a stair's
      // shaft, or stand on another door or another line's gate approach: p52, 銀座, the 日比谷線 mezzanine's door ran over
      // the corridors toward exit B3.)
      const mz=own0!==undefined&&mezz.has(end.slice(2))
      let best=base,len:number=AREA.stub,bestScore=Infinity
      // Corridors of its zone already laid: a door across the middle of one takes whoever walks down it (p59, 銀座: the ways
      // to exits B8, C1 and C2).
      const through=[...runs.filter(r=>r.kind==='corridor'&&r.zone===zone&&!(r.role&&'portal' in r.role)),...(zone==='unpaid'?surveyedLegs():[])].filter(r=>Math.abs(r.a.y-y)<.5&&Math.abs(r.b.y-y)<.5)
      // Every gate run's paid side on this level (K–G with room to walk up to its lanes) but this end's own: a doorway
      // there would take a walker heading for that gate somewhere else (p52, 銀座: three surveyed gates round one paid
      // concourse).
      // (Both, and the crowding below, only at stations with surveyed gates: elsewhere the doors stay where p50 put them.)
      const approaches=!c.realGate.size?[]:lines.filter(l=>'K:'+l!==end&&nodes['K:'+l]&&nodes['G:'+l]&&Math.abs(nodes['G:'+l].y-y)<.05).map(l=>rect(nodes['K:'+l],nodes['G:'+l],AREA.corridorHalf+.5,1.5))
      for(const L of [AREA.stub,10,13])for(let k=0;k<24&&bestScore>0;k++){
        const t=base+(k%2?1:-1)*Math.ceil(k/2)*Math.PI/12,ux=Math.cos(t),uz=Math.sin(t)
        const tip=rect({x:E.x+ux*(AREA.corridorHalf+1),z:E.z+uz*(AREA.corridorHalf+1)},{x:E.x+ux*(L+1),z:E.z+uz*(L+1)},AREA.corridorHalf+.3)
        const whole=rect({x:E.x+ux*(AREA.corridorHalf*.8),z:E.z+uz*(AREA.corridorHalf*.8)},{x:E.x+ux*(L+.3),z:E.z+uz*(L+.3)},AREA.corridorHalf)
        // Never on the spot of another door of this level (one of the two would never be walked into). p55: at every
        // station, either zone's door (新橋 2F: a 東海道線 doorway pair's door 0.7 m from the 東海道線 paid concourse's
        // doorway to 山手線, the two door walls and signs through each other).
        const dx=E.x+ux*L,dz=E.z+uz*L,crowd=portals.filter(q=>(c.realGate.size?q.zone===zone:true)&&Math.abs(q.y-y)<.5&&Math.hypot(q.x-dx,q.z-dz)<2*AREA.corridorHalf+.4).length
        const hits=shapes.filter(p=>overlaps(p,tip)).length+doors.filter(p=>overlaps(p,tip)).length*10+foreign.filter(p=>overlaps(p,whole)).length*(mz?3000:100)+crowd*(mz?5000:50)+approaches.filter(p=>overlaps(p,tip)).length*(mz?4000:500)+(through.some(r=>throughDoor({x:dx,z:dz,ux,uz},[r.a.x,r.a.z],[r.b.x,r.b.z]))?40:0)
          +(G&&own0===undefined&&gap(Math.atan2(G.z-E.z,G.x-E.x),t)<Math.PI*100/180?1000:0)+(own0!==undefined&&gap(own0,t)>Math.PI*35/180?2000:0),score=hits*100+k+L
        if(score<bestScore){bestScore=hits?score:0;best=t;len=L}
      }
      const own=end.startsWith('U:')||end.startsWith('K:')?end.slice(2):line
      const id=portals.length,door=node(`D:${end}:${other}`,E.x+Math.cos(best)*len,y,E.z+Math.sin(best)*len)
      add('corridor',end,door,AREA.corridorHalf,zone,own,{portal:id})
      portals.push({id,x:nodes[door].x,y,z:nodes[door].z,ux:Math.cos(best),uz:Math.sin(best),half:AREA.corridorHalf,zone,line:own,to:-1,toLine:label(other)})
      ids.push(id)
    }
    portals[ids[0]].to=ids[1];portals[ids[1]].to=ids[0]
  }
  const lay=(from:string,to:string,line:string,role?:Run['role'],keep?:string[])=>{
    const a=nodes[from],b=nodes[to]
    let pts:XZ[]|undefined
    if(keep)pts=[[a.x,a.z],...keep.map(k=>[nodes[k].x,nodes[k].z] as XZ),[b.x,b.z]]
    // A surveyed walkway that a platform stair passes under within a shaft's depth (the stair's place along its platform
    // is schematic): at a station with surveyed gates, laid round it like a schematic way (p52, 銀座 A11: the MLIT link
    // toward the A exits runs along the 日比谷線 platforms, over both of its stairs).
    if(keep&&c.realGate.size&&blocked(pts!,a.y,'unpaid',true))keep=undefined
    if(!keep){
      const base=obstaclesAt(a.y),da=outward(from),db=outward(to)
      const way=(obs:readonly Obstacle[])=>{
        const head=da?escape([a.x,a.z],da,obs,a.y):[[a.x,a.z] as XZ],tail=(db?escape([b.x,b.z],db,obs,b.y):[[b.x,b.z] as XZ]).reverse()
        const mid=route(head.at(-1)!,tail[0],obs)
        return mid&&[...head.slice(0,-1),...mid,...tail.slice(1)]
      }
      pts=way(base)
      // Never down through the mouth of a doorway laid before (p59, 銀座: the way to exit B10 ran through exit B2's doorway,
      // so walking down its middle went through that door): round the door, by as much room as there is.
      const doors=portals.filter(p=>p.zone==='unpaid'&&Math.abs(p.y-a.y)<.5)
      const into=(way:XZ[])=>doors.some(p=>way.some((q,i)=>i>0&&throughDoor(p,way[i-1],q)))
      if(pts&&into(pts)&&!blocked(pts,a.y,'unpaid'))for(const grow of [AREA.corridorHalf+.2,1.6,1,.5]){
        const round=way([...base,...doors.map(p=>{const poly=doorMouth(p,grow);return {poly,box:boxOf(poly)}})])
        if(round&&!into(round)&&!blocked(round,a.y,'unpaid')){pts=round;break}
      }
    }
    if(!pts){pts=[[a.x,a.z],[b.x,b.z]];unrouted.push(role&&'exit' in role?role.exit:from+'–'+to)}
    // A way that still runs through paid floor or a stair through this floor cannot be walked: a pair of doorways
    // instead (one off U, one at the far end), walked through like an area edge.
    const exit=role&&'exit' in role?role.exit:undefined
    if(!keep&&blocked(pts,a.y,'unpaid')){doorways(from,to,line,'unpaid',o=>o.startsWith('U:')?o.slice(2):exit?'exit:'+exit:o);return}
    layPts(from,to,pts,'unpaid',line,role)
  }
  for(const e of c.plan.exits){
    const s=exitStair.get(e.key);if(!s)continue
    const line=c.exitLine.get(e.key)!,U='U:'+line,E='E:'+e.key;if(!nodes[U])continue
    // Surveyed walkways stay; a schematic approach is laid clear of the paid areas and the stairs.
    const surveyed=surveyedWay(e.key)
    if(Math.abs(nodes[U].y-nodes[s.landing].y)>.05){unrouted.push(e.key);continue}
    lay(U,s.landing,line,{exit:e.key},surveyed)
    if(s.landing===s.foot)add('corridor',s.foot,E,AREA.corridorHalf,'unpaid',line,{exit:e.key})
  }
  // Unpaid links between lines: a spanning tree of the U nodes (same floor: a corridor; across floors: a doorway pair).
  const us=lines.filter(l=>nodes['U:'+l]),inTree=new Set(us.slice(0,1))
  while(inTree.size<us.length){
    let best:[string,string]|undefined,bd=Infinity
    for(const a of inTree)for(const b of us)if(!inTree.has(b)){
      const p=nodes['U:'+a],q=nodes['U:'+b],d=Math.hypot(p.x-q.x,p.z-q.z)+Math.abs(p.y-q.y)*20
      if(d<bd){bd=d;best=[a,b]}
    }
    if(!best)break
    const [a,b]=best;inTree.add(b)
    const p=nodes['U:'+a],q=nodes['U:'+b]
    if(Math.abs(p.y-q.y)<.05){lay('U:'+a,'U:'+b,a);continue}
    // Different concourse floors: a doorway each side (a link with its own stairs, not modelled as floor).
    doorways('U:'+a,'U:'+b,a,'unpaid',o=>o.slice(2))
  }
  // ---- Paid corridors: each platform stair's landing to its paid concourse, round the unpaid floor, the exit stairs
  // and the other platform stairs; where that cannot be done, a doorway pair (the way on to the gates).
  const unpaidAt=(y:number)=>runs.filter(r=>r.zone==='unpaid'&&r.kind!=='stair'&&Math.abs(r.a.y-y)<.05).map(r=>{const p=inflate(rect(r.a,r.b,r.half+AREA.wallOff+AREA.wallThick),AREA.clearance-AREA.wallOff-AREA.wallThick);return {poly:p,box:boxOf(p)}})
  /** Landings of each line joined to its paid concourse through a doorway pair (one pair per line where it can be). */
  const viaDoor=new Map<string,string[]>()
  /** Landings of each line already joined to its paid concourse (by corridor or doorway), in the order laid. */
  const reached=new Map<string,string[]>(),reach=(line:string,l:string)=>reached.set(line,[...(reached.get(line)??[]),l])
  // Those laid straight to their paid concourse first (at stations with surveyed gates; elsewhere in face order), so the
  // others can join one of them.
  const ways=toConcourse.filter(([,line])=>!mezz.has(line)).map(([landing,line])=>{
    const own=landing.slice(2),a=nodes[landing],K=nodes['K:'+line]
    const obs=[...exitObstacles,...unpaidAt(a.y),...runs.filter(r=>r.kind==='stair'&&r.from!==own&&r.from!=='S:'+own.replace(/^S:/,'')).map(r=>stairObstacle(r))]
    const pts=route([a.x,a.z],[K.x,K.z],obs,40)??[[a.x,a.z],[K.x,K.z]]
    return {landing,line,own,a,obs,pts,shut:blocked(pts,a.y,'paid')}
  })
  if(lines.some(l=>c.realGate.has(l)))ways.sort((p,q)=>Number(p.shut)-Number(q.shut))
  for(const {landing,line,a,pts,shut} of ways){
    if(shut){
      // Another platform stair of this line already reached: a paid corridor from this landing to that one, where one can
      // be laid, instead of a second doorway off the same concourse (two doors there stood on one spot at 銀座, one of
      // them never walked into). Only at stations with surveyed gates, where the paid concourse is the small surveyed
      // one: elsewhere as before.
      const near=(c.realGate.has(line)?reached.get(line)??[]:[]).filter(o=>Math.abs(nodes[o].y-a.y)<.05).sort((p,q)=>Math.hypot(nodes[p].x-a.x,nodes[p].z-a.z)-Math.hypot(nodes[q].x-a.x,nodes[q].z-a.z))
      const joined=near.find(o=>{
        // Straight across, or out past both landings (away from their stairs) by up to 8 m and across there.
        const b=nodes[o],back=(n:string)=>{const N=nodes['M:'+n.slice(2)]??nodes[n.slice(2)],L=nodes[n];return N?unit(L.x-N.x,L.z-N.z):[0,0] as XZ}
        const [ax,az]=back(landing),[bx,bz]=back(o)
        if(Math.hypot(b.x-a.x,b.z-a.z)>40)return false
        // Out past the landings first (a corridor across their very ends runs over the stair mouths' sides).
        for(const t of [2,4,6,8,0]){
          const way:XZ[]=t?[[a.x,a.z],[a.x+ax*t,a.z+az*t],[b.x+bx*t,b.z+bz*t],[b.x,b.z]]:[[a.x,a.z],[b.x,b.z]]
          if(blocked(way,a.y,'paid'))continue
          layPts(landing,o,way,'paid',line);return true
        }
        return false
      })
      if(joined){reach(line,landing);continue}
      // A doorway pair to this line's paid concourse; where its door there (or here) would stand on the spot of another
      // door, to a landing of this line already reached, or to another line's paid concourse on the same paid floor
      // (joined by a corridor above), whichever first keeps both doors clear of the others.
      const shared=c.realGate.has(line)?lines.filter(l=>l!==line&&c.realGate.has(l)&&runs.some(r=>r.zone==='paid'&&r.kind==='corridor'&&[r.from,r.to].sort().join()===['K:'+l,'K:'+line].sort().join())).map(l=>'K:'+l):[]
      const ends=['K:'+line,...near,...shared]
      let laid=false
      for(const end of ends){
        const nr=runs.length,np=portals.length,made=Object.keys(nodes).length
        doorways(landing,end,line,'paid',()=>line)
        const fresh=portals.slice(np),crowded=fresh.some(p=>portals.slice(0,np).some(q=>q.zone===p.zone&&Math.abs(q.y-p.y)<.5&&Math.hypot(q.x-p.x,q.z-p.z)<2*AREA.corridorHalf+.4))
        if(!crowded||end===ends.at(-1)&&ends.length===1){laid=true;if(end.startsWith('K:'))viaDoor.set(line,[...(viaDoor.get(line)??[]),landing]);break}
        // Undo: the pair's two stubs, two doors and two door nodes.
        runs.length=nr;portals.length=np;for(const k of Object.keys(nodes).slice(made))delete nodes[k]
      }
      if(!laid){doorways(landing,'K:'+line,line,'paid',()=>line);viaDoor.set(line,[...(viaDoor.get(line)??[]),landing])}
      reach(line,landing);continue
    }
    layPts(landing,'K:'+line,pts,'paid',line);reach(line,landing)
  }
  // Mezzanines (above): the landings joined by paid corridors round the stairs through that floor (nearest to the paid
  // concourse first; a doorway pair where no corridor can be laid), then one doorway pair from the landing nearest the
  // paid concourse up to it (its door there in the line's own sector of the shared floor).
  for(const [line,ym] of mezz){
    const K=nodes['K:'+line],d=(l:string)=>Math.hypot(nodes[l].x-K.x,nodes[l].z-K.z)
    const ls=toConcourse.filter(([,l])=>l===line).map(([l])=>l).sort((p,q)=>d(p)-d(q));if(!ls.length)continue
    const done=[ls[0]]
    for(const l of ls.slice(1)){
      const a=nodes[l],obs=runs.filter(r=>r.kind==='stair'&&passes(range(r),ym)).map(r=>stairObstacle(r))
      const to=[...done].sort((p,q)=>Math.hypot(nodes[p].x-a.x,nodes[p].z-a.z)-Math.hypot(nodes[q].x-a.x,nodes[q].z-a.z))[0],b=nodes[to]
      const head=escape([a.x,a.z],outward(l)!,obs,ym),tail=escape([b.x,b.z],outward(to)!,obs,ym).reverse()
      const mid=route(head.at(-1)!,tail[0],obs,40),pts=mid&&[...head.slice(0,-1),...mid,...tail.slice(1)]
      if(pts&&!blocked(pts,ym,'paid'))layPts(l,to,pts,'paid',line);else doorways(l,to,line,'paid',()=>line)
      done.push(l)
    }
    doorways(ls[0],'K:'+line,line,'paid',()=>line)
  }
  // The doorway to the public underground passages, off the unpaid concourse of `passage`'s line: the way out of U
  // that keeps clearest of the shapes already laid.
  const doorOff=(pl:string,toLine:string)=>{
  const U=nodes['U:'+pl],K=nodes['K:'+pl]
  if(U&&K){
    const shapes=runs.map(r=>({y:r.a.y,poly:rect(r.a,r.b,r.half+.4)}))
    // Paid floor of this level along the whole stub (it would be cut by it): never, where a way can be found (stations
    // with surveyed gates only; p52, 銀座: the passage door off the 銀座線 U ran onto the 日比谷線 mezzanine's door stub).
    const paidHere=!c.realGate.size?[]:runs.filter(r=>r.zone==='paid'&&r.kind!=='stair'&&Math.abs(r.a.y-U.y)<.05&&Math.abs(r.b.y-U.y)<.05).map(r=>rect(r.a,r.b,r.half+.3))
    // A stair through this floor (an exit stair at its foot, a stair passing up or down through it) never along the
    // stub (p55, 銀座 from a 丸ノ内線 train: the door off the 丸ノ内線 U was laid across exit B4's stair foot, its flight
    // rising through the passage corridor and out through the doorway's wall, seen from the 丸ノ内線 gate).
    const stairsHere=runs.filter(r=>r.kind==='stair'&&passes(range(r),U.y)).map(r=>rect(r.a,r.b,AREA.stairHalf+AREA.stairWallOff+AREA.wallThick+.3))
    // Nor across the middle of a corridor (p59, as `doorways` above).
    const across=(d:Door)=>runs.some(r=>r.kind==='corridor'&&r.zone==='unpaid'&&!(r.role&&'portal' in r.role)&&Math.abs(r.a.y-U.y)<.5&&throughDoor(d,[r.a.x,r.a.z],[r.b.x,r.b.z]))
    // Nor back over a gate line (p68, 新宿 from a 丸ノ内線 train: with some thirty corridors leaving the 丸ノ内線 U, every
    // way out met some shape, and the clearest ran back 3 m across the 丸ノ内線's own gate into its paid concourse).
    const gatesHere=Object.entries(nodes).filter(([k,n])=>k.startsWith('G:')&&Math.abs(n.y-U.y)<.5).map(([,n])=>n)
    const overGate=(ux:number,uz:number)=>gatesHere.some(g=>{const t=Math.max(0,Math.min(AREA.stub,(g.x-U.x)*ux+(g.z-U.z)*uz));return Math.hypot(U.x+ux*t-g.x,U.z+uz*t-g.z)<AREA.corridorHalf+1.5})
    const [gx,gz]=unit(U.x-K.x,U.z-K.z),base=Math.atan2(gz,gx)
    let best=base+Math.PI/2,bestScore=Infinity
    for(let k=0;k<24;k++){
      const t=base+Math.PI/2+(k%2?1:-1)*Math.ceil(k/2)*Math.PI/12,ux=Math.cos(t),uz=Math.sin(t)
      const end={x:U.x+ux*AREA.stub,z:U.z+uz*AREA.stub},tip=rect({x:U.x+ux*(AREA.corridorHalf+2.5),z:U.z+uz*(AREA.corridorHalf+2.5)},end,AREA.corridorHalf+.3)
      // Never on the spot of another door outside the gates (p52, 銀座: on the 銀座線 U's doorway to the 丸ノ内線 one).
      const crowd=!c.realGate.size?0:portals.filter(q=>q.zone==='unpaid'&&Math.abs(q.y-U.y)<.5&&Math.hypot(q.x-end.x,q.z-end.z)<2*AREA.corridorHalf+.4).length
      const whole=rect({x:U.x+ux*AREA.corridorHalf*.8,z:U.z+uz*AREA.corridorHalf*.8},{x:end.x+ux*.3,z:end.z+uz*.3},AREA.corridorHalf)
      const score=shapes.filter(s=>Math.abs(s.y-U.y)<3.5&&overlaps(s.poly,tip)).length*100+crowd*1000+(across({x:end.x,z:end.z,ux,uz})?900:0)+paidHere.filter(p=>overlaps(p,whole)).length*5000+stairsHere.filter(p=>overlaps(p,whole)).length*20000+(overGate(ux,uz)?50000:0)+Math.abs(Math.sin(t-base))*-1
      if(score<bestScore){bestScore=score;best=t}
    }
    const id=portals.length,door=node(`D:${pl}:${toLine==='passage'?'passage':'shop'}`,U.x+Math.cos(best)*AREA.stub,U.y,U.z+Math.sin(best)*AREA.stub)
    add('corridor','U:'+pl,door,AREA.corridorHalf,'unpaid',pl,{portal:id})
    portals.push({id,x:nodes[door].x,y:U.y,z:nodes[door].z,ux:Math.cos(best),uz:Math.sin(best),half:AREA.corridorHalf,zone:'unpaid',line:pl,to:-1,toLine})
  }
  }
  if(opts.passage)doorOff(opts.passage,'passage')
  for(const l of opts.shops??[])if(l!==opts.passage)doorOff(l,'shop:'+l)

  return {...finish(c,nodes,runs,portals,unrouted),turned}
}
/** Round a stair and past its far end by the clearance; back over its own landing only to just short of the
 * landing's end, where the corridor to it arrives. */
function stairObstacle(r:Run):Obstacle{
  const [ux,uz]=unit(r.b.x-r.a.x,r.b.z-r.a.z),grow=AREA.clearance-.05,h=AREA.stairHalf+AREA.stairWallOff+AREA.wallThick+grow
  const p=rect({x:r.a.x-ux*(AREA.landing-.2),z:r.a.z-uz*(AREA.landing-.2)},{x:r.b.x+ux*grow,z:r.b.z+uz*grow},h);return {poly:p,box:boxOf(p)}
}
function jointPoly(N:{x:number;z:number},h:number):XZ[]{
  const R=h/Math.cos(Math.PI/AREA.facets),poly:XZ[]=[]
  for(let k=0;k<AREA.facets;k++){const t=(k+.5)/AREA.facets*Math.PI*2;poly.push([N.x+Math.cos(t)*R,N.z+Math.sin(t)*R])}
  return poly
}
function finish(c:Complex,nodes:Record<string,V3>,runs:Run[],portals:Portal[],unrouted:string[]):Omit<AreaPlan,'turned'>{
  const shapes:Shape[]=[]
  for(const r of runs){
    const poly=rect(r.a,r.b,r.half),len=Math.hypot(r.b.x-r.a.x,r.b.z-r.a.z),[ax,az]=unit(r.b.x-r.a.x,r.b.z-r.a.z)
    const edges:Shape['edges']=[undefined,undefined,undefined,undefined]
    if(r.kind==='stair'){edges[1]='open';edges[3]='open'}
    if(r.kind==='landing')edges[1]='open'
    if(r.kind==='platform')edges.fill('open')
    if(r.to.startsWith('G:'))edges[1]='gate';if(r.from.startsWith('G:'))edges[3]='gate'
    if(r.role&&'portal' in r.role)edges[1]='portal'
    const e=r.role&&'exit' in r.role?c.exit(r.role.exit):undefined
    if(r.kind==='corridor'&&e&&!staysBelow(e)&&r.to.startsWith('E:'))edges[1]='open'
    shapes.push({id:shapes.length,kind:r.kind==='stair'?'slope':'floor',zone:r.zone,poly,y0:r.a.y,y1:r.b.y,ox:r.a.x,oz:r.a.z,ax,az,len,run:r.id,edges,slab:r.kind==='platform',shafts:[]})
  }
  // Joints at every level node where level runs meet or one ends: not at a gate (straight through), a doorway,
  // a stair mouth (the landing's slope end) or a street opening.
  const atNode=new Map<string,Run[]>()
  for(const r of runs)if(r.kind==='corridor'||r.kind==='landing')for(const n of r.kind==='landing'?[r.from]:[r.from,r.to]){const l=atNode.get(n)??[];l.push(r);atNode.set(n,l)}
  for(const [n,list] of atNode){
    if(n.startsWith('G:')||n.startsWith('D:'))continue
    const e=n.startsWith('E:')?c.exit(n.slice(2)):undefined
    if(e&&!staysBelow(e))continue
    const N=nodes[n],h=Math.max(...list.map(r=>r.half)),poly=jointPoly(N,h)
    const zone:Zone=list.every(r=>r.zone==='paid')?'paid':'unpaid'
    shapes.push({id:shapes.length,kind:'floor',zone,poly,y0:N.y,y1:N.y,ox:N.x,oz:N.z,ax:1,az:0,len:0,joint:n,edges:poly.map(()=>undefined),shafts:[]})
  }
  // Shafts: a stair passing through a floor of another level (not its own landing).
  for(const s of shapes)if(s.kind==='slope'){
    for(const o of shapes){
      if(o.kind!=='floor'||o.slab||!passes(s,o.y0))continue
      // Only where the stair is off the floor's level by more than a tread (its own mouth is level with it).
      let hit=false
      for(let f=0;f<=1&&!hit;f+=.05)for(const side of [-1,0,1]){
        const x=s.ox+s.ax*s.len*f-s.az*side*(AREA.stairHalf+.2),z=s.oz+s.az*s.len*f+s.ax*side*(AREA.stairHalf+.2),h=heightOf(s,x,z)-o.y0
        if(Math.abs(h)>.25&&h>-AREA.shaftBelow&&h<AREA.shaftAbove&&insidePoly(o.poly,x,z)){hit=true;break}
      }
      if(hit)o.shafts.push(s.id)
    }
  }
  const gates:Gate[]=[]
  for(const g of c.net.gates.map(String)){
    const line=g.slice(2),K=nodes['K:'+line],U=nodes['U:'+line],G=nodes[g];if(!K||!U||!G)continue
    const [ux,uz]=unit(U.x-K.x,U.z-K.z);gates.push({line,node:g,x:G.x,y:G.y,z:G.z,ux,uz,half:AREA.corridorHalf})
  }
  const walls=areaWalls(shapes)
  const stairTops:AreaPlan['stairTops']={},exitTops:AreaPlan['exitTops']={}
  for(const r of runs){
    if(r.kind!=='stair')continue
    const [ux,uz]=unit(r.b.x-r.a.x,r.b.z-r.a.z),run=Math.hypot(r.b.x-r.a.x,r.b.z-r.a.z)
    if(r.role&&'platform' in r.role)for(const f of r.role.platform)stairTops[f]={x:r.a.x,y:r.a.y,z:r.a.z,ux,uz,run,line:r.line!}
    if(r.role&&'exit' in r.role){const e=c.exit(r.role.exit)!;exitTops[r.role.exit]={x:r.b.x,y:r.b.y,z:r.b.z,ux:-ux,uz:-uz,street:e.connects==='street',below:false,line:r.line!}}
  }
  for(const r of runs)if(r.kind==='corridor'&&r.role&&'exit' in r.role&&r.to.startsWith('E:')){
    const e=c.exit(r.role.exit)!,[ux,uz]=unit(r.a.x-r.b.x,r.a.z-r.b.z)
    exitTops[r.role.exit]={x:r.b.x,y:r.b.y,z:r.b.z,ux,uz,street:e.connects==='street'&&!staysBelow(e),below:staysBelow(e),line:r.line!}
  }
  return {station:c.plan.station,runs,shapes,gates,portals,walls,nodes,stairTops,exitTops,unrouted}
}
/** Do two convex polygons overlap (separating axis)? */
export function overlaps(a:readonly XZ[],b:readonly XZ[]){
  for(const poly of [a,b])for(let i=0;i<poly.length;i++){
    const [x0,z0]=poly[i],[x1,z1]=poly[(i+1)%poly.length],nx=z0-z1,nz=x1-x0
    let amin=Infinity,amax=-Infinity,bmin=Infinity,bmax=-Infinity
    for(const [x,z] of a){const d=x*nx+z*nz;amin=Math.min(amin,d);amax=Math.max(amax,d)}
    for(const [x,z] of b){const d=x*nx+z*nz;bmin=Math.min(bmin,d);bmax=Math.max(bmax,d)}
    if(amax<=bmin+1e-6||bmax<=amin+1e-6)return false
  }
  return true
}
/** The plan rectangle of a slope's shaft (its stair with its walls). */
export const shaftPoly=(s:Shape)=>rect({x:s.ox,z:s.oz},{x:s.ox+s.ax*s.len,z:s.oz+s.az*s.len},AREA.stairHalf+AREA.stairWallOff+AREA.wallThick/2)
const sameLevel=(s:Shape,o:Shape)=>o.kind==='floor'&&s.kind==='floor'&&Math.abs(o.y0-s.y0)<.05
/** Walls, fare fences and shaft walls. Each floor's edges, less the parts inside another floor of its level: a paid
 * edge inside unpaid floor is a fence; an unpaid edge inside paid floor is dropped (the paid side's fence stands
 * there). A stair keeps its two long sides. Round each shaft, its edges inside the floor it passes through. */
export function areaWalls(shapes:readonly Shape[]):WallSeg[]{
  const out:WallSeg[]=[]
  const CELL=8,grid=new Map<string,number[]>()
  const cells=(poly:readonly XZ[])=>{const [x0,z0,x1,z1]=boxOf(poly),k:string[]=[]
    for(let i=Math.floor(x0/CELL);i<=Math.floor(x1/CELL);i++)for(let j=Math.floor(z0/CELL);j<=Math.floor(z1/CELL);j++)k.push(i+','+j);return k}
  for(const s of shapes)for(const k of cells(s.poly)){const l=grid.get(k)??[];l.push(s.id);grid.set(k,l)}
  const near=(poly:readonly XZ[],self:number)=>{const ids=new Set<number>();for(const k of cells(poly))for(const id of grid.get(k)??[])if(id!==self)ids.add(id);return ids}
  for(const s of shapes){
    if(s.slab)continue
    const n=s.poly.length
    for(let i=0;i<n;i++){
      if(s.edges[i])continue
      const p=s.poly[i],q=s.poly[(i+1)%n]
      if(Math.hypot(q[0]-p[0],q[1]-p[1])<1e-3)continue
      if(s.kind==='slope'){out.push({a:p,b:q,y:Math.min(s.y0,s.y1),zone:s.zone,kind:'wall',shape:s.id});continue}
      const around=near([p,q],s.id)
      let keep:[number,number][]=[[0,1]]
      for(const id of around){const o=shapes[id];if(!sameLevel(s,o)||(o.zone!==s.zone&&!o.slab))continue;const t=clipInside(o.poly,p,q);if(t)keep=subtract(keep,t)}
      // A stair's first tread where it leaves this floor (a joint just over its mouth): open, not a wall.
      for(const id of around){const o=shapes[id];if(o.kind!=='slope')continue;const t=clipInside(o.poly,p,q);if(!t)continue
        const m=(t[0]+t[1])/2,h=heightOf(o,p[0]+(q[0]-p[0])*m,p[1]+(q[1]-p[1])*m);if(Math.abs(h-s.y0)<.3)keep=subtract(keep,t)}
      // An edge lying along a stair's mouth (a side passage's long side, p61: 上野 exit 6 was half walled off): open there.
      const len=Math.hypot(q[0]-p[0],q[1]-p[1]),ex=(q[0]-p[0])/len,ez=(q[1]-p[1])/len,NUDGE=.03
      for(const id of around){const o=shapes[id];if(o.kind!=='slope'||Math.abs(ex*o.ax+ez*o.az)>.02)continue
        const p1:XZ=[p[0]+ez*NUDGE,p[1]-ex*NUDGE],q1:XZ=[q[0]+ez*NUDGE,q[1]-ex*NUDGE],t=clipInside(o.poly,p1,q1);if(!t)continue
        const m=(t[0]+t[1])/2;if(Math.abs(heightOf(o,p1[0]+(q1[0]-p1[0])*m,p1[1]+(q1[1]-p1[1])*m)-s.y0)<.1)keep=subtract(keep,t)}
      const fence:[number,number][]=[]
      for(const id of around){
        const o=shapes[id];if(!sameLevel(s,o)||o.zone===s.zone||o.slab)continue
        const t=clipInside(o.poly,p,q);if(!t)continue
        if(s.zone==='paid')for(const [a,b] of keep){const x=Math.max(a,t[0]),y=Math.min(b,t[1]);if(y-x>1e-6)fence.push([x,y])}
        keep=subtract(keep,t)
      }
      fence.sort((a,b)=>a[0]-b[0]);const merged:[number,number][]=[]
      for(const f of fence){const l=merged.at(-1);if(l&&f[0]<=l[1]+1e-6)l[1]=Math.max(l[1],f[1]);else merged.push([...f])}
      const at=(t:number):XZ=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]
      for(const [a,b] of keep)if(b-a>1e-4)out.push({a:at(a),b:at(b),y:s.y0,zone:s.zone,kind:'wall',shape:s.id})
      for(const [a,b] of merged)if(b-a>1e-4)out.push({a:at(a),b:at(b),y:s.y0,zone:s.zone,kind:'fence',shape:s.id})
    }
  }
  // Shaft walls: each shaft rectangle's edges, where they cross floor that the shaft passes through, at that floor.
  const byLevel=new Map<string,{slope:Shape;y:number}>()
  for(const o of shapes)for(const id of o.shafts){const k=id+':'+o.y0.toFixed(2);if(!byLevel.has(k))byLevel.set(k,{slope:shapes[id],y:o.y0})}
  for(const {slope,y} of byLevel.values()){
    const poly=shaftPoly(slope),floors=shapes.filter(o=>o.kind==='floor'&&!o.slab&&Math.abs(o.y0-y)<.05&&o.shafts.includes(slope.id))
    for(let i=0;i<4;i++){
      const p=poly[i],q=poly[(i+1)%4]
      // The stair's own ends are open where it is level with this floor (its mouth); otherwise closed.
      const mid:XZ=[(p[0]+q[0])/2,(p[1]+q[1])/2],hm=heightOf(slope,mid[0],mid[1])-y
      if((i===1||i===3)&&Math.abs(hm)<.3)continue
      let parts:[number,number][]=[]
      for(const o of floors){const t=clipInside(o.poly,p,q,-1e-4);if(t)parts.push(t)}
      parts.sort((a,b)=>a[0]-b[0]);const merged:[number,number][]=[]
      for(const f of parts){const l=merged.at(-1);if(l&&f[0]<=l[1]+1e-6)l[1]=Math.max(l[1],f[1]);else merged.push([...f])}
      const at=(t:number):XZ=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]
      for(const [a,b] of merged)if(b-a>1e-3)out.push({a:at(a),b:at(b),y,zone:slope.zone,kind:'shaft',shape:slope.id})
    }
  }
  return out
}
