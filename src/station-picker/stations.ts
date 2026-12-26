import {throughRoutes} from '../through.ts'
import type {Line,Network,Dir,Stop} from '../lines.ts'
import {sharedAreas,transferEdges,type LinkKind,type LineStop} from './transfer-evidence.ts'

export type StopRef={line:Line;index:number}
export type Boarding=StopRef&{dir:Dir;host:Line}
export interface StationMarker{
  id:string;x:number;y:number;primary:StopRef;platforms:StopRef[];boardings:Boarding[]
}
export interface StationLink{a:StationMarker;b:StationMarker;kind:LinkKind;source:string}
/** 蒲田 ↔ 京急蒲田: the only street walk with a measured path (surface/kamata-street.ts) and time. */
export const isKamataWalk=(e:StationLink)=>e.kind==='public-street'&&[e.a,e.b].some(m=>markerStop(m).name==='京急蒲田')
const key=(code:string,name:string):LineStop=>`${code}/${name}`
// through.py keeps the previous operator's code at a seam; for a departure AT the
// seam the NEXT edge, not that stop code or the service's first operator, determines the line.
const seams:Record<string,string[]>={FT:['渋谷'],ZD:['渋谷'],NM:['目黒'],IM:['目黒'],TB:['中野','西船橋'],CJ:['綾瀬']}
const refKey=({line,index}:StopRef)=>line.code+':'+index

export function stationGraph(net:Network){
  const merged=new Map<string,string>()
  for(const group of sharedAreas)for(const k of group.stops)merged.set(k,group.stops[0])
  const markers=new Map<string,StationMarker>(),physical=new Map<LineStop,StationMarker>()
  const refs=new Map<string,StationMarker>()
  for(const line of Object.values(net)){
    if(throughRoutes[line.code])continue
    line.stops.forEach((s,index)=>{
      const platform=key(line.code,s.name),id=merged.get(platform)??platform,ref={line,index}
      let marker=markers.get(id)
      if(!marker){marker={id,x:s.x,y:s.y,primary:ref,platforms:[],boardings:[]};markers.set(id,marker)}
      marker.platforms.push(ref);physical.set(platform,marker);refs.set(refKey(ref),marker)
      for(const dir of [1,-1] as Dir[])if(line.stops[index+dir])marker.boardings.push({...ref,dir,host:line})
    })
  }
  // Stable position independent of the selected line. Use a real platform near the centre,
  // never generate a new platform or mutate a track, stop, or station coordinate.
  for(const m of markers.values()){
    const p=(r:StopRef)=>r.line.stops[r.index]
    const x=m.platforms.reduce((n,r)=>n+p(r).x,0)/m.platforms.length,y=m.platforms.reduce((n,r)=>n+p(r).y,0)/m.platforms.length
    const dist=(r:StopRef)=>(p(r).x-x)**2+(p(r).y-y)**2
    m.primary=m.platforms.reduce((a,b)=>dist(a)<=dist(b)?a:b);m.x=p(m.primary).x;m.y=p(m.primary).y
  }
  for(const [route,codes] of Object.entries(throughRoutes)){
    const line=net[route];if(!line)continue
    const boundaries=(seams[route]??[]).map(n=>line.stops.findIndex(s=>s.name===n))
    if(boundaries.length!==codes.length-1||boundaries.some((b,i)=>b<1||(i>0&&b<=boundaries[i-1])))throw Error('Invalid through-service boundaries: '+route)
    line.stops.forEach((s,index)=>{
      const ref={line,index}
      for(const dir of [1,-1] as Dir[]){
        if(!line.stops[index+dir])continue
        const edge=dir===1?index:index-1
        const host=net[codes[boundaries.filter(b=>b<=edge).length]]
        const m=host&&physical.get(key(host.code,s.name))
        if(!m)throw Error('No boarding area for '+route+':'+s.name)
        m.boardings.push({...ref,dir,host});refs.set(refKey(ref)+':'+dir,m)
        if(!refs.has(refKey(ref))||m.platforms.some(r=>r.line.stops[r.index].code===s.code))refs.set(refKey(ref),m)
      }
    })
  }
  const links:StationLink[]=[],seen=new Set<string>()
  for(const e of transferEdges){
    const a=physical.get(e.a),b=physical.get(e.b)
    if(!a||!b||a===b)continue
    const id=[a.id,b.id].sort().join('|')+':'+e.kind
    if(!seen.has(id)){seen.add(id);links.push({a,b,kind:e.kind,source:e.source})}
  }
  return {markers:[...markers.values()],links,of:(ref:StopRef,dir?:Dir)=>(dir&&refs.get(refKey(ref)+':'+dir))||refs.get(refKey(ref))!,
    linksAt:(m:StationMarker)=>links.filter(e=>e.a===m||e.b===m),
    at:(code:string,name:string)=>physical.get(key(code,name))}
}
export type StationGraph=ReturnType<typeof stationGraph>
const cache=new WeakMap<Network,StationGraph>()
export function graphFor(net:Network){let g=cache.get(net);if(!g){g=stationGraph(net);cache.set(net,g)}return g}
export const containsLine=(m:StationMarker,line:Line)=>m.platforms.some(r=>r.line===line)||m.boardings.some(r=>r.line===line)
export function groupsAt(m:StationMarker,filter?:Line){
  const groups=new Map<Line,Boarding[]>()
  for(const b of m.boardings){
    if(filter&&(throughRoutes[filter.code]?b.line!==filter:b.host!==filter))continue
    const options=groups.get(b.host)??[];options.push(b);groups.set(b.host,options)
  }
  return groups
}
export function markerStop(m:StationMarker):Stop{return m.primary.line.stops[m.primary.index]}
