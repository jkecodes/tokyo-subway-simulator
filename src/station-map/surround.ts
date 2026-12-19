import {unzip} from '../city.ts'
import {loadNetwork,type Network} from '../lines.ts'
import {landmarks} from '../scene/landmarks/catalog.ts'
import {cellsNear,cityStreets,urbanNear} from '../station-access/exit-street.ts'
import {streetTransferRows} from '../station-access/exits.generated.ts'
import type {Footprint,Way} from '../shibuya/footways.ts'
import type {StreetTile} from '../streets/geometry.ts'
import type {UrbanIndex} from '../streets/urban.ts'
import type {StationMapModel} from './model.ts'

/** Radius the map is fitted to, metres. Data is loaded a little beyond it so a pan never shows a blank edge. */
export const SURROUND_RADIUS=500
export interface NearStation{name:string;en:string;x:number;z:number;codes:string[];distance:number}
export interface NearLandmark{id:string;name:string;x:number;z:number;width:number;depth:number;yaw:number;height:number;color:number;distance:number}
/** A different-name street transfer (`streetTransferRows`). The line drawn for it is a straight line between the two stations: the data
 * records that the walk exists, how long it is (sometimes) and whether it is inside the gates, but not its route. */
export interface StreetTransfer{from:string;to:string;fromXY:[number,number];toXY:[number,number];paid:boolean;summary:string;walk?:number;confidence:'high'|'medium'|'low';distance:number}
export interface SurroundData{
  centre:{x:number;z:number};loaded:number
  ways:Way[];buildings:Footprint[]
  /** urban = OSM footprints and street lines (public/data/urban); basemap = street lines only (city13.bin); none = nothing found here. */
  data:'urban'|'basemap'|'none'
  stations:NearStation[];landmarks:NearLandmark[];transfers:StreetTransfer[]
}
let urbanIndex:Promise<UrbanIndex|null>|undefined,city:Promise<Int16Array|null>|undefined
const packs=new Map<string,Promise<Record<string,StreetTile>|null>>()
/** Street lines and footprints around (x, z): the neighbourhood packs where they exist, else the basemap's street lines (never buildings). */
export async function streetData(x:number,z:number,radius:number){
  urbanIndex??=fetch('/data/urban/index.json').then(r=>r.ok?r.json() as Promise<UrbanIndex>:null).catch(()=>null)
  const idx=await urbanIndex,wanted=new Set<string>()
  if(idx)for(const k of cellsNear(x,z,radius))for(const [pack,keys] of Object.entries(idx.packs))if(keys.includes(k))wanted.add(pack)
  if(wanted.size){
    const cells:Record<string,StreetTile>={}
    for(const p of wanted){
      let load=packs.get(p)
      if(!load){load=unzip('/data/urban/'+p+'.bin').then(b=>JSON.parse(new TextDecoder().decode(b)) as Record<string,StreetTile>).catch(()=>null);packs.set(p,load)}
      Object.assign(cells,await load??{})
    }
    const {ways,buildings}=urbanNear(cells,x,z,radius)
    if(ways.length||buildings.length)return {ways,buildings,data:'urban' as const}
  }
  city??=unzip('/data/city13.bin').then(b=>new Int16Array(b)).catch(()=>null)
  const raw=await city,ways=raw?cityStreets(raw,x,z,radius):[]
  return {ways,buildings:[] as Footprint[],data:ways.length?'basemap' as const:'none' as const}
}
const byName=(net:Network)=>{
  const m=new Map<string,NearStation>()
  for(const [code,line] of Object.entries(net))for(const s of line.stops){
    const at=m.get(s.name)??{name:s.name,en:s.en,x:s.x,z:s.y,codes:[],distance:0}
    if(!at.codes.includes(code))at.codes.push(code);m.set(s.name,at)
  }
  return m
}
/** Everything around one station that the game already knows: streets and buildings, the other stations within reach, the landmarks and
 * the street transfers this station takes part in. Nothing here is drawn by hand. */
export async function loadSurround(model:StationMapModel,radius=SURROUND_RADIUS):Promise<SurroundData>{
  const net=await loadNetwork(),stations=byName(net),c=model.centre
  const dist=(x:number,z:number)=>Math.hypot(x-c.x,z-c.z)
  const transfers:StreetTransfer[]=[],seen=new Set<string>()
  for(const r of streetTransferRows){
    if(r.station!==model.station&&r.toStation!==model.station)continue
    const a=stations.get(r.station),b=stations.get(r.toStation);if(!a||!b)continue
    const k=[r.station,r.toStation].sort().join('|');if(seen.has(k))continue;seen.add(k)
    transfers.push({from:r.station,to:r.toStation,fromXY:[a.x,a.z],toXY:[b.x,b.z],paid:r.paid===true,summary:r.summary??"",walk:r.walk,confidence:r.confidence,distance:Math.hypot(a.x-b.x,a.z-b.z)})
  }
  // Data reaches beyond the picture; a street-transfer partner further out than that widens it so the walk's far end has a street under it.
  const loaded=Math.min(1100,Math.max(radius+80,...transfers.map(t=>Math.max(dist(...t.fromXY),dist(...t.toXY))+120)))
  const near=[...stations.values()].filter(s=>s.name!==model.station&&(dist(s.x,s.z)<=loaded-60))
    .map(s=>({...s,distance:dist(s.x,s.z)})).sort((a,b)=>a.distance-b.distance)
  const marks=landmarks.map(l=>({id:l.id,name:l.name,x:l.x,z:l.z,width:l.width,depth:l.depth,yaw:l.yaw,height:l.height,color:l.color,distance:dist(l.x,l.z)}))
    .filter(l=>l.distance<=loaded).sort((a,b)=>a.distance-b.distance)
  const street=await streetData(c.x,c.z,loaded)
  return {centre:c,loaded,...street,stations:near,landmarks:marks,transfers}
}
