/**
 * DEV-ONLY drivers for the free-walk station area (p50) in the QA spawn runner (docs/qa/dev-spawn.md). They only
 * turn the camera (as the mouse does: StationArea's view yaw) and walk forward (RailWorld.walkPlatform, as W),
 * and tap with the reader button's function (AreaWalker.tap); collision, gate lines and the wallet apply
 * unchanged, and a gate that refuses the tap stops the walk there. Paths follow the area plan's own runs.
 */
import {AREA,type AreaPlan,type Run} from '../station-access/area/plan.ts'
import type {StationArea} from '../station-access/area/control.ts'
import {AREA_WALK} from '../station-access/area/walker.ts'
import {BODY_RADIUS} from '../station-access/walker.ts'

export interface AreaMover{readonly area:StationArea|undefined;walk(forward:number):void}
type P={x:number;z:number}
const STEP=.12,BATCH=10
/** Camera yaw looking from `a` toward `b` (forward is (−sin, −cos)). */
export const yawToward=(a:P,b:P)=>Math.atan2(-(b.x-a.x),-(b.z-a.z))
/** Metres of walkable floor straight ahead of the walker along camera yaw `yaw` (up to `max`): where it ends stands a
 * wall, a fence or a doorway (p53: a spawn left facing a wall 1 m off). Floor of either fare zone (a gate line is floor
 * on both sides), each sample within a stair step of the last, so a stair up or down ahead counts as floor. */
export function floorAhead(a:Pick<StationArea,'walker'|'index'>,yaw:number,max=6){
  const w=a.walker,dx=-Math.sin(yaw),dz=-Math.cos(yaw);let h=w.y
  for(let k=1;k*.1<=max+1e-9;k++){
    const d=k*.1,q=a.index.at(w.x+dx*d,w.z+dz*d).filter(c=>Math.abs(c.h-h)<=AREA_WALK.step).sort((p,r)=>Math.abs(p.h-h)-Math.abs(r.h-h))[0]
    if(!q)return d-.1
    h=q.h
  }
  return max
}
/** Where a spawn should look: toward the farthest of `points` (in walking order) that the floor reaches from the walker
 * in a straight line, so it faces the way on rather than the wall at the next bend. Undefined if none is in sight. */
export function yawAlong(a:Pick<StationArea,'walker'|'index'>,points:readonly P[]){
  const w=a.walker;let best:number|undefined
  for(const p of points){
    const d=Math.hypot(p.x-w.x,p.z-w.z);if(d<1)continue
    const y=yawToward(w,p);if(floorAhead(a,y,d)+.2>=d)best=y;else break
  }
  return best
}
/** Where an area spawn ends looking (p53): `want` if at least `min` metres of floor lie ahead that way, else the yaw
 * nearest to it (of 72 around) that has them; `want` itself if none does. Props faced on purpose are not turned. */
export const OPEN_AHEAD=1.5
export function openYaw(a:Pick<StationArea,'walker'|'index'>,want:number,min=OPEN_AHEAD){
  if(floorAhead(a,want,min)>=min-1e-9)return want
  for(let k=1;k<=36;k++)for(const s of [1,-1]){const y=want+s*k*Math.PI/36;if(floorAhead(a,y,min)>=min-1e-9)return y}
  return want
}
/** Shortest way over the plan's runs between two nodes, in one fare zone (gate runs included both ways; doorway
 * pairs as jumps). Waypoints in walking order; a `jump` waypoint is a doorway to walk into. */
