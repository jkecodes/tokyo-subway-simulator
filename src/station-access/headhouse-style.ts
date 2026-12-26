import {operatorOf,type OperatorGroup} from '../station-realism/operator-finish.ts'
import type {Headhouse} from './exit-street.ts'
import type {RealExit} from './exits.ts'
import type {Way} from '../shibuya/footways.ts'

/** Exit headhouse archetypes (docs/stations/exits-system.md, "Exit tops and headhouses").
 *
 * Pure data, no three.js. The archetype of one exit is chosen from what the data says about it:
 * - `facade-portal`: the entrance node lies in the wall of a larger mapped building, or the survey
 *   says the exit leads into a building. A doorway with a canopy in that building's front.
 * - `station-gate`: the walk reaches the exit without climbing (at-grade or elevated station): the
 *   ground-floor gate of a station building, wide portal, deep canopy, name fascia.
 * - `open-stair`: an underground exit on a narrow street (no mapped way wider than 4 m within
 *   10 m): an open stair well with stone parapets, a steel railing and a sign pole, no roof.
 * - `glazed-canopy`: an underground exit of Tokyo Metro (or of Tokyu / a private line) on a wider
 *   street: steel posts, glass sides and roof, a line-colour fascia.
 * - `concrete-box`: an underground exit of Toei (or JR's few underground exits): a solid concrete
 *   box with a slab roof, a clerestory strip and a coloured band.
 * Colours are artistic approximations of each operator's house colours, not specifications, and
 * no logo or official artwork is drawn. */
