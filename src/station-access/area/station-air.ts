/**
 * The air inside a station area (its floors up to their ceilings, its stairs, its doorways' vestibules), for what is
 * drawn of the street over it (area/view.ts exit tops). The street follows the real ground, but the area's floors are
 * whole levels under each exit's own ground (4 m a floor): where the ground falls away from an exit on a hill, the
 * pavement, the roads and the buildings standing on it came down through the ceilings (p59 QA, 上野 B1: dark slabs
 * across the 「大環状線 改札方面」 sign; 11 m between its exits). None of the street is drawn inside this air (p60).
 */
import {AREA,area,heightOf,hull,insidePoly,subtractPoly,type AreaPlan,type XZ} from './plan.ts'
import type {Vestibule} from './vestibule.ts'

export interface StationAir{
  /** Is there station air at (x, z), within `m` m in plan, somewhere between heights y0 and y1? */
  hits(x:number,z:number,y0:number,y1:number,m:number):boolean
  /** The same for the street's ground and ways, which also stay off other exits' openings (`streetAir`). */
  ground?(x:number,z:number,y0:number,y1:number,m:number):boolean
  /** Height bands of station air that a building outline holds or crosses, lowest first, overlapping ones joined. */
  over(ring:readonly (readonly [number,number])[]):[number,number][]
  /** p62: a building standing over the open mouth of an exit stair (the stair climbs inside a mapped building: an exit
   * that is a doorway in it): from `y0` to `y1` it is drawn as `pieces`, its outline with each such mouth cut out, so its
   * underside is not a slab across the stair. Undefined where no mouth is under it. */
  mouths?(ring:readonly (readonly [number,number])[]):{y0:number;y1:number;pieces:XZ[][]}|undefined
  /** p62: is (x, z), within `m` m, over the open mouth of an exit stair (no street slab over it)? The street's ground and
   * ways are not drawn there (a terrain cell is opened by its centre only: a diagonal stair kept corners of cells over it). */
  mouth?(x:number,z:number,m:number):boolean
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
  // p62 (上野 6 / 7 / 8, 銀座 B8 / C6 / …): an exit that is a doorway in a mapped building has its stair inside that building,
  // and the air over a stair to the street ends 0.3 m under the street (the pavement stays over its deep part), so the
  // building was drawn from there up: its underside lay across the stair's open mouth 0.2–2.3 m over the steps. The open
  // mouth is where the stair has no street slab over it (corridor-build.ts flightBoxes: a tread less than 2.6 m deep),
  // and on toward the street 2.5 m past its top, through the building's wall at the door.
  const mouthRects:{poly:XZ[];stair:XZ[];at:(x:number,z:number,m:number)=>boolean}[]=[]
  for(const r of plan.runs){
    if(r.kind!=='stair'||!r.role||!('exit' in r.role)||Math.abs(r.b.y)>.01||r.a.y>-.1)continue
    const run=Math.hypot(r.a.x-r.b.x,r.a.z-r.b.z);if(run<.5)continue
    const ux=(r.a.x-r.b.x)/run,uz=(r.a.z-r.b.z)/run,slope=(r.b.y-r.a.y)/run,open=Math.min(run,2.6/slope)+.3,h=AREA.stairHalf+.25
    const box=(u0:number,u1:number):XZ[]=>{const p:XZ[]=[[r.b.x+ux*u0-uz*h,r.b.z+uz*u0+ux*h],[r.b.x+ux*u1-uz*h,r.b.z+uz*u1+ux*h],[r.b.x+ux*u1+uz*h,r.b.z+uz*u1-ux*h],[r.b.x+ux*u0+uz*h,r.b.z+uz*u0-ux*h]];return area(p)<0?p.reverse():p}
    const at=(x:number,z:number,m:number)=>{const u=(x-r.b.x)*ux+(z-r.b.z)*uz,v=-(x-r.b.x)*uz+(z-r.b.z)*ux;return u>-m&&u<open+m&&Math.abs(v)<AREA.stairHalf+.1+m}
    mouthRects.push({poly:box(-2.5,open),stair:box(0,open),at})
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
    mouth(x,z,m){return mouthRects.some(q=>q.at(x,z,m))},
    mouths(ring){
      const inside=(x:number,z:number)=>{let c=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [xi,zi]=ring[i],[xj,zj]=ring[j];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)c=!c}return c}
      // A mouth whose stair (not only the 2.5 m on toward the street) the building stands over: sampled every 0.5 m.
      const under=mouthRects.filter(m=>{const [a,b,,d]=m.stair,n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.5),k=Math.ceil(Math.hypot(d[0]-a[0],d[1]-a[1])/.5)
        for(let i=0;i<=n;i++)for(let j=0;j<=k;j++){const x=a[0]+(b[0]-a[0])*i/n+(d[0]-a[0])*j/k,z=a[1]+(b[1]-a[1])*i/n+(d[1]-a[1])*j/k;if(inside(x,z))return true}
        return false})
      if(!under.length)return
      let pieces:XZ[][]=[ring.map(p=>[p[0],p[1]] as XZ)]
      for(const m of under)pieces=pieces.flatMap(p=>subtractPoly(p,m.poly))
      return {y0:-UNDER,y1:OVER,pieces}
    },
  }
}
/** Station air for the street over the exit at `own`. Every exit's street has its own ground as 0, so a neighbour's pavement
 * lies higher or lower there (上野: exit 4's 1 m over the stair mouth of 5b): within MOUTH m of another exit's opening that
 * is nearer than `own`, only that exit draws the ground (at least its provisional apron, 10 m). */
const MOUTH=10
export function streetAir(air:StationAir,own:{x:number;z:number},others:readonly {x:number;z:number}[]):StationAir{
  const near=others.filter(o=>o!==own&&Math.hypot(o.x-own.x,o.z-own.z)<160)
  return {...air,ground:(x,z,y0,y1,m)=>air.hits(x,z,y0,y1,m)||!!air.mouth?.(x,z,m)||near.some(o=>{const d=Math.hypot(x-o.x,z-o.z);return d<MOUTH&&d<Math.hypot(x-own.x,z-own.z)})}
}
/** What is left of the height range y0–y1 outside `bands` (lowest first), pieces under 0.5 m left out. */
export function outsideBands(y0:number,y1:number,bands:readonly (readonly [number,number])[]):[number,number][]{
  const out:[number,number][]=[];let y=y0
  for(const [a,b] of bands){if(b<=y||a>=y1)continue;if(a-y>=.5)out.push([y,a]);y=Math.max(y,b)}
  if(y1-y>=.5||y===y0)out.push([y,y1])
  return out
}