export function areaPath(plan:AreaPlan,from:string,to:string,zones:readonly ('paid'|'unpaid')[]):{x:number;z:number;node:string;jump?:boolean}[]|undefined{
  const adj=new Map<string,{to:string;d:number;jump?:boolean}[]>()
  const link=(a:string,b:string,d:number,jump?:boolean)=>{const l=adj.get(a)??[];l.push({to:b,d,jump});adj.set(a,l)}
  const ok=(r:Run)=>zones.includes(r.zone)&&r.kind!=='platform'
  for(const r of plan.runs)if(ok(r)){const d=Math.hypot(r.b.x-r.a.x,r.b.z-r.a.z,r.b.y-r.a.y);link(r.from,r.to,d);link(r.to,r.from,d)}
  for(const p of plan.portals)if(p.to>=0&&zones.includes(p.zone)){
    const a=plan.runs.find(r=>r.role&&'portal' in r.role&&r.role.portal===p.id),b=plan.runs.find(r=>r.role&&'portal' in r.role&&r.role.portal===p.to)
    if(a&&b)link(a.to,b.to,1,true)
  }
  const dist=new Map([[from,0]]),prev=new Map<string,{n:string;jump?:boolean}>(),done=new Set<string>()
  for(;;){
    let v:string|undefined,bd=Infinity;for(const [n,d] of dist)if(!done.has(n)&&d<bd){bd=d;v=n}
    if(!v)return;if(v===to)break;done.add(v)
    for(const e of adj.get(v)??[]){const d=bd+e.d;if(d<(dist.get(e.to)??Infinity)){dist.set(e.to,d);prev.set(e.to,{n:v,jump:e.jump})}}
  }
  const out:{x:number;z:number;node:string;jump?:boolean}[]=[]
  for(let n:string|undefined=to;n;){const p=plan.nodes[n],pr=prev.get(n);out.unshift({x:p.x,z:p.z,node:n,jump:pr?.jump});n=pr?.n}
  return out
}
/** p54 (to-gate): the way over the paid runs from where the walker stands to node `to`: from whichever end of the run
 * it stands on (or, off every run, one of the four nearest nodes on its floor) makes the shorter walk. Never by a
 * platform's own node (that way is down a stair, out of the area). Waypoints as areaPath gives them. */
export function pathFromHere(a:Pick<StationArea,'walker'|'plan'>,to:string){
  const w=a.walker,plan=a.plan,r=w.run,ok=(n:string)=>!n.startsWith('P:')&&!!plan.nodes[n]
  const cands=(r?[r.from,r.to]:Object.keys(plan.nodes).filter(n=>Math.abs(plan.nodes[n].y-w.y)<1)
    .sort((p,q)=>Math.hypot(plan.nodes[p].x-w.x,plan.nodes[p].z-w.z)-Math.hypot(plan.nodes[q].x-w.x,plan.nodes[q].z-w.z)).slice(0,4)).filter(ok)
  let best:ReturnType<typeof areaPath>,bd=Infinity
  for(const n of cands){
    const p=areaPath(plan,n,to,['paid']);if(!p)continue
    let d=Math.hypot(p[0].x-w.x,p[0].z-w.z);for(let i=1;i<p.length;i++)if(!p[i].jump)d+=Math.hypot(p[i].x-p[i-1].x,p[i].z-p[i-1].z)
    if(d<bd){bd=d;best=p}
  }
  return best
}
/** p56 (face-prop): the way over the runs of fare zone `zone` from where the walker stands to the point (x, z) on its
 * floor: to whichever end of the level run nearest that point (a corridor or landing of that zone on the walker's floor)
 * makes the shorter walk, the last leg cut short where it is that run itself, then to the point. Starts from either end
 * of the run the walker stands on (or, off every run, one of the four nearest nodes on its floor), as pathFromHere.
 * Undefined if no run of that zone on that floor comes within its own half width (+0.5 m) of the point. */
