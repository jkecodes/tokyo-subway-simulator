// Turn the station exit / transfer survey (docs/stations/exits/exits.csv, transfers.csv) into the
// typed table the game reads (src/station-access/exits.generated.ts). The CSVs are the source of
// truth; regenerate after any CSV change with:
//
//   node scripts/stations/build-exits.mjs
//
// A missing CSV yields an empty table: the game then falls back to the OSM entrance atlas
// (public/data/stations/passenger-atlas.json) for exits and to schematic concourse transfers.
// tests/station-exits.test.mjs fails while a git-tracked CSV and the generated file disagree.
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const root=new URL('../../',import.meta.url)
export const exitsCsv=new URL('docs/stations/exits/exits.csv',root)
export const transfersCsv=new URL('docs/stations/exits/transfers.csv',root)
export const outFile=new URL('src/station-access/exits.generated.ts',root)
export const railJson=new URL('public/data/rail.json',root)
export const EXIT_HEADER='station,stop_codes,exit_id,exit_name,lat,lon,osm_node,source,connects_to,connects_detail,step_free,notes,confidence'
export const TRANSFER_HEADER='station,from_codes,to_codes,paid,route_summary,walk_m,source,confidence'
export const CONNECTS=['street','building','underground_mall','station_concourse','pedestrian_deck','other']
const OUTDOOR=new Set(['bus_terminal','park'])
const CONFIDENCE=new Set(['high','medium','low'])

/** RFC 4180 CSV: quoted fields may hold commas, quotes ("") and line breaks. */
export function parseCsv(text){
  const rows=[];let row=[],field='',quoted=false
  text=text.replace(/^\uFEFF/,'')
  for(let i=0;i<text.length;i++){
    const c=text[i]
    if(quoted){
      if(c==='"'){if(text[i+1]==='"'){field+='"';i++}else quoted=false}
      else field+=c
    }else if(c==='"'&&field==='')quoted=true
    else if(c===','){row.push(field);field=''}
    else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);field='';if(row.some(f=>f!==''))rows.push(row);row=[]}
    else field+=c
  }
  row.push(field);if(row.some(f=>f!==''))rows.push(row)
  return rows
}
function records(text,header,file){
  const [head,...body]=parseCsv(text)
  if(head?.join(',')!==header)throw new Error(`${file}: unexpected header`)
  const names=header.split(',')
  return body.map((f,n)=>{
    if(f.length!==names.length)throw new Error(`${file}:${n+2}: expected ${names.length} fields, got ${f.length}`)
    return Object.fromEntries([['line',n+2],...names.map((k,i)=>[k,f[i].trim()])])
  })
}
const codes=s=>s.split(/[\s;/|]+/).filter(Boolean)
/** Exit rows → compact entries. Rows without a usable position are dropped (they cannot be walked to). */
export function exitTable(text){
  const out=[]
  for(const r of records(text,EXIT_HEADER,'exits.csv')){
    const lat=Number(r.lat),lon=Number(r.lon)
    // An exit needs a position, and a name or an OSM node to be told apart by. OSM entrance nodes
    // without a ref tag have an empty exit_id; they are kept and shown as "OSM <node>".
    const osm=/^\d+$/.test(r.osm_node)?Number(r.osm_node):undefined
    if(!r.station||(!r.exit_id&&osm===undefined)||!Number.isFinite(lat)||!Number.isFinite(lon)||!r.lat||!r.lon)continue
    if(r.confidence&&!CONFIDENCE.has(r.confidence))throw new Error(`exits.csv:${r.line}: unknown confidence ${r.confidence}`)
    // Open-air destinations surface onto the street; 'other' stays sealed with its detail.
    const connects=OUTDOOR.has(r.connects_to)?'street':r.connects_to||'street'
    if(!CONNECTS.includes(connects))throw new Error(`exits.csv:${r.line}: unknown connects_to ${r.connects_to}`)
    const e={station:r.station,codes:codes(r.stop_codes),id:r.exit_id,lat,lon,connects}
    if(r.exit_name)e.name=r.exit_name
    if(osm!==undefined)e.osm=osm
    if(r.connects_detail)e.detail=r.connects_detail
    if(r.step_free==='yes'||r.step_free==='no')e.stepFree=r.step_free==='yes'
    e.confidence=r.confidence||'low'
    out.push(e)
  }
  return out.sort((a,b)=>a.station<b.station?-1:a.station>b.station?1:a.id<b.id?-1:a.id>b.id?1:(a.osm??0)-(b.osm??0))
}
/** Game stop codes and station names, from public/data/rail.json: what a transfer row may name.
 * A code is not unique on its own (JP02 is 上野 and 上尾), so codes are looked up per station. */
export function railIndex(rail=JSON.parse(readFileSync(railJson,'utf8'))){
  const codesOf=new Map(),namesOf=new Map()
  const add=(m,k,v)=>{if(!m.has(k))m.set(k,new Set());m.get(k).add(v)}
  for(const line of Object.values(rail))for(const s of line.stops){add(codesOf,s.name,s.code);add(namesOf,s.code,s.name)}
  return {codesOf,namesOf,at:(station,code)=>codesOf.get(station)?.has(code)??false}
}
/** Transfer rows, split three ways by what `to_codes` names:
 * - `rows`: both sides are game stops of this complex (walkable inside the complex);
 * - `street`: the other side is a differently named game station (an out-of-station walk via the
 *   street, e.g. 有楽町 ↔ 日比谷). Kept for reference; the complex walk does not cross to it;
 * - `dropped`: the other side is a line that is not in the game (e.g. 東京モノレール). */
