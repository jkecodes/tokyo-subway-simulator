/** Through-service (直通運転) wayfinding: which platform signs carry two line marks,
 *  and which cross-line terminus a direction board names. Pure data and layout logic,
 *  derived from the network's through routes (src/through.ts) and stop lists. No DOM.
 *
 *  Codes stay raw feed codes (F16, TQ01, Z01, DT01). Callers render them through
 *  identity.ts (drawMark/displayLine) so the shipped build keeps its fictional aliases. */
import {throughRoutes} from '../through.ts'

export type SignStop={name:string;en:string;code:string}
export type SignLine={code:string;stops:readonly SignStop[]}
export type SignNetwork=Readonly<Record<string,SignLine>>
/** Where a through route leaves one base line and continues on the next. */
export type Junction={route:string;name:string;en:string;a:{line:string;stop:string};b:{line:string;stop:string}}
export type LineMark={line:string;stop:string}
export type DirectionPlan={
  /** Destination names for the board, nearest first, current station excluded. */
  names:SignStop[]
  /** Lines the train continues onto in this direction (raw base codes), in order. */
  via:string[]
}

/** Station-number prefix: F16 -> F, TQ01 -> TQ, JB07 -> JB. */
export const codeLine=(code:string)=>code.replace(/-?\d+$/,'')

/** Junctions are read from each through route's own stop list: the stop where the
 *  station-number prefix changes is the hand-over between two base lines. */
export function throughJunctions(net:SignNetwork,routes:Readonly<Record<string,readonly string[]>>=throughRoutes):Junction[]{
  const out:Junction[]=[]
  for(const [route,parts] of Object.entries(routes)){
    const stops=net[route]?.stops
    if(!stops)continue
    for(let i=0;i+1<stops.length;i++){
      const here=codeLine(stops[i].code),there=codeLine(stops[i+1].code)
      if(here===there||!parts.includes(here)||!parts.includes(there))continue
      const name=stops[i].name
      const a=net[here]?.stops.find(s=>s.name===name),b=net[there]?.stops.find(s=>s.name===name)
      if(!a||!b)continue
      out.push({route,name,en:stops[i].en,a:{line:here,stop:a.code},b:{line:there,stop:b.code}})
    }
  }
  return out
}

/** A course on `lineCode` (a base line or a through route) is served by junction j. */
const serves=(j:Junction,lineCode:string)=>j.route===lineCode||j.a.line===lineCode||j.b.line===lineCode

/** Marks for a platform nameplate: the course's own station number first, then each
 *  through partner's number at the same station. Returns [] where no through service
 *  in the data joins two lines at this station. */
export function throughMarks(junctions:readonly Junction[],lineCode:string,stop:SignStop):LineMark[]{
  const own=codeLine(stop.code)
  const marks:LineMark[]=[]
  for(const j of junctions){
    if(j.name!==stop.name||!serves(j,lineCode))continue
    for(const side of [j.a,j.b])if(!marks.some(m=>m.stop===side.stop))marks.push({line:side.line,stop:side.stop})
  }
  if(marks.length<2)return []
  const first=marks.findIndex(m=>m.stop===stop.code||m.line===own)
  if(first>0)marks.unshift(...marks.splice(first,1))
  return marks
}

/** Base lines a passenger rides on without changing trains at this station. They are
 *  not transfers and should not be listed as のりかえ. */
export const throughPartners=(junctions:readonly Junction[],lineCode:string,stationName:string)=>
  [...new Set(junctions.filter(j=>j.name===stationName&&serves(j,lineCode)).flatMap(j=>[j.a.line,j.b.line]))]

const dedupe=(stops:(SignStop|undefined)[],current:string)=>{
  const seen=new Set([current]),out:SignStop[]=[]
  for(const s of stops)if(s&&!seen.has(s.name)){seen.add(s.name);out.push(s)}
  return out
}

/** Direction-board plan for one platform. `travel` is the course's stop list in
 *  running order and `index` the platform's place in it. Returns undefined when no
 *  through service applies, so the caller keeps its ordinary "next・terminal" board.
 *
 *  - On a through route, the board names the next junction ahead and the route's
 *    terminus on the partner line (渋谷・横浜方面), with the partner as `via`.
 *  - On a base line whose terminal in this direction is a junction, the board names
 *    that terminal and every through route's far terminus (渋谷・中央林間方面). */