export function pathToPoint(a:Pick<StationArea,'walker'|'plan'>,x:number,z:number,zone:'paid'|'unpaid'){
  const w=a.walker,plan=a.plan,ok=(n:string)=>!n.startsWith('P:')&&!!plan.nodes[n]
  let tr:Run|undefined,td=Infinity
  for(const r of plan.runs){
    if(r.zone!==zone||(r.kind!=='corridor'&&r.kind!=='landing')||Math.abs(r.a.y-w.y)>.3||Math.abs(r.b.y-w.y)>.3)continue
    const l2=(r.b.x-r.a.x)**2+(r.b.z-r.a.z)**2||1,t=Math.max(0,Math.min(1,((x-r.a.x)*(r.b.x-r.a.x)+(z-r.a.z)*(r.b.z-r.a.z))/l2))
    const d=Math.hypot(r.a.x+(r.b.x-r.a.x)*t-x,r.a.z+(r.b.z-r.a.z)*t-z)
    if(d<td){td=d;tr=r}
  }
  if(!tr||td>tr.half+.5)return
  const r0=w.run,starts=(r0?[r0.from,r0.to]:Object.keys(plan.nodes).filter(n=>Math.abs(plan.nodes[n].y-w.y)<1)
    .sort((p,q)=>Math.hypot(plan.nodes[p].x-w.x,plan.nodes[p].z-w.z)-Math.hypot(plan.nodes[q].x-w.x,plan.nodes[q].z-w.z)).slice(0,4)).filter(ok)
  let best:{x:number;z:number;node:string;jump?:boolean}[]|undefined,bd=Infinity
  for(const s of starts)for(const e of [tr.from,tr.to]){
    const p=areaPath(plan,s,e,[zone]);if(!p)continue
    // Along the target run itself the last leg ends at the point, not at the run's far end.
    if(p.length>1&&new Set([p.at(-1)!.node,p.at(-2)!.node]).size===2&&[tr.from,tr.to].includes(p.at(-2)!.node)&&!p.at(-1)!.jump)p.pop()
    let d=Math.hypot(p[0].x-w.x,p[0].z-w.z)+Math.hypot(x-p.at(-1)!.x,z-p.at(-1)!.z)
    for(let i=1;i<p.length;i++)if(!p[i].jump)d+=Math.hypot(p[i].x-p[i-1].x,p[i].z-p[i-1].z)
    if(d<bd){bd=d;best=[...p,{x,z,node:''}]}
  }
  return best
}
/** p58: would a walker at (x, z) on floor `y` of fare zone `paid`, heading (hx, hz), go through a doorway (walker.ts `event`:
 * within reach of its door line, in its stub, walking into it), with `m` m to spare on each bound? */
export function intoDoorway(plan:AreaPlan,x:number,z:number,y:number,paid:boolean,hx:number,hz:number,m=.15){
  for(const p of plan.portals){
    if(Math.abs(p.y-y)>.3||(p.zone==='paid')!==paid)continue
    const dx=x-p.x,dz=z-p.z,along=dx*p.ux+dz*p.uz,lat=-dx*p.uz+dz*p.ux,into=hx*p.ux+hz*p.uz
    if(along>-AREA_WALK.portalReach-BODY_RADIUS-m&&along<.5+m&&Math.abs(lat)<p.half-.2+m&&into>.5-m)return true
  }
  return false
}
/** p58: a way over the walker's own floor and fare zone from where it stands to (x, z) on which it never walks into a
 * doorway (intoDoorway) and keeps its body (a ring 0.05 m wider than walker.ts BODY_RADIUS) on that floor, off the gate
 * lines (never across one): a 0.2 m grid within `pad` m round both ends, then straightened wherever a straight leg keeps to the same rules
 * (checked every 0.1 m). For a place the plan's runs reach only past a doorway's mouth (銀座: the exit B10 corridor leaves
 * the 日比谷線 unpaid concourse through the reach of the exit B2 / passage doorway, so walking down its middle goes through
 * that doorway, 6.2 m out). Waypoints in walking order, the target last; undefined where there is no such way. */
