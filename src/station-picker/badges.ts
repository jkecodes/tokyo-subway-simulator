import type {Line,Dir} from '../lines.ts'
import type {StationMarker,StopRef} from './stations.ts'
export function stationBadges(m:StationMarker,route?:Line,dir?:Dir){
  const host=m.boardings.find(b=>b.line===route&&b.dir===dir)?.host??route
  const ordered=host?[...m.platforms].sort((a,b)=>Number(b.line===host)-Number(a.line===host)):m.platforms
  const seen=new Set<string>()
  return ordered.filter(({line,index})=>{
    const s=line.stops[index]
    const id=line.operator+':'+s.code
    if(seen.has(id))return false
    seen.add(id);return true
  })
}
export const markOf=({line,index}:StopRef)=>({raw:line.stops[index].code,color:line.color})
