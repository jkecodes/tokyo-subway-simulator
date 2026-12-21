/**
 * Reachability of a station area by its own free walker (headless checks, tests/station-area.test.mjs): a flood
 * over a lattice where each move is a run of AreaWalker steps (the same collision, zones and gate lines as play).
 * Gate lanes are narrower than the lattice, so a gate is passed the way a player passes it: from a reached cell
 * near a lane's mouth, walk to the mouth, then straight through the lane, tapping at the reader when the line
 * stops the walker (`taps`; the fare check is `cross`). Doorways (`portals`) are walked into and arrive at their
 * other end, as RailWorld does.
 */
import {AREA} from './plan.ts'
import {AreaWalker,arrival,type AreaIndex} from './walker.ts'

export interface Cell{x:number;z:number;y:number;paid:boolean}
export interface Reach{cells:Map<string,Cell>;gates:number;portals:number}
export function flood(index:AreaIndex,start:{x:number;z:number;y:number},paid:boolean,opts:{taps?:boolean;portals?:boolean;cross?:(enter:boolean,line:string)=>boolean;q?:number;limit?:number}={}):Reach{
  const Q=opts.q??.6,key=(x:number,z:number,y:number,p:boolean)=>Math.round(x/Q)+','+Math.round(z/Q)+','+Math.round(y/.6)+(p?'p':'u')
  const w=new AreaWalker(index,start,paid)
  if(opts.cross)w.onCross=opts.cross
  const cells=new Map<string,Cell>(),queue:Cell[]=[]
  const push=(x:number,z:number,y:number,p:boolean)=>{const k=key(x,z,y,p);if(cells.has(k))return false;const c={x,z,y,paid:p};cells.set(k,c);queue.push(c);return true}
  const place=(c:Cell)=>{w.x=c.x;w.z=c.z;w.y=c.y;w.paid=c.paid;w.permit=0;const s=index.surface(c.x,c.z,c.y,c.paid);if(s)w.shape=s.s;return !!s}
  /** Walk straight to (x, z) in substeps; with taps, tap when a gate line stops the walker. */
  const walkTo=(x:number,z:number)=>{
    for(let i=0;i<200;i++){
      const dx=x-w.x,dz=z-w.z,l=Math.hypot(dx,dz);if(l<.02)return true
      const s=Math.min(.1,l);let ok=w.step(dx/l*s,dz/l*s)
      if(!ok&&opts.taps&&w.notice==='tap'&&w.atReader){w.tap();ok=w.step(dx/l*s,dz/l*s)}
      if(!ok)return false
    }
    return false
  }
  /** The reached cells (up to 6) nearest (x, z) within r, on the level y, in fare zone p. */
  const near=(all:Cell[],x:number,z:number,y:number,r:number,p:boolean)=>all.filter(c=>Math.abs(c.y-y)<.5&&c.paid===p&&Math.hypot(c.x-x,c.z-z)<r).sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z)).slice(0,6)
  push(w.x,w.z,w.y,w.paid)
  const dirs=[[1,0],[-1,0],[0,1],[0,-1],[.7071,.7071],[-.7071,.7071],[.7071,-.7071],[-.7071,-.7071]]
  const limit=opts.limit??300000
  const p=AREA.pedestals,lanes=p.slice(1).map((v,i)=>(v+p[i])/2)
  const done=new Set<string>();let gates=0,portals=0
  for(let round=0;round<40;round++){
    while(queue.length&&cells.size<limit){
      const c=queue.pop()!
      for(const [dx,dz] of dirs){if(place(c)&&walkTo(c.x+dx*Q,c.z+dz*Q))push(w.x,w.z,w.y,w.paid)}
    }
    let more=false
    const all=[...cells.values()]
    for(const g of index.plan.gates)for(const lane of lanes)for(const side of [-1,1]){
      const id=g.node+lane+side;if(done.has(id)||!opts.taps)continue
      const px=-g.uz,pz=g.ux,mx=g.x+g.ux*side*2.3+px*lane,mz=g.z+g.uz*side*2.3+pz*lane
      const from=near(all,mx,mz,g.y,Q*1.2,side<0)
      if(!from.length)continue
      // Try the nearest few reached cells (one may stand where the straight walk in is blocked); once through, done.
      for(const f of from)if(place(f)&&walkTo(mx,mz)&&walkTo(g.x-g.ux*side*2.3+px*lane,g.z-g.uz*side*2.3+pz*lane)){done.add(id);gates++;if(push(w.x,w.z,w.y,w.paid))more=true;break}
    }
    if(opts.portals)for(const pt of index.plan.portals){
      const id='portal'+pt.id;if(done.has(id)||pt.to<0)continue
      const mx=pt.x-pt.ux*1.2,mz=pt.z-pt.uz*1.2
      const from=near(all,mx,mz,pt.y,Q*1.3,pt.zone==='paid')
      for(const f of from)if(place(f)&&walkTo(pt.x-pt.ux*.4,pt.z-pt.uz*.4)&&(w.heading=[pt.ux,pt.uz])&&w.event?.kind==='portal'&&w.event.portal===pt){
        done.add(id);const to=index.plan.portals[pt.to],a=arrival(to);portals++
        if(push(a.x,a.z,a.y,w.paid))more=true
        break
      }
    }
    if(!more)break
  }
  return {cells,gates,portals}
}
/** Is there a reached cell within `rad` m (plan) and 0.7 m (height) of p (in fare zone `paid`, if given)? */
export function reached(r:Reach,p:{x:number;z:number;y:number},rad=.8,paid?:boolean){
  for(const c of r.cells.values())if(Math.hypot(c.x-p.x,c.z-p.z)<rad&&Math.abs(c.y-p.y)<.7&&(paid===undefined||c.paid===paid))return true
  return false
}
