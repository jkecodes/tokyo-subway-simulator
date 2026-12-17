/** Offline cover classification, from independently map-matching each direction.
 * "surface" is GSI's ordinary open formation: at grade, cutting and embankment
 * cannot be distinguished here. "elevated" also includes bridges. */
export type Structure = 'surface'|'elevated'|'underground'|'tunnel'|'cutting'|'embankment'|'viaduct'|'unknown'
export type StructureRun = [start:number, kind:Structure]
export type StructureTable = {routes:Record<string,[StructureRun[],StructureRun[]]>}
export type Zone = [distance:number,tunnel:0|1,kmh:number]

export function structureAt(runs:StructureRun[] | undefined, d:number):Structure {
  if(!runs?.length)return 'unknown'
  let low=0, high=runs.length
  while(low+1<high){
    const mid=(low+high)>>>1
    if(runs[mid][0]<=d)low=mid
    else high=mid
  }
  return runs[low][1]
}
const dark=(kind:Structure)=>kind==='underground'||kind==='tunnel'

/** Preserve all original speed restrictions and the legacy cover at unmatched
 * stretches. Short gaps bracketed by matches of identical cover can inherit
 * it for rendering, but never appear in the audit as surveyed facts. */
export function coverZones(legacy:Zone[], runs:StructureRun[]):Zone[] {
  if(!runs.length)return legacy
  const bounds=[...new Set([...legacy.map(e=>e[0]),...runs.map(e=>e[0])])].sort((a,b)=>a-b)
  const zones:Zone[]=[]
  let i=0,j=0
  for(const d of bounds){
    while(i+1<legacy.length&&legacy[i+1][0]<=d)i++
    while(j+1<runs.length&&runs[j+1][0]<=d)j++
    let kind=runs[j][1]
    if(kind==='unknown'&&j>0&&j+1<runs.length&&runs[j+1][0]-runs[j][0]<=120){
      const before=runs[j-1][1],after=runs[j+1][1]
      if(before!=='unknown' && after!=='unknown' && dark(before)===dark(after))kind=before
    }
    const isTunnel=kind==='unknown'?legacy[i][1]:Number(dark(kind)) as 0|1
    if(!zones.length||zones.at(-1)![1]!==isTunnel||zones.at(-1)![2]!==legacy[i][2]){
      zones.push([d,isTunnel,legacy[i][2]])
    }
  }
  return zones
}
