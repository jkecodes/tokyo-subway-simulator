import {lineName,serviceType,tr} from '../i18n.ts'
import {throughRoutes} from '../through.ts'
import type {Dir,Journey,Network} from '../lines.ts'
import {graphFor} from './stations.ts'

/** Labels for real named services only, not nicknames synthesized for a pair of lines.
 * F-Liner: https://www.tokyometro.jp/news/2015/788.html */
export const boardingType=(type:string)=>type.normalize('NFKC')==='Fライナー'?tr('Fライナー','F-Liner'):
  type==='S-TRAIN'?'S-TRAIN':type==='THライナー'?tr('THライナー','TH Liner'):serviceType(type)
export function titleLine(net:Network,j:Journey){
  if(!throughRoutes[j.line.code])return j.line
  if(j.hostCode&&throughRoutes[j.line.code].includes(j.hostCode))return net[j.hostCode]
  const m=graphFor(net).of({line:j.line,index:j.start},j.dir)
  return m.boardings.find(b=>b.line===j.line&&b.index===j.start&&b.dir===j.dir)?.host??net[throughRoutes[j.line.code][0]]
}
/** Full itinerary, not a list of compatible companies. Never concatenate independent through
 * alternatives. TB reuses JB on opposite formal lines, so keep the ordered endpoints too. */
export function throughChain(route:string,dir:Dir=1){
  const parts=throughRoutes[route]
  if(!parts)return ''
  const names=parts.map((code,i)=>lineName(code)+(route==='TB'&&code==='JB'?
    i===0?tr('（三鷹–中野）',' (Mitaka–Nakano)'):tr('（西船橋–津田沼）',' (Nishi-funabashi–Tsudanuma)'):''))
  return (dir===1?names:names.reverse()).join(' → ')
}
export const routeMode=(route:string)=>throughRoutes[route]?tr('直通運転','Through service'):tr('線内運転','On this line only')

// Formal line order of each existing playable route. The JR passenger service JB uses
// two different formal lines at opposite ends of TB. No inferred transitive partner graph.
const evidence:Record<string,[string[],string[],string]>={
 FT:[['副都心線','東横線'],['Fukutoshin','Toyoko'],'https://www.tokyometro.jp/news/2015/788.html'],
 ZD:[['田園都市線','半蔵門線'],['Den-en-toshi','Hanzomon'],'https://www.tokyu.co.jp/area/shibuya/station/'],
 NM:[['目黒線','南北線'],['Meguro','Namboku'],'https://www.tokyu.co.jp/company/news/detail/20221216-2.html'],
 IM:[['目黒線','三田線'],['Meguro','Mita'],'https://www.tokyu.co.jp/company/news/detail/20221216-2.html'],
 TB:[['中央本線','東西線','総武本線'],['Chuo Main','Tozai','Sobu Main'],'https://timetables.jreast.co.jp/2612/train/095/096901.html'],
 CJ:[['千代田線','常磐線'],['Chiyoda','Joban'],'https://www.tokyometro.jp/corporate/ir/library/factbook/pdf/factbook_2025.pdf']
}
export function realItinerary(code:string,dir:Dir=1){
 if(!evidence[code])return undefined
 const [ja,en,source]=evidence[code],parts=ja.map((j,i)=>tr(j,en[i]))
 return {text:(dir===1?parts:parts.reverse()).join(' → '),source}
}
