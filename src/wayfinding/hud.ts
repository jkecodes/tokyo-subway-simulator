/**
 * HUD counterpart of the in-world signs: one operator-styled chip under the walk directions.
 * Pure apart from reading the current UI language through `tr`.
 */
import {place,tr} from '../i18n.ts'
import {passageSign,transferHeading,transfersAt} from './labels.ts'
import {kindColors,operatorSignStyle,signWords,type OperatorSignStyle,type Trilingual} from './sign-system.ts'
import {exitLabel,otherStations} from './station-signs.ts'

export const pick=(t:Trilingual)=>tr(t.ja,t.en,t.zh)
export interface HudSign{
  kind:'exit'|'transfer'
  style:OperatorSignStyle
  /** CSS custom properties for the chip. */
  vars:Record<string,string>
  key:string
  title:string
  ref?:string
  marks:{code:string;color:string}[]
  note?:string
}
export function signVars(kind:'exit'|'transfer'|'direction',s:OperatorSignStyle,lang:'latin'|'cjk'){
  const c=kindColors(kind,s),t=lang==='latin'?s.type.en:s.type.ja
  return {'--sign-bg':c.ground,'--sign-fg':c.text,'--sign-sub':c.sub,'--sign-key':c.key,'--sign-key-fg':c.keyText,
    '--sign-stripe':s.palette.stripe,'--sign-radius':(s.shape.corner*2.2).toFixed(2)+'em',
    '--sign-font':t.family,'--sign-weight':String(t.weight)}
}
/**
 * zone: walker position name. exitRef: a verified exit number for this stair (street portal or
 * documented entrance tag). Returns undefined where no sign applies.
 */
export function hudSign(zone:string,stop:{name:string;code:string}|undefined,exitRef:string|undefined,latin:boolean):HudSign|undefined{
  if(!stop)return
  const style=operatorSignStyle(stop.code),lang=latin?'latin':'cjk'
  if(zone==='paid-concourse'||zone==='platform-stairs'){
    const targets=transfersAt(stop.name,stop.code)
    if(!targets.length)return
    const others=otherStations(targets)
    return {kind:'transfer',style,vars:signVars('transfer',style,lang),key:'⇄',title:pick(transferHeading(targets.map(t=>t.kind))),
      marks:targets.map(t=>({code:t.code,color:t.color})),note:others.length?others.map(place).join(' · '):undefined}
  }
  if(zone==='unpaid-concourse'||zone==='exit-stairs'||zone==='exit-top')
    return {kind:'exit',style,vars:signVars('exit',style,lang),key:'↑',title:pick(signWords.exit),ref:exitRef&&exitLabel(exitRef),marks:[]}
}
/** Current-language name of a public-passage node (fictional route names, never real ones). */
export const passageName=(node:string)=>pick(passageSign(node))
