/**
 * Canvas painter for the shared sign grammar. `planSign` is pure (layout + text fitting) and is
 * what the tests check; `paintSign` draws exactly that plan. Glyphs are never squeezed with
 * fillText's maxWidth: text that does not fit is shrunk or wrapped by src/wayfinding/fit.ts.
 */
import {drawMark} from '../identity.ts'
import {canvasMeasure,fitText,fontString,type FitResult,type Measure} from './fit.ts'
import {kindColors,signLayout,type Box,type OperatorSignStyle,type RowRule,type SignKind,type SignLang,type SignLayout,type Trilingual,type TypeToken} from './sign-system.ts'

export type Arrow='←'|'→'|'↑'|'↓'|'↶'|'●'
export type SignKey={type:'arrow';arrow:Arrow}|{type:'exit';ref:string;arrow?:Arrow}|{type:'transfer'}
export interface SignMark{code:string;color:string}
export interface SignSpec{
  kind:SignKind
  style:OperatorSignStyle
  text:Trilingual
  key?:SignKey
  /** Route marks (raw feed codes) drawn on the right, at most 4. */
  marks?:readonly SignMark[]
  /** Omit the zh-Hant row when it repeats the Japanese one (nameplates). */
  dedupeZh?:boolean
}
export interface RowPlan{lang:SignLang;text:string;rule:RowRule;token:TypeToken;fit:FitResult}
export interface SignPlan{
  layout:SignLayout
  rows:RowPlan[]
  /** 'badge' when an exit number fits its key cell; long refs move into the Japanese row. */
  key?:{mode:'arrow'|'badge'|'transfer';arrow?:Arrow;ref?:string;box:Box;fit?:FitResult}
  ok:boolean
}
const tokenFor=(lang:SignLang,s:OperatorSignStyle)=>lang==='ja'?s.type.ja:lang==='en'?s.type.en:s.type.zh

/** Exit-number badge text box inside the key cell. */
export function badgeBox(key:Box):Box{
  const inset=Math.round(key.w*.1)
  return {x:key.x+inset,y:key.y+inset,w:key.w-2*inset,h:key.h-2*inset}
}
export function planSign(spec:SignSpec,w:number,h:number,measure:Measure):SignPlan{
  const {style,kind}=spec
  const marks=(spec.marks??[]).slice(0,4)
  const layout=signLayout(kind,style,w,h,{key:!!spec.key,marks:marks.length,dedupeZh:spec.dedupeZh})
  let text:Trilingual={...spec.text}
  let key:SignPlan['key']
  if(spec.key&&layout.key){
    if(spec.key.type==='exit'){
      const box=badgeBox(layout.key)
      const fit=fitText(spec.key.ref,{width:box.w,height:box.h,maxPx:box.h*.62,minPx:box.h*.3,maxLines:2,lineHeight:1.05,lang:'en',token:style.type.numeral,measure})
      if(fit.fits)key={mode:'badge',ref:spec.key.ref,box:layout.key,fit}
      else{
        // A long ref ("丸の内北口", "New South Gate …") is a name, not a number: show it as text.
        key={mode:'arrow',arrow:spec.key.arrow??'↑',box:layout.key}
        text={ja:spec.key.ref+'　'+text.ja,en:text.en+' · '+spec.key.ref,zh:spec.key.ref+'　'+text.zh}
      }
    }else if(spec.key.type==='transfer')key={mode:'transfer',box:layout.key}
    else key={mode:'arrow',arrow:spec.key.arrow,box:layout.key}
  }
  const rows=layout.rows.map(rule=>{
    const t=rule.lang==='ja'?text.ja:rule.lang==='en'?text.en:text.zh,token=tokenFor(rule.lang,style)
    const fit=fitText(t,{width:rule.box.w,height:rule.box.h,maxPx:rule.maxPx,minPx:rule.minPx,maxLines:rule.maxLines,lang:rule.lang,token,measure})
    return {lang:rule.lang,text:t,rule,token,fit}
  })
  return {layout,rows,key,ok:rows.every(r=>r.fit.fits)&&(!key?.fit||key.fit.fits)}
}

