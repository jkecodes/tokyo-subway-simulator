/**
 * DEV-ONLY step drivers for the QA spawn runner (docs/qa/dev-spawn.md). Pure: they only call
 * the same move/tap functions the keyboard does, a small step at a time, and yield between batches
 * so the game draws frames. They never write a walker's position, paid flag or permit, and a gate
 * that refuses the tap stops the walk there (the driver reports failure instead of going round it).
 */
import {flight,type Walker} from '../station-access/walker.ts'

/** Platform walker moved along the track (+d) and across (x), like WASD with the camera at yaw 0. */
export interface PlatformMover{readonly walker:Walker|undefined;move(along:number,lat:number):void;tap():boolean}
const STEP=.12,BATCH=10
/** Yielded by a driver that needs game time to pass (a lift cabin, a stalled step): `drive` gives it a frame.
 * A plain yield only ends a batch of steps, and `drive` runs on within its per-frame time budget. */
export const WAIT='wait'
export type Drive=Generator<typeof WAIT|void,boolean>
/**
 * Run a driver to its end at a pace set by wall time, not by frame count (p52): within one frame it runs
 * batch after batch of steps until `budgetMs` of time is used, then waits for the next frame; a WAIT always
 * waits. Under SwiftShader (QA, a frame every second or so) a 270 m exit walk at one batch per frame took
 * minutes; now it takes about as many frames as it takes budgets. Each step is still the same small move
 * the keyboard makes (collision, gates and taps unchanged); only how many happen between two drawn frames.
 */
export async function drive(g:Generator<unknown,boolean>,nextFrame:()=>Promise<void>,budgetMs=24,now=()=>performance.now()){
  let start=now(),r=g.next()
  while(!r.done){
    if(r.value===WAIT||now()-start>=budgetMs){await nextFrame();start=now()}
    r=g.next()
  }
  return r.value
}

/** Across to the stair's centre line, then along to `d` (still on the platform floor). */
export function* platformTo(m:PlatformMover,d:number,x:number):Drive{
  for(let tries=0;tries<1500;tries++){
    const w=m.walker;if(!w||w.upper)return false
    const dx=x-w.x,dd=d-w.d
    if(Math.abs(dx)<.06&&Math.abs(dd)<.06)return true
    const was=[w.d,w.x]
    if(Math.abs(dx)>=.06)m.move(0,Math.sign(dx)*Math.min(STEP,Math.abs(dx)))
    else m.move(Math.sign(dd)*Math.min(STEP,Math.abs(dd)),0)
    // A fitting in the way: back off along the platform and try across again.
    if(w.d===was[0]&&w.x===was[1])m.move(-STEP*3,0)
    if(tries%BATCH===BATCH-1)yield
  }
  return false
}
/** Up the stair from the platform, stopping when u (m past the stair top) reaches `u`. Stops at
 * a closed gate: past the reader only a tap the walker's own gate rules accept lets it through. */
export function* climbTo(m:PlatformMover,u:number):Drive{
  let still=0
  for(let tries=0;tries<1500;tries++){
    const w=m.walker;if(!w)return false
    if(w.upper&&w.u>=u-.03)return true
    const was=w.d
    m.move(Math.min(STEP,w.upper?u-w.u:STEP),0)
    if(w.d===was&&++still>40)return false
    if(tries%BATCH===BATCH-1)yield
  }
  return false
}
/** Climb to the reader, tap (Walker.tap), and walk through to the unpaid concourse. */
export function* tapOut(m:PlatformMover):Drive{
  const before=flight.gate-.6
  if(!(yield* climbTo(m,before)))return false
  for(let attempt=0;attempt<3;attempt++){
    const w=m.walker;if(!w)return false
    if(!w.paid)break
    if(!m.tap())return false
    for(let i=0;i<20&&w.paid;i++){m.move(STEP,0);if(i%BATCH===BATCH-1)yield}
    yield WAIT
  }
  const w=m.walker
  if(!w||w.paid)return false
  // Clear of the gate lane, short of any public-passage junction (canExit's own limits).
  return yield* climbTo(m,flight.gate+1.7)
}

/** A guided (1-D) walk, as RailWorld.walkPlatform moves it and access-tap taps it. */
export interface GuidedMover{
  readonly walk:{distance:number;length:number;readonly needsLift:boolean;readonly atReader:number|undefined;cabin?:unknown}|undefined
  move(m:number):void;tap():boolean
}
/** Walk forward to `metres` along the route (Infinity: the end). Readers and lifts need a tap,
 * exactly as at the keyboard; a reader that refuses stops the walk short. */
export function* guidedTo(g:GuidedMover,metres:number):Drive{
  let still=0
  for(let tries=0;tries<6000;tries++){
    const w=g.walk;if(!w)return false
    const goal=Math.min(metres,w.length)
    // Walking to the end must reach GuidedWalk.end (within .05 m of the length): stopping 6 cm short
    // left shibuya-exit-a6b at 160/160 m with toStreet refused (p43 QA). Partial goals keep the slack.
    if(w.distance>=goal-(goal>=w.length?.001:.06))return true
    if(w.cabin){yield WAIT;continue}
    const was=w.distance
    g.move(Math.min(.3,goal-w.distance))
    if(w.distance===was){
      if(w.needsLift||w.atReader!==undefined)g.tap()
      if(++still>60)return false
      yield WAIT;continue
    }
    still=0
    if(tries%BATCH===BATCH-1)yield
  }
  return false
}

