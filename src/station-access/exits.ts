import {exitRows,transferRows,type ExitConnection,type ExitRow,type TransferRow,type StreetTransferRow} from './exits.generated.ts'
import type {ComplexSurvey} from './atlas.ts'
import {tr} from '../i18n.ts'

/** One real exit of a station complex, at its mapped position (local ground metres, +X east,
 * +Z south). `source` says where the position comes from: the exit survey CSV
 * (docs/stations/exits/exits.csv) or, for stations it does not cover yet, the OSM entrance atlas. */
export interface RealExit{
  key:string;id:string;label:string;x:number;z:number;lat:number;lon:number;osm?:number
  connects:ExitConnection;detail?:string;stepFree?:boolean
  source:'survey'|'atlas';confidence:'high'|'medium'|'low'
  /** Only on an exit with no number and no name in the data: the plain label in each language (`label` reads the
   * current one). Never an OSM id: see `unnumberedNames`. */
  names?:ExitNames
}
export interface ExitNames{ja:string;en:string;zh:string}
/** The player-visible name of an exit in one language (signs carry ja and en side by side). */
export const exitName=(e:Pick<RealExit,'label'|'names'>,lang:keyof ExitNames)=>e.names?.[lang]??e.label
const DIRS:[string,string,string][]=[['北','N','北'],['北東','NE','東北'],['東','E','東'],['南東','SE','東南'],['南','S','南'],['南西','SW','西南'],['西','W','西'],['北西','NW','西北']]
/** Compass point of (x, z) seen from (cx, cz) (+X east, +Z south). */
const compass=(cx:number,cz:number,x:number,z:number)=>DIRS[Math.round(((Math.atan2(x-cx,cz-z)*180/Math.PI+360)%360)/45)%8]
/** An unnumbered exit next to a numbered one (this close) is named after it. */
export const NEAR_NUMBERED=50
/** Plain labels for exits that have neither a number (exit_id / OSM ref) nor a name in the data, built only from
 * the data: "near <the closest numbered exit>" when one is within NEAR_NUMBERED, else the compass side of the
 * station centre. Labels that would read the same at one station add their distance from the centre (10 m steps,
 * then 1 m). The OSM node stays the internal key (`id` '#node'); it is never shown. */
function unnumberedNames(out:RealExit[],blank:Set<RealExit>,centre:{x:number;y:number}){
  const numbered=out.filter(e=>!blank.has(e))
  const plain=(e:RealExit,level:0|1|2):ExitNames=>{
    let near:RealExit|undefined,best=NEAR_NUMBERED
    if(!level)for(const n of numbered){const d=Math.hypot(n.x-e.x,n.z-e.z);if(d<=best){best=d;near=n}}
    if(near)return {ja:near.id+'付近（番号なし）',en:'near '+near.id+' (unnumbered)',zh:near.id+'附近（無編號）'}
    const [ja,en,zh]=compass(centre.x,centre.y,e.x,e.z)
    if(!level)return {ja:ja+'側（番号なし）',en:en+' side (unnumbered)',zh:zh+'側（無編號）'}
    const d=Math.hypot(e.x-centre.x,e.z-centre.y),m=level===1?Math.max(10,Math.round(d/10)*10):Math.max(1,Math.round(d))
    return {ja:`${ja}側 約${m}m（番号なし）`,en:`${en} side, ~${m} m (unnumbered)`,zh:`${zh}側 約${m}m（無編號）`}
  }
  const named=new Map<RealExit,ExitNames>()
  for(const e of blank)named.set(e,plain(e,0))
  for(const level of [1,2] as const){
    const count=new Map<string,number>()
    for(const e of out){const l=named.get(e)?.ja??e.label;count.set(l,(count.get(l)??0)+1)}
    for(const [e,n] of named)if((count.get(n.ja)??0)>1)named.set(e,plain(e,level))
  }
  for(const [e,n] of named){
    e.names=n
    Object.defineProperty(e,'label',{get:()=>tr(n.ja,n.en,n.zh),enumerable:true,configurable:true})
  }
}
/** When multiple distinct physical entrances at one station carry the same numbered/named label (e.g. 大手町 has two
 * separate OSM nodes ~155 m apart both tagged ref=A5), add their compass side relative to the group's centroid so the
 * exit menu and signs tell them apart (falling back to 1, 2, ... if two still share a compass side). Leaves `e.id` and
 * unnumbered exits untouched. */
