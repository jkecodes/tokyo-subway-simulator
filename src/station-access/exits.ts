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
/** An exit as an exit menu lists it, in the free-walk area and on the platform walk's unpaid concourse alike (p67: at
 * 新宿 the platform walk, the arrivals that reach the station's commerce sites, wrote 「（要確認）」 after nine unnumbered
 * names the area showed without it). */
export const exitMenuLabel=(e:Pick<RealExit,'label'|'detail'>)=>tr('出口 ','Exit ','出口 ')+e.label+(e.detail?' · '+e.detail:'')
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
/** Two records with the same number (or both without one), the same name and detail, the same step-free flag and
 * no further apart than this are one exit mapped twice (e.g. two OSM door nodes of one stair, 2–4 m apart): only the
 * better-sourced one is kept. Further apart they are separate exits sharing a number (p56: 大手町 has two OSM
 * entrances tagged ref=A5, 155 m apart), and `sameNumberNames` tells them apart. */
export const DUPLICATE_RADIUS=5
const RANK={high:2,medium:1,low:0}
/** Better-sourced first: confidence, then a known step-free flag, then a detail, then the older (lower) OSM node. */
const better=(a:RealExit,b:RealExit)=>RANK[b.confidence]-RANK[a.confidence]||+(b.stepFree!==undefined)-+(a.stepFree!==undefined)
  ||+!!b.detail-+!!a.detail||(a.osm??Infinity)-(b.osm??Infinity)
function dropDuplicates(out:RealExit[],named:boolean){
  // Before naming only numbered (or named) records are compared; an unnumbered one is compared by its plain label
  // afterwards, so only twins that would read the same are merged and every other plain label stays as it was.
  const text=(e:RealExit)=>named?e.names?.ja??e.label:e.label
  const same=(a:RealExit,b:RealExit)=>!!text(a)&&text(a)===text(b)&&(a.detail??'')===(b.detail??'')&&a.stepFree===b.stepFree
    &&Math.hypot(a.x-b.x,a.z-b.z)<=DUPLICATE_RADIUS
  const kept:RealExit[]=[]
  for(const e of [...out].sort(better)){if(!kept.some(k=>same(k,e)))kept.push(e)}
  return out.filter(e=>kept.includes(e))
}
/** Where one member of a same-number group sits relative to the others (centroid), in each language. */
const SIDES:[string,string,string][]=[['北寄り','north','偏北'],['北東寄り','northeast','偏東北'],['東寄り','east','偏東'],['南東寄り','southeast','偏東南'],['南寄り','south','偏南'],['南西寄り','southwest','偏西南'],['西寄り','west','偏西'],['北西寄り','northwest','偏西北']]
const STEP_FREE:[string,string,string]=['段差なし','step-free','無障礙']
/** Separate exits that would read the same in a menu or on a sign (same label and detail) get a qualifier built only
 * from the data: 「段差なし」 for the one step-free member, else the side it lies on relative to the others
 * (「A5（北寄り）」 / "A5 (north)" / 「A5（偏北）」); two on the same side say their side of the station and distance instead.
 * The real number stays in `id`; the qualifier is not part of any real exit name. */
function sameNumberNames(out:RealExit[],centre:{x:number;y:number}){
  const key=(e:RealExit)=>(e.names?.ja??e.label)+'\u0000'+(e.detail??'')
  const groups=new Map<string,RealExit[]>()
  for(const e of out)groups.set(key(e),[...(groups.get(key(e))??[]),e])
  for(const g of groups.values()){
    if(g.length<2)continue
    const q=new Map<RealExit,[string,string,string]>()
    const free=g.filter(e=>e.stepFree===true)
    if(free.length===1)q.set(free[0],STEP_FREE)
    const rest=g.filter(e=>!q.has(e))
    if(rest.length>1){
      const cx=rest.reduce((s,e)=>s+e.x,0)/rest.length,cz=rest.reduce((s,e)=>s+e.z,0)/rest.length
      const side=(e:RealExit)=>SIDES[Math.round(((Math.atan2(e.x-cx,cz-e.z)*180/Math.PI+360)%360)/45)%8]
      const count=new Map<string,number>();for(const e of rest)count.set(side(e)[0],(count.get(side(e)[0])??0)+1)
      // Two on the same side of the group (浅草 A1: three nodes, two of them north-west): those say where they are
      // from the station centre instead, as the unnumbered labels do (side, then distance in 10 m, else 1 m, steps).
      const tied=rest.filter(e=>(count.get(side(e)[0])??0)>1)
      for(const e of rest)if(!tied.includes(e))q.set(e,side(e))
      const far=(e:RealExit,step:number)=>{
        const [ja,en,zh]=compass(centre.x,centre.y,e.x,e.z),d=Math.hypot(e.x-centre.x,e.z-centre.y),m=Math.max(step,Math.round(d/step)*step)
        return [`${ja}側 約${m}m`,`${en} side, ~${m} m`,`${zh}側 約${m}m`] as [string,string,string]
      }
      const tens=tied.map(e=>far(e,10)[0]),step=new Set(tens).size<tens.length?1:10
      for(const e of tied)q.set(e,far(e,step))
    }
    for(const [e,[ja,en,zh]] of q){
      const base:ExitNames=e.names??{ja:e.label,en:e.label,zh:e.label}
      // An unnumbered label keeps its 「（番号なし）」 at the end: 「北西側 約147m・北寄り（番号なし）」.
      const add=(t:string,x:string,tail:string,open:string,close:string)=>t.endsWith(tail)?t.slice(0,-tail.length)+x+tail:t+open+x+close
      const n:ExitNames={ja:add(base.ja,(e.names?'・':'')+ja,'（番号なし）','（','）'),en:add(base.en,(e.names?', ':'')+en,' (unnumbered)',' (',')'),
        zh:add(base.zh,(e.names?'・':'')+zh,'（無編號）','（','）')}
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
  const records=dropDuplicates(out,false)
  unnumberedNames(records,blank,centre)
  const kept=dropDuplicates(records,true)
  sameNumberNames(kept,centre)
  // Natural order: 1, 2, 10, A1, A2, A10, B…
  return kept.sort((a,b)=>a.id.localeCompare(b.id,'ja',{numeric:true})||a.key.localeCompare(b.key))
}
const matches=(tokens:string[],code:string,line:string)=>tokens.some(t=>t===code||t===line)
/** Surveyed transfer between the stop `from` and `to` of one complex, in either direction. Only rows
 * inside one complex are in `transferRows`; out-of-station rows are `streetTransferRows` (not walked). */
export function transferRow(station:string,from:{code:string;line:string},to:{code:string;line:string},rows:readonly TransferRow[]=transferRows){
  return rows.find(r=>r.station===station&&((matches(r.from,from.code,from.line)&&matches(r.to,to.code,to.line))||(matches(r.from,to.code,to.line)&&matches(r.to,from.code,from.line))))
}
export type {ExitConnection,ExitRow,TransferRow,StreetTransferRow}
