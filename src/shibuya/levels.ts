import type {Line} from '../lines.ts'
import type {Track,Tracks} from '../course.ts'

/** Shibuya shares two physical platform levels between operators:
 * B3F is one island for the Hanzomon and Den-en-toshi lines, and B5F holds
 * the two Fukutoshin/Toyoko islands (docs/stations/shibuya-real.md).
 * The course model gave DT01 and TQ01 their own terrain-following heights
 * (about 9 m under the street) and the ZD through course a surface model
 * (6 m *above* the street, inside a tunnel), so the "same" island existed at
 * three different heights. These depths are the model rail heights already
 * used by Z01 and F16; they are estimates, not surveyed rail levels. */
export const SHIBUYA_RAIL={B3:-1.34,B5:-5.19} as const
const component:Record<string,{line:'DT'|'TQ';level:keyof typeof SHIBUYA_RAIL}>={
  DT:{line:'DT',level:'B3'},ZD:{line:'DT',level:'B3'},
  TQ:{line:'TQ',level:'B5'},FT:{line:'TQ',level:'B5'},
}
type Point=Track['profile'][number]

/** Rail height of the private line's next station out of Shibuya. Between the
 * two stations the course runs one even grade: the terrain-following model
 * points in between assumed the old 9 m-deep station and, pulled down to the
 * shared level, would have needed grades steeper than the real line. */
function nextStation(tracks:Tracks,code:'DT'|'TQ'){
  const t=tracks[code]?.[0],b=t?.stops[1]
  return b&&t.profile.find(p=>Math.abs(p[0]-b.d)<.01)?.[1]
}

/** Return the track with the Shibuya section reconciled, or the input unchanged. */
export function shibuyaLevels(line:Line,tracks:Tracks,track:Track):Track{
  const spec=component[line.code]
  if(!spec)return track
  const k=track.stops.findIndex(s=>line.stops[s.i]?.name==='渋谷')
  if(k<0)return track
  const rail=SHIBUYA_RAIL[spec.level],at=track.stops[k]
  const neighbour=[track.stops[k-1],track.stops[k+1]].find(s=>s&&line.stops[s.i]?.code.startsWith(spec.line)&&line.stops[s.i]?.code!==line.stops[at.i].code)
  const next=nextStation(tracks,spec.line)
  if(!neighbour||next===undefined)return track
  const lo=Math.min(at.d,neighbour.d),hi=Math.max(at.d,neighbour.d)
  const half=(d:number)=>track.profile.find(p=>Math.abs(p[0]-d)<.01)?.[2]??0
  const profile=[
    ...track.profile.filter(p=>p[0]<lo-.01||p[0]>hi+.01),
    [at.d,rail,half(at.d)] as Point,[neighbour.d,next,half(neighbour.d)] as Point,
  ].sort((p,q)=>p[0]-q[0])
  const height=new Map([[at,rail],[neighbour,next]])
  const stops=track.stops.map(s=>height.has(s)&&s.railZ!==undefined?{...s,railZ:height.get(s)}:s)
  return {...track,profile,stops}
}