export type Archetype='glazed-canopy'|'concrete-box'|'open-stair'|'facade-portal'|'station-gate'
export const archetypes:readonly Archetype[]=['glazed-canopy','concrete-box','open-stair','facade-portal','station-gate']
/** Procedural surface pattern of one material (drawn on a canvas by exit-scene.ts). */
export type PatternKind='glass-grid'|'panel-joints'|'board-formed'|'granite'|'tile'|'steel-rib'|'terrazzo'|'brick'|'plain'
export interface Pattern{kind:PatternKind;base:number;line:number;cell:number}
/** Material slots of a headhouse. Every archetype uses its own subset with its own patterns. */
export type Slot='frame'|'wall'|'roof'|'glass'|'accent'|'floor'|'tread'|'rail'|'lamp'|'sign'
export interface HouseStyle{
  archetype:Archetype;group:OperatorGroup;operator:string
  /** Small deterministic variation within the archetype (0..3), from the exit's own id. */
  variant:number
  /** Wall height above the floor, metres. */
  height:number
  materials:Record<Slot,Pattern>
  /** Line or operator colour shown on the fascia / band / sign, CSS hex. */
  accent:string
}
const P=(kind:PatternKind,base:number,line:number,cell=1):Pattern=>({kind,base,line,cell})
/** Operator colours (approximate). Private lines in this game are fictional: a colour per id. */
const accents:Record<OperatorGroup,number>={metro:0x139fd6,toei:0x5aa83c,jr:0x2f8f45,tokyu:0xd1243a,private:0x4d6fb8}
const privateAccent:Record<string,number>={IN:0x2a63b4,SW:0x2c8c8a,KA:0xb8306a,OT:0x1f78c8,KM:0xc77a1c,AP:0x6d4fa8,OH:0x1f78c8,KO:0x2a63b4,KS:0xc77a1c}
const hash=(s:string)=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
const hex=(c:number)=>'#'+c.toString(16).padStart(6,'0')
/** Carriageway half widths near a point: mapped ways wider than 4 m (avenues), else 0. */
export function widestNear(ways:readonly Way[],x:number,z:number,radius=10){
  let best=0
  for(const w of ways)for(let i=1;i<w.path.length;i++){
    const a=w.path[i-1],b=w.path[i],dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz||1,t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/l))
    if(Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz)<=radius+w.width/2)best=Math.max(best,w.width)
  }
  return best
}
export interface StyleInput{
  exit:Pick<RealExit,'key'|'id'|'connects'>
  /** Station code or line code of the line whose concourse the exit leaves from. */
  code:string
  /** The walk climbs a stair to reach the exit (underground concourse). */
  rises:boolean
  house?:Pick<Headhouse,'kind'|'osm'|'reason'|'doorway'>
  /** Widest mapped way within 10 m of the exit (metres), when street data is loaded. */
  street?:number
}
export function chooseArchetype(i:StyleInput):Archetype{
  const {group}=operatorOf(i.code)
  if(i.exit.connects==='building'||(i.house?.kind==='none'&&(i.house.osm!==undefined||i.house.doorway)))return 'facade-portal'
  if(!i.rises)return 'station-gate'
  // A mapped small structure (OSM building outline) is roofed, whatever the street.
  if(i.street!==undefined&&i.street<=4&&i.house?.kind!=='osm')return 'open-stair'
  return group==='toei'||group==='jr'?'concrete-box':'glazed-canopy'
}
/** Materials of each archetype, coloured for the operator. */
export function exitStyle(i:StyleInput):HouseStyle{
  const archetype=chooseArchetype(i),{group,operator}=operatorOf(i.code)
  const accent=group==='private'?privateAccent[operator]??accents.private:accents[group]
  const variant=hash(i.exit.key)%4
  // Operator undertone for the neutral parts, so two operators' boxes never share one material.
  const warm=group==='toei'||group==='jr',steel=group==='metro'?0xb9c2c8:group==='tokyu'?0x50565c:group==='private'?0x8d949c:0xa7aaa5
  let m:Record<Slot,Pattern>,height=3
  switch(archetype){
  case 'glazed-canopy':
    m={frame:P('steel-rib',steel,0x7f888e,.5),wall:P('glass-grid',0xb7d6df,steel,1.2),roof:P('glass-grid',0xa9c9d3,steel,1.5),glass:P('glass-grid',0xc3e1ea,0x8a979d,1.2),
      accent:P('plain',accent,accent),floor:P('granite',0x86888a,0x6d6f72,.6),tread:P('granite',0x9b9a96,0xd9b44a,.3),rail:P('steel-rib',0xc8cdd0,0x9aa1a5,.3),
      lamp:P('plain',0xf4f6f2,0xf4f6f2),sign:P('plain',0x1d2a33,accent)}
    height=2.8+(variant%2)*.25
    break
  case 'concrete-box':
    m={frame:P('panel-joints',warm?0xa9a59a:0x9fa3a3,0x86837a,1.8),wall:P('board-formed',group==='jr'?0xd5cfc0:0xbab5a8,0x9b968a,.3),roof:P('panel-joints',0x6a6e6b,0x55595a,2),glass:P('glass-grid',0x9fb9c0,0x6d7676,.8),
      accent:P('plain',accent,accent),floor:P('terrazzo',0x9fa3a3,0x7d8282,.4),tread:P('terrazzo',0xaaa9a2,0xe0b64c,.3),rail:P('steel-rib',0x8e9aa0,0x6f7a80,.3),
      lamp:P('plain',0xfff1d6,0xfff1d6),sign:P('plain',0x283036,accent)}
    height=3.1+(variant%2)*.2
    break
  case 'open-stair':
    m={frame:P('steel-rib',0x59636a,0x434b51,.4),wall:P('granite',group==='toei'?0x9a958b:0x8b8e90,0x6e7174,.5),roof:P('plain',0x59636a,0x59636a),glass:P('plain',0x59636a,0x59636a),
      accent:P('plain',accent,accent),floor:P('tile',0xb7ae9e,0x9a917f,.3),tread:P('tile',0xb3ab9c,0xd6ad3e,.3),rail:P('steel-rib',group==='metro'?0xc9ced1:0x7d8a5f,0x8d969a,.3),
      lamp:P('plain',0xf7f3e8,0xf7f3e8),sign:P('plain',0x23292d,accent)}
    height=1.1
    break
  case 'facade-portal':
    m={frame:P('granite',0x3f4447,0x2c3033,.8),wall:P('tile',0xcdc5b6,0xb2a996,.45),roof:P('steel-rib',0x4c5357,0x3a4044,.4),glass:P('glass-grid',0xa8c4cc,0x4c5357,1),
      accent:P('plain',accent,accent),floor:P('granite',0x7e7c78,0x66645f,.6),tread:P('granite',0x8f8c86,0xd6ad3e,.3),rail:P('steel-rib',0xb9bfc2,0x8f969a,.3),
      lamp:P('plain',0xfff4dc,0xfff4dc),sign:P('plain',0x22282c,accent)}
    height=3.6
    break
  case 'station-gate':
    m={frame:P('panel-joints',group==='jr'?0xe4e0d5:group==='metro'?0xd9dde0:0xd8d1c4,0xb7b2a6,1.5),wall:P('brick',group==='jr'?0xb8775a:0xc9bfae,0x8d6a55,.25),roof:P('steel-rib',0x5c6266,0x474c50,.6),glass:P('glass-grid',0xb4d2db,0x5c6266,1.4),
      accent:P('plain',accent,accent),floor:P('granite',0x8d8a84,0x75726c,.8),tread:P('granite',0x9a968f,0xd6ad3e,.3),rail:P('steel-rib',0xb9bfc2,0x8f969a,.3),
      lamp:P('plain',0xfff4dc,0xfff4dc),sign:P('plain',0x1f262b,accent)}
    height=4.4+(variant%2)*.4
    break
  }
  return {archetype,group,operator,variant,height,materials:m,accent:hex(accent)}
}
/** Stable cache key of a style's material set (one material per slot and pattern). */
export const patternKey=(p:Pattern)=>p.kind+':'+p.base.toString(16)+':'+p.line.toString(16)+':'+p.cell