type Ctx=CanvasRenderingContext2D
function shape(c:Ctx,style:OperatorSignStyle,w:number,h:number){
  const r=Math.min(w,h)*style.shape.corner
  c.beginPath()
  if(style.shape.chamfer){
    const k=h*.16
    c.moveTo(k,0);c.lineTo(w,0);c.lineTo(w,h-k);c.lineTo(w-k,h);c.lineTo(0,h);c.lineTo(0,k)
  }else if(r>0){
    c.moveTo(r,0);c.lineTo(w-r,0);c.quadraticCurveTo(w,0,w,r);c.lineTo(w,h-r);c.quadraticCurveTo(w,h,w-r,h)
    c.lineTo(r,h);c.quadraticCurveTo(0,h,0,h-r);c.lineTo(0,r);c.quadraticCurveTo(0,0,r,0)
  }else{c.moveTo(0,0);c.lineTo(w,0);c.lineTo(w,h);c.lineTo(0,h)}
  c.closePath()
}
// Original arrow outline (unit half-length), rotated per direction.
const arrowPts:[number,number][]=[[-1,-.16],[.39,-.16],[0,-.56],[.29,-.83],[1.04,0],[.29,.83],[0,.56],[.39,.16],[-1,.16]]
const turn:Record<string,number>={'→':0,'↓':Math.PI/2,'←':Math.PI,'↑':-Math.PI/2}
function glyph(c:Ctx,arrow:Arrow,box:Box,color:string){
  const cx=box.x+box.w/2,cy=box.y+box.h/2,s=box.w*.36
  c.fillStyle=color;c.strokeStyle=color
  if(arrow==='●'){c.beginPath();c.arc(cx,cy,s*.62,0,Math.PI*2);c.fill();return}
  if(arrow==='↶'){
    // A U-turn: open arc with a head pointing back toward the viewer's left.
    c.lineWidth=s*.3;c.beginPath();c.arc(cx+s*.12,cy+s*.08,s*.55,Math.PI*1.05,Math.PI*2.05);c.stroke()
    c.beginPath();c.moveTo(cx-s*.95,cy+s*.02);c.lineTo(cx-s*.43,cy-s*.55);c.lineTo(cx-s*.05,cy+s*.08);c.closePath();c.fill();return
  }
  const a=turn[arrow]??0,cos=Math.cos(a),sin=Math.sin(a)
  c.beginPath()
  arrowPts.forEach(([x,y],i)=>{const px=cx+(x*cos-y*sin)*s,py=cy+(x*sin+y*cos)*s;i?c.lineTo(px,py):c.moveTo(px,py)})
  c.closePath();c.fill()
}
/** Two opposed half-arrows: an original "change trains" pictogram. */
function transferGlyph(c:Ctx,box:Box,color:string){
  const cx=box.x+box.w/2,cy=box.y+box.h/2,s=box.w*.3
  c.fillStyle=color
  for(const [dy,dir] of [[-.38,1],[.38,-1]] as const){
    c.beginPath()
    const y=cy+dy*s
    c.moveTo(cx-dir*s,y-s*.13);c.lineTo(cx+dir*s*.45,y-s*.13);c.lineTo(cx+dir*s*.45,y-s*.42)
    c.lineTo(cx+dir*s*1.05,y);c.lineTo(cx+dir*s*.45,y+s*.42);c.lineTo(cx+dir*s*.45,y+s*.13);c.lineTo(cx-dir*s,y+s*.13)
    c.closePath();c.fill()
  }
}
function lines(c:Ctx,fit:FitResult,token:TypeToken,box:Box,align:'left'|'center',color:string,lineHeight=1.15){
  c.fillStyle=color;c.font=fontString(fit.px,token);c.textBaseline='middle';c.textAlign=align
  const top=box.y+(box.h-fit.height)/2,x=align==='center'?box.x+box.w/2:box.x
  // No maxWidth: the fitter already chose a size that shows every glyph undistorted.
  fit.lines.forEach((line,i)=>c.fillText(line,x,top+fit.px/2+i*fit.px*lineHeight))
}

