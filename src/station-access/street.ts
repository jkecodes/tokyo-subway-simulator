import {namedEntrance} from '../station-realism/entrance-fronts.ts'
import * as T from 'three'
import type {Batch} from '../scene/geometry.ts'
import type {Platform} from '../course.ts'
import type {ComplexSurvey} from './atlas.ts'

const panel=new T.BoxGeometry()
/** Original schematic street markers (not copied headhouses). Never infer a stair/escalator
 * from wheelchair=no. Ground height is the game's station-level estimate, not a survey.
 * Only the active station's object lifecycle owns these instances, so no city-wide draws. */
export function placeStreetMarkers(b:Batch,st:Platform,station:ComplexSurvey,groundAt?:(x:number,z:number)=>number|null){
  if(st.ground===undefined)return
  const m=new T.Matrix4(),ground=st.ground
  const box=(x:number,z:number,y:number,w:number,h:number,d:number,key:string,color:number)=>{
    m.makeScale(w,h,d);m.setPosition(x,ground+y,z);b.add(panel,key,m,color)
  }
  for(const e of station.exits){
    const [x,z]=e.xy
    // Do not silently put a new obstruction on the active model track/platform if height is
    // inferred incorrectly at a surface station. The surveyed point still appears on the map.
    if(st.outside&&Math.abs(ground-b.course.frame(st.d).y)<4&&
       Math.hypot(x-st.stop.x,z-st.stop.y)<st.half+8)continue
    if(namedEntrance(b,st.stop.name,e.node,x,z,ground,groundAt))continue
    box(x,z,1.12,.19,2.24,.15,'steel',0x4e595d)
    box(x,z,2.14,.74,.47,.20,'paint',0xf0c14b)
    box(x,z,2.10,.26,.06,.213,'base',0x252a2c)
    if(e.lift)box(x,z,1.71,.40,.20,.17,'paint',0x6d94ab)
  }
}
