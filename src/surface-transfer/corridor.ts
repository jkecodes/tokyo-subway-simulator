/** Public, unpaid surface paths only. A separate operator is not evidence of a street transfer.
 * Ground endpoints are access nodes, never permission to enter a paid zone or spawn a train. */
export type Point=[number,number]
export type StreetData={nodes:{osm:number;xy:Point;crossing:boolean;kerb:string|null}[];
  edges:{osm:number;kind:string;surface:string|null}[];buildings:{osm:number;ring:Point[];height:number|null}[];
  roads:{osm:number;class:string;path:Point[]}[]}
export type StreetEnd='A4'|'A6'
export const streetPortals={
  A4:{station:'A17',floor:'street',zone:'public-unpaid',access:'stairs',stepFree:false,target:'A6'},
  A6:{station:'E11',floor:'street',zone:'public-unpaid',access:'stairs-and-escalator',stepFree:false,target:'A4'}
} as const
/** A4 is ONLY the Asakusa northbound (Oshiage) side. Oedo serves both directions. */
export function portalAt(code:string,dir:number):StreetEnd|undefined{
  return code==='A17'&&dir===1?'A4':code==='E11'?'A6':undefined
}
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v))
export class StreetWalk{
  readonly pts:Point[];readonly stations:number[]=[0];readonly length:number
  distance=0
  readonly start:StreetEnd
  constructor(data:StreetData,start:StreetEnd){
    this.start=start
    if(data.nodes.length<2||data.nodes.length!==data.edges.length+1)throw Error('Invalid pedestrian geometry')
    this.pts=data.nodes.map(n=>n.xy);if(start==='A6')this.pts.reverse()
    this.pts.slice(1).forEach((p,i)=>{const d=Math.hypot(p[0]-this.pts[i][0],p[1]-this.pts[i][1]);if(d<.01)throw Error('Degenerate sidewalk edge');this.stations.push(this.stations[i]+d)})
    this.length=this.stations.at(-1)!
  }
  get atStart(){return this.distance<.35}
  get atEnd(){return this.length-this.distance<.35}
  /** Guided corridor: along-path walking only. A/D look around; no free lateral shortcut. */
  move(metres:number){if(Number.isFinite(metres))this.distance=clamp(this.distance+metres,0,this.length)}
  sample(distance=this.distance){
    const d=clamp(distance,0,this.length)
    const end=this.stations.findIndex(v=>v>d),i=end<0?this.pts.length-2:Math.max(0,end-1)
    const a=this.pts[i],b=this.pts[i+1],t=(d-this.stations[i])/(this.stations[i+1]-this.stations[i])
    return {x:a[0]+(b[0]-a[0])*t,z:a[1]+(b[1]-a[1])*t,yaw:Math.atan2(a[0]-b[0],a[1]-b[1]),i}
  }
}
