import type {Course} from '../course.ts'

/** A change of cover between open track and tunnel on one directional course.
 * `open` is +1 when the open track lies at larger distances than `d`. */
export type Portal={d:number;open:1|-1}

/** Track metres around a portal that get a cut approach (open side) and a
 * covered mouth (tunnel side). Measured over the course data, the rail at a
 * portal sits a median 3.4 m (90th percentile 11.7 m) under the DEM; 150 m
 * covers the ramp back up to the surface for those portals. The clearance
 * test samples this whole span. */
export const APPROACH=150
export const MOUTH=60

/** Depth of the rail under the surveyed ground at a portal that the cut
 * approach is drawn for. The deepest credible portal in the course data is
 * about 15.6 m; some through courses keep a flat placeholder profile on the
 * partner line (the ZD course on the Den-en-toshi line runs 17-55 m under
 * the DEM at its portals), and portals with the rail well above the DEM are
 * covered structures on embankment or viaduct. Those keep the generic pit. */
export const DEEPEST=16
const cache=new WeakMap<Course,Portal[]>()
/** Portals that get a drawn approach cut, headwall and covered mouth. */
export function tunnelPortals(c:Course):Portal[]{
  let list=cache.get(c)
  if(!list){
    list=[]
    const z=c.track.zones
    if(profiled(c))for(let i=1;i<z.length;i++){
      const d=z[i][0]
      if(z[i-1][1]===z[i][1]||d<-APPROACH||d>c.length+APPROACH)continue
      const depth=c.surfaceLevel(d)-c.frame(d).y
      if(depth<-1||depth>DEEPEST)continue
      list.push({d,open:z[i][1]?-1:1})
    }
    cache.set(c,list)
  }
  return list
}

/** A few added routes still carry a flat placeholder profile (every rail at
 * 0 m, whatever the ground). A modelled cutting there would be tens of metres
 * deep and meaningless; those routes keep the generic open formation. */
export const profiled=(c:Course)=>c.track.profile.some(p=>p[1]!==0)

/** The portal whose open approach contains d (distance from the portal ≤ APPROACH). */
export function approachOf(c:Course,d:number):Portal|undefined{
  let best:Portal|undefined,bestDistance=Infinity
  for(const p of tunnelPortals(c)){
    const k=(d-p.d)*p.open
    if(k>=-.5&&k<=APPROACH&&k<bestDistance){best=p;bestDistance=k}
  }
  return best
}
/** The portal whose covered mouth contains d (tunnel side, within MOUTH). */
export function mouthOf(c:Course,d:number):Portal|undefined{
  for(const p of tunnelPortals(c)){
    const k=(p.d-d)*p.open
    if(k>=-.5&&k<=MOUTH)return p
  }
  return undefined
}
/** Whether d is within the treated stretch (either side) of any portal. */
export function nearPortal(c:Course,d:number){
  return tunnelPortals(c).some(p=>Math.abs(d-p.d)<=APPROACH)
}