export function doorSafePath(a:Pick<StationArea,'walker'|'plan'|'index'>,x:number,z:number,pad=6):P[]|undefined{
  const w=a.walker,plan=a.plan,y=w.y,paid=w.paid,G=.2,r=BODY_RADIUS+.05
  const fits=(px:number,pz:number)=>{
    const c=a.index.surface(px,pz,y,paid);if(!c||Math.abs(c.h-y)>.05)return false
    for(let k=0;k<8;k++){const t=k/8*Math.PI*2;if(!a.index.surface(px+Math.cos(t)*r,pz+Math.sin(t)*r,y,paid))return false}
    // Off the gate lines (their pedestals and the line itself: crossing it needs a tap).
    return !plan.gates.some(g=>{if(Math.abs(g.y-y)>1)return false;const dx=px-g.x,dz=pz-g.z;return Math.abs(dx*g.ux+dz*g.uz)<AREA.pedestalDepth/2+r+.3&&Math.abs(-dx*g.uz+dz*g.ux)<g.half+.3})
  }
  const legOk=(p:P,q:P)=>{
    const l=Math.hypot(q.x-p.x,q.z-p.z);if(l<1e-9)return true
    const hx=(q.x-p.x)/l,hz=(q.z-p.z)/l
    for(let d=0;d<=l+1e-9;d+=.1){const f=Math.min(1,d/l),sx=p.x+(q.x-p.x)*f,sz=p.z+(q.z-p.z)*f;if((d>0&&!fits(sx,sz))||intoDoorway(plan,sx,sz,y,paid,hx,hz))return false}
    const ex=q.x,ez=q.z;return fits(ex,ez)&&!intoDoorway(plan,ex,ez,y,paid,hx,hz)
  }
  const x0=Math.min(w.x,x)-pad,z0=Math.min(w.z,z)-pad,nx=Math.ceil((Math.max(w.x,x)+pad-x0)/G)+1,nz=Math.ceil((Math.max(w.z,z)+pad-z0)/G)+1
  const at=(i:number,j:number):P=>({x:x0+i*G,z:z0+j*G}),key=(i:number,j:number)=>i*nz+j
  const ok=new Map<number,boolean>(),okAt=(i:number,j:number)=>{const k=key(i,j);let v=ok.get(k);if(v===undefined){const p=at(i,j);v=i>=0&&j>=0&&i<nx&&j<nz&&fits(p.x,p.z);ok.set(k,v)}return v}
  const snap=(px:number,pz:number,from?:P)=>{
    let best:[number,number]|undefined,bd=Infinity
    for(let i=Math.round((px-x0)/G)-3;i<=Math.round((px-x0)/G)+3;i++)for(let j=Math.round((pz-z0)/G)-3;j<=Math.round((pz-z0)/G)+3;j++){
      if(!okAt(i,j))continue;const q=at(i,j),d=Math.hypot(q.x-px,q.z-pz)
      if(d<bd&&(from?legOk(from,q):legOk({x:px,z:pz},q))){bd=d;best=[i,j]}
    }
    return best
  }
  const here={x:w.x,z:w.z},s=snap(w.x,w.z,here),t=snap(x,z);if(!s||!t)return
  // Dijkstra over the grid (8 neighbours), each step checked as a leg (body on the floor, never into a doorway).
  const dist=new Map<number,number>([[key(...s),0]]),prev=new Map<number,number>(),heap:[number,number,number][]=[[0,...s]]
  const push=(e:[number,number,number])=>{heap.push(e);let i=heap.length-1;while(i>0){const p=(i-1)>>1;if(heap[p][0]<=heap[i][0])break;[heap[p],heap[i]]=[heap[i],heap[p]];i=p}}
  const pop=()=>{const top=heap[0],last=heap.pop()!;if(heap.length){heap[0]=last;let i=0;for(;;){const l=2*i+1,rr=l+1;let m=i;if(l<heap.length&&heap[l][0]<heap[m][0])m=l;if(rr<heap.length&&heap[rr][0]<heap[m][0])m=rr;if(m===i)break;[heap[m],heap[i]]=[heap[i],heap[m]];i=m}}return top}
  const goal=key(...t)
  while(heap.length){
    const [d,i,j]=pop(),k=key(i,j);if(d>(dist.get(k)??Infinity))continue;if(k===goal)break
    for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){
      const ii=i+di,jj=j+dj;if(!okAt(ii,jj))continue
      const nd=d+Math.hypot(di,dj)*G,kk=key(ii,jj);if(nd>=(dist.get(kk)??Infinity))continue
      if(!legOk(at(i,j),at(ii,jj)))continue
      dist.set(kk,nd);prev.set(kk,k);push([nd,ii,jj])
    }
  }
  if(!dist.has(goal))return
  const cells:P[]=[];for(let k:number|undefined=goal;k!==undefined;k=prev.get(k))cells.unshift(at(Math.floor(k/nz),k%nz))
  const pts=[here,...cells,{x,z}],out:P[]=[]
  // Straighten: from each kept point, on to the farthest point a straight leg reaches by the same rules.
  for(let i=0;i<pts.length-1;){let j=pts.length-1;while(j>i+1&&!legOk(pts[i],pts[j]))j--;out.push(pts[j]);i=j}
  return out
}
/** Where the last walk stopped making headway (for the runner's STOPPED message). */
export const stuck={at:'',toward:''}
/** Walk to (x, z): face it, step forward; false when the walker stops making headway. */
export function* walkTo(m:AreaMover,x:number,z:number,tol=.12):Generator<void,boolean>{
  let still=0
  for(let i=0;i<4000;i++){
    const a=m.area;if(!a||a.onStreet){stuck.at=a?'on the street':'out of the area';return false}
    const w=a.walker,d=Math.hypot(x-w.x,z-w.z)
    if(d<tol)return true
    a.view.yaw=yawToward(w,{x,z});a.view.pitch=0
    const was=[w.x,w.z];m.walk(Math.min(STEP,d))
    const now=m.area?.walker;if(!now)return false
    if(now!==w)return true // went through a doorway (a new walker at its other end)
    if(Math.hypot(now.x-was[0],now.z-was[1])<.01){if(++still>40){stuck.at=now.x.toFixed(1)+','+now.z.toFixed(1)+','+now.y.toFixed(1);stuck.toward=x.toFixed(1)+','+z.toFixed(1);return false}}else still=0
    if(i%BATCH===BATCH-1)yield
  }
  return false
}
/** Follow a path of waypoints (areaPath), walking into each doorway on it; stop `short` metres before its end. */
export function* follow(m:AreaMover,path:readonly {x:number;z:number;jump?:boolean}[],short=0):Generator<void,boolean>{
  // Walked length still ahead (a doorway pair is walked through, not along: its two ends count nothing).
  let rest=0;for(let i=1;i<path.length;i++)if(!path[i].jump)rest+=Math.hypot(path[i].x-path[i-1].x,path[i].z-path[i-1].z)
  for(let i=1;i<path.length;i++){
    const p=path[i-1],q=path[i]
    if(q.jump){
      // Through the doorway at p (walking into it arrives at its other end, q): unless that already happened.
      const near=()=>{const w=m.area?.walker;return !!w&&Math.hypot(w.x-q.x,w.z-q.z)<3}
      const door=m.area?.plan.portals.find(d=>Math.hypot(d.x-p.x,d.z-p.z)<.01)
      for(let k=0;k<200&&!near();k++){const a=m.area;if(!a||!door)return false;a.view.yaw=Math.atan2(-door.ux,-door.uz);m.walk(STEP);if(k%BATCH===BATCH-1)yield}
      if(!near()){const w=m.area?.walker;stuck.at='doorway '+door?.id+' '+p.x.toFixed(1)+','+p.z.toFixed(1)+' walker '+w?.x.toFixed(1)+','+w?.z.toFixed(1)+','+w?.y.toFixed(1)+' '+w?.paid+' ev '+JSON.stringify(w?.event?.kind);stuck.toward='its other end '+q.x.toFixed(1)+','+q.z.toFixed(1)+' to '+door?.to;return false}
      continue
    }
    const l=Math.hypot(q.x-p.x,q.z-p.z)
    if(short>0&&rest-l<short){const f=Math.max(0,(rest-short)/l);return yield* walkTo(m,p.x+(q.x-p.x)*f,p.z+(q.z-p.z)*f)}
    rest-=l
    // A bend's node can stand in a corner the body cannot reach exactly (a shaft wall, a fence): close enough
    // to it, go on to the next waypoint.
    const okq=yield* walkTo(m,q.x,q.z,.15)
    if(!okq){const w=m.area?.walker;if(!w||i===path.length-1||Math.hypot(w.x-q.x,w.z-q.z)>2.5)return false}
  }
  return true
}
/** From the platform stair's top landing to the line's gate, through a lane (a tap where the line stops the walker),
 * and on to the unpaid concourse node U. */
