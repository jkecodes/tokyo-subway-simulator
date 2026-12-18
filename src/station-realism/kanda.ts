// Operator diagrams establish the deck/track and destination assignments, not its dimensions.
// JR's 1→6 number order is east→west. Game aliases never decide physical platform topology.
import type {Dir} from '../lines.ts'
const faces:Record<string,readonly [number,number]>={G13:[2,1],J02:[3,2],JK27:[1,4],JC02:[5,6]}
export function kandaFace(code:string,dir:Dir){
 const slots=faces[code];if(!slots)return
 const n=slots[dir===1?0:1]
 if(code==='G13')return {n,jr:false,side:1 as Dir}
 const south=code==='JK27'?dir===1:dir===-1
 const west=(south?1:-1) as Dir
 return {n,jr:true,side:(n%2?west:-west) as Dir,west}
}
/** Dedicate one independently roofed island to each numbered pair. The played face's
 * width follows the walker's existing deck bounds; neighbours use a representative
 * width, not a measurement from the operator's schematic. */
export function jrDecks(n:number,west:Dir,edge:number,width:number){
 const separation=2*edge+width,betweenTracks=3.95
 const rail=(k:number)=>Math.floor((k-1)/2)*(separation+betweenTracks)+((k-1)%2)*separation
 const pos=(k:number)=>west*(rail(k)-rail(n))
 return [1,3,5].map(i=>{const x=pos(i),y=pos(i+1);return {first:i,x,y,mid:(x+y)/2,left:Math.min(x,y)+edge,right:Math.max(x,y)-edge}})
}
