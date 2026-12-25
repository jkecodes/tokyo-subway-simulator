import {GuidedWalk,walkGraph,type Graph,type WalkNet,type WalkNode} from './guided-walk.ts'
import type {RealExit} from './exits.ts'
import {concourseSurveys,type ConcourseSurvey} from './concourse-surveys.generated.ts'

/** A generic station complex: the platforms ("faces") of every line that stops at one named
 * station, its real exits, and the walks between them. Shared by every station that has no
 * hand-built model (Shibuya and Kanda keep theirs).
 *
 * What is sourced and what is schematic (docs/stations/exits-system.md):
 * - Face positions are the game's own track geometry at the stop; exit positions are the exit
 *   survey (docs/stations/exits/exits.csv) or the OSM entrance atlas.
 * - Floors, corridor routes, stair positions, gate positions and widths are schematic. A route
 *   always ends exactly at the real exit position.
 * - Paid/unpaid: a link from the transfer survey or a sourced complex route decides; with no
 *   source, a transfer goes out through one line's gate and in through the other's (labelled
 *   schematic, since the real station may have a paid connection or a transfer gate). */
export interface Face{
  /** Unique within the complex: `${line}${heading>0?'+':'-'}`. */
  id:string;line:string;code:string;dir:1|-1
  /** +1 when the train runs toward higher station numbers of its own line. */
  heading:1|-1
  towards:string;x:number;z:number
  /** A loop line (first and last stop are the same station): both directions end at the same name. */
  loop?:boolean
  /** Platform side of the track (the stop's own `side`): the track lies at side × (az, −ax) from (x, z). */
  side:1|-1
  /** Unit vector along the track in the direction of travel. */
  ax:number;az:number
  /** Schematic floor of the platform (y = floor × 4 m) and of this line's concourse. */
  floor:number;concourse:number
}
export type LinkKind='cross'|'stairs'|'concourse'
export interface Link{a:string;b:string;paid:boolean;kind:LinkKind;summary?:string;source:string;confidence:'high'|'medium'|'low';schematic:boolean}
/** A link the HUD labels unverified: a low-confidence row (rule default, unchecked) or a survey note asking to verify. */
export const unverified=(l:Link)=>l.confidence==='low'||/\bverify\b/i.test(l.summary??'')
export interface ComplexPlan{station:string;faces:Face[];exits:RealExit[];links:Link[];inward?:Record<string,[number,number]>}
/** Floors from rail height above (+) or below (−) the ground, in metres. */
export function floorsFor(relative:number){
  if(relative< -2)return {floor:Math.min(-2,Math.round(relative/4)),concourse:-1}
  if(relative>2)return {floor:Math.max(1,Math.round(relative/4)),concourse:0}
  return {floor:0,concourse:1}
}
/** Stair or escalator run for a change of `floors` (4 m each), metres. */
const runFor=(floors:number)=>Math.max(6,Math.abs(floors)*4*1.8)
const unit=(x:number,z:number):[number,number]=>{const l=Math.hypot(x,z);return l>1e-6?[x/l,z/l]:[1,0]}
/** Shortest walk over the surveyed network from near `a` to near `b`, both within SNAP of it;
 * undefined when either end is off the network or the two ends are not connected. Collinear
 * vertices (within 0.4 m) are dropped so the corridor is drawn in straight runs. */
