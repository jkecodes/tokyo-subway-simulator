import type {Course,Platform} from '../course.ts'

/** How far along the track anything can be seen, in metres (docs/platform-fixes.md).
 * Taken from the scene fog in RailWorld.lights(): FogExp2 hides 99.9 % of a colour once
 * (density × distance)² ≥ 6.9. Underground the camera's fog density is at least 0.0118 per metre
 * (inside a station box; 0.0175 in a running tunnel), so 240 m is fully fogged. In the open it is
 * 0.0045 at night and 0.00116 by day; 1500 m is 95 % fogged by day (a 3.7 m tall car is then about
 * two pixels high at 1080p) and fully fogged at night. Buildings, curves and tunnel walls are not
 * counted: this is a conservative distance limit, not a line-of-sight test. */
export const SIGHT={tunnel:240,open:1500}
/** The course's frames exist from −500 m to length + 500 m (course.ts `margin`); past that every
 * frame is clamped to the same point, so no car centre may be staged further out than this. */
export const COURSE_REACH=490
export const sightLimit=(c:Course,view:number)=>c.tunnel(view)?SIGHT.tunnel:SIGHT.open
/** Distance from a viewer at `view` (metres along the course) to the nearest point of a body
 * spanning centre ± half. */
export const gapTo=(view:number,centre:number,half:number)=>Math.max(0,Math.abs(centre-view)-half)
export const inSight=(c:Course,view:number,centre:number,half:number)=>gapTo(view,centre,half)<sightLimit(c,view)
/** The largest sight limit from anywhere on a platform (a walker may stand at either end). */
export function platformSight(c:Course,st:Platform){
  return Math.max(sightLimit(c,st.d-st.half),sightLimit(c,st.d),sightLimit(c,st.d+st.half))
}
