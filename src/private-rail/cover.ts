import evidence from './cover.json' with {type:'json'}
type Zone=[number,0|1,number]
type Span=[number,string]
const table:Record<string,Span[]>=Object.fromEntries(Object.entries(evidence.routes).map(([code,spans])=>
  [code,spans.map(([d,kind]):Span=>[Number(d),String(kind)])]))
/** Preserve real portal evidence without labelling unknown intervals as surveyed
 * surface. Unknown keeps the original visual default. Bridge short cartographic
 * holes bounded on both sides by tunnel matches; never extend beyond a portal. */
export function privateCoverZones(code:string,total:number,dir:1|-1,original:Zone[]):Zone[]{
  const spans=table[code]
  if(!spans)return original
  const intervals=spans.map(([start,k],i)=>{
    const end=spans[i+1]?.[0]??total
    const covered=k==='tunnel'||k==='unknown'&&end-start<=48&&spans[i-1]?.[1]==='tunnel'&&spans[i+1]?.[1]==='tunnel'
    return [dir===1?start:total-end,covered?1:0] as const
  }).sort((a,b)=>a[0]-b[0])
  const points=[...new Set([...original.map(z=>z[0]),...intervals.map(s=>s[0])])].sort((a,b)=>a-b)
  const result:Zone[]=[];let z=0,s=0
  for(const d of points){
    while(z+1<original.length&&original[z+1][0]<=d)z++
    while(s+1<intervals.length&&intervals[s+1][0]<=d)s++
    const cover=intervals[s][1],speed=original[z][2]
    if(!result.length||result.at(-1)![1]!==cover||result.at(-1)![2]!==speed)result.push([d,cover,speed])
  }
  return result
}