const SNAP=30
export function surveyRoute(s:ConcourseSurvey,a:[number,number],b:[number,number]):[number,number][]|undefined{
  const {pts,edges}=s.net;if(!pts.length)return
  const nearest=(p:[number,number])=>{let bi=-1,bd=SNAP;pts.forEach((q,i)=>{const d=Math.hypot(q[0]-p[0],q[1]-p[1]);if(d<bd){bd=d;bi=i}});return bi}
  const from=nearest(a),to=nearest(b);if(from<0||to<0)return
  const adj=pts.map(()=>[] as number[]);for(const [p,q] of edges){adj[p].push(q);adj[q].push(p)}
  const dist=pts.map(()=>Infinity),prev=pts.map(()=>-1),done=pts.map(()=>false);dist[from]=0
  // The start may join a walkway part-way along it: where the nearest point of a link is over 1 m nearer than the
  // nearest node, the walk joins there and goes either way along that link (p52: the 丸ノ内線 gate lane at 銀座 opens
  // beside the passage, 4.8 m from its junction; snapped to the junction, the walk went back past the gate).
  let join:[number,number]|undefined
  {
    const nd=Math.hypot(pts[from][0]-a[0],pts[from][1]-a[1]);let bd=nd-1,be:[number,number,number,number]|undefined
    for(const [p,q] of edges){
      const [px,pz]=pts[p],[qx,qz]=pts[q],dx=qx-px,dz=qz-pz,l2=dx*dx+dz*dz;if(l2<1e-9)continue
      const t=((a[0]-px)*dx+(a[1]-pz)*dz)/l2;if(t<=.02||t>=.98)continue
      const x=px+dx*t,z=pz+dz*t,d=Math.hypot(x-a[0],z-a[1]);if(d<bd){bd=d;be=[p,q,x,z]}
    }
    if(be){const [p,q,x,z]=be;join=[x,z];dist[from]=Infinity;dist[p]=Math.hypot(pts[p][0]-x,pts[p][1]-z);dist[q]=Math.hypot(pts[q][0]-x,pts[q][1]-z)}
  }
  for(;;){
    let v=-1;for(let i=0;i<pts.length;i++)if(!done[i]&&dist[i]<Infinity&&(v<0||dist[i]<dist[v]))v=i
    if(v<0||v===to)break;done[v]=true
    for(const w of adj[v]){const d=dist[v]+Math.hypot(pts[w][0]-pts[v][0],pts[w][1]-pts[v][1]);if(d<dist[w]){dist[w]=d;prev[w]=v}}
  }
  if(dist[to]===Infinity)return
  const path:[number,number][]=[];for(let v=to;v>=0;v=prev[v])path.unshift(pts[v])
  if(join)path.unshift(join)
  const out:[number,number][]=[]
  for(const p of path){
    const n=out.length
    if(n>=2){const [ax,az]=out[n-2],[bx,bz]=out[n-1],l=Math.hypot(p[0]-ax,p[1]-az)||1;if(Math.abs((bx-ax)*(p[1]-az)-(bz-az)*(p[0]-ax))/l<.4){out[n-1]=p;continue}}
    if(n&&Math.hypot(p[0]-out[n-1][0],p[1]-out[n-1][1])<1)continue
    out.push(p)
  }
  return out
}
/** Plan distance from (x, z) to the segment a–b. */
function segmentDistance(a:readonly number[],b:readonly number[],x:number,z:number){
  const dx=b[0]-a[0],dz=b[1]-a[1],l2=dx*dx+dz*dz,t=l2>1e-12?Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/l2)):0
  return Math.hypot(a[0]+dx*t-x,a[1]+dz*t-z)
}
/** Spacing (m) of the gate lines of lines that share one surveyed gate: a 4.4 m corridor with its walls each. */
export const GATE_LANE=4.8
/** Unit plan direction from a surveyed gate to the unpaid side (and the link's length), where the gate is a node of the survey network (within
 * 0.5 m) with exactly one link, to a node within 10 m: the walkway network holds the unpaid side only, so that link
 * leaves the gate on it. Undefined otherwise (the caller then faces the paid side toward the line's platforms). */
export function gateOut(s:ConcourseSurvey,g:{x:number;z:number}):[number,number,number]|undefined{
  let at=-1,bd=.5;s.net.pts.forEach((p,i)=>{const d=Math.hypot(p[0]-g.x,p[1]-g.z);if(d<bd){bd=d;at=i}});if(at<0)return
  const links=s.net.edges.filter(e=>e[0]===at||e[1]===at);if(links.length!==1)return
  const q=s.net.pts[links[0][0]===at?links[0][1]:links[0][0]],l=Math.hypot(q[0]-g.x,q[1]-g.z)
  return l>.5&&l<10?[(q[0]-g.x)/l,(q[1]-g.z)/l,l]:undefined
}
/** A plan polyline with its loops cut out: wherever a segment crosses (or comes within `reach` of crossing,
 * past either end) a segment two or more before it, the stretch between is replaced by the crossing point.
 * Ends stay. The MLIT walkway centre lines fold at a switchback stair or a landing (several links at one
 * level once flattened to the concourse floor); followed as they are, a corridor crossed its own earlier
 * run there (p52: 銀座 C5 and C7 along the surveyed walkways). Points then closer than `min` merge. */
