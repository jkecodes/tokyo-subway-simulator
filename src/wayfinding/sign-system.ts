/**
 * One sign grammar, several operator dialects.
 *
 * Every in-station sign (exit, transfer, direction board, nameplate) is built from the same
 * parts in the same places: an operator stripe, an optional square key cell on the left
 * (arrow, exit number or pictogram), a text column with a Japanese row on top and English
 * and Traditional Chinese rows below, and an optional row of route marks on the right.
 * What changes per operator family is the palette, the stripe position, the corner treatment
 * and the Latin typeface. Exit signs share the yellow safety convention on every operator.
 *
 * Everything here is pure data / arithmetic (no DOM, no canvas, no three.js) so it can be
 * unit-tested and shared by the Canvas painters (scene signs) and the HTML HUD.
 * The families follow the ORIGINAL fictional operators in src/identity.ts; no real operator's
 * colours, sign typefaces or marks are reproduced. See docs/wayfinding-signs.md.
 */
import {brandFamily,displayLine,type BrandFamily} from '../identity.ts'
import {privateRail} from '../private-rail/catalog.ts'

export type SignLang='ja'|'en'|'zh-Hant'
export const signLangs:readonly SignLang[]=['ja','en','zh-Hant']
/** The four identity families, every private-rail brand ('private:IN' …) and unowned public passages. */
export type OperatorFamily=BrandFamily|'private'|'public'
export type SignKind='exit'|'transfer'|'direction'|'nameplate'
export const signKinds:readonly SignKind[]=['exit','transfer','direction','nameplate']

export interface TypeToken{
  /** CSS font-family stack. Only fonts already bundled (Noto Sans JP, Inter, Barlow Condensed) or system fallbacks. */
  family:string
  weight:number
  condensed:boolean
}
export interface Typography{ja:TypeToken;en:TypeToken;zh:TypeToken;numeral:TypeToken}
export interface SignPalette{
  /** Direction board ground and its primary / secondary text. */
  bg:string;fg:string;sub:string
  /** Key cell (arrow / pictogram) ground and its glyph colour. */
  accent:string;keyFg:string
  /** Operator band. */
  stripe:string
  /** Exit signs: shared yellow convention, operator-tuned. */
  exitBg:string;exitFg:string
  /** Light ground used by nameplates and transfer boards. */
  plate:string;plateFg:string;plateSub:string
}
export type StripePlacement='bottom'|'top'|'left'|'double-bottom'
export interface SignShape{
  /** Corner radius as a fraction of sign height (0 = square). */
  corner:number
  /** Clip the top-left and bottom-right corners instead of rounding them. */
  chamfer:boolean
  stripe:StripePlacement
}
export interface OperatorSignStyle{
  /** Stable cache key: 'portal', 'terrace', 'private:IN', … */
  id:string
  family:OperatorFamily
  /** Fictional operator name shown in game (never the real company). */
  operator:string;operatorEn:string
  palette:SignPalette
  type:Typography
  shape:SignShape
}

/** Bundled families only. zh-Hant falls back to system Traditional Chinese faces for glyphs Noto Sans JP lacks. */
export const fontStacks={
  ja:'"Noto Sans JP Variable","Yu Gothic UI",sans-serif',
  zh:'"Noto Sans JP Variable","Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif',
  sans:'"Inter Variable","Noto Sans JP Variable",Arial,sans-serif',
  condensed:'"Barlow Condensed","Arial Narrow","Noto Sans JP Variable",Arial,sans-serif',
} as const

const sansType=(latinWeight:number,jaWeight=700):Typography=>({
  ja:{family:fontStacks.ja,weight:jaWeight,condensed:false},
  en:{family:fontStacks.sans,weight:latinWeight,condensed:false},
  zh:{family:fontStacks.zh,weight:jaWeight-100,condensed:false},
  numeral:{family:fontStacks.sans,weight:800,condensed:false},
})
const condensedType:Typography={
  ja:{family:fontStacks.ja,weight:700,condensed:false},
  en:{family:fontStacks.condensed,weight:600,condensed:true},
  zh:{family:fontStacks.zh,weight:600,condensed:false},
  numeral:{family:fontStacks.condensed,weight:700,condensed:true},
}