/** Along the platform (no lateral step) until `offset()` (target d − walker d) is within `tol`,
 * as the Shibuya landing walk does; a fitting in the way stops it (false). */
export function* alongTo(m:PlatformMover,offset:()=>number,tol=1):Drive{
  for(let i=0;i<1500;i++){
    const w=m.walker;if(!w||w.upper)return false
    const off=offset()
    if(Math.abs(off)<tol)return true
    const d=w.d;m.move(Math.sign(off)*Math.min(STEP,Math.abs(off)),0)
    if(w.d===d)return false
    if(i%BATCH===BATCH-1)yield
  }
  return false
}
/** Across to lane `x` (away from the track edge first), then along the platform toward `d`,
 * stopping where the apron or a fitting stops the walker. True once it is within .06 m of `d`;
 * `reached` reports how far it got either way. */
export function* laneTo(m:PlatformMover,d:number,x:number,reached:{d:number}={d:0}):Drive{
  let still=0
  for(let tries=0;tries<3000;tries++){
    const w=m.walker;if(!w||w.upper)return false
    reached.d=w.d
    const dx=x-w.x,dd=d-w.d
    if(Math.abs(dx)<.06&&Math.abs(dd)<.06)return true
    const was=[w.d,w.x]
    if(Math.abs(dx)>=.06)m.move(0,Math.sign(dx)*Math.min(STEP,Math.abs(dx)))
    else m.move(Math.sign(dd)*Math.min(STEP,Math.abs(dd)),0)
    if(w.d===was[0]&&w.x===was[1]){if(Math.abs(dx)>=.06||++still>3)return false}else still=0
    if(tries%BATCH===BATCH-1)yield
  }
  return false
}
/** Back down the unpaid concourse toward the gate until u ≤ `u` (a closed gate stops it: the walker
 * stays unpaid; this never taps). */
export function* backTo(m:PlatformMover,u:number):Drive{
  for(let tries=0;tries<1500;tries++){
    const w=m.walker;if(!w||!w.upper)return false
    if(w.u<=u+.03)return true
    const was=w.d
    m.move(-Math.min(STEP,w.u-u),0)
    if(w.d===was)return false
    if(tries%BATCH===BATCH-1)yield
  }
  return false
}
/** A guided walk's distance at a node of its path (undefined if the walk does not pass it). */
export function nodeDistance(walk:{path:readonly string[];metres:readonly number[]},node:string){
  const i=walk.path.indexOf(node);return i<0?undefined:walk.metres[i]
}
/** The walk distance whose sampled point is nearest (in plan) to `p`, and that plan distance. */
export function nearestAlong(sample:(d:number)=>{x:number;z:number},length:number,p:{x:number;z:number},step=.25){
  let best=0,off=Infinity
  for(let d=0;d<=length+1e-9;d+=step){const q=sample(Math.min(d,length)),o=Math.hypot(q.x-p.x,q.z-p.z);if(o<off){off=o;best=Math.min(d,length)}}
  return {d:best,off}
}
type XZ={x:number;z:number}
/** `look` for a guided or street view (camera yaw = atan2(a.x−b.x, a.z−b.z) + look, a behind and b
 * ahead of the eye on the path) that turns the camera from `eye` toward `target`, in (−π, π]. */
export function lookOffset(eye:XZ,a:XZ,b:XZ,target:XZ){
  let l=Math.atan2(eye.x-target.x,eye.z-target.z)-Math.atan2(a.x-b.x,a.z-b.z)
  while(l>Math.PI)l-=2*Math.PI
  while(l<=-Math.PI)l+=2*Math.PI
  return l
}
/** From the paid concourse or the stair (inside the gates), down the platform stair onto the platform floor. */
export function* descend(m:PlatformMover):Generator<void,boolean>{
  for(let tries=0;tries<1500;tries++){
    const w=m.walker;if(!w||!w.paid)return false
    if(!w.upper)return true
    const was=w.d;m.move(-STEP,0)
    if(w.d===was&&w.upper)return false
    if(tries%BATCH===BATCH-1)yield
  }
  return false
}
/** Dev-only to-gate helper: from anywhere on the platform floor to 1.2 m short of the stair's foot, on its centre line:
 * first across to lane `edgeX` (by the track edge, clear of the stair box, benches and pillars) and along it to the
 * foot's distance, then across to the stair. A fitting that stops the edge-lane leg leaves the rest to platformTo. */
export function* stairFoot(m:PlatformMover,edgeX:number):Drive{
  const w=m.walker;if(!w||w.upper)return false
  const goal=w.stair.d-1.2
  if(Math.abs(w.d-goal)>.06)yield* laneTo(m,goal,edgeX)
  return yield* platformTo(m,goal,w.stair.x)
}
