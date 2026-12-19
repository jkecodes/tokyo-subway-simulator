/**
 * Text fitting for signs. Shrinks, then wraps; NEVER truncates or squeezes glyphs.
 * If a label cannot fit at the minimum size, the result says so (`fits:false`) and still
 * carries every character, so a caller or test can see the overflow instead of hiding it.
 *
 * The measure function is injectable: browsers pass `canvasMeasure(ctx)`, tests pass
 * `estimateWidth` (a deterministic, deliberately conservative advance-width model).
 */
import type {SignLang,TypeToken} from './sign-system.ts'

export type Measure=(text:string,px:number,token:TypeToken)=>number
export interface FitOptions{
  width:number;height:number
  maxPx:number;minPx:number
  maxLines?:number
  /** Line pitch as a multiple of px (default 1.15). */
  lineHeight?:number
  lang:SignLang
  token:TypeToken
  measure:Measure
  /** Prefer one line down to this fraction of maxPx before wrapping (default .72). */
  singleLineFloor?:number
}
export interface FitResult{
  text:string
  px:number
  lines:string[]
  fits:boolean
  wrapped:boolean
  /** Widest line, in px. */
  width:number
  /** Block height: px + (lines-1)·px·lineHeight. */
  height:number
  /** Positive when the text spills past the box (0 when it fits). */
  overflowX:number
  overflowY:number
}

const isWide=(ch:string)=>/[\u1100-\u115f\u2e80-\u303e\u3041-\u33ff\u3400-\u4dbf\u4e00-\u9fff\ua960-\ua97f\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/.test(ch)
/**
 * Conservative advance widths in em. Fullwidth / CJK = 1em (exact for Noto Sans JP);
 * Latin values sit at or above Inter Bold's widest glyphs per class, so a pass here
 * should also pass with the real fonts. Condensed faces (Barlow Condensed) use 0.8×.
 */
export function estimateWidth(text:string,px:number,token:Pick<TypeToken,'condensed'>):number{
  let em=0
  for(const ch of text){
    if(isWide(ch))em+=1
    else if(ch===' ')em+=.3
    else if(/[iIljf.,:;'!|()\[\]·]/.test(ch))em+=.34
    else if(/[mwMW@&%]/.test(ch))em+=.98
    else if(/[A-Z]/.test(ch))em+=.74
    else if(/[0-9]/.test(ch))em+=.64
    else if(/[a-z]/.test(ch))em+=.6
    else if(/[←→↑↓↶●]/.test(ch))em+=1
    else em+=.62
  }
  return em*px*(token.condensed?.8:1)
}
type Ctx={font:string;measureText(text:string):{width:number}}
export const fontString=(px:number,token:TypeToken)=>token.weight+' '+px+'px '+token.family
export function canvasMeasure(ctx:Ctx):Measure{
  return (text,px,token)=>{ctx.font=fontString(px,token);return ctx.measureText(text).width}
}

// Kinsoku: characters that must not begin / end a line in Japanese and Chinese typesetting.
const noStart=/^[、。，．・：；！？）」』】〕〉》ー〜ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ々,.:;!?)\]%]/
const noEnd=/[（「『【〔〈《(\[]$/
function glue(out:string[]){
  // Join kinsoku-forbidden pieces to their neighbour so no line starts/ends with them.
  const glued:string[]=[]
  for(const s of out){
    const prev=glued.at(-1)
    if(prev!==undefined&&(noStart.test(s)||noEnd.test(prev)))glued[glued.length-1]=prev+s
    else glued.push(s)
  }
  return glued
}
/**
 * Preferred break opportunities: after spaces (ASCII or ideographic), '・', '·', ',' and '、'.
 * Words and Japanese phrases such as "仲御徒町駅" stay whole.
 */
export function phrases(text:string):string[]{
  return glue(text.split(/(?<=[ 　・·,、])/).filter(Boolean))
}
/**
 * Fallback break opportunities: CJK between any two characters (kinsoku respected); Latin
 * also after '/', '-', '–' and '&'. Used only when a whole phrase is wider than the box.
 */
export function segments(text:string):string[]{
  const out:string[]=[]
  let latin=''
  const flush=()=>{if(latin){out.push(...latin.split(/(?<=[ 　/·,&\-–])/));latin=''}}
  for(const ch of text){
    if(isWide(ch)&&ch!=='　'){flush();out.push(ch)}
    else latin+=ch
  }
  flush()
  return glue(out)
}
function wrap(parts:string[],px:number,width:number,o:FitOptions):string[]{
  const lines:string[]=[]
  let line=''
  for(const p of parts){
    const next=line+p
    if(!line||o.measure(next.trimEnd(),px,o.token)<=width){line=next;continue}
    lines.push(line.trimEnd());line=p.trimStart()
  }
  if(line)lines.push(line.trimEnd())
  return lines
}
function result(text:string,lines:string[],px:number,o:FitOptions):FitResult{
  const lh=o.lineHeight??1.15
  const width=Math.max(0,...lines.map(l=>o.measure(l,px,o.token)))
  const height=px+(lines.length-1)*px*lh
  const overflowX=Math.max(0,width-o.width),overflowY=Math.max(0,height-o.height)
  const maxLines=o.maxLines??1
  return {text,px,lines,width,height,overflowX,overflowY,wrapped:lines.length>1,
    fits:overflowX<=1e-6&&overflowY<=1e-6&&lines.length<=maxLines}
}
/** Largest size (1px steps) that shows the whole text; single line preferred, then wrapping. */
export function fitText(text:string,o:FitOptions):FitResult{
  const clean=text.trim()
  const maxPx=Math.max(1,Math.floor(o.maxPx)),minPx=Math.max(1,Math.min(maxPx,Math.ceil(o.minPx)))
  if(!clean)return {text:clean,px:maxPx,lines:[],fits:true,wrapped:false,width:0,height:0,overflowX:0,overflowY:0}
  const floor=Math.max(minPx,Math.ceil(maxPx*(o.singleLineFloor??.72)))
  for(let px=maxPx;px>=floor;px--){
    const r=result(clean,[clean],px,o)
    if(r.fits)return r
  }
  const parts=segments(clean)
  if((o.maxLines??1)>1&&parts.length>1){
    // Whole phrases first, then (only if needed) any permitted break.
    const coarse=phrases(clean)
    for(const pieces of coarse.length>1?[coarse,parts]:[parts])
      for(let px=maxPx;px>=minPx;px--){
        const r=result(clean,wrap(pieces,px,o.width,o),px,o)
        if(r.fits)return r
      }
  }
  for(let px=floor-1;px>=minPx;px--){
    const r=result(clean,[clean],px,o)
    if(r.fits)return r
  }
  // Report the overflow honestly at the minimum size; every character is still present.
  const single=result(clean,[clean],minPx,o)
  if((o.maxLines??1)<=1||parts.length<2)return single
  const wrapped=result(clean,wrap(parts,minPx,o.width,o),minPx,o)
  return wrapped.overflowX+wrapped.overflowY<single.overflowX+single.overflowY?wrapped:single
}