type Base=Omit<OperatorSignStyle,'id'|'operator'|'operatorEn'>
// Derived from each fictional family's ink in src/identity.ts (portal teal, terrace indigo,
// junction slate-violet, current brick). Contrast floors are enforced by tests/wayfinding-signs.test.mjs.
const bases:Record<Exclude<OperatorFamily,'private'>,Base>={
  portal:{family:'portal',type:sansType(650),shape:{corner:.10,chamfer:false,stripe:'bottom'},palette:{
    bg:'#0d2a30',fg:'#ffffff',sub:'#bfe6e1',accent:'#2fb5a6',keyFg:'#062226',stripe:'#2fb5a6',
    exitBg:'#ffd23a',exitFg:'#14181a',plate:'#f3f6f2',plateFg:'#0d2a30',plateSub:'#2c5b61'}},
  terrace:{family:'terrace',type:sansType(750,800),shape:{corner:0,chamfer:false,stripe:'top'},palette:{
    bg:'#1c2147',fg:'#ffffff',sub:'#cdd0f2',accent:'#8d93e0',keyFg:'#13163a',stripe:'#6b72c9',
    exitBg:'#f7c600',exitFg:'#111111',plate:'#eef0f7',plateFg:'#1c2147',plateSub:'#3f4577'}},
  junction:{family:'junction',type:condensedType,shape:{corner:0,chamfer:true,stripe:'left'},palette:{
    bg:'#26232f',fg:'#ffffff',sub:'#ddd7ef',accent:'#b9a9ec',keyFg:'#1d1a27',stripe:'#8f7fd0',
    exitBg:'#ffcd2e',exitFg:'#16141c',plate:'#f1f0f4',plateFg:'#26232f',plateSub:'#4c4660'}},
  current:{family:'current',type:sansType(600),shape:{corner:.16,chamfer:false,stripe:'double-bottom'},palette:{
    bg:'#3a1d1b',fg:'#fffaf3',sub:'#f2d6cf',accent:'#e0806f',keyFg:'#2a1211',stripe:'#c4574a',
    exitBg:'#ffd54a',exitFg:'#231210',plate:'#f6f1e8',plateFg:'#3a1d1b',plateSub:'#6b3a33'}},
  // Unowned public passages (city, building or retail). Matches the earlier passage boards.
  public:{family:'public',type:sansType(600),shape:{corner:.04,chamfer:false,stripe:'bottom'},palette:{
    bg:'#133940',fg:'#ffffff',sub:'#cde9e3',accent:'#8ee1d1',keyFg:'#082b32',stripe:'#4f9f93',
    exitBg:'#ffda27',exitFg:'#101219',plate:'#eef2ef',plateFg:'#133940',plateSub:'#33605f'}},
}

export function luminance(hex:string){
  const v=[1,3,5].map(i=>{const s=parseInt(hex.slice(i,i+2),16)/255;return s<=.04045?s/12.92:((s+.055)/1.055)**2.4})
  return .2126*v[0]+.7152*v[1]+.0722*v[2]
}
export function contrastRatio(a:string,b:string){
  const x=luminance(a),y=luminance(b)
  return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)
}
/** Black or white, whichever reads better on `ground`. */
export const inkOn=(ground:string)=>contrastRatio('#000000',ground)>=contrastRatio('#ffffff',ground)?'#000000':'#ffffff'
const hex=(c:string)=>/^#[0-9a-f]{6}$/i.test(c)?c.toLowerCase():'#526477'

/** Strip a two-digit station number: 'G09' → 'G', 'AY-09' → 'AY'. Route codes pass unchanged. */
export const routeOf=(code:string)=>code.replace(/-?\d{2}$/,'')

export function familyOf(code:string):OperatorFamily{
  if(code==='public')return 'public'
  if(privateRail[routeOf(code)])return 'private'
  return brandFamily(code)
}

// Several private brands share near-identical blues, so each badge type also gets its own frame.
const privateShapes:Record<string,SignShape>={
  petal:{corner:.18,chamfer:false,stripe:'bottom'},
  crest:{corner:0,chamfer:true,stripe:'top'},
  weave:{corner:0,chamfer:false,stripe:'double-bottom'},
  ridges:{corner:.08,chamfer:false,stripe:'left'},
  river:{corner:.12,chamfer:false,stripe:'top'},
  wing:{corner:.04,chamfer:true,stripe:'bottom'},
}
/** One sign style per fictional company: a main line (p61 OH, KO, KS) signs like the branch line listed first for
 * its company (OT, IN, KM), as one operator's stations do. */
