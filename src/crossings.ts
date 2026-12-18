import type {Course} from './course.ts'
import {clamp,smoothstep} from './lines.ts'
/** Scenery for a game, not a railway controller. Absence of a tag is unknown. */
export type Site={nodes:number[];axis:number;width:number;gate?:'full'|'half'|'double_half'|'yes';light?:true;bell?:true;signalOnly?:true}
export type CrossingDB={sites:Record<number,Site>;routes:Record<string,[[number,number][],[number,number][]]>}
export type Crossing=Site & {id:number;d:number;slope:number;gap:number;cut:number}
export type Consist={position:number;direction:1|-1;half:number}
const installed=new WeakMap<Course,Crossing[]>()
const none:Crossing[]=[]
export const sitesFor=(c:Course)=>installed.get(c)??none
export function resolveSites(c:Course,db:CrossingDB,gapAt:(c:Course,d:number)=>number){
  const resolved:Crossing[]=[]
  for(const [d,id] of db.routes[c.line.code]?.[c.dir===1?0:1]??[]){
    const site=db.sites[id], f=c.frame(d), gap=gapAt(c,d)
    if(site.signalOnly)continue // Wakabayashi: one real complex; neither direction currently fits.
    const wx=Math.cos(site.axis),wz=Math.sin(site.axis)
    const lateral=-f.dz*wx+f.dx*wz
    if(Math.abs(lateral)<.4)continue // a nearly parallel/ambiguous street needs a custom mesh
    const slope=(f.dx*wx+f.dz*wz)/lateral
    const cut=(site.width*.5+1)/Math.abs(lateral)+Math.abs(slope)*(gap+4.5)+1
    const st=c.nearest(d)
    if(Math.abs(st.d-d)<=st.half+cut||d-cut<=0||d+cut>=c.length)continue
    if(c.track.water?.some(([a,b])=>a<=d+cut&&b>=d-cut))continue
    const incompatible=(x:number)=>c.tunnel(x)||['underground','tunnel','elevated','viaduct'].includes(c.structure(x))
    if(incompatible(d-cut)||incompatible(d)||incompatible(d+cut)||
      c.track.structures?.some(([at])=>at>d-cut&&at<d+cut&&incompatible(at)))continue
    resolved.push({...site,id,d,slope,gap,cut})
  }
  // Suppress unresolved close neighbours instead of drawing overlapping streets
  // or merging objects with no shared road topology.
  return resolved.filter((s,i)=>resolved.slice(Math.max(0,i-1),i+2).every(t=>s===t||Math.abs(t.d-s.d)>s.cut+t.cut))
}
let loading:Promise<CrossingDB>|undefined
export async function installSites(c:Course,gapAt:(c:Course,d:number)=>number){
  loading??=fetch('/data/crossing-sites.json').then(async r=>{if(!r.ok)throw Error('Crossing data unavailable');return await r.json() as CrossingDB}).catch(e=>{loading=undefined;throw e})
  const sites=resolveSites(c,await loading,gapAt);installed.set(c,sites)
  return sites
}
// Deterministic distance envelopes make seek, pause, and reverse-direction rides agree.
// These are artistic animation distances; they are not actual signalling parameters.
export function crossingPose(d:number,cut:number,trains:Consist[],elapsed:number){
  let closed=0,warning=false
  for(const t of trains){
    const ahead=(d-t.position)*t.direction
    const front=ahead-t.half-cut,rear=-ahead-t.half-cut
    if(front>=130||rear>=32)continue
    warning=true
    closed=Math.max(closed,front>0?1-smoothstep(18,96,front):1-smoothstep(5,30,Math.max(0,rear)))
  }
  return {closed,warning,flash:warning?Math.floor(elapsed*2.4)%2:-1}
}
const audible=new WeakMap<Course,readonly number[]>()
export const setRinging=(c:Course,sites:readonly number[])=>{audible.set(c,sites)}
export function bellGain(c:Course,ear:number){
  let g=0
  for(const d of audible.get(c)??[])g=Math.max(g,clamp(1-Math.abs(d-ear)/90,0,1)**2)
  return g
}
