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
export function buildArea(c:Complex):AreaPlan{
  const nodes:Record<string,V3>={}
  for(const [id,[x,z,f]] of Object.entries(c.net.nodes))if(!/^[XY]:/.test(id))nodes[id]={x,y:f*4,z}
  const runs:Run[]=[],portals:Portal[]=[],unrouted:string[]=[]
  const add=(kind:RunKind,from:string,to:string,half:number,zone:Zone,line?:string,role?:Run['role'])=>{
    const r:Run={id:runs.length,kind,zone,from,to,a:nodes[from],b:nodes[to],half,line,role};runs.push(r);return r}
  const node=(id:string,x:number,y:number,z:number)=>{nodes[id]={x,y,z};return id}
  const lines=c.lines,faces=c.plan.faces
  /** A stair from its level end N (landing N' = N − u·landing) to its other end; the landing run N'–N. */
  const stair=(top:string,other:string,zone:Zone,line:string,role:Run['role'])=>{
    const N=nodes[top],O=nodes[other],[ux,uz]=unit(O.x-N.x,O.z-N.z),landing=node('L:'+top,N.x-ux*AREA.landing,N.y,N.z-uz*AREA.landing)
    add('landing',landing,top,AREA.stairHalf,zone,line);add('stair',top,other,AREA.stairHalf,zone,line,role)
    return landing
  }
  // Exit stairs and their landings, as placed (complex.ts): a platform stair keeps clear of them.
  const exitRects:XZ[][]=[]
  for(const e of c.plan.exits){
    const E=nodes['E:'+e.key],F=nodes['F:'+e.key];if(!E||!F||Math.abs(E.y-F.y)<.05)continue
    const [ux,uz]=unit(E.x-F.x,E.z-F.z);exitRects.push(rect({x:F.x-ux*(AREA.landing+2.3),z:F.z-uz*(AREA.landing+2.3)},E,AREA.stairHalf+1.2))
  }
  const placed:XZ[][]=[]
  const exitObstacles:Obstacle[]=exitRects.map(r=>{const p=inflate(r,AREA.clearance-1.2);return {poly:p,box:boxOf(p)}})
  let seq=0
  const layPaid=(from:string,to:string,line:string,role?:Run['role'],obs:Obstacle[]=exitObstacles)=>{
    const a=nodes[from],b=nodes[to],pts=route([a.x,a.z],[b.x,b.z],obs,40)??[[a.x,a.z],[b.x,b.z]]
    let prev=from
    for(let i=1;i<pts.length;i++){
      const id=i===pts.length-1?to:node('R:'+(seq++),pts[i][0],a.y,pts[i][1])
      if(Math.hypot(nodes[id].x-nodes[prev].x,nodes[id].z-nodes[prev].z)<.05){prev=id;continue}
      add('corridor',prev,id,AREA.corridorHalf,'paid',line,role);prev=id
    }
  }
  const toConcourse:[string,string][]=[]
  // ---- Paid side of every line.
  for(const line of lines){
    for(const f of faces.filter(f=>f.line===line)){
      const P='P:'+f.id,S='S:'+f.id
      if(!nodes[P]||!nodes[S])continue
      // The platform stair's place along the platform is schematic (complex.ts: at the stop's centre): slide it
      // along the platform, up to 30 m, to the nearest place clear of the exit stairs and the stairs placed so far.
      {
        const p0=nodes[P],s0=nodes[S],[ux,uz]=unit(s0.x-p0.x,s0.z-p0.z)
        let best=0,bestHits=Infinity
        const K=nodes['K:'+line],G=nodes['G:'+line],[kx,kz]=G&&K?unit(G.x-K.x,G.z-K.z):[0,0]
        for(const t of [0,6,-6,12,-12,18,-18,24,-24,30,-30]){
          const a={x:s0.x+f.ax*t+ux*(AREA.landing+.5),z:s0.z+f.az*t+uz*(AREA.landing+.5)},b={x:p0.x+f.ax*t,z:p0.z+f.az*t},poly=rect(a,b,AREA.stairHalf+.6)
          // Never past the paid concourse toward the gate (its corridor would then run back across the gate).
          if(t&&K&&((a.x-K.x)*kx+(a.z-K.z)*kz>-1||(b.x-K.x)*kx+(b.z-K.z)*kz>-1))continue
          const hits=[...exitRects,...placed].filter(o=>overlaps(o,poly)).length
          if(hits<bestHits){bestHits=hits;best=t;if(!hits)break}
        }
        nodes[P]={x:p0.x+f.ax*best,y:p0.y,z:p0.z+f.az*best};nodes[S]={x:s0.x+f.ax*best,y:s0.y,z:s0.z+f.az*best}
        placed.push(rect({x:nodes[S].x+ux*(AREA.landing+.5),z:nodes[S].z+uz*(AREA.landing+.5)},nodes[P],AREA.stairHalf+.6))
      }
      const landing=stair(S,P,'paid',line,{platform:[f.id]})
      toConcourse.push([landing,line])
      // The bottom landing on the platform, beyond the stair's platform end.
      const p=nodes[P],s=nodes[S],[ux,uz]=unit(p.x-s.x,p.z-s.z)
      node('Q:'+f.id,p.x+ux*AREA.platformLanding,p.y,p.z+uz*AREA.platformLanding)
      add('platform',P,'Q:'+f.id,AREA.stairHalf+.5,'paid',line,{platform:[f.id]})
    }
    if(nodes['G:'+line]){add('corridor','K:'+line,'G:'+line,AREA.corridorHalf,'paid',line,{gate:line});add('corridor','G:'+line,'U:'+line,AREA.corridorHalf,'unpaid',line,{gate:line})}
  }
  // Each platform stair's landing to its paid concourse, round the exit stairs (with their landings) and the
  // other platform stairs where it can.
  for(const [landing,line] of toConcourse){
    const own=landing.slice(2),obs=[...exitObstacles,...runs.filter(r=>r.kind==='stair'&&r.from!==own).map(r=>stairObstacle(r))]
    layPaid(landing,'K:'+line,line,undefined,obs)
  }
  // Paid links between lines (in-gate transfers: K–K, or a platform-level link): a transfer passage doorway each way.
  const paidPairs=new Set<string>()
  for(const l of c.plan.links){
    if(!l.paid)continue
    const a=c.face(l.a),b=c.face(l.b);if(!a||!b||a.line===b.line)continue
    paidPairs.add([a.line,b.line].sort().join('|'))
  }
  const paidShapes=()=>runs.filter(r=>r.zone==='paid')
  const stairPolys=()=>runs.filter(r=>r.kind==='stair').map(r=>({r,poly:rect(r.a,r.b,AREA.stairHalf+AREA.stairWallOff+AREA.wallThick)}))
  // Exit stairs first (fixed by the exits): they and other lines' paid areas are what a stub keeps clear of.
  const exitStair=new Map<string,{landing:string;foot:string}>()
  for(const e of c.plan.exits){
    const E='E:'+e.key,F='F:'+e.key,line=c.exitLine.get(e.key)!
    if(!nodes[E]||!nodes[F])continue
    if(Math.abs(nodes[E].y-nodes[F].y)>.05)exitStair.set(e.key,{landing:stair(F,E,'unpaid',line,{exit:e.key}),foot:F})
    else exitStair.set(e.key,{landing:F,foot:F})
  }
  const runPoly=(r:Run)=>rect(r.a,r.b,r.half+AREA.wallOff+AREA.wallThick)
  const linePaid=(line:string)=>hull(paidShapes().filter(r=>r.line===line&&r.kind!=='platform').flatMap(r=>r.kind==='stair'?runPoly(r):runPoly(r)).concat(jointPoly(nodes['K:'+line],AREA.corridorHalf+AREA.wallOff+AREA.wallThick)))
  for(const pair of paidPairs){
    const [A,B]=pair.split('|'),KA=nodes['K:'+A],KB=nodes['K:'+B];if(!KA||!KB)continue
    const ids:number[]=[]
    for(const [line,K,O,toLine] of [[A,KA,KB,B],[B,KB,KA,A]] as const){
      // The stub leaves K toward the other line, turned as little as needed to keep clear of other lines' paid
      // areas, exit stairs and the stubs already laid at this K; at least 50° from this line's own runs at K.
      const own=runs.filter(r=>r.line===line&&(r.from==='K:'+line||r.to==='K:'+line)).map(r=>{const o=r.from==='K:'+line?r.b:r.a;return Math.atan2(o.z-K.z,o.x-K.x)})
      const others=lines.filter(l=>l!==line).map(linePaid).filter(p=>p.length>=3).map(p=>inflate(p,AREA.clearance))
      const stairs=[...stairPolys().filter(s=>s.r.line!==line&&passes(s.r.a.y<s.r.b.y?{y0:s.r.a.y,y1:s.r.b.y}:{y0:s.r.b.y,y1:s.r.a.y},K.y)).map(s=>inflate(s.poly,AREA.clearance)),...exitObstacles.map(o=>o.poly)]
      const base=Math.atan2(O.z-K.z,O.x-K.x),gap=(a:number,b:number)=>Math.abs(((a-b+Math.PI*3)%(Math.PI*2))-Math.PI)
      let best=base,bestScore=Infinity
      for(let k=0;k<24;k++){
        const t=base+(k%2?1:-1)*Math.ceil(k/2)*Math.PI/12
        if(own.some(o=>gap(o,t)<Math.PI*50/180))continue
        const end={x:K.x+Math.cos(t)*AREA.stub,z:K.z+Math.sin(t)*AREA.stub},poly=rect(K,end,AREA.corridorHalf)
        const hits=[...others,...stairs].filter(o=>poly.some(p=>insidePoly(o,p[0],p[1]))||insidePoly(o,end.x,end.z)).length
        const score=hits*1000+gap(t,base);if(score<bestScore){bestScore=score;best=t}
      }
      const id=portals.length,door=node(`D:${line}:${toLine}`,K.x+Math.cos(best)*AREA.stub,K.y,K.z+Math.sin(best)*AREA.stub)
      add('corridor','K:'+line,door,AREA.corridorHalf,'paid',line,{portal:id})
      portals.push({id,x:nodes[door].x,y:K.y,z:nodes[door].z,ux:Math.cos(best),uz:Math.sin(best),half:AREA.corridorHalf,zone:'paid',line,to:-1,toLine})
      ids.push(id)
    }
    portals[ids[0]].to=ids[1];portals[ids[1]].to=ids[0]
  }
  // ---- Unpaid corridors, laid clear of every paid area and every stair through their floor.
  const obstaclesAt=(y:number)=>{
    const out:Obstacle[]=[]
    for(const line of lines){if(Math.abs((nodes['K:'+line]?.y??NaN)-y)>.05)continue;const p=inflate(linePaid(line),AREA.clearance-AREA.wallOff-AREA.wallThick);out.push({poly:p,box:boxOf(p)})}
    for(const {r} of stairPolys())if(passes(r.a.y<r.b.y?{y0:r.a.y,y1:r.b.y}:{y0:r.b.y,y1:r.a.y},y))out.push(stairObstacle(r))
    return out
  }
  /** Out of the obstacles from `p` along `dir` (up to 40 m): the corridor leaves a node that stands in one (U next to
   * its own paid area, a landing beside another stair) straight along that direction first. */
  const escape=(p:XZ,dir:XZ,obs:readonly Obstacle[]):XZ[]=>{
    if(!obs.some(o=>insidePoly(o.poly,p[0],p[1],-1e-3)))return [p]
    for(let t=.5;t<=40;t+=.5){const q:XZ=[p[0]+dir[0]*t,p[1]+dir[1]*t];if(!obs.some(o=>insidePoly(o.poly,q[0],q[1],-1e-3)))return [p,q]}
    return [p]
  }
  /** Direction a corridor leaves node `id` by: U along its gate (away from K), a landing end away from its stair. */
  const outward=(id:string):XZ|undefined=>{
    if(id.startsWith('U:')){const K=nodes['K:'+id.slice(2)],U=nodes[id];return K&&unit(U.x-K.x,U.z-K.z)}
    if(id.startsWith('L:')){const N=nodes[id.slice(2)],L=nodes[id];return N&&unit(L.x-N.x,L.z-N.z)}
  }
  const lay=(from:string,to:string,line:string,role?:Run['role'],keep?:string[])=>{
    const a=nodes[from],b=nodes[to]
    let pts:XZ[]|undefined
    if(keep)pts=[[a.x,a.z],...keep.map(k=>[nodes[k].x,nodes[k].z] as XZ),[b.x,b.z]]
    else{
      const obs=obstaclesAt(a.y),da=outward(from),db=outward(to)
      const head=da?escape([a.x,a.z],da,obs):[[a.x,a.z] as XZ],tail=(db?escape([b.x,b.z],db,obs):[[b.x,b.z] as XZ]).reverse()
      const mid=route(head.at(-1)!,tail[0],obs)
      pts=mid&&[...head.slice(0,-1),...mid,...tail.slice(1)]
    }
    if(!pts){pts=[[a.x,a.z],[b.x,b.z]];unrouted.push(role&&'exit' in role?role.exit:from+'–'+to)}
    let prev=from
    for(let i=1;i<pts.length;i++){
      const id=i===pts.length-1?to:node('R:'+(seq++),pts[i][0],a.y,pts[i][1])
      if(Math.hypot(nodes[id].x-nodes[prev].x,nodes[id].z-nodes[prev].z)<.05){prev=id;continue}
      add('corridor',prev,id,AREA.corridorHalf,'unpaid',line,role);prev=id
    }
  }
  for(const e of c.plan.exits){
    const s=exitStair.get(e.key);if(!s)continue
    const line=c.exitLine.get(e.key)!,U='U:'+line,E='E:'+e.key;if(!nodes[U])continue
    // Surveyed walkways stay; a schematic approach is laid clear of the paid areas and the stairs.
    const surveyed=c.realRoute.has(e.key)?Object.keys(nodes).filter(k=>k.startsWith(`A:${e.key}:`)).sort((p,q)=>Number(p.split(':').at(-1))-Number(q.split(':').at(-1))):undefined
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
    const ids:number[]=[]
    for(const [line,P,Q,toLine] of [[a,p,q,b],[b,q,p,a]] as const){
      const [ux,uz]=unit(Q.x-P.x,Q.z-P.z),id=portals.length,door=node(`D:${line}:${toLine}:u`,P.x+ux*AREA.stub,P.y,P.z+uz*AREA.stub)
      add('corridor','U:'+line,door,AREA.corridorHalf,'unpaid',line,{portal:id})
      portals.push({id,x:nodes[door].x,y:P.y,z:nodes[door].z,ux,uz,half:AREA.corridorHalf,zone:'unpaid',line,to:-1,toLine});ids.push(id)
    }
    portals[ids[0]].to=ids[1];portals[ids[1]].to=ids[0]
  }
  return finish(c,nodes,runs,portals,unrouted)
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
function finish(c:Complex,nodes:Record<string,V3>,runs:Run[],portals:Portal[],unrouted:string[]):AreaPlan{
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