export function untangle(pts:readonly XZ[],reach=.3,min=.5):XZ[]{
  let out=pts.map(p=>[p[0],p[1]] as XZ)
  for(let guard=0;guard<pts.length;guard++){
    let cut:{i:number;j:number;x:XZ}|undefined
    for(let i=0;i<out.length-1&&!cut;i++){
      const [ax,az]=out[i],[bx,bz]=out[i+1],dx=bx-ax,dz=bz-az,l=Math.hypot(dx,dz);if(l<1e-9)continue
      for(let j=out.length-2;j>=i+2;j--){
        const [cx,cz]=out[j],[ex,ez]=out[j+1],qx=ex-cx,qz=ez-cz,den=dx*qz-dz*qx;if(Math.abs(den)<1e-9)continue
        const t=((cx-ax)*qz-(cz-az)*qx)/den,s=((cx-ax)*dz-(cz-az)*dx)/den
        if(t>=-reach/l&&t<=1+reach/l&&s>=0&&s<=1){cut={i,j,x:[ax+dx*t,az+dz*t]};break}
      }
    }
    if(!cut)break
    out=[...out.slice(0,cut.i+1),cut.x,...out.slice(cut.j+1)]
  }
  const ends=out.length-1
  return out.filter((p,i,a)=>i===0||i===ends||(Math.hypot(p[0]-a[i-1][0],p[1]-a[i-1][1])>=min&&Math.hypot(p[0]-a[ends][0],p[1]-a[ends][1])>=min))
}
/** Plan half-widths (m) of a corridor and of an exit stair with their walls (guided-view.ts: 4.4 m corridor,
 * walls at ±2.27; 2.6 m stair, walls at ±1.42). */
const CORRIDOR_HALF=2.27,STAIR_HALF=1.42
/** Within this walk distance of each other a corridor and the stair belong to the turn into the stair (walk
 * clearance and corridor joints shape that corner); farther apart along the walk they must not meet. */
const TURN_REACH=6
export type XZ=[number,number]
/** Does the approach to an exit stair keep clear of the stair itself? `walk`: plan polyline of the level
 * corridors in walking order (the line's concourse K, its gate G, the unpaid concourse U, …), ending at the
 * stair foot (level `y`); `branches`: platform stair tops S that join the walk at its first point. The last leg
 * must come into the foot from behind or from the side (a turn of at most ~100°, never back from under the stair);
 * and no corridor point and stair point more than TURN_REACH apart along the walk may come within CORRIDOR_HALF + STAIR_HALF of
 * each other in plan where their volumes overlap in height (corridor y−0.2…y+3.2, stair tread−0.3…tread+3.5):
 * a stair that doubles back over, beside or across the corridor that led to it (銀座 C4, 大手町 D3). */
