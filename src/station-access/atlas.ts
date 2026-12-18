/** Geographic facts are an optional, independently licensed ODbL database; game logic is MIT.
 * All XY values are absolute local ground metres, +X east, +Y south (world +Z). An
 * entrance belongs to a station COMPLEX, not necessarily a given platform or concourse. */
export type XY=[number,number]
export type Entrance={node:number;lon:number;lat:number;xy:XY;ref?:string;wheelchair?:string;lift?:boolean;steps?:boolean;escalator?:boolean}
export type PlatformFootprint={way:number;ring:XY[];ref?:string;level?:string}
export type ComplexSurvey={exits:Entrance[];platforms:PlatformFootprint[]}
type Atlas={stations:Record<string,{exits:number[];platforms:number[]}>;exits:Record<number,Entrance>;platforms:Record<number,PlatformFootprint>}
let data:Atlas|undefined
let loading:Promise<void>|undefined
/** Fail open when playing offline without the optional database. Never manufacture geometry. */
export function loadStationAtlas():Promise<void>{
  return loading??=fetch('/data/stations/passenger-atlas.json').then(async r=>{
    if(!r.ok)throw new Error(String(r.status))
    data=await r.json()
  }).catch(()=>{loading=undefined})
}
export function stationSurvey(st:{name:string;x:number;y:number},atlas=data):ComplexSurvey|undefined{
  const row=atlas?.stations[st.name]
  if(!row||!atlas)return
  const exits=row.exits.map(id=>atlas.exits[id]).filter(e=>e&&Math.hypot(e.xy[0]-st.x,e.xy[1]-st.y)<=750)
  const platforms=row.platforms.map(id=>atlas.platforms[id]).filter(p=>p?.ring.some(([x,y])=>Math.hypot(x-st.x,y-st.y)<=480))
  return exits.length||platforms.length?{exits,platforms}:undefined
}
