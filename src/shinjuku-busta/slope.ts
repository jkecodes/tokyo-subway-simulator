import {levels as L} from './levels.ts'
/** The 2F→4F direct escalator: a straight band from the 2F foot (deck anchor) to the 4F head (departures
 * anchor), rising 9 m. scripts/shinjuku-busta/context.py uses the same anchors for the slab openings. */
export const low=L.deck.anchors.escalator,high=L.departures.anchors.escalator
const dx=high[0]-low[0],dz=high[1]-low[1]
export const len=Math.hypot(dx,dz),cx=dx/len,cz=dz/len
export const slopeAt=(along:number,across=0)=>[low[0]+cx*along-cz*across,low[1]+cz*along+cx*across]
export const slopeRing=[slopeAt(-.65,-.76),slopeAt(len+.65,-.76),slopeAt(len+.65,.76),slopeAt(-.65,.76),slopeAt(-.65,-.76)]
export const alongOf=(x:number,z:number)=>(x-low[0])*cx+(z-low[1])*cz
export const rise=(x:number,z:number)=>9*Math.max(0,Math.min(1,alongOf(x,z)/len))