export function exitApproachClear(walk:XZ[],stair:{foot:XZ;top:XZ;y0:number;y1:number;inward:XZ},y:number,branches:XZ[]=[]){
  const n=walk.length,[fx,fz]=stair.foot,[ux,uz]=stair.inward
  if(n>=2){const [px,pz]=walk[n-2],l=Math.hypot(px-fx,pz-fz);if(l>1e-6&&((px-fx)*ux+(pz-fz)*uz)/l< -.2)return false}
  // Corridor samples with their walk distance to the foot.
  const rest:number[]=new Array(n).fill(0);for(let i=n-2;i>=0;i--)rest[i]=rest[i+1]+Math.hypot(walk[i+1][0]-walk[i][0],walk[i+1][1]-walk[i][1])
  const samples:[number,number,number][]=[]
  const segment=(a:XZ,b:XZ,end:number)=>{const l=Math.hypot(b[0]-a[0],b[1]-a[1]),k=Math.max(1,Math.ceil(l/.25));for(let q=0;q<=k;q++){const t=q/k;samples.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,end+l*(1-t)])}}
  for(let i=1;i<n;i++)segment(walk[i-1],walk[i],rest[i])
  if(n)for(const b of branches)segment(b,walk[0],rest[0])
  const run=Math.hypot(stair.top[0]-fx,stair.top[1]-fz),rise=Math.abs(stair.y1-stair.y0)
  for(let s=0;s<=run+1e-9;s+=.25){
    const f=run>0?s/run:0,sx=fx+(stair.top[0]-fx)*f,sz=fz+(stair.top[1]-fz)*f,ty=stair.y0+(stair.y1-stair.y0)*f,along=Math.hypot(s,rise*f)
    if(ty-.3>=y+3.2||ty+3.5<=y-.2)continue
    for(const [x,z,d] of samples)if(d+along>TURN_REACH&&Math.hypot(x-sx,z-sz)<CORRIDOR_HALF+STAIR_HALF)return false
  }
  return true
}
/** Exit levels: these connections stay at concourse level; all others come up to the street. */
export const staysBelow=(e:RealExit)=>e.connects==='underground_mall'||e.connects==='station_concourse'
/** Straight-line reach from a line's unpaid concourse to the exits it offers (metres). */
export const EXIT_REACH=350
export class Complex{
  readonly plan:ComplexPlan;readonly net:WalkNet;readonly graph:Graph
  readonly lines:string[]
  /** Exit key → the direction from the exit into the station (unit, plan). */
  readonly inward=new Map<string,[number,number]>()
  /** Exit key → the line whose unpaid concourse the exit corridor leaves from (the nearest one). */
  readonly exitLine=new Map<string,string>()
  /** Line → its schematic concourse floor. An exit that stays below ground ends at this floor of its `exitLine`. */
  readonly concourse=new Map<string,number>()
  /** Surveyed concourse data for this station, if any (docs/stations/concourse). */
  readonly survey?:ConcourseSurvey
  /** Line → name of the real gate its walk passes (surveyed stations only). */
  readonly realGate=new Map<string,string>()
  /** Exits whose corridor follows surveyed walkways. */
  readonly realRoute=new Set<string>()
  /** Exits whose approach was laid round the stair (or whose free stair direction was turned) so that the stair
   * does not double back over, beside or across the corridor that leads to it. */
  readonly turned=new Set<string>()
  /** Exits left without a clear approach (none found, even turning a free stair): tests/corridor-joints.test.mjs
   * names each with the reason (東白楽 OSM 9910876113: the exit top within 0.8 m of the walk's start U; 銀座 B5 was one until the surveyed 中央改札 moved its U). */
  readonly selfCrossing=new Set<string>()
  constructor(plan:ComplexPlan){
    this.plan=plan
    const nodes:Record<string,WalkNode>={},edges:WalkNet['edges']=[],gates:string[]=[]
    const N=(id:string,x:number,z:number,floor:number)=>{nodes[id]=[x,z,floor];return id}
    const E=(a:string,b:string,source=1,one:0|1=0)=>edges.push([a,b,source,one])
    const lines=this.lines=[...new Set(plan.faces.map(f=>f.line))]
    const group=new Map<string,{x:number;z:number;ax:number;az:number;px:number;pz:number;concourse:number}>()
    lines.forEach((line,n)=>{
      const fs=plan.faces.filter(f=>f.line===line),first=fs[0]
      let ax=0,az=0;for(const f of fs){const s=f.ax*first.ax+f.az*first.az<0?-1:1;ax+=f.ax*s;az+=f.az*s}
      ;[ax,az]=unit(ax,az)
      const x=fs.reduce((s,f)=>s+f.x,0)/fs.length,z=fs.reduce((s,f)=>s+f.z,0)/fs.length
      // Each line's concourse sits beside the others (6 m apart) so no two nodes coincide.
      const px=-az,pz=ax,off=n*6
      group.set(line,{x:x+px*off,z:z+pz*off,ax,az,px,pz,concourse:Math.max(...fs.map(f=>f.concourse))})
      this.concourse.set(line,group.get(line)!.concourse)
    })
    for(const f of plan.faces){
      const g=group.get(f.line)!,run=runFor(f.concourse-f.floor)
      N('P:'+f.id,f.x,f.z,f.floor)
      // The stair leaves the platform toward the line's concourse end (along +axis of the group).
      N('S:'+f.id,f.x+g.ax*run,f.z+g.az*run,g.concourse)
      E('P:'+f.id,'S:'+f.id);E('S:'+f.id,'K:'+f.line)
    }
    const survey=this.survey=concourseSurveys[plan.station]
    for(const [line,g] of group){
      const reach=Math.max(...plan.faces.filter(f=>f.line===line).map(f=>runFor(f.concourse-f.floor)))
      const real=survey?.gates[line]
      if(real){
        // Surveyed gate (docs/stations/concourse): the paid side faces the line's platforms.
        const fs=plan.faces.filter(f=>f.line===line),cx=fs.reduce((s,f)=>s+f.x,0)/fs.length,cz=fs.reduce((s,f)=>s+f.z,0)/fs.length
        // Where the gate node ends the surveyed walkway network (MLIT links: the public, unpaid walkways), its one link
        // leaves on the unpaid side. Lines sharing a gate then all pass it the same way; before, each line's paid side faced
        // its own platforms, so at 銀座 (then all three lines on one 中央改札 point) 銀座線 went through it westward and
        // 丸ノ内線 and 日比谷線 eastward, one line's unpaid concourse on another's paid side (p52). 銀座 now gives each line
        // its own surveyed 中央改札 gate point (scripts/stations/build-concourse-surveys.mjs).
        // U then stands on that link (at most 4 m out), so the walk does not go past the junction and back.
        const out=gateOut(survey!,real),[dx,dz]=out??unit(real.x-cx,real.z-cz),reach=Math.min(4,out?.[2]??4)
        // Lines that leave through the same surveyed gate onto its walkway link each get their own stretch of its gate line,
        // GATE_LANE apart, one gate node per line, never two on one spot (the free-walk area tells gate lines apart by
        // place). The surveyed gate is the first lane; the others follow on along the gate line to the side where the
        // walkways keep clear of it, in the order the lines' platforms lie along it (秋葉原: the JR lines on one 中央改札
        // point). Lanes past the first are not in any source: schematic, and they can land on real walkways (they did at
        // 銀座, which is why it no longer shares one point).
        let px=-dz,pz=dx
        const sharing=out?lines.filter(l=>{const o=survey!.gates[l];return !!o&&Math.hypot(o.x-real.x,o.z-real.z)<.05}):[line]
        if(sharing.length>1){
          const clearance=(sx:number,sz:number)=>{let m=Infinity;for(let k=1;k<sharing.length;k++){const x=real.x+sx*k*GATE_LANE,z=real.z+sz*k*GATE_LANE;for(const [p,q] of survey!.net.edges)m=Math.min(m,segmentDistance(survey!.net.pts[p],survey!.net.pts[q],x,z))}return m}
          if(clearance(-px,-pz)>clearance(px,pz)){px=-px;pz=-pz}
        }
        const proj=(l:string)=>{const q=plan.faces.filter(f=>f.line===l);return q.reduce((s,f)=>s+(f.x-real.x)*px+(f.z-real.z)*pz,0)/q.length}
        sharing.sort((a,b)=>proj(a)-proj(b)||lines.indexOf(a)-lines.indexOf(b))
        const lane=sharing.indexOf(line)*GATE_LANE,gx=real.x+px*lane,gz=real.z+pz*lane
        N('K:'+line,gx-dx*4,gz-dz*4,g.concourse)
        gates.push(N('G:'+line,gx,gz,g.concourse))
        N('U:'+line,gx+dx*reach,gz+dz*reach,g.concourse)
        this.realGate.set(line,real.name)
      }else{
        N('K:'+line,g.x+g.ax*(reach+4),g.z+g.az*(reach+4),g.concourse)
        gates.push(N('G:'+line,g.x+g.ax*(reach+9),g.z+g.az*(reach+9),g.concourse))
        N('U:'+line,g.x+g.ax*(reach+13),g.z+g.az*(reach+13),g.concourse)
      }
      E('K:'+line,'G:'+line);E('G:'+line,'U:'+line)
    }
    // Unpaid public concourse passage between every pair of lines (schematic).
    for(let i=0;i<lines.length;i++)for(let j=i+1;j<lines.length;j++)E('U:'+lines[i],'U:'+lines[j],3)
    for(const l of plan.links){
      const a=plan.faces.find(f=>f.id===l.a),b=plan.faces.find(f=>f.id===l.b)
      if(!a||!b||a.line===b.line)continue
      if(l.kind==='cross'&&a.floor===b.floor)E('P:'+a.id,'P:'+b.id,3)
      else if(l.kind==='cross'||l.kind==='stairs'){
        const run=runFor(b.floor-a.floor),x1=N(`X:${a.id}:${b.id}`,a.x+a.ax*5,a.z+a.az*5,a.floor),x2=N(`Y:${a.id}:${b.id}`,a.x+a.ax*(5+run),a.z+a.az*(5+run),b.floor)
        E('P:'+a.id,x1,3);E(x1,x2,1);E(x2,'P:'+b.id,3)
      }else if(l.paid)E('K:'+a.line,'K:'+b.line,3)
    }
    for(const e of plan.exits){
      // The nearest line's concourse; an underground mall joins the nearest underground concourse if any line has one.
      const below=staysBelow(e),under=e.connects==='underground_mall'&&[...group.values()].some(g=>g.concourse<0)
      let best=lines[0],bd=Infinity
      for(const [line,g] of group){if(under&&g.concourse>=0)continue;const d=Math.hypot(e.x-g.x,e.z-g.z);if(d<bd){bd=d;best=line}}
      // p61: the layout for one line's concourse, without side effects (the nearest line is tried first, below).
      const attempt=(best:string)=>{
        const g=group.get(best)!,C=g.concourse,along=Math.max(-90,Math.min(90,(e.x-g.x)*g.ax+(e.z-g.z)*g.az))
        const ax=g.x+g.ax*along,az=g.z+g.az*along
        const floor=below?C:0,run=floor===C?4:runFor(floor-C)
        let [ux,uz]=plan.inward?.[e.key]??unit(ax-e.x,az-e.z)
        if(!plan.inward?.[e.key]&&Math.hypot(ax-e.x,az-e.z)<run+2){
          // Exit almost over the concourse axis: go in sideways, toward the axis side it lies on.
          const side=Math.sign((e.x-g.x)*g.px+(e.z-g.z)*g.pz)||1;ux=-g.px*side;uz=-g.pz*side
        }
        const u='U:'+best,U:XZ=[nodes[u][0],nodes[u][1]]
        // The approach from the unpaid concourse to the stair foot F: along the surveyed walkways, else via
        // the point on the concourse axis level with `level` (or straight when that point is within 1 m of either end).
        const approach=(to:XZ,level=to):{pts:XZ[];real:boolean}=>{
          const route=survey&&C<0?surveyRoute(survey,U,to):undefined
          if(route)return {pts:untangle([U,...route,to]).slice(1,-1),real:true}
          const s=Math.max(-90,Math.min(90,(level[0]-g.x)*g.ax+(level[1]-g.z)*g.az)),p:XZ=[g.x+g.ax*s,g.z+g.az*s]
          return {pts:Math.hypot(p[0]-U[0],p[1]-U[1])>1&&Math.hypot(p[0]-to[0],p[1]-to[1])>1?[p]:[],real:false}
        }
        // The layout as before (straight to F via the axis point level with the exit) is kept wherever the stair stays
        // clear of its own approach (exitApproachClear). Where the stair would double back over, beside or across it
        // (an exit near the concourse axis, or one oriented by the street so that its stair rises toward the
        // concourse: 銀座 C4, 大手町 D3), the corridor goes round and comes into the stair foot from behind: a landing
        // beyond F in line with the stair, reached directly or after a turn to one side; the shortest clear one.
        // E stays at the exit and the stair keeps its direction (the headhouse's). Only a stair whose direction is
        // still free (not oriented by the street data) may be turned, in the street placement's own order of turns,
        // when no approach to it is clear (its foot would stand in the line's gate or platform stair corridors).
        // The game starts every exit walk at U (ComplexControl.begin) and returns to it; a walk from a platform also
        // passes the line's platform stair tops S, its concourse K and gate G. A changed approach keeps clear of
        // those too where it can (`strict`); the walk from U is what must be clear.
        const at=(id:string):XZ=>[nodes[id][0],nodes[id][1]]
        const branches=plan.faces.filter(f=>f.line===best).map(f=>at('S:'+f.id)),lead=[at('K:'+best),at('G:'+best)]
        const length=(pts:XZ[])=>pts.reduce((s,p,i)=>s+Math.hypot(p[0]-(pts[i-1]??U)[0],p[1]-(pts[i-1]??U)[1]),0)
        // At a surveyed station (the gates crowd the real exits there: 銀座 中央改札), a way from U to the stair foot that
        // runs back through a gate line onto a paid concourse (within 6 m behind any gate, across its corridor) is taken
        // only when nothing else is clear: the exit corridor would pass the gates on their paid side (p52, 銀座 B4).
        const gated=(pts:XZ[],F:XZ)=>{
          if(!survey)return false
          const way:XZ[]=[U,...pts,F]
          for(const l of lines){
            const G=nodes['G:'+l],K=nodes['K:'+l];if(!G||!K||G[2]!==C)continue
            const [gx,gz]=unit(G[0]-K[0],G[1]-K[1])
            for(let i=1;i<way.length;i++){
              const [a0,a1]=way[i-1],[b0,b1]=way[i],n=Math.max(1,Math.ceil(Math.hypot(b0-a0,b1-a1)/.25))
              for(let k=0;k<=n;k++){const x=a0+(b0-a0)*k/n-G[0],z=a1+(b1-a1)*k/n-G[1],along=x*gx+z*gz;if(along<-.3&&along>-6&&Math.abs(x*gz-z*gx)<CORRIDOR_HALF)return true}
            }
          }
          return false
        }
        const layout=(ux:number,uz:number)=>{
          const F:XZ=[e.x+ux*run,e.z+uz*run],stair={foot:F,top:[e.x,e.z] as XZ,y0:C*4,y1:floor*4,inward:[ux,uz] as XZ}
          const clear=(pts:XZ[],strict:boolean)=>strict?exitApproachClear([...lead,U,...pts,F],stair,C*4,branches):exitApproachClear([U,...pts,F],stair,C*4)
          const first=approach(F,[ax,az])
          if(clear(first.pts,false)&&!gated(first.pts,F))return {F,...first,turned:false}
          let bestOption:{pts:XZ[];real:boolean}|undefined,bestScore=Infinity
          // Ways to the landing (or to the turn before it): along the concourse as before (or the surveyed walkways),
          // straight from U, or first out of U sideways (across the concourse axis). The last leg comes into the stair
          // foot within 45° of the stair's line (from the landing in line with it, or straight from U), never round a
          // sharp turn at the foot.
          const ways:((to:XZ)=>{pts:XZ[];real:boolean})[]=[to=>approach(to),()=>({pts:[],real:false}),
            ...[6,-6,10,-10].map(k=>()=>({pts:[[U[0]+g.px*k,U[1]+g.pz*k] as XZ],real:false}))]
          const consider=(via:XZ[])=>{for(const way of ways){
            const a=way(via[0]??F),pts=[...a.pts,...via].filter((p,i,all)=>Math.hypot(p[0]-(all[i-1]??U)[0],p[1]-(all[i-1]??U)[1])>1)
            // Into the foot within 45° of the stair's line: from the landing in line with it, or straight from U.
            const [lx,lz]=pts.at(-1)??U,ll=Math.hypot(lx-F[0],lz-F[1]);if(ll<1e-6||((lx-F[0])*ux+(lz-F[1])*uz)/ll<Math.SQRT1_2)continue
            // Strictly clear options first (1e6 m penalty otherwise), then the shortest.
            const l=length([...pts,F]);if(l>=bestScore||!clear(pts,false))continue
            const score=l+(clear(pts,true)?0:1e6)+(gated(pts,F)?1e5:0);if(score<bestScore){bestOption={pts,real:a.real};bestScore=score}
          }}
          consider([])
          for(const back of [3,5,8,12,16]){
            const L:XZ=[F[0]+ux*back,F[1]+uz*back]
            for(const side of [0,5,-5,9,-9,14,-14]){const M:XZ=[L[0]-uz*side,L[1]+ux*side];consider(side?[M,L]:[L])}
          }
          // Only ways back through a gate were found: the straight approach as before, if it is clear.
          if(clear(first.pts,false)&&(!bestOption||bestScore>=1e5))return {F,...first,turned:false}
          return bestOption&&{F,...bestOption,turned:true}
        }
        let chosen=layout(ux,uz)
        if(!chosen&&!plan.inward?.[e.key])for(const turn of [Math.PI/2,-Math.PI/2,Math.PI/4,-Math.PI/4,3*Math.PI/4,-3*Math.PI/4,Math.PI]){
          const c=Math.cos(turn),s=Math.sin(turn),tx=ux*c-uz*s,tz=ux*s+uz*c
          chosen=layout(tx,tz);if(chosen){ux=tx;uz=tz;chosen.turned=true;break}
        }
        return {best,g,C,floor,run,ux,uz,ax,az,u,approach,chosen}
      }
      // 新宿 京王線 (p61): when the nearest line's unpaid concourse stands right under the exit (U 1.8 m from it), no stair
      // from there can be laid clear of its own approach. The next nearest line within 30 m more whose layout is clear
      // takes the exit instead; the nearest stays (and the exit is reported in selfCrossing) only when none is.
      let r=attempt(best)
      if(!r.chosen)for(const [l,g] of group){
        if(l===best||under&&g.concourse>=0||Math.hypot(e.x-g.x,e.z-g.z)>bd+30)continue
        const t=attempt(l);if(t.chosen&&(!r.chosen||Math.hypot(e.x-t.g.x,e.z-t.g.z)<Math.hypot(e.x-r.g.x,e.z-r.g.z)))r=t
      }
      best=r.best
      let {C,floor,run,ux,uz,ax,az,u,approach,chosen}=r
      if(!chosen){this.selfCrossing.add(e.key);chosen={F:[e.x+ux*run,e.z+uz*run],...approach([e.x+ux*run,e.z+uz*run],[ax,az]),turned:false}}
      this.inward.set(e.key,[ux,uz]);this.exitLine.set(e.key,best)
      N('E:'+e.key,e.x,e.z,floor);N('F:'+e.key,chosen.F[0],chosen.F[1],C)
      let prev=u
      chosen.pts.forEach(([x,z],i)=>{
        const id=chosen.real||chosen.pts.length>1?`A:${e.key}:${i}`:'A:'+e.key
        N(id,x,z,C);E(prev,id);prev=id
      })
      E(prev,'F:'+e.key);if(chosen.real)this.realRoute.add(e.key)
      if(chosen.turned)this.turned.add(e.key)
      E('F:'+e.key,'E:'+e.key)
    }
    // A zero-length edge would make the walk's position undefined; nudge any coincident pair.
    for(const [a,b] of edges){
      const p=nodes[String(a)],q=nodes[String(b)]
      if(Math.hypot(p[0]-q[0],p[1]-q[1],(p[2]-q[2])*4)<.5)nodes[String(b)]=[q[0]+.6,q[1]+.6,q[2]]
    }
    this.net={nodes,edges,gates,lifts:[],escalators:[]}
    this.graph=walkGraph(this.net)
  }
  face(id:string){return this.plan.faces.find(f=>f.id===id)}
  exit(key:string){return this.plan.exits.find(e=>e.key===key)}
  /** Exits offered from `line`'s unpaid concourse, nearest first: those within EXIT_REACH of it.
   * Before, every line listed every exit of the complex (新宿: 86), so the 大江戸線 concourse offered
   * JR east-side exits 666 m away down one long schematic corridor. When none is that close, the
   * three nearest are offered so a line is never left without a way out. */
  exitsFor(line:string){
    const u=this.net.nodes['U:'+line];if(!u)return this.plan.exits
    const dist=(e:{x:number;z:number})=>Math.hypot(e.x-u[0],e.z-u[1])
    const sorted=[...this.plan.exits].sort((a,b)=>dist(a)-dist(b))
    const near=sorted.filter(e=>dist(e)<=EXIT_REACH)
    return near.length?near:sorted.slice(0,3)
  }
  /** Lines a walk node belongs to (undefined for exit nodes). Ids: P/S:<face>, K/G/U:<line>, X/Y:<face>:<face>. */
  private linesOf(id:string):string[]|undefined{
    const kind=id[0],rest=id.slice(2)
    if(kind==='P'||kind==='S'){const f=this.face(rest);return f&&[f.line]}
    if(kind==='K'||kind==='G'||kind==='U')return [rest]
    if(kind==='X'||kind==='Y'){const fs=rest.split(':').map(x=>this.face(x));return fs.every(Boolean)?fs.map(f=>f!.line):undefined}
    return undefined
  }
  /** Shortest walk; never passes through another platform or exit on the way. A platform-to-platform
   * transfer uses only the two lines' own platforms, concourses, gates and their link: the transfer
   * survey states paid/unpaid per pair, so the walk must not borrow a third line's paid area or gate
   * (that would turn a surveyed out-of-gate change into a paid one, or exit through the wrong gate). */
  route(from:string,to:string){
    if(from===to)throw Error('Already here')
    const ends=new Set(Object.keys(this.net.nodes).filter(k=>k.startsWith('P:')||k.startsWith('E:')))
    let allowed=(_:string)=>true
    if(complexPaidNode(from)&&to.startsWith('P:')){
      const pair=new Set([...this.linesOf(from)??[],...this.linesOf(to)??[]])
      allowed=id=>this.linesOf(id)?.every(l=>pair.has(l))??false
    }
    const queue:[number,string,string[]][]=[[0,from,[from]]],seen=new Set<string>()
    while(queue.length){
      queue.sort((a,b)=>b[0]-a[0]);const [d,a,path]=queue.pop()!
      if(a===to)return path
      if(seen.has(a))continue;seen.add(a)
      for(const e of this.graph.get(a)??[])if(!seen.has(e.to)&&(!ends.has(e.to)||e.to===to)&&allowed(e.to))queue.push([d+e.distance,e.to,[...path,e.to]])
    }
    throw Error('No route in the complex')
  }
  /** The link a face-to-face route uses, if any (undefined = schematic via the concourses). */
  linkFor(a:string,b:string){return this.plan.links.find(l=>(l.a===a&&l.b===b)||(l.a===b&&l.b===a))}
}
/** A walk inside a generic complex. From a platform it starts paid; from a concourse or exit unpaid.
 * Reader count must match the fare zones joined: platform↔platform even, platform↔exit one,
 * concourse↔exit none. */
export const complexPaidNode=(id:string)=>id.startsWith('P:')||id.startsWith('K:')
export class ComplexWalk extends GuidedWalk{
  readonly from:string;readonly to:string;readonly complex:Complex
  constructor(complex:Complex,from:string,to:string){
    const paid=complexPaidNode(from)
    super(complex.net,complex.graph,complex.route(from,to),paid)
    this.complex=complex;this.from=from;this.to=to
    const toPaid=complexPaidNode(to)
    const parity=this.readers.length%2
    if(paid===toPaid?parity!==0:parity!==1)throw Error('Unverified gate sequence')
    if(this.readers.length>2)throw Error('Too many readers on one walk')
  }
}
