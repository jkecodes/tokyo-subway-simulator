/** Real platform track numbers (番線) at the surveyed interchange stations (tracks.generated.ts,
 * docs/stations/tracks/). The game still draws each route's own two-track platform; this only says
 * which numbered tracks the route's trains use in each direction, for signs and the HUD. */
import type {Dir,Line} from '../lines.ts'
import {platformTracks} from './tracks.generated.ts'

const bare=(s:string)=>s.replace(/方面.*$/,'').replace(/（.*?）|\(.*?\)/g,'').replace(/駅$/,'').trim()
/** Travel direction from this stop toward a named station of the same route, or undefined. */
function dirToward(line:Line,index:number,name:string):Dir|undefined{
  const stops=line.stops,loop=stops.length>2&&stops[0].name===stops[stops.length-1].name,n=loop?stops.length-1:stops.length
  const j=stops.findIndex((s,k)=>k<n&&s.name===name);if(j<0||j===index%n)return
  if(!loop)return j>index?1:-1
  const ahead=((j-index)%n+n)%n;return ahead<=n-ahead?1:-1
}
/** The 番線 numbers this route's trains use at this stop in this direction (empty when unknown).
 * `index` is the stop's place in line.stops (Platform.i), not its order along a reversed course (Platform.index). */
export function tracksFor(line:Line,index:number,dir:Dir):string[]{
  const stop=line.stops[index];if(!stop)return []
  // A through route (FT, ZD, TB …) is listed under the route whose stop this is (Z09 → Z).
  const own=stop.code.replace(/\d+[a-z]?$/,'')
  const rows=(platformTracks[stop.name]??[]).filter(r=>(r[2].includes(line.code)||r[2].includes(own))&&r[4]!=='特急專用'&&r[4]!=='降車専用')
  const resolved:{number:string;direction:string;ways:Set<Dir>}[]=[]
  for(const [number,,,direction] of rows){
    if(!direction)continue
    const ways=new Set(direction.split(/[・、,，/／]/).map(bare).filter(Boolean).map(t=>dirToward(line,index,t)).filter(d=>d!==undefined))
    resolved.push({number,direction,ways})
  }
  // A destination beyond the game's own route (大宮, 大船, 宇都宮線方面 …): when every named row of this route
  // points one way, a row with another direction text is the other way.
  const known=new Set(resolved.flatMap(r=>[...r.ways]))
  const named=resolved.filter(r=>r.ways.size).map(r=>r.direction)
  if(known.size===1){const one=[...known][0];for(const r of resolved)if(!r.ways.size&&!named.includes(r.direction))r.ways.add(-one as Dir)}
  // A track named for both directions (a terminal or a shared track) counts for either.
  const out=resolved.filter(r=>r.ways.has(dir)).map(r=>r.number)
  return [...new Set(out)].sort((a,b)=>(parseInt(a)||0)-(parseInt(b)||0))
}
/** The numbers a platform's own direction board carries. `known` is the one track the course or the shared-platform
 * table names for this platform: it stays when it is among the route's real tracks, or when those are unknown.
 * Otherwise the board says what the HUD says; `guess` (1 / 2 by direction) only where nothing is surveyed. */
export function boardTracks(tracks:readonly string[],known:string|undefined,guess:string):string[]{
  if(!tracks.length)return [known??guess]
  return known&&tracks.includes(known)?[known]:[...tracks]
}
/** Where each number stands in the board's square (centre x, y and font size, as fractions of its side):
 * one fills it, two stand one above the other, more stand two to a row. */
export function trackCells(numbers:readonly string[]):{text:string;x:number;y:number;size:number;w:number}[]{
  const n=numbers.length
  if(n===1)return [{text:numbers[0],x:.5,y:.47,size:numbers[0].length>1?.58:.72,w:.86}]
  if(n===2)return numbers.map((text,i)=>({text,x:.5,y:.27+i*.46,size:.44,w:.8}))
  const rows=Math.ceil(n/2),step=.92/rows
  return numbers.map((text,i)=>{
    const r=Math.floor(i/2),alone=i===n-1&&n%2===1
    return {text,x:alone?.5:i%2?.74:.26,y:.04+step*(r+.5),size:Math.min(.36,step*.86),w:.42}
  })
}
/** "14番線" / "7・8番線" in the UI language, or '' when unknown. */
export function trackLabel(numbers:readonly string[],lang:'ja'|'en'|'zh'){
  if(!numbers.length)return ''
  const n=numbers.join('・')
  return lang==='en'?'Track '+numbers.join(' / '):lang==='zh'?n+' 號月台':n+'番線'
}
