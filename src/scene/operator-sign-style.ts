/** Per-operator sign palette and typography for platform nameplates and direction
 *  boards, so each fictional operator family reads differently instead of sharing one
 *  generic sign. Pure: no DOM, no textures. Fonts are only the locally bundled
 *  Noto Sans JP Variable, Inter Variable and Barlow Condensed (600). No real-company
 *  logos or official sign styles are reproduced; colours are original choices. */
import {baseCode} from '../through.ts'
import {jrCodes,toeiCodes,tokyuCodes} from '../identity.ts'
import {privateRail} from '../private-rail/catalog.ts'
import {operatorSignStyle as systemStyle} from '../wayfinding/sign-system.ts'

export type SignFamily='metro'|'toei'|'jr'|'tokyu'|'private'
export type OperatorSignStyle={
  family:SignFamily
  /** Light panel (nameplate face, car plate). */
  ground:string
  /** Dark band and direction-board ground. */
  band:string
  /** Main lettering on the light panel. */
  ink:string
  /** Lettering on the dark band, and its secondary (English) tone. */
  bandInk:string;bandSub:string
  /** CSS font stacks for Japanese and Latin lettering. */
  jaFont:string;latinFont:string
  jaWeight:number;latinWeight:number
  /** Height of the line-colour stripe above the band, in nameplate pixels at 320 px. */
  stripe:number
  /** Latin place names in capitals (condensed signs) or as written. */
  upperLatin:boolean
}

const ja='"Noto Sans JP Variable","Yu Gothic UI",sans-serif'
const inter='"Inter Variable",Arial,sans-serif'
const condensed='"Barlow Condensed","Arial Narrow",Arial,sans-serif'

const styles:Record<SignFamily,OperatorSignStyle>={
  // The previous shared Metro look, unchanged: ivory face, deep navy band.
  metro:{family:'metro',ground:'#f4f6f0',band:'#111e35',ink:'#111e35',bandInk:'#ffffff',bandSub:'#e5ecf4',
    jaFont:ja,latinFont:inter,jaWeight:700,latinWeight:570,stripe:19,upperLatin:false},
  // Municipal: cool grey-green face, slate-teal band, a heavier stripe.
  toei:{family:'toei',ground:'#eef3f1',band:'#122e3e',ink:'#122e3e',bandInk:'#ffffff',bandSub:'#d6e6ec',
    jaFont:ja,latinFont:inter,jaWeight:700,latinWeight:600,stripe:26,upperLatin:false},
  // National rail: warm grey face, charcoal band, condensed capitals.
  jr:{family:'jr',ground:'#ecece6',band:'#22292b',ink:'#1b2224',bandInk:'#ffffff',bandSub:'#d9dfdf',
    jaFont:ja,latinFont:condensed,jaWeight:800,latinWeight:600,stripe:22,upperLatin:true},
  // Suburban private: near-white face, dark aubergine band, lighter type and a thin stripe.
  tokyu:{family:'tokyu',ground:'#fbfaf6',band:'#2a2024',ink:'#2a2024',bandInk:'#ffffff',bandSub:'#eee2e5',
    jaFont:ja,latinFont:inter,jaWeight:600,latinWeight:480,stripe:12,upperLatin:false},
  // Small private branch lines: parchment face, graphite band.
  private:{family:'private',ground:'#f3f1e8',band:'#262a2e',ink:'#262a2e',bandInk:'#ffffff',bandSub:'#e2e2dc',
    jaFont:ja,latinFont:inter,jaWeight:700,latinWeight:540,stripe:16,upperLatin:false},
}

/** Sign family of a raw route or station code (F, F16, TQ01, FT, DT). A through route
 *  takes its first base line's family; pass a station code to get the line it lies on. */
export function signFamily(code:string):SignFamily{
  const route=code.replace(/-?\d{2}$/,''),base=baseCode(route)
  if(privateRail[base])return 'private'
  if(jrCodes.includes(base))return 'jr'
  if(tokyuCodes.includes(base))return 'tokyu'
  if(toeiCodes.includes(base))return 'toei'
  return 'metro'
}
/** Colours come from the shared sign system (src/wayfinding/sign-system.ts), so platform
 *  nameplates and direction boards match the exit, transfer and passage signs of the same
 *  operator. This table keeps only the nameplate-specific type weights and stripe height. */
const merged=new Map<string,OperatorSignStyle>()
export function operatorSignStyle(code:string):OperatorSignStyle{
  const family=signFamily(code),sys=systemStyle(code.replace(/-?\d{2}$/,'')),key=family+'|'+sys.id
  let s=merged.get(key)
  if(!s){
    const p=sys.palette
    s={...styles[family],ground:p.plate,band:p.bg,ink:p.plateFg,bandInk:p.fg,bandSub:p.sub}
    merged.set(key,s)
  }
  return s
}
/** Latin place name as this family letters it. */
export const latinName=(style:OperatorSignStyle,s:string)=>style.upperLatin?s.toUpperCase():s