export function* areaTapOut(m:AreaMover,line:string,face:string):Generator<void,boolean>{
  const a=m.area;if(!a)return false
  const plan=a.plan,g=plan.gates.find(q=>q.line===line);if(!g)return false
  const path=areaPath(plan,'L:S:'+face,'K:'+line,['paid'])??areaPath(plan,'S:'+face,'K:'+line,['paid'])
  // The walk starts on the stair-top landing's line: onto its end first (L:), so the first leg into the paid concourse
  // (a doorway stub when the corridor to K could not be laid as floor, 銀座線 at 銀座) does not cut the corner.
  if(!path||!(yield* walkTo(m,path[0].x,path[0].z,.3))||!(yield* follow(m,path)))return false
  const lane=(AREA.pedestals[0]+AREA.pedestals[1])/2,px=-g.uz,pz=g.ux
  if(!(yield* walkTo(m,g.x-g.ux*2.3+px*lane,g.z-g.uz*2.3+pz*lane)))return false
  for(let attempt=0;attempt<3&&m.area?.walker.paid;attempt++){
    const w=m.area!.walker
    yield* walkTo(m,g.x+g.ux*2.3+px*lane,g.z+g.uz*2.3+pz*lane)
    if(!w.paid)break
    if(!w.tap())return false
  }
  if(m.area?.walker.paid)return false
  const U=plan.nodes['U:'+line]
  return yield* walkTo(m,U.x,U.z,.2)
}
/** The way back in (p52): from the unpaid concourse to the line's gate, tap at its reader (the wallet decides), through
 * to the paid side, and down this face's platform stair until the area hands the walker back to the platform scene
 * (`m.area` undefined). False if the gate refuses the tap or the walk stops. */