const brandRoute=(route:string)=>Object.keys(privateRail).find(k=>privateRail[k].brand[0]===privateRail[route].brand[0])??route
const cache=new Map<string,OperatorSignStyle>()
/** Style for the operator of a raw route or station code ('G', 'G09', 'JK27', 'IN05'), or 'public'. */
export function operatorSignStyle(code:string):OperatorSignStyle{
  const family=familyOf(code)
  const raw=routeOf(code),route=family==='private'?brandRoute(raw):raw
  const id=family==='private'?'private:'+route:family
  let s=cache.get(id)
  if(s)return s
  if(family==='private'){
    const p=privateRail[route],brand=hex(p.color),key=inkOn(brand)
    s={id,family,operator:p.brand[0],operatorEn:p.brand[1],type:sansType(650),
      shape:privateShapes[p.badge]??{corner:.06,chamfer:false,stripe:'bottom'},palette:{
        bg:'#1f2528',fg:'#ffffff',sub:'#d9e0e3',accent:brand,keyFg:key,stripe:brand,
        exitBg:'#ffd84a',exitFg:'#15181a',plate:'#f2f3f1',plateFg:'#1f2528',plateSub:'#46504f'}}
  }else{
    const label=family==='public'?{operator:'',operatorEn:''}:displayLine(code)
    s={...bases[family],id,operator:label.operator,operatorEn:label.operatorEn}
  }
  cache.set(id,s);return s
}
/** Every style the game can show: the four identity families, each private brand and 'public'. */
export function allSignStyles():OperatorSignStyle[]{
  return [...['G','A','J','SG'],...new Set(Object.keys(privateRail).map(brandRoute)),'public'].map(operatorSignStyle)
}

/** Ground / text / secondary text / key colours for one sign kind. */
export function kindColors(kind:SignKind,s:OperatorSignStyle){
  const p=s.palette
  if(kind==='exit')return {ground:p.exitBg,text:p.exitFg,sub:p.exitFg,key:p.exitFg,keyText:p.exitBg}
  if(kind==='transfer'||kind==='nameplate')return {ground:p.plate,text:p.plateFg,sub:p.plateSub,key:p.accent,keyText:p.keyFg}
  return {ground:p.bg,text:p.fg,sub:p.sub,key:p.accent,keyText:p.keyFg}
}

