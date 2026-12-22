/** Public-to-public thresholds, never station/fare portals. Both floor sheets must
 * overlap at the actual door/landing; longer approaches are walkable geometry. */
import type {CommerceEnd,CommerceSite} from './registry.ts'
export interface Name3 {ja:string;en:string;zh:string}
/** `span`: a threshold across a wide stair head or foot (p52): the F zone is LINK_REACH around the segment
 * `at ± axis·half` instead of around the point alone, and the arrival keeps the walker's place across the flight
 * (clamped to the other end's span). Only on links whose two ends are the same spot in the same frame. */
export interface Threshold {site:string;at:number[];span?:{axis:number[];half:number}}
export interface PublicLink {
 id:string;from:Threshold;to:Threshold;both:boolean;label:Name3;reverseLabel?:Name3
 /** Only for a mapped same-shaft lift; simulated travel time, not a timetable. */
 liftSeconds?:number
}
export interface PublicChoice {key:string;target:Threshold;name:Name3;liftSeconds:number}
/** How close the walker must stand to a threshold for the link to be offered (F). */
export const LINK_REACH=1.65
/** How far ahead of that the HUD already names the link and says which way it is (p52). */
export const LINK_APPROACH=6
/** Across-offset of (x, z) on a spanned threshold, clamped to its span (0 for a point threshold). */
const across=(t:Threshold,x:number,z:number)=>{if(!t.span)return 0;const [ax,az]=t.span.axis,o=(x-t.at[0])*ax+(z-t.at[1])*az;return Math.max(-t.span.half,Math.min(t.span.half,o))}
/** Distance from (x, z) to the threshold's zone centre line (its point, or its span segment). */
export function reachOf(t:Threshold,x:number,z:number){
 const o=across(t,x,z),[ax,az]=t.span?.axis??[0,0]
 return Math.hypot(x-(t.at[0]+ax*o),z-(t.at[1]+az*o))
}
/** Where a link taken from (x, z) at `from` arrives: `to`, moved across by the walker's own offset when both are spanned. */
function arrival(from:Threshold,to:Threshold,x:number,z:number):Threshold{
 if(!from.span||!to.span)return to
 const o=Math.max(-to.span.half,Math.min(to.span.half,across(from,x,z))),[ax,az]=to.span.axis
 return o===0?to:{site:to.site,at:[to.at[0]+ax*o,to.at[1]+az*o],span:to.span}
}
export function publicChoices(links:readonly PublicLink[],site:string,x:number,z:number):PublicChoice[]{
 const within=(t:Threshold)=>t.site===site&&reachOf(t,x,z)<=LINK_REACH
 return links.flatMap(l=>{
   if(within(l.from))return [{key:l.id+':out',target:arrival(l.from,l.to,x,z),name:l.label,liftSeconds:l.liftSeconds??0}]
   if(l.both&&within(l.to))return [{key:l.id+':back',target:arrival(l.to,l.from,x,z),name:l.reverseLabel??l.label,liftSeconds:l.liftSeconds??0}]
   return []
 })
}
export type Bearing='ahead'|'right'|'left'|'behind'
export interface PublicApproach {key:string;name:Name3;metres:number;bearing:Bearing}
/** The nearest link threshold on `site` that is not yet in reach but within LINK_APPROACH: what the HUD names
 * ahead of time, with the metres to its zone and which way it lies from the heading `look` (CommerceWalk: forward
 * is (-sin, -cos), right (cos, -sin)). Undefined when a link is already offered here or none is near. */
export function publicApproach(links:readonly PublicLink[],site:string,x:number,z:number,look:number):PublicApproach|undefined{
 if(publicChoices(links,site,x,z).length)return
 let best:PublicApproach|undefined,bestD=Infinity
 const consider=(t:Threshold,key:string,name:Name3)=>{
  if(t.site!==site)return
  const d=reachOf(t,x,z);if(d>LINK_REACH+LINK_APPROACH||d>=bestD)return
  const o=across(t,x,z),[ax,az]=t.span?.axis??[0,0],vx=t.at[0]+ax*o-x,vz=t.at[1]+az*o-z
  const f=-Math.sin(look)*vx-Math.cos(look)*vz,r=Math.cos(look)*vx-Math.sin(look)*vz
  const bearing:Bearing=f>=Math.abs(r)*1.2?'ahead':f<=-Math.abs(r)?'behind':r>0?'right':'left'
  bestD=d;best={key,name,metres:Math.max(0,d-LINK_REACH),bearing}
 }
 for(const l of links){consider(l.from,l.id+':out',l.label);if(l.both)consider(l.to,l.id+':back',l.reverseLabel??l.label)}
 return best
}
export const siteName=(s:CommerceSite):Name3=>({ja:s.title,en:s.en,zh:s.zh??s.title})
export const gateName=(e:CommerceEnd):Name3=>({ja:e.name+'・'+e.gate,en:e.en+' · '+(e.gateEn??e.gate),zh:(e.zh??e.name)+'・'+(e.gateZh??e.gate)})
