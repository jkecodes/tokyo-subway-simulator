/** Pure placement for the "You are here" inset (QA #7). Every element drawn on the canvas is a
 * rectangle here: the north marker, the scale bar with its "20 m" text, the heading arrows at the
 * centre, the mark dots and their labels. Labels are only placed where they intersect none of the
 * others (measured text, not a fixed width). A mark's shorter form is tried next, and a label that
 * still cannot be placed is left out rather
 * than printed over the arrow or the scale. The drawing code in map.ts uses these boxes verbatim. */
export type Rect={x:number;y:number;w:number;h:number}
export type Point={x:number;y:number}
export type LabelBox=Rect&{name:string;dot:Point}
export interface MapLayoutInput{span:number;geographic:boolean;railAngle?:number;marks:readonly {x:number;z:number;name:string;short?:string}[]}
export interface MapLayout{
  north?:Rect&{text:string;tx:number;ty:number}
  scale:Rect&{text:string;bar:number;px:number;bx:number;by:number;ty:number}
  arrows:(Rect&{len:number;base:number})[]
  dots:Point[]
  labels:LabelBox[]
}
export const LABEL_H=12,DOT_R=3.2
/** Rail-direction arrow (train view) and camera-heading arrow, both drawn at the canvas centre. */
export const RAIL_ARROW={len:13,base:3.5},CAMERA_ARROW={len:8,base:4.5}
const PAD=2,EDGE=1,REACH=30
export const scaleBar=(span:number)=>span>200?200:span>=100?20:5
export const overlaps=(a:Rect,b:Rect)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h
const grow=(r:Rect,p:number):Rect=>({x:r.x-p,y:r.y-p,w:r.w+2*p,h:r.h+2*p})
/** Square that holds the arrow at any rotation, including its 2 px outline. */
function arrowBox(cx:number,cy:number,a:{len:number;base:number}){
  const r=Math.max(a.len,Math.hypot(a.base,a.base))+1.5
  return {x:cx-r,y:cy-r,w:2*r,h:2*r,...a}
}
/** `measure` must use the canvas font the labels are drawn in (bold 10px). */
export function layoutMap(m:MapLayoutInput,width:number,height:number,k:number,measure:(s:string)=>number,
  project:(p:{x:number;z:number})=>Point):MapLayout{
  const fixed:Rect[]=[]
  let north:MapLayout['north']
  if(m.geographic){
    const text='N ↑',w=measure(text)
    north={x:3,y:2,w:w+4,h:LABEL_H,text,tx:5,ty:8};fixed.push(north)
  }
  const bar=scaleBar(m.span),px=bar*k,bx=width-5,by=height-5,text=bar+' m',tw=measure(text)
  const left=bx-Math.max(tw,px)
  const scale={x:left-1,y:by-13,w:bx-left+2,h:14,text,bar,px,bx,by,ty:by-7};fixed.push(scale)
  const arrows=[...(m.railAngle!==undefined?[RAIL_ARROW]:[]),CAMERA_ARROW].map(a=>arrowBox(width/2,height/2,a))
  fixed.push(...arrows)
  const dots:Point[]=[]
  for(const v of m.marks){const q=project(v);if(q.x>=3&&q.x<=width-3&&q.y>=3&&q.y<=height-3)dots.push(q)}
  const dotBox=(q:Point):Rect=>({x:q.x-DOT_R,y:q.y-DOT_R,w:2*DOT_R,h:2*DOT_R})
  const obstacles=[...fixed.map(r=>grow(r,PAD)),...dots.map(q=>grow(dotBox(q),1))]
  const labels:LabelBox[]=[]
  const fits=(r:Rect)=>r.x>=EDGE&&r.y>=EDGE&&r.x+r.w<=width-EDGE&&r.y+r.h<=height-EDGE
    &&!obstacles.some(o=>overlaps(o,r))&&!labels.some(l=>overlaps(grow(l,1),r))
  const place=(q:Point,name:string):Rect|undefined=>{
    const w=Math.ceil(measure(name))+5,h=LABEL_H
    if(w>width-2*EDGE)return
    const clampX=(x:number)=>Math.min(width-EDGE-w,Math.max(EDGE,x)),clampY=(y:number)=>Math.min(height-EDGE-h,Math.max(EDGE,y))
    // Beside the dot first (right, then left), then above/below it, each slid along its row.
    const near:Point[]=[
      {x:q.x+6,y:q.y-h/2},{x:q.x+5,y:q.y-h-3},{x:q.x+5,y:q.y+4},
      {x:q.x-6-w,y:q.y-h/2},{x:q.x-5-w,y:q.y-h-3},{x:q.x-5-w,y:q.y+4},
      {x:q.x-w/2,y:q.y-h-5},{x:q.x-w/2,y:q.y+5}
    ]
    let placed:Rect|undefined
    for(const c of near){const r={x:clampX(c.x),y:clampY(c.y),w,h};if(fits(r)){placed=r;break}}
    if(!placed){
      // Nearest free slot within reach of the dot; beyond that a label would no longer read as its own.
      // Free slots always touch an obstacle edge or the canvas edge, so those coordinates suffice.
      const blocks=[...obstacles,...labels.map(l=>grow(l,1))]
      const xs=[EDGE,width-EDGE-w,q.x-w/2,...blocks.flatMap(o=>[o.x+o.w,o.x-w-.01])].map(clampX)
      const ys=[EDGE,height-EDGE-h,q.y-h/2,...blocks.flatMap(o=>[o.y+o.h,o.y-h-.01])].map(clampY)
      let best=Infinity
      for(const y of ys)for(const x of xs){
        const r={x,y,w,h},dx=Math.max(r.x-q.x,0,q.x-r.x-w),dy=Math.max(r.y-q.y,0,q.y-r.y-h),d=Math.hypot(dx,dy)
        if(d<best&&d<=REACH&&fits(r)){best=d;placed=r}
      }
    }
    return placed
  }
  for(const v of m.marks){
    const q=project(v);if(q.x<3||q.x>width-3||q.y<3||q.y>height-3)continue
    // The full name first; a shorter form (e.g. "Stairs") before giving the label up entirely.
    for(const name of v.short&&v.short!==v.name?[v.name,v.short]:[v.name]){
      const placed=place(q,name)
      if(placed){labels.push({...placed,name,dot:q});break}
    }
  }
  return {north,scale,arrows,dots,labels}
}
