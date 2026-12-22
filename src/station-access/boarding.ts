/**
 * Walk-in boarding from a platform (RailWorld.getOn, the G key and walking into an open doorway).
 * One function decides whether the walker can board here and now, and the platform HUD uses the
 * same answer to tell the player what is missing (docs/controls.md, "上車"). The thresholds are the
 * ones getOn always used; this module only names them and reports which one failed:
 *
 * - on the platform floor (not on the stair or concourse), inside the gates;
 * - the platform's own train berthed here: the simulation's current stop is this platform and the
 *   train stands within 1.25 m of its stopping mark;
 * - its doors on this platform's side fully open (phase open, speed ≈ 0, doors ≥ 0.99);
 * - the walker within 0.65 m of the platform edge (the walkable line starts 0.21 m from it);
 * - the walker in front of a door: within doorWidth/2 − 0.18 m of a door centre along the track
 *   (`doorAt`, the same test the train side's collision uses for its doorways).
 */
import {doorAt,openAt} from './walker.ts'

/** Distance from the platform edge within which a walker can board (getOn's lateral reach). */
export const BOARD_REACH=.65
/** The walkable platform line starts this far from the edge (Walker apron, RailWorld.makeFootWalker). */
export const EDGE_LINE=.21
/** How far the train may stand from its stopping mark and still count as berthed. */
export const BERTH_SLACK=1.25

export type BoardingWhy='ok'|'stairs'|'not-paid'|'no-train'|'arriving'|'doors-closed'|'edge'|'door'
export interface BoardingInput{
  walker:{d:number;x:number;upper:boolean;paid:boolean}
  platform:{index:number;d:number;side:number;edge:number;half:number}
  sim:{currentIndex:number;position:number;phase:string;speed:number;doors:number;currentSide:number;dwell:number}
  train:{halfTrain:number;carLength:number;cars:number;doorPositions:(car:number)=>readonly number[];doorWidth:number}
}
export interface BoardingState{
  /** What stops boarding here ('ok': G boards now). */
  why:BoardingWhy
  /** Platform d of the nearest door of the train as it stands (or as it will berth, at the mark). */
  doorD?:number
  /** Nearest door minus walker d (+: toward +d, the train's front). */
  along:number
  /** How far the walker still has to step toward the edge to be within reach (0 when within). */
  toEdge:number
  /** Standing in front of that door (within the doorway tolerance along the track). */
  inFront:boolean
  /** Seconds until the doors start to close, while they are open. */
  closesIn?:number
}

/** Door centres along the platform for a train whose centre is at `position` (car 0 at the front). */
export function doorLine(t:BoardingInput['train'],position:number){
  const out:{car:number;z:number;d:number}[]=[]
  for(let car=0;car<t.cars;car++){
    const centre=position+t.halfTrain-t.carLength*(car+.5)
    for(const z of t.doorPositions(car))out.push({car,z,d:centre-z})
  }
  return out
}

export function boardingState(i:BoardingInput):BoardingState{
  const {walker:w,platform:st,sim:s,train:t}=i
  const toEdge=Math.max(0,w.x*st.side-(st.edge+BOARD_REACH))
  const berthed=s.currentIndex===st.index&&Math.abs(s.position-st.d)<=BERTH_SLACK
  // Doors as the train stands when berthed; otherwise where they will stop (the train berths at the mark).
  const doors=doorLine(t,berthed?s.position:st.d).filter(q=>Math.abs(q.d-st.d)<=st.half)
  const near=doors.reduce<typeof doors[number]|undefined>((b,q)=>!b||Math.abs(q.d-w.d)<Math.abs(b.d-w.d)?q:b,undefined)
  const along=near?near.d-w.d:0
  const base={doorD:near?.d,along,toEdge,inFront:!!near&&Math.abs(along)<=t.doorWidth/2-.18}
  if(w.upper)return {why:'stairs',...base}
  if(!w.paid)return {why:'not-paid',...base}
  if(!berthed){
    const coming=s.currentIndex===st.index&&s.position<st.d&&Math.abs(s.speed)>.02
    return {why:coming?'arriving':'no-train',...base}
  }
  if(!openAt(s.phase,s.speed,s.doors,s.currentSide,st.side))return {why:s.phase==='opening'||s.phase==='driving'?'arriving':'doors-closed',...base}
  const closesIn=Math.max(0,s.dwell)
  if(w.x*st.side>st.edge+BOARD_REACH)return {why:'edge',...base,closesIn}
  // getOn's car: the one whose length spans the walker.
  const car=Math.floor((s.position+t.halfTrain-w.d)/t.carLength)
  if(car<0||car>=t.cars)return {why:'door',...base,closesIn}
  const z=s.position+t.halfTrain-t.carLength*(car+.5)-w.d
  if(doorAt(z,t.doorPositions(car),t.doorWidth)===undefined)return {why:'door',...base,closesIn}
  return {why:'ok',...base,closesIn}
}
