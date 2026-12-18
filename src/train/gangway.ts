import {type CoachMesh,rubber,trim} from './geometry.ts'
import {eachBellowsPanel} from './gangway-layout.ts'
export function bellows(m:CoachMesh,z:number,sign:number,floor:number,distant=false){
  eachBellowsPanel(z,sign,floor,distant,(rib,color,pos,size)=>m.box(rib?trim:rubber,color,pos,size))
}
