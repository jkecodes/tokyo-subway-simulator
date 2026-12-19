import data from './tunnel-cover.json' with {type:'json'}
import type {Track} from '../course.ts'
import type {Line} from '../lines.ts'

/** Tunnel cover repair (docs/infrastructure/tunnel-cover.md).
 *
 * The rail profile and the tunnel zones come from several generated sources
 * (courses.json, infrastructure/routes.json, track-structures.json). Around a
 * few stations they put an underground station box or a running tunnel above
 * the terrain (DEM). scripts/infrastructure/tunnel-cover.mjs computes, from
 * the DEM and the station layout table (docs/stations/layouts), a replacement
 * for the profile and the cover inside short windows of track; this applies
 * it to whichever source the course was built from, after every other step.
 *
 * Each window runs from one station centre to another. Inside it the profile
 * points are replaced and the cover (tunnel or open) is replaced; speeds and
 * everything outside the windows stay as the sources give them. */
export type CoverWindow={
  from:number;to:number
  /** Profile points [d, rail altitude, level half-length] replacing every point in from…to;
   * absent when the window only changes the cover. */
  profile?:[number,number,number][]
  /** Cover from each distance on, until the next entry or `to`: 1 tunnel, 0 open. */
  cover:[number,0|1][]
  /** Fitted to the course as loadTracks() builds it, whose rail here differs from courses.json:
   * a course built straight from courses.json skips the window. */
  game?:true
}
export type CoverRepair={
  /** 'routes': computed on the profile from infrastructure/routes.json, which loadTracks puts in
   * place; a course built straight from courses.json (no routes profile) keeps its own data. */
  source?:'routes'
  windows:CoverWindow[];railZ?:Record<string,number>
}
export type CoverRepairTable={routes:Record<string,(CoverRepair|null)[]>}

/** The table in use. The generator script empties it to read the unrepaired courses. */
export const coverRepair:{table:CoverRepairTable}={table:data as unknown as CoverRepairTable}

type Zone=Track['zones'][number]
/** Cover in effect at d in a zone list. */
const coverAt=(zones:Zone[],d:number)=>{let c=zones[0]?.[1]??0;for(const z of zones){if(z[0]<=d)c=z[1];else break}return c}
const speedAt=(zones:Zone[],d:number)=>{let v=zones[0]?.[2]??0;for(const z of zones){if(z[0]<=d)v=z[2];else break}return v}

/** Replace the cover inside [from, to) with `cover`, keeping every speed. */
export function replaceCover(zones:Zone[],w:Pick<CoverWindow,'from'|'to'|'cover'>):Zone[]{
  const inside=(d:number)=>d>=w.from&&d<w.to
  const cut=[...new Set([...zones.map(z=>z[0]),...w.cover.map(c=>c[0]),w.from,w.to])].sort((a,b)=>a-b)
  const out:Zone[]=[]
  for(const d of cut){
    let tunnel=coverAt(zones,d)
    if(inside(d))for(const [at,c] of w.cover)if(at<=d)tunnel=c
    const kmh=speedAt(zones,d)
    if(!out.length||out.at(-1)![1]!==tunnel||out.at(-1)![2]!==kmh)out.push([d,tunnel,kmh])
  }
  return out
}

/** The course track with its cover repair applied, or the input unchanged. */
export function repairCover(line:Line,dir:1|-1,track:Track):Track{
  const r=coverRepair.table.routes[line.code]?.[dir>0?0:1]
  if(!r||r.source==='routes'&&!track.infra?.profile)return track
  let profile=track.profile,zones=track.zones
  for(const w of r.windows){
    if(w.game&&!track.infra)continue
    if(w.profile)profile=[...profile.filter(p=>p[0]<w.from-.01||p[0]>w.to+.01),...w.profile].sort((a,b)=>a[0]-b[0])
    zones=replaceCover(zones,w)
  }
  const railZ=r.railZ??{}
  const stops=track.stops.map(s=>{const z=railZ[line.stops[s.i]?.code];return z===undefined?s:{...s,railZ:z}})
  return {...track,profile,zones,stops}
}
