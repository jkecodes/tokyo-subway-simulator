/**
 * Trilingual sign text for station-access wayfinding (no DOM, no three.js).
 * Proper station and facility names stay in their original form in zh-Hant, as elsewhere in
 * the game; only the generic parts (gate side, passage, exit) are put into Taiwanese usage.
 * Route names are the game's fictional aliases (src/identity.ts), never the real line names.
 */
import {passageNodes} from '../station-access/passages.ts'
import {sharedAreas,transferEdges} from '../station-picker/transfer-evidence.ts'
import {lines,meta} from '../lines.ts'
import {routeOf,signWords,type Trilingual} from './sign-system.ts'

/** Game labels for public nodes. NOT exact real sign wording, exit numbers or distances. */
export const passageText:Record<string,Trilingual&{owner:string}>={
  'tokyo-marunouchi-central':{owner:'J',ja:'東京・丸の内地下中央口外',en:'Tokyo / Marunouchi',zh:'東京・丸の内地下中央口外'},
  'tokyo-marunouchi-metro':{owner:'M',ja:'東京・赤坂線改札外',en:'Tokyo / Akasaka Line',zh:'東京・赤坂線閘門外'},
  'tokyo-keiyo':{owner:'JE',ja:'東京・臨海線側改札外',en:'Tokyo / Rinkai Line',zh:'東京・臨海線側閘門外'},
  'tokyo-yaesu':{owner:'J',ja:'東京・八重洲地下中央口外',en:'Tokyo / Yaesu',zh:'東京・八重洲地下中央口外'},
  'otemachi-tozai':{owner:'T',ja:'大手町・深川線側改札外',en:'Otemachi',zh:'大手町・深川線側閘門外'},
  'nijubashi-7':{owner:'C',ja:'二重橋前・7番出口側',en:'Nijubashimae',zh:'二重橋前・7號出口側'},
  'yurakucho-d5':{owner:'Y',ja:'有楽町・地下鉄D5側',en:'Yurakucho / D5',zh:'有楽町・地鐵D5側'},
  'yurakucho-unpaid':{owner:'Y',ja:'有楽町・地下鉄改札外',en:'Yurakucho',zh:'有楽町・地鐵閘門外'},
  'hibiya-unpaid':{owner:'H',ja:'日比谷・地下鉄改札外',en:'Hibiya',zh:'日比谷・地鐵閘門外'},
  'ginza-unpaid':{owner:'G',ja:'銀座・地下鉄改札外',en:'Ginza',zh:'銀座・地鐵閘門外'},
  'higashi-ginza-unpaid':{owner:'H',ja:'東銀座・地下鉄改札外',en:'Higashi-ginza',zh:'東銀座・地鐵閘門外'},
  'toranomon-unpaid':{owner:'G',ja:'虎ノ門・青山線改札外',en:'Toranomon',zh:'虎ノ門・青山線閘門外'},
  'toranomon-hills-unpaid':{owner:'H',ja:'虎ノ門ヒルズ・恵比寿線改札外',en:'Toranomon Hills',zh:'虎ノ門ヒルズ・恵比寿線閘門外'},
  gyoko:{owner:'public',ja:'行幸地下通路',en:'Gyoko Passage',zh:'行幸地下通道'},
  oazo:{owner:'public',ja:'丸の内オアゾ地下',en:'Marunouchi Oazo',zh:'丸の内オアゾ地下'},
  'forum-b1':{owner:'public',ja:'東京国際フォーラムB1',en:'Tokyo International Forum',zh:'東京国際フォーラムB1'},
  'hibiya-arcade':{owner:'public',ja:'東京ミッドタウン日比谷地下広場',en:'Tokyo Midtown Hibiya',zh:'東京ミッドタウン日比谷地下廣場'},
  'ginza6-b2':{owner:'public',ja:'GINZA SIX B2連絡通路',en:'GINZA SIX B2',zh:'GINZA SIX B2連通道'},
  yaechika:{owner:'public',ja:'八重洲地下街',en:'Yaechika',zh:'八重洲地下街'},
  'midtown-yaesu':{owner:'public',ja:'東京ミッドタウン八重洲地下',en:'Tokyo Midtown Yaesu',zh:'東京ミッドタウン八重洲地下'},
}
/** Sign text for a passage node; falls back to the node's own label for anything new. */
export function passageSign(node:string):Trilingual&{owner:string}{
  const known=passageText[node]
  if(known)return known
  const p=passageNodes[node]
  return {owner:'public',ja:p?.station??p?.label??node,en:'Public passage',zh:p?.station??p?.label??node}
}

export type TransferKind='paid'|'exit-gates'|'public-passage'|'public-street'
export interface TransferTarget{
  /** Raw route code (feed key), e.g. 'H'. Pass to drawMark / markSvg, never show it directly. */
  code:string
  /** Station name on the other line when it differs (e.g. 銀座一丁目). */
  station?:string
  kind:TransferKind
  color:string
}
const rank:Record<TransferKind,number>={paid:0,'exit-gates':1,'public-passage':2,'public-street':3}
/**
 * Reviewed transfers from this platform, strongest connection first. Sources are the
 * station-picker evidence tables (shared paid areas and the operator transfer list);
 * a shared station name alone never creates a transfer here.
 */
export function transfersAt(name:string,stopCode:string):TransferTarget[]{
  const self=routeOf(stopCode),me=self+'/'+name
  const found=new Map<string,TransferTarget>()
  const add=(code:string,station:string,kind:TransferKind)=>{
    if(code===self||!meta[code])return
    const prev=found.get(code)
    if(prev&&rank[prev.kind]<=rank[kind])return
    found.set(code,{code,kind,color:meta[code][2],...(station!==name?{station}:{})})
  }
  for(const g of sharedAreas)if(g.stops.includes(me as `${string}/${string}`))
    for(const s of g.stops){const [code,station]=s.split('/');add(code,station,'paid')}
  for(const e of transferEdges){
    const other=e.a===me?e.b:e.b===me?e.a:undefined
    if(!other)continue
    const [code,station]=other.split('/');add(code,station,e.kind)
  }
  const order=(c:string)=>{const i=lines.indexOf(c);return i<0?lines.length:i}
  return [...found.values()].sort((a,b)=>rank[a.kind]-rank[b.kind]||order(a.code)-order(b.code))
}
/** Header text for a transfer board covering `kinds`. */
export function transferHeading(kinds:readonly TransferKind[]):Trilingual{
  const inside=kinds.includes('paid'),outside=kinds.some(k=>k!=='paid')
  return inside&&!outside?signWords.transferInside:outside&&!inside?signWords.transferOutside:signWords.transfer
}
