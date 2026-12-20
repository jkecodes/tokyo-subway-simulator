/** Public-to-public thresholds, never station/fare portals. Both floor sheets must
 * overlap at the actual door/landing; longer approaches are walkable geometry. */
import type {CommerceEnd,CommerceSite} from './registry.ts'
export interface Name3 {ja:string;en:string;zh:string}
export interface Threshold {site:string;at:number[]}
export interface PublicLink {
 id:string;from:Threshold;to:Threshold;both:boolean;label:Name3;reverseLabel?:Name3
 /** Only for a mapped same-shaft lift; simulated travel time, not a timetable. */
 liftSeconds?:number
}
export interface PublicChoice {key:string;target:Threshold;name:Name3;liftSeconds:number}
export function publicChoices(links:readonly PublicLink[],site:string,x:number,z:number):PublicChoice[]{
 const within=(t:Threshold)=>t.site===site&&Math.hypot(x-t.at[0],z-t.at[1])<=1.65
 return links.flatMap(l=>{
   if(within(l.from))return [{key:l.id+':out',target:l.to,name:l.label,liftSeconds:l.liftSeconds??0}]
   if(l.both&&within(l.to))return [{key:l.id+':back',target:l.from,name:l.reverseLabel??l.label,liftSeconds:l.liftSeconds??0}]
   return []
 })
}
export const siteName=(s:CommerceSite):Name3=>({ja:s.title,en:s.en,zh:s.zh??s.title})
export const gateName=(e:CommerceEnd):Name3=>({ja:e.name+'・'+e.gate,en:e.en+' · '+(e.gateEn??e.gate),zh:(e.zh??e.name)+'・'+(e.gateZh??e.gate)})
