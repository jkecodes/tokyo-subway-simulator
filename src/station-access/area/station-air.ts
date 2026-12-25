/**
 * The air inside a station area (its floors up to their ceilings, its stairs, its doorways' vestibules), for what is
 * drawn of the street over it (area/view.ts exit tops). The street follows the real ground, but the area's floors are
 * whole levels under each exit's own ground (4 m a floor): where the ground falls away from an exit on a hill, the
 * pavement, the roads and the buildings standing on it came down through the ceilings (p59 QA, 上野 B1: dark slabs
 * across the 「大環状線 改札方面」 sign; 11 m between its exits). None of the street is drawn inside this air (p60).
 */
import {AREA,heightOf,hull,insidePoly,type AreaPlan,type XZ} from './plan.ts'
import type {Vestibule} from './vestibule.ts'

export interface StationAir{
  /** Is there station air at (x, z), within `m` m in plan, somewhere between heights y0 and y1? */
  hits(x:number,z:number,y0:number,y1:number,m:number):boolean
  /** The same for the street's ground and ways, which also stay off other exits' openings (`streetAir`). */
  ground?(x:number,z:number,y0:number,y1:number,m:number):boolean
  /** Height bands of station air that a building outline holds or crosses, lowest first, overlapping ones joined. */
  over(ring:readonly (readonly [number,number])[]):[number,number][]
}
/** From just under a floor to just over its ceiling. */
const UNDER=.3,OVER=AREA.ceiling+.2
const CELL=4
interface Room{poly:XZ[];band:(x:number,z:number)=>[number,number];x0:number;x1:number;z0:number;z1:number}
export function stationAir(plan:AreaPlan,vestibules:readonly Vestibule[]=[]):StationAir{
  const rooms:Room[]=[]
  const add=(poly:XZ[],band:Room['band'])=>{const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[1]);rooms.push({poly,band,x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs)})}
  for(const s of plan.shapes){
    const run=s.run===undefined?undefined:plan.runs[s.run]
    // A stair up to the street comes out through the pavement: only what is below the street is the station's.
    const climbs=s.kind==='slope'&&!!run?.role&&'exit' in run.role&&Math.max(s.y0,s.y1)>-.01&&Math.min(s.y0,s.y1)<-.1
    add(s.poly,(x,z)=>{const h=heightOf(s,x,z);return [h-UNDER,climbs?Math.min(h+OVER,-UNDER):h+OVER]})
  }
  for(const v of vestibules){
    const p=plan.portals[v.portal],pts:XZ[]=[]
    for(const b of v.boxes){const s=Math.sin(b.yaw),c=Math.cos(b.yaw);for(const i of [-.5,.5])for(const j of [-.5,.5])pts.push([b.x+c*i*b.w+s*j*b.d,b.z-s*i*b.w+c*j*b.d])}
    const poly=pts.length>2?hull(pts):[]
    if(poly.length>2)add(poly,()=>[p.y-UNDER,p.y+OVER])
  }
  const grid=new Map<string,Room[]>(),REACH=1
  for(const r of rooms)for(let i=Math.floor((r.x0-REACH)/CELL);i<=Math.floor((r.x1+REACH)/CELL);i++)for(let j=Math.floor((r.z0-REACH)/CELL);j<=Math.floor((r.z1+REACH)/CELL);j++){
    const k=i+','+j;let l=grid.get(k);if(!l)grid.set(k,l=[]);l.push(r)}
  const at=(x:number,z:number)=>grid.get(Math.floor(x/CELL)+','+Math.floor(z/CELL))??[]
  return {
    hits(x,z,y0,y1,m){
      for(const r of at(x,z)){if(!insidePoly(r.poly,x,z,-Math.min(m,REACH)))continue;const [a,b]=r.band(x,z);if(y1>a&&y0<b)return true}
      return false
    },
    over(ring){
      const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs)
      const inside=(x:number,z:number)=>{let c=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [xi,zi]=ring[i],[xj,zj]=ring[j];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)c=!c}return c}
      const bands:[number,number][]=[],take=(r:Room,x:number,z:number)=>{const [a,b]=r.band(x,z);if(b>a)bands.push([a,b])}
      // Its walls: every 0.5 m along the outline (0.4 m clear of the rooms: their own walls stand there).
      ring.forEach((p,i)=>{const q=ring[(i+1)%ring.length],n=Math.max(1,Math.ceil(Math.hypot(q[0]-p[0],q[1]-p[1])/.5))
        for(let k=0;k<n;k++){const x=p[0]+(q[0]-p[0])*k/n,z=p[1]+(q[1]-p[1])*k/n;for(const r of at(x,z))if(insidePoly(r.poly,x,z,-.4))take(r,x,z)}})
      // Its underside and roof: the rooms wholly within the outline.
      for(const r of rooms){if(r.x1<x0||r.x0>x1||r.z1<z0||r.z0>z1)continue;for(const [x,z] of r.poly)if(inside(x,z))take(r,x,z)}
      bands.sort((a,b)=>a[0]-b[0])
      const out:[number,number][]=[]
      for(const b of bands){const l=out.at(-1);if(l&&b[0]<=l[1]+.3)l[1]=Math.max(l[1],b[1]);else out.push([...b])}
      return out
    },
  }
}
/** Station air for the street over the exit at `own`. Every exit's street has its own ground as 0, so a neighbour's pavement
 * lies higher or lower there (上野: exit 4's 1 m over the stair mouth of 5b): within MOUTH m of another exit's opening that
 * is nearer than `own`, only that exit draws the ground (at least its provisional apron, 10 m). */
const MOUTH=10
export function streetAir(air:StationAir,own:{x:number;z:number},others:readonly {x:number;z:number}[]):StationAir{
  const near=others.filter(o=>o!==own&&Math.hypot(o.x-own.x,o.z-own.z)<160)
  return {...air,ground:(x,z,y0,y1,m)=>air.hits(x,z,y0,y1,m)||near.some(o=>{const d=Math.hypot(x-o.x,z-o.z);return d<MOUTH&&d<Math.hypot(x-own.x,z-own.z)})}
}
/** What is left of the height range y0–y1 outside `bands` (lowest first), pieces under 0.5 m left out. */
export function outsideBands(y0:number,y1:number,bands:readonly (readonly [number,number])[]):[number,number][]{
  const out:[number,number][]=[];let y=y0
  for(const [a,b] of bands){if(b<=y||a>=y1)continue;if(a-y>=.5)out.push([y,a]);y=Math.max(y,b)}
  if(y1-y>=.5||y===y0)out.push([y,y1])
  return out
}