export interface Box{x:number;y:number;w:number;h:number}
export interface RowRule{lang:SignLang;box:Box;maxPx:number;minPx:number;maxLines:number;align:'left'|'center'}
export interface SignLayout{
  kind:SignKind;w:number;h:number;pad:number
  stripes:Box[]
  key?:Box
  marks?:Box
  /** Diameter of one route mark and the centre of each reserved mark. */
  mark:number
  markCenters:{x:number;y:number}[]
  rows:RowRule[]
}
export interface LayoutOptions{
  /** Reserve the left key cell (default: every kind except nameplate). */
  key?:boolean
  /** Number of route marks to reserve on the right (max 4). */
  marks?:number
  /** Leave out the zh-Hant row when it would repeat the Japanese row (proper names). */
  dedupeZh?:boolean
}
/** Shared layout grammar. All numbers are canvas pixels for a w×h sign. */
export function signLayout(kind:SignKind,style:OperatorSignStyle,w:number,h:number,opt:LayoutOptions={}):SignLayout{
  const pad=Math.round(h*.07),t=Math.round(h*.085)
  let inner:Box={x:0,y:0,w,h}
  const stripes:Box[]=[]
  switch(style.shape.stripe){
    case 'top':stripes.push({x:0,y:0,w,h:t});inner={x:0,y:t,w,h:h-t};break
    case 'left':{const sw=Math.round(t*1.25);stripes.push({x:0,y:0,w:sw,h});inner={x:sw,y:0,w:w-sw,h};break}
    case 'double-bottom':{const a=Math.round(t*.45);stripes.push({x:0,y:h-t,w,h:a},{x:0,y:h-a,w,h:a});inner={x:0,y:0,w,h:h-t};break}
    default:stripes.push({x:0,y:h-t,w,h:t});inner={x:0,y:0,w,h:h-t}
  }
  const body:Box={x:inner.x+pad,y:inner.y+pad,w:inner.w-2*pad,h:inner.h-2*pad}
  let col={...body}
  let key:Box|undefined
  if(opt.key??kind!=='nameplate'){
    const side=body.h
    key={x:body.x,y:body.y,w:side,h:side}
    col={x:col.x+side+pad,y:col.y,w:col.w-side-pad,h:col.h}
  }
  // Marks: one row for one or two, a 2×2 block for three or four (keeps the text column wide).
  const count=Math.min(4,Math.max(0,opt.marks??0))
  const grid=count>2
  const mark=Math.round(body.h*(grid?.46:kind==='nameplate'?.62:.56))
  const gap=Math.round(mark*.14)
  let marks:Box|undefined
  const markCenters:{x:number;y:number}[]=[]
  if(count){
    const cols=grid?2:count,rowsN=grid?2:1
    const mw=cols*mark+(cols-1)*gap,mh=rowsN*mark+(rowsN-1)*gap
    marks={x:col.x+col.w-mw,y:body.y,w:mw,h:body.h}
    const top=body.y+(body.h-mh)/2
    for(let i=0;i<count;i++)markCenters.push({x:marks.x+mark/2+(i%cols)*(mark+gap),y:top+mark/2+Math.floor(i/cols)*(mark+gap)})
    col={...col,w:col.w-mw-pad}
  }
  const align=kind==='nameplate'?'center':'left'
  const row=(lang:SignLang,a:number,z:number,max:number,min:number,lines:number):RowRule=>{
    // Round both edges (not the height) so rows that share a boundary never overlap by a pixel.
    const y0=Math.round(col.y+col.h*a),y1=Math.round(col.y+col.h*z)
    const box={x:col.x,y:y0,w:col.w,h:y1-y0}
    const maxPx=Math.floor(box.h*max)
    return {lang,box,maxPx,minPx:Math.ceil(maxPx*min),maxLines:lines,align}
  }
  const rows=kind==='nameplate'
    ?opt.dedupeZh
      ?[row('ja',0,.64,.86,.55,1),row('en',.66,1,.8,.55,2)]
      :[row('ja',0,.54,.86,.55,1),row('en',.56,.79,.82,.55,2),row('zh-Hant',.79,1,.82,.55,2)]
    :kind==='transfer'
      // Transfer boards carry station lists: a little more room for the Latin row.
      ?[row('ja',0,.46,.86,.5,2),row('en',.47,.75,.84,.5,2),row('zh-Hant',.76,1,.84,.55,2)]
      :[row('ja',0,.5,.86,.5,2),row('en',.52,.76,.84,.55,2),row('zh-Hant',.76,1,.84,.55,2)]
  return {kind,w,h,pad,stripes,key,marks,mark,markCenters,rows}
}

/** Canvas sizes used by the station-access painters. Tests fit every data label at these sizes. */
export const signSizes={
  /** Gate headers, exit-stair end and the paid-side transfer / platform board. */
  placard:{w:1024,h:227},
  /** Public-passage plaques and hanging blades. */
  passage:{w:768,h:202},
  /** Platform exit | transfer board, for src/scene/signs.ts adoption (same size as its 'exit' board). */
  platformExit:{w:1024,h:256,split:.47},
  /** Platform nameplate, for src/scene/signs.ts adoption (same size as its 'name' board). */
  nameplate:{w:1536,h:320},
} as const

export interface Trilingual{ja:string;en:string;zh:string}
/** Fixed sign headers. Keep the three forms short: they share one sign. */
export const signWords={
  exit:{ja:'出口',en:'Exit',zh:'出口'},
  wayOut:{ja:'出場　出口',en:'Way out · tap IC',zh:'出站（請刷卡）'},
  toTrains:{ja:'入場　のりば',en:'To trains · tap IC',zh:'進站往月台（請刷卡）'},
  platforms:{ja:'のりば',en:'Platforms',zh:'月台'},
  transfer:{ja:'のりかえ',en:'Transfer',zh:'轉乘'},
  transferInside:{ja:'のりかえ　改札内',en:'Transfer inside gates',zh:'站內轉乘'},
  transferOutside:{ja:'のりかえ　改札外',en:'Transfer outside gates',zh:'出站轉乘'},
  publicWalk:{ja:'地下通路',en:'Public walkway',zh:'地下通道'},
  streetExit:{ja:'1F　地上出口',en:'1F · Street exit',zh:'1F 地面出口'},
  walkEnd:{ja:'出口階段　終点',en:'End of walkable area',zh:'可步行範圍終點'},
  ticketGates:{ja:'改札口',en:'Ticket gates',zh:'驗票閘門'},
} as const satisfies Record<string,Trilingual>
