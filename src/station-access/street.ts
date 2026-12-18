import {namedEntrance} from '../station-realism/entrance-fronts.ts'
import type {Batch} from '../scene/geometry.ts'
import type {Platform} from '../course.ts'
import type {ComplexSurvey} from './atlas.ts'
import {entranceArchetype,exitPalette,exitRef,hash,operatorFamily,stationArchetype} from './exit-archetypes.ts'
import {ensureExitMaterials,entranceHousing} from './exit-housing.ts'
import {templateExit} from './exit-shaft.ts'

export const labelledPlates=16

/** Street side of a station. (1) The procedural walkable exit flight is enclosed and carried to
 * a street housing at drawn ground level (exit-shaft.ts), so the climb never opens onto the
 * outside of the tunnel/station box. (2) Each surveyed OSM entrance gets an original, covered
 * housing on a paved apron that drops to the drawn terrain; its form follows the station's
 * archetype with deterministic variation, and its plate shows the surveyed exit id.
 * Never infer a stair/escalator from wheelchair=no. Ground height is the game's terrain or
 * station-level estimate, not a survey. Only the active station's object lifecycle owns these
 * instances, so no city-wide draws. Housings are visual only: no collision or walk paths. */
export function placeStreetMarkers(b:Batch,st:Platform,station:ComplexSurvey|undefined,groundAt?:(x:number,z:number)=>number|null){
  ensureExitMaterials(b.kit)
  templateExit(b,st,station,groundAt)
  if(!station||st.ground===undefined)return
  const ground=st.ground,code=b.course.line.code
  const base=stationArchetype(code,b.course.line.stops,st.stop),family=operatorFamily(code)
  // Printed plates are one texture/draw each: label the entrances nearest the station (big
  // complexes list 80+); the rest show a blank plate. Plain ids only, shared between stations.
  const near=new Set(station.exits.filter(e=>e.ref&&!e.lift).sort((a,b)=>Math.hypot(a.xy[0]-st.stop.x,a.xy[1]-st.stop.y)-Math.hypot(b.xy[0]-st.stop.x,b.xy[1]-st.stop.y)||a.node-b.node).slice(0,labelledPlates))
  for(const e of station.exits){
    const [x,z]=e.xy
    // Do not silently put a new obstruction on the active model track/platform if height is
    // inferred incorrectly at a surface station. The surveyed point still appears on the map.
    if(st.outside&&Math.abs(ground-b.course.frame(st.d).y)<4&&
       Math.hypot(x-st.stop.x,z-st.stop.y)<st.half+8)continue
    if(namedEntrance(b,st.stop.name,e.node,x,z,ground,groundAt))continue
    const arch=entranceArchetype(st.stop.name,base,e)
    // Stairs descend toward the station: the mouth faces away from the complex centre.
    const dx=x-st.stop.x,dz=z-st.stop.y,yaw=Math.hypot(dx,dz)>.5?Math.atan2(dx,dz):(hash(String(e.node))%628)/100
    entranceHousing(b,arch,exitPalette(arch,family,st.stop.name+'#'+e.node,b.course.line.color),
      {X:x,Z:z,yaw,ground,surface:groundAt,ref:exitRef(e),seed:hash(st.stop.name+e.node),atGrade:st.outside,labelled:near.has(e)})
  }
}
