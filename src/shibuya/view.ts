import {ShibuyaWalk,shibuyaNet,shibuyaExits,type ShibuyaExit} from './plan.ts'
import type {PlatformFootprint} from '../station-access/atlas.ts'
import {GuidedView,type Sign} from '../station-access/guided-view.ts'
import type {Light} from '../station-access/exit-scene.ts'
export type {Sign}
/** Guided view of one Shibuya walk. Plan positions of platforms and exits are OSM; corridor
 * widths, ceiling heights, materials and every stair/escalator position are schematic. Real
 * station finishes are not modelled here (they are not in the sources). */
export class ShibuyaView extends GuidedView{
  declare walk:ShibuyaWalk
  constructor(walk:ShibuyaWalk,signs:{toward:Sign;gate?:Sign},platforms:PlatformFootprint[],light:Light='day'){
    // Mapped platform halves (OSM railway=platform ways, ODbL) on the two underground levels.
    const ways=platforms.filter(p=>p.level==='-3'||p.level==='-5').map(p=>({floor:Number(p.level),ring:p.ring}))
    const exit=shibuyaExits.find(e=>shibuyaNet.exits[e.id as ShibuyaExit]===walk.to||shibuyaNet.exits[e.id as ShibuyaExit]===walk.from)
    const node=exit&&shibuyaNet.nodes[shibuyaNet.exits[exit.id]]
    super(walk,signs,ways,node?[[node[0],node[1]]]:[],[],light)
  }
}