function disambiguateNamed(out:RealExit[],blank:Set<RealExit>){
  const groups=new Map<string,RealExit[]>()
  for(const e of out){
    if(blank.has(e))continue
    const list=groups.get(e.label);if(list)list.push(e);else groups.set(e.label,[e])
  }
  for(const [base,list] of groups){
    if(list.length<2)continue
    const gx=list.reduce((s,e)=>s+e.x,0)/list.length,gz=list.reduce((s,e)=>s+e.z,0)/list.length
    const cand=new Map<RealExit,[string,string,string]>()
    const count=new Map<string,number>()
    for(const e of list){
      const d=compass(gx,gz,e.x,e.z)
      cand.set(e,d);count.set(d[0],(count.get(d[0])??0)+1)
    }
    const seen=new Map<string,number>()
    const ordered=[...list].sort((a,b)=>a.z-b.z||a.x-b.x||a.key.localeCompare(b.key))
    for(const e of ordered){
      const [ja,en,zh]=cand.get(e)!
      let n:ExitNames
      if((count.get(ja)??0)>1){
        const idx=(seen.get(ja)??0)+1;seen.set(ja,idx)
        n={ja:`${base}（${ja}側 ${idx}）`,en:`${base} (${en} side ${idx})`,zh:`${base}（${zh}側 ${idx}）`}
      }else{
        n={ja:`${base}（${ja}側）`,en:`${base} (${en} side)`,zh:`${base}（${zh}側）`}
      }
      e.names=n
      Object.defineProperty(e,'label',{get:()=>tr(n.ja,n.en,n.zh),enumerable:true,configurable:true})
    }
  }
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
  const seen=new Set<number>()
  const blank=new Set<RealExit>()
  for(const r of rows){
    if(r.station!==name)continue
    const [x,z]=project(r.lat,r.lon)
    if(!near(x,z))continue
    // One OSM node is one exit: a second survey row on the same node (research merged twice) is dropped.
    if(r.osm!==undefined){if(seen.has(r.osm))continue;seen.add(r.osm)}
    // A survey row with no exit_id is an OSM entrance node without a ref: its id stays '#node' (internal), its label
    // is its name, or a plain one (unnumberedNames).
    const id=r.id||'#'+r.osm,label=r.id?(r.name?r.id+' '+r.name:r.id):r.name??''
    const e:RealExit={key:'s:'+id+':'+(r.osm??out.length),id,label,x,z,lat:r.lat,lon:r.lon,osm:r.osm,
      connects:r.connects,detail:r.detail,stepFree:r.stepFree,source:'survey',confidence:r.confidence}
    out.push(e);if(!label)blank.add(e)
  }
  if(!out.length)for(const e of survey?.exits??[]){
    if(!near(e.xy[0],e.xy[1]))continue
    const id=e.ref??'#'+e.node
    const x:RealExit={key:'a:'+e.node,id,label:e.ref??'',x:e.xy[0],z:e.xy[1],lat:e.lat,lon:e.lon,osm:e.node,connects:'street',
      stepFree:e.wheelchair==='yes'?true:e.wheelchair==='no'?false:undefined,source:'atlas',confidence:'low'}
    out.push(x);if(!e.ref)blank.add(x)
  }
  unnumberedNames(out,blank,centre)
  disambiguateNamed(out,blank)
  // Natural order: 1, 2, 10, A1, A2, A10, B…
  return out.sort((a,b)=>a.id.localeCompare(b.id,'ja',{numeric:true})||a.key.localeCompare(b.key))
}
const matches=(tokens:string[],code:string,line:string)=>tokens.some(t=>t===code||t===line)
/** Surveyed transfer between the stop `from` and `to` of one complex, in either direction. Only rows
 * inside one complex are in `transferRows`; out-of-station rows are `streetTransferRows` (not walked). */
export function transferRow(station:string,from:{code:string;line:string},to:{code:string;line:string},rows:readonly TransferRow[]=transferRows){
  return rows.find(r=>r.station===station&&((matches(r.from,from.code,from.line)&&matches(r.to,to.code,to.line))||(matches(r.from,to.code,to.line)&&matches(r.to,from.code,from.line))))
}
export type {ExitConnection,ExitRow,TransferRow,StreetTransferRow}
