/** The real 番線 (station-access/tracks.ts) on the riding/driving HUD's trip box (hud.ts #next-stop).
 * Kept free of the DOM so tests can read it. A platform is read by Platform.i, its place in line.stops,
 * never Platform.index (its order along a course that is reversed when dir = -1; issue #9). */
import type {Dir,Line} from './lines.ts'
import {trackLabel,tracksFor} from './station-access/tracks.ts'

export type TrackLang='ja'|'en'|'zh'
type Stop={i:number;index:number}
/** What the trip box needs from a Simulation: its course and the platforms it is between. */
export type TripView={course:{line:Line;dir:Dir};current:Stop;target:Stop;final:Stop;stopped:boolean}

/** "14番線" / "Track 14" / "14 號月台" for this platform in the course's direction, or '' at an unsurveyed stop. */
export function platformTrackLabel(line:Line,dir:Dir,platform:{i:number}|undefined,lang:TrackLang){
  return platform?trackLabel(tracksFor(line,platform.i,dir),lang):''
}
/** The trip box names one station in large type: the one the train is stopped at, or else the one it will stop at
 * next (the HUD's own rule, nearTerminus included). `shown` is that station's 番線, which while moving is the
 * track the train will arrive on. While stopped short of the last stop the box also says "次は …", and `next` is
 * that next stop's 番線 on arrival, in the same direction. Either is '' when the station has no surveyed track. */
export function tripTracks(sim:TripView,lang:TrackLang):{shown:string;next:string}{
  const {line,dir}=sim.course
  const nearTerminus=sim.current.index===sim.final.index
  const target=nearTerminus?sim.current:sim.target
  const shown=sim.stopped?sim.current:target
  return {
    shown:platformTrackLabel(line,dir,shown,lang),
    next:sim.stopped&&!nearTerminus?platformTrackLabel(line,dir,target,lang):''
  }
}