export function directionPlan(net:SignNetwork,junctions:readonly Junction[],lineCode:string,travel:readonly SignStop[],index:number):DirectionPlan|undefined{
  const here=travel[index],last=travel.at(-1)
  if(!here||!last)return
  if(lineCode in throughRoutes){
    // First hand-over ahead: the station-number prefix changes between k and k+1.
    for(let k=index;k+1<travel.length;k++){
      const from=travel[k],to=travel[k+1]
      if(codeLine(from.code)===codeLine(to.code))continue
      const j=junctions.find(j=>j.route===lineCode&&(j.name===from.name||j.name===to.name))
      if(!j)continue
      const at=travel.find(s=>s.name===j.name)!
      // At the hand-over station itself the junction is "here", so the board names the first
      // stop on the partner line instead, as the ordinary next・terminal board does
      // (渋谷 F16 toward 横浜: 代官山・横浜方面, not a bare 横浜方面).
      const first=at.name===here.name?travel[index+1]:at
      return {names:dedupe([first,last],here.name),via:[codeLine(to.code)]}
    }
    return
  }
  const terminal=junctions.filter(j=>j.name===last.name&&(j.a.line===lineCode||j.b.line===lineCode))
  const ref=travel.length>1?travel.at(-2)!:undefined
  if(!terminal.length||!ref)return
  const far:SignStop[]=[],via:string[]=[]
  for(const j of terminal){
    const stops=net[j.route]?.stops
    if(!stops)continue
    const at=stops.findIndex(s=>s.name===j.name),from=stops.findIndex(s=>s.name===ref.name)
    if(at<0||from<0||at===from)continue
    const end=at>from?stops.at(-1)!:stops[0]
    if(end.name===j.name)continue
    far.push(end)
    const partner=j.a.line===lineCode?j.b.line:j.a.line
    if(!via.includes(partner))via.push(partner)
  }
  if(!far.length)return
  return {names:dedupe([last,...far],here.name),via}
}

/** Fit text into a box without truncating: shrink first, then wrap at the given
 *  separators onto at most `maxLines` lines. Returns the font size and the lines.
 *  If nothing fits even at `minSize`, the size keeps shrinking rather than cutting. */
export function fitText(words:readonly string[],sep:string,suffix:string,
  measure:(s:string,size:number)=>number,maxWidth:number,size:number,minSize:number,maxLines=2):{size:number;lines:string[]}{
  const join=(part:readonly string[],end:boolean)=>part.join(sep)+(end?suffix:'')
  const one=join(words,true)
  const scale=(s:string,at:number)=>{const w=measure(s,at);return w>maxWidth?at*maxWidth/w:at}
  const single=Math.min(size,scale(one,size))
  if(single>=minSize||words.length<2||maxLines<2)return {size:Math.floor(single*100)/100,lines:[one]}
  // Two-line split that keeps the widest line narrowest. Lines are set smaller.
  const twoSize=size*.62
  let best:{size:number;lines:string[]}|undefined
  for(let cut=1;cut<words.length;cut++){
    const lines=[join(words.slice(0,cut),false)+sep,join(words.slice(cut),true)]
    const fit=Math.min(...lines.map(l=>scale(l,twoSize)))
    if(!best||fit>best.size)best={size:fit,lines}
  }
  if(!best||best.size<single)return {size:Math.floor(single*100)/100,lines:[one]}
  return {size:Math.floor(best.size*100)/100,lines:best.lines}
}

/** Evenly spaced row of round marks inside [left,right], centred, radius capped. */
export function markRow(count:number,left:number,right:number,maxRadius:number,gap:number){
  const n=Math.max(1,count),room=right-left
  const r=Math.max(1,Math.min(maxRadius,(room-gap*(n-1))/(2*n)))
  const span=n*2*r+gap*(n-1),start=left+(room-span)/2+r
  return {r,xs:Array.from({length:n},(_,i)=>start+i*(2*r+gap))}
}

/** English destination list: "Shibuya & Yokohama", "A, B & C". */
/** Destinations a platform direction board names: the through plan, else next・terminal. */
export function boardHeads(plan:DirectionPlan|undefined,next:SignStop|undefined,last:SignStop):SignStop[]{
  return plan?plan.names:next&&next.name!==last.name?[next,last]:[next??last]
}
/** 直通 tag text for a direction board in each UI language; `lines` are display labels. */
export function throughTag(lines:readonly {name:string;en:string}[]){
  const ja=lines.map(n=>n.name).join('・')
  return {ja:ja+' 直通',en:'Through to '+englishList(lines.map(n=>n.en)),zh:'直通 '+ja}
}
export const englishList=(names:readonly string[])=>names.length<2?names.join(''):names.slice(0,-1).join(', ')+' & '+names.at(-1)

/** Lines a nameplate, exit sign or route map lists as のりかえ at this station: every other
 *  base line stopping here, minus through routes and the lines this course rides onto
 *  without changing trains. A shared transfer-only station (中目黒) keeps its partner here. */