/** Stable texture cache key: two specs with the same key draw identical pixels. */
export function specKey(spec:SignSpec){
  const k=spec.key
  return ['sign',spec.kind,spec.style.id,spec.text.ja,spec.text.en,spec.text.zh,
    k?k.type+':'+('ref' in k?k.ref:'')+':'+('arrow' in k?k.arrow??'':''):'',
    (spec.marks??[]).map(m=>m.code).join('+'),spec.dedupeZh?'d':''].join('|')
}
export interface PaintOptions{measure?:Measure;mark?:typeof drawMark;housing?:string}
/** Paint a whole sign into a w×h canvas. Returns the plan (with fit diagnostics). */
export function paintSign(c:Ctx,w:number,h:number,spec:SignSpec,opt:PaintOptions={}):SignPlan{
  const plan=planSign(spec,w,h,opt.measure??canvasMeasure(c))
  const {layout}=plan,col=kindColors(spec.kind,spec.style)
  c.save()
  c.fillStyle=opt.housing??'#1b2226';c.fillRect(0,0,w,h)
  shape(c,spec.style,w,h);c.fillStyle=col.ground;c.fill()
  c.save();shape(c,spec.style,w,h);c.clip()
  c.fillStyle=spec.style.palette.stripe
  for(const s of layout.stripes)c.fillRect(s.x,s.y,s.w,s.h)
  c.restore()
  const k=plan.key
  if(k){
    const r=k.box.w*.12
    c.save();c.beginPath()
    c.moveTo(k.box.x+r,k.box.y);c.lineTo(k.box.x+k.box.w-r,k.box.y);c.quadraticCurveTo(k.box.x+k.box.w,k.box.y,k.box.x+k.box.w,k.box.y+r)
    c.lineTo(k.box.x+k.box.w,k.box.y+k.box.h-r);c.quadraticCurveTo(k.box.x+k.box.w,k.box.y+k.box.h,k.box.x+k.box.w-r,k.box.y+k.box.h)
    c.lineTo(k.box.x+r,k.box.y+k.box.h);c.quadraticCurveTo(k.box.x,k.box.y+k.box.h,k.box.x,k.box.y+k.box.h-r)
    c.lineTo(k.box.x,k.box.y+r);c.quadraticCurveTo(k.box.x,k.box.y,k.box.x+r,k.box.y);c.closePath()
    c.fillStyle=col.key;c.fill();c.restore()
    if(k.mode==='badge'&&k.fit)lines(c,k.fit,spec.style.type.numeral,badgeBox(k.box),'center',col.keyText,1.05)
    else if(k.mode==='transfer')transferGlyph(c,k.box,col.keyText)
    else if(k.arrow)glyph(c,k.arrow,k.box,col.keyText)
  }
  for(const row of plan.rows)lines(c,row.fit,row.token,row.rule.box,row.rule.align,row.lang==='ja'?col.text:col.sub)
  const marks=(spec.marks??[]).slice(0,4)
  const draw=opt.mark??drawMark
  marks.forEach((m,i)=>{const at=layout.markCenters[i];if(at)draw(c,m.code,at.x,at.y,layout.mark/2,m.color)})
  c.restore()
  return plan
}

/** Two signs side by side on one canvas (e.g. exit | transfer). Each half keeps its own frame. */
export function paintPair(c:Ctx,w:number,h:number,left:SignSpec,right:SignSpec,split=.47,opt:PaintOptions={}){
  const cut=Math.round(w*split)
  const a=paintSign(c,cut,h,left,opt)
  c.save();c.translate(cut,0)
  const b=paintSign(c,w-cut,h,right,opt)
  c.restore()
  return [a,b] as const
}