export function transferTable(text,rail=railIndex()){
  const rows=[],street=[],dropped=[]
  for(const r of records(text,TRANSFER_HEADER,'transfers.csv')){
    if(!r.station||!r.from_codes||!r.to_codes)continue
    if(!['yes','no','unknown',''].includes(r.paid))throw new Error(`transfers.csv:${r.line}: paid must be yes/no/unknown`)
    if(r.confidence&&!CONFIDENCE.has(r.confidence))throw new Error(`transfers.csv:${r.line}: unknown confidence ${r.confidence}`)
    const from=codes(r.from_codes)
    for(const c of from)if(!rail.at(r.station,c))throw new Error(`transfers.csv:${r.line}: from_codes ${c} is not a stop of ${r.station}`)
    const t={station:r.station,from,to:[],paid:r.paid==='yes'?true:r.paid==='no'?false:null}
    if(r.route_summary)t.summary=r.route_summary
    if(r.walk_m&&Number.isFinite(Number(r.walk_m)))t.walk=Number(r.walk_m)
    if(r.source)t.source=r.source
    t.confidence=r.confidence||'low'
    // Free text may wrap codes in brackets or commas: "大門 浅草線/大江戸線 (A09 E20)".
    const tokens=codes(r.to_codes.replace(/[()[\]（）、,]/g,' '))
    if(tokens.every(c=>rail.at(r.station,c))){t.to=tokens;rows.push(t);continue}
    // The other station: named outright ("日比谷 …") or through its stop codes ("(H08 C09 I08)").
    const named=new Set(tokens.filter(n=>n!==r.station&&rail.codesOf.has(n)))
    const other=tokens.filter(c=>!rail.at(r.station,c)&&rail.namesOf.has(c)&&(!named.size||[...rail.namesOf.get(c)].some(n=>named.has(n))))
    const target=named.size?named:new Set(other.flatMap(c=>[...rail.namesOf.get(c)]))
    if(target.size>1)throw new Error(`transfers.csv:${r.line}: to_codes names more than one other station: ${[...target].join(', ')}`)
    if(target.size===1){
      const [name]=target
      const to=other.filter(c=>rail.at(name,c))
      street.push({...t,to:to.length?to:[...rail.codesOf.get(name)].sort(),toStation:name})
    }else dropped.push({station:r.station,to:r.to_codes,line:r.line})
  }
  return {rows,street,dropped}
}
export function read(file){return existsSync(file)?readFileSync(file,'utf8'):undefined}
export function render(exitsText=read(exitsCsv),transfersText=read(transfersCsv)){
  const exits=exitsText==null?[]:exitTable(exitsText)
  const {rows:transfers,street,dropped}=transfersText==null?{rows:[],street:[],dropped:[]}:transferTable(transfersText)
  return `// GENERATED by scripts/stations/build-exits.mjs from docs/stations/exits/{exits,transfers}.csv. Do not edit.
// Regenerate: node scripts/stations/build-exits.mjs
export type ExitConnection='street'|'building'|'underground_mall'|'station_concourse'|'pedestrian_deck'|'other'
export interface ExitRow{station:string;codes:string[];id:string;lat:number;lon:number;connects:ExitConnection;name?:string;osm?:number;detail?:string;stepFree?:boolean;confidence:'high'|'medium'|'low'}
export interface TransferRow{station:string;from:string[];to:string[];paid:boolean|null;summary?:string;walk?:number;source?:string;confidence:'high'|'medium'|'low'}
export interface StreetTransferRow extends TransferRow{toStation:string}
/** Surveyed station exits (${exits.length} rows${exitsText==null?'; exits.csv was absent':''}). An empty id is an OSM entrance node without a ref. */
export const exitRows:ExitRow[]=[
${exits.map(e=>'  '+JSON.stringify(e)+',').join('\n')}
]
/** Surveyed transfers between lines of one complex (${transfers.length} rows${transfersText==null?'; transfers.csv was absent':''}). */
export const transferRows:TransferRow[]=[
${transfers.map(e=>'  '+JSON.stringify(e)+',').join('\n')}
]
/** Out-of-station transfers to a differently named game station, via the street (${street.length} rows).
 * Reference only: the complex walk does not cross to the other station. */
export const streetTransferRows:StreetTransferRow[]=[
${street.map(e=>'  '+JSON.stringify(e)+',').join('\n')}
]
// Dropped: ${dropped.length} transfer rows to lines that are not in the game${dropped.length?':':'.'}
${dropped.map(d=>'//   transfers.csv:'+d.line+' '+d.station+' → '+d.to.replace(/\s+/g,' ')).join('\n')}
`
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const text=render()
  writeFileSync(outFile,text)
  console.log(`wrote ${fileURLToPath(outFile)}`)
}