export function transferLines<L extends SignLine>(net:Readonly<Record<string,L>>,junctions:readonly Junction[],lineCode:string,stationName:string):L[]{
  const joined=new Set([...throughPartners(junctions,lineCode,stationName),...(throughRoutes[lineCode]??[])])
  return Object.values(net).filter(l=>l.code!==lineCode&&l.code!=='Mb'&&!(l.code in throughRoutes)&&!joined.has(l.code)&&l.stops.some(s=>s.name===stationName))
}

/** Stations where two lines share the platforms but no train runs from one onto the other.
 *  Hand-listed with sources because the network data cannot tell a former through junction
 *  from an ordinary interchange. Each line's nameplate shows only its own station number (as
 *  the real boards do); the partner is a transfer, across the same island platform.
 *  See docs/stations/through-signs.md. */
export type SharedTransfer={
  name:string
  /** Raw base codes sharing the platforms. */
  lines:readonly string[]
  /** Line whose operator manages the station; every platform sign here takes its sign family. */
  host:string
  /** Each island has one track of each line, so the change is across the platform. */
  across:boolean
  /** Date the former through service ended (none runs now). */
  throughEnded:string
  /** Track number per platform, keyed `line>next stop` (`line>` for trains ending here). */
  tracks:Readonly<Record<string,string>>
  /** Lines whose platform for trains ending here is for alighting only (降車専用). */
  alightOnly:readonly string[]
  sources:readonly string[]
}
export const sharedTransferStations:readonly SharedTransfer[]=[
  // 日比谷線↔東横線の相互直通は2013年3月15日が最終日（16日に東横線が副都心線と直通開始）。
  // 島式2面4線: 東横線は外側1・4番線, 日比谷線は内側2（降車）・3（乗車）番線. 東急管理駅.
  {name:'中目黒',lines:['H','TQ'],host:'TQ',across:true,throughEnded:'2013-03-16',
    tracks:{'TQ>祐天寺':'1','H>':'2','H>恵比寿':'3','TQ>代官山':'4'},alightOnly:['H'],sources:[
    'https://ja.wikipedia.org/wiki/中目黒駅',
    'https://wadattsu261.com/content/nakameguro-tokyutoyoko-metrohibiyahome-info/',
    'https://ja.wikipedia.org/wiki/東京メトロ日比谷線',
    'https://ja.wikipedia.org/wiki/東急東横線',
  ]},
]
/** The shared transfer-only station entry for the platform's own base line, if any. */
export const sharedTransfer=(stopLine:string,stationName:string)=>
  sharedTransferStations.find(s=>s.name===stationName&&s.lines.includes(stopLine))
/** Sign family to letter this platform's signs with: the managing operator's at a shared
 *  station (中目黒's Hibiya platforms carry Tokyu-style boards), otherwise the line's own. */
export const signHost=(stopLine:string,stationName:string)=>sharedTransfer(stopLine,stationName)?.host??stopLine
/** Real track number of this platform at a shared station, from the station's own numbering. */
export const sharedTrack=(stopLine:string,stationName:string,next?:{name:string})=>
  sharedTransfer(stopLine,stationName)?.tracks[stopLine+'>'+(next?.name??'')]
/** The platform for trains ending here is for alighting only: its board says so instead of
 *  naming the station itself as the direction. */
export const alightOnly=(stopLine:string,stationName:string,next?:{name:string})=>
  !next&&!!sharedTransfer(stopLine,stationName)?.alightOnly.includes(stopLine)
/** Direction-board heading of an alighting-only platform (the board's ja + en rows). */
export const alightHeading={ja:'降車専用',en:'Arrival only · No boarding'}
/** Lines a passenger changes to across the same platform (no through train). */
export const acrossLines=(stopLine:string,stationName:string)=>{
  const s=sharedTransfer(stopLine,stationName)
  return s?.across?s.lines.filter(l=>l!==stopLine):[]
}
/** Direction-board band tag for a cross-platform transfer, in ja / en / zh-Hant. */
export const acrossLabel=(names:readonly {name:string;en:string}[])=>({
  ja:names.map(n=>n.name).join('・')+' 向かい側でのりかえ',
  en:'Cross-platform: '+englishList(names.map(n=>n.en)),
  zh:'對面月台轉乘 '+names.map(n=>n.name).join('・'),
})
/** Room, in direction-board pixels, for the band tag at the right: the 520 px left label and
 *  14 px gutter are kept clear, and each mark takes 42 px. */
export const bandTagRoom=(marks:number)=>520-14-marks*42