export function* areaTapIn(m:AreaMover,line:string,face:string):Generator<void,boolean>{
  const a=m.area;if(!a)return false
  const plan=a.plan,g=plan.gates.find(q=>q.line===line);if(!g||!a.walker||a.walker.paid)return false
  const lane=(AREA.pedestals[0]+AREA.pedestals[1])/2,px=-g.uz,pz=g.ux
  if(!(yield* walkTo(m,g.x+g.ux*2.3+px*lane,g.z+g.uz*2.3+pz*lane)))return false
  for(let attempt=0;attempt<3&&m.area&&!m.area.walker.paid;attempt++){
    const w=m.area.walker
    yield* walkTo(m,g.x-g.ux*2.3+px*lane,g.z-g.uz*2.3+pz*lane)
    if(w.paid)break
    if(!w.tap())return false
  }
  if(!m.area?.walker.paid)return false
  const path=areaPath(plan,'K:'+line,'P:'+face,['paid'])
  if(!path)return false
  // Along the paid concourse (through its doorways, as `follow` walks them) to the stair top, then down the stair: the
  // area closes once the walker is far enough down it.
  const top=path.findIndex(p=>p.node==='S:'+face)
  // p69: first to the paid concourse node K itself (the lane leaves the walker 2.3 m past the gate line, off the line
  // from K to the next node: 新宿's JR gate, the corner of its paid concourse in the way).
  if(!(yield* walkTo(m,path[0].x,path[0].z,.3))&&m.area)return false
  const ok=yield* follow(m,path.slice(0,top<0?path.length:top+1))
  if(!m.area)return true
  if(!ok)return false
  // Still in the area at the stair's foot node: keep walking on down the stair's line.
  const S=plan.nodes['S:'+face],P=plan.nodes['P:'+face]
  for(let k=0;k<400&&m.area;k++){const a2=m.area;a2.view.yaw=yawToward(S,P);a2.view.pitch=0;m.walk(STEP);if(k%BATCH===BATCH-1)yield}
  return !m.area
}
