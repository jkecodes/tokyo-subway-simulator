import {terrain} from '../infrastructure/ground.ts'
import {currentMap,type PositionSource} from '../pov/location.ts'
import {openStationMap} from './entry.ts'
import {nearestFloor,type StationMapModel} from './model.ts'

type Cam={camera:{position:{x:number;y:number;z:number}}}
type Inside=Cam&{walk:{sample:()=>{y:number}}}
type Trip={phase:string;street?:Cam;inside:Inside;back?:Inside}
/** What the game's walk exposes of the view it is drawing: guided trips render in their own camera, the world camera stays behind. */
export type GameWorld=PositionSource&{footStation?:{stop:{name:string}};shibuya?:Trip;complexTrip?:Trip}
/** The camera whose view the player is looking through right now. */
function eye(w:GameWorld){
  const trip=w.shibuya??w.complexTrip
  if(trip&&w.mode==='platform')return (trip.phase==='street'&&trip.street?trip.street:trip.phase==='return'&&trip.back?trip.back:trip.inside).camera
  return w.azabudai?.camera??w.toranomon?.camera??w.kamata?.camera??w.kanda?.camera??(w.surface as Cam|undefined)?.camera??w.camera
}
/** Where the player stands, in the map's own terms: ground metres and a floor of the map.
 * Standing on a platform, the marker is on the map's platform for the course's line: where the walk really stands if the map's platform is
 * there, else the middle of the map's platform (Shibuya's hand-built platforms are drawn from OSM, not from the course).
 * Anywhere else (stairs, concourse, guided trips) it is the walk's own position, on the nearest floor to the eye height above the street (4 m a floor). */
export function playerOf(w:GameWorld,model:Pick<StationMapModel,'floors'|'platforms'>){
  const {x,z}=currentMap(w).center,y=eye(w).position.y
  const code=w.course.line.code,standing=w.mode==='platform'&&!w.shibuya&&!w.complexTrip&&w.walker?.positionName==='platform'
  const here=model.platforms.filter(p=>p.lines.includes(code)||p.code===code).sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))[0]
  if(standing&&here)return Math.hypot(here.x-x,here.z-z)<=here.half+12?{x,z,floor:here.floor}:{x:here.x,z:here.z,floor:here.floor}
  // A guided trip walks in plan metres where the street is 0: its own sample height says which floor it is on.
  const trip=w.mode==='platform'?w.shibuya??w.complexTrip:undefined
  if(trip)return {x,z,floor:trip.phase==='street'?nearestFloor(model.floors,0):nearestFloor(model.floors,(trip.phase==='return'&&trip.back?trip.back:trip.inside).walk.sample().y/4)}
  const ground=terrain?.at(x,z)??0
  return {x,z,floor:nearestFloor(model.floors,(y-1.6-ground)/4)}
}
/** Open the map for the station the player is walking in, with the real position as "you are here". The game pauses while it is open. */
export async function openGameStationMap(w:GameWorld,onClose:()=>void){
  const name=w.footStation?.stop.name
  if(!name)throw new Error('No station')
  const ui=await openStationMap(name,{onClose})
  ui.setPlayer(playerOf(w,ui.model))
  return ui
}
