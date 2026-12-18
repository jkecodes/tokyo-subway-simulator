import type {TrackStop,Frame} from '../course.ts'
import type {ComplexSurvey,PlatformFootprint} from './atlas.ts'

/** Overrides are only for the two-track single-island/side-pair designs our geometry can directly
 * represent. Never convert a stacked, terminal or mixed four-track interchange to a single island. */
export const reviewedLayouts:Record<string,'island'|'side'>={
  J20:'island',     // Shibuya: shared Yamanote deck after the 2023 cutover.
  J19:'side',       // Harajuku: separate inner/outer platforms from March 2020.
  TQ05:'island',    // Gakugei-daigaku: one deck, two tracks.
  TQ06:'side',      // Toritsu-daigaku: opposing side platforms.
}
/** Cut the actual mapped, closed footprint perpendicular to the course heading. Reject ambiguous
 * overlaps, clipped outlines, track centre inside a platform, and untrustworthy broad matches. */
function section(ring:PlatformFootprint['ring'],p:Frame,side:number){
  const vertices=ring.map(([x,z])=>[(x-p.x)*p.dx+(z-p.z)*p.dz,side*((x-p.x)*(-p.dz)+(z-p.z)*p.dx)])
  const cross:number[]=[]
  for(let i=0,j=vertices.length-1;i<vertices.length;j=i++){
    const [a,x]=vertices[j],[b,y]=vertices[i]
    if((a<=0&&b>0)||(b<=0&&a>0))cross.push(x+(y-x)*(-a)/(b-a))
  }
  cross.sort((a,b)=>a-b)
  for(let i=0;i+1<cross.length;i+=2){
    const edge=cross[i],width=cross[i+1]-edge
    if(edge>=1&&edge<=2.5&&width>=3&&width<=18)return width
  }
}
export function mappedWidth(survey:ComplexSurvey|undefined,frames:Frame[],side:number,level?:string){
  if(!survey||frames.length!==3)return
  const candidates:number[]=[]
  for(const fp of survey.platforms){
    if(level!==undefined&&fp.level!==undefined&&fp.level!==level)continue
    const values=frames.map(f=>section(fp.ring,f,side))
    if(values.some(w=>w===undefined))continue
    const widths=(values as number[]).sort((a,b)=>a-b)
    if(widths[2]-widths[0]<=2.5)candidates.push(widths[1])
  }
  return candidates.length===1?Math.round(candidates[0]*10)/10:undefined
}
/** Model-default stops (src 0) take a reviewed override and a mapped platform width. A hand- or
 * source-matched stop keeps its data, unless the layout survey moved its platform to the other
 * side (`relaid`): its width was measured for the old face, so it is measured again or dropped. */
export function reviewedStop(s:TrackStop,code:string,survey:ComplexSurvey|undefined,at:(d:number)=>Frame):TrackStop{
  if(s.src!==0&&!s.relaid)return s
  const layout=s.src===0?reviewedLayouts[code]:undefined
  const side=layout==='island'?1:layout==='side'?-1:s.side
  const width=survey?.platforms.length?mappedWidth(survey,[-8,0,8].map(offset=>at(s.d+offset)),side,s.level):undefined
  if(s.src!==0&&width===undefined){const {width:_,...rest}=s;return rest}
  if(!layout&&width===undefined)return s
  return {...s,side,...layout&&{layout},...width!==undefined&&{width}}
}
