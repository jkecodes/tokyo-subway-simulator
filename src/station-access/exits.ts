import {exitRows,transferRows,type ExitConnection,type ExitRow,type TransferRow} from './exits.generated.ts'
import type {ComplexSurvey} from './atlas.ts'

/** One real exit of a station complex, at its mapped position (local ground metres, +X east,
 * +Z south). `source` says where the position comes from: the exit survey CSV
 * (docs/stations/exits/exits.csv) or, for stations it does not cover yet, the OSM entrance atlas. */
export interface RealExit{
  key:string;id:string;label:string;x:number;z:number;lat:number;lon:number;osm?:number
  connects:ExitConnection;detail?:string;stepFree?:boolean
  source:'survey'|'atlas';confidence:'high'|'medium'|'low'
}
const R=6378137*Math.cos(35.68*Math.PI/180),Y0=Math.asinh(Math.tan(35.68*Math.PI/180))
/** WGS84 → the game's local Mercator ground metres (same projection as the atlas importer). */
export function project(lat:number,lon:number):[number,number]{
  return [R*(lon-139.75)*Math.PI/180,R*(Y0-Math.asinh(Math.tan(lat*Math.PI/180)))]
}
/** Exits are kept only within this distance of the station centre, as the atlas does. */
export const EXIT_RADIUS=750
/** Exits of the complex named `name` near `centre`. Survey rows win; the atlas is the fallback
 * when the survey has no row for this station. Never invents an exit. */
export function stationExits(name:string,centre:{x:number;y:number},survey?:ComplexSurvey,rows:readonly ExitRow[]=exitRows):RealExit[]{
  const near=(x:number,z:number)=>Math.hypot(x-centre.x,z-centre.y)<=EXIT_RADIUS
  const out:RealExit[]=[]
  for(const r of rows){
    if(r.station!==name)continue
    const [x,z]=project(r.lat,r.lon)
    if(!near(x,z))continue
    out.push({key:'s:'+r.id+':'+(r.osm??out.length),id:r.id,label:r.name?r.id+' '+r.name:r.id,x,z,lat:r.lat,lon:r.lon,osm:r.osm,
      connects:r.connects,detail:r.detail,stepFree:r.stepFree,source:'survey',confidence:r.confidence})
  }
  if(!out.length)for(const e of survey?.exits??[]){
    if(!near(e.xy[0],e.xy[1]))continue
    const id=e.ref??'#'+e.node
    out.push({key:'a:'+e.node,id,label:e.ref?id:'OSM '+e.node,x:e.xy[0],z:e.xy[1],lat:e.lat,lon:e.lon,osm:e.node,connects:'street',
      stepFree:e.wheelchair==='yes'?true:e.wheelchair==='no'?false:undefined,source:'atlas',confidence:'low'})
  }
  // Natural order: 1, 2, 10, A1, A2, A10, B…
  return out.sort((a,b)=>a.id.localeCompare(b.id,'ja',{numeric:true})||a.key.localeCompare(b.key))
}
const matches=(tokens:string[],code:string,line:string)=>tokens.some(t=>t===code||t===line)
/** Surveyed transfer between the stop `from` (line `fromLine`) and `to`, in either direction. */
export function transferRow(station:string,from:{code:string;line:string},to:{code:string;line:string},rows:readonly TransferRow[]=transferRows){
  return rows.find(r=>r.station===station&&((matches(r.from,from.code,from.line)&&matches(r.to,to.code,to.line))||(matches(r.from,to.code,to.line)&&matches(r.to,from.code,from.line))))
}
export type {ExitConnection,ExitRow,TransferRow}
