/** Street exit housings, ground aprons and lift towers as plain part lists, plus two emitters
 * (along a course, or at a world point). Visual geometry only: nothing here is collision, a
 * walkable surface or a fare boundary. Parts never claim to be surveyed headhouses. */
import * as T from 'three'
import type {Batch} from '../scene/geometry.ts'
import {canvasMap,font} from '../scene/materials.ts'
import {flight} from './walker.ts'
import {archetypeSpecs,type ExitArchetype,type ExitPalette} from './exit-archetypes.ts'

/** Local frame: u forward (out of the exit), v lateral (right-hand when facing +u), y up. A part
 * is a box centred at (u,v,y) with lateral size w, height h and length l along u. pitch tilts the
 * long axis upward toward +u. plane = facing angle of a sign quad (normal = cos·U + sin·V).
 * abs: y is an absolute world height instead of relative to the frame's base level. */
export type Part={key:string;color:number;u:number;v:number;y:number;w:number;h:number;l:number;pitch?:number;plane?:number;abs?:boolean}
export type Rect={u0:number;u1:number;v0:number;v1:number}
export type Housing={arch:ExitArchetype;parts:Part[];footprint:Rect;inner:number;clear:number;wallBottom:number;cover:number;front:number}
export const slope=flight.riser/flight.tread

export const span=(key:string,color:number,u0:number,u1:number,v0:number,v1:number,y0:number,y1:number):Part=>({
  key,color,u:(u0+u1)/2,v:(v0+v1)/2,y:(y0+y1)/2,w:Math.abs(v1-v0),h:Math.abs(y1-y0),l:Math.abs(u1-u0)
})
/** A slab whose top surface runs from (u0,y0) to (u1,y1). */
export function slab(key:string,color:number,u0:number,y0:number,u1:number,y1:number,v0:number,v1:number,thick:number):Part{
  const pitch=Math.atan2(y1-y0,u1-u0),c=Math.cos(pitch),s=Math.sin(pitch)
  return {key,color,u:(u0+u1)/2+s*thick/2,v:(v0+v1)/2,y:(y0+y1)/2-c*thick/2,w:Math.abs(v1-v0),h:thick,l:Math.hypot(u1-u0,y1-y0),pitch}
}
const shade=(c:number,k:number)=>((Math.min(255,(c>>16&255)*k)|0)<<16)|((Math.min(255,(c>>8&255)*k)|0)<<8)|(Math.min(255,(c&255)*k)|0)
const mirror=(p:Part):Part=>({...p,v:-p.v})
const both=(out:Part[],p:Part)=>{out.push(p,mirror(p))}

/** Materials owned by the exits, registered once on the shared kit (not station-surfaces). */
export function ensureExitMaterials(kit:Batch['kit']){
  const k=kit as {has?:(key:string)=>boolean;set?:(key:string,m:T.MeshStandardMaterial)=>string}
  if(!k.has||!k.set)return
  const add=(key:string,o:T.MeshStandardMaterialParameters)=>{if(!k.has!(key))k.set!(key,new T.MeshStandardMaterial(o))}
  add('exit-enamel',{roughness:.3,metalness:.12})      // vitreous enamel panels
  add('exit-anodized',{roughness:.38,metalness:.72})   // dark anodised aluminium frames
  add('exit-render',{roughness:.94,metalness:0})        // painted render / stucco facade
  add('exit-paving',{roughness:.86,metalness:0})        // sidewalk interlocking pavers
  add('exit-asphalt',{roughness:.97,metalness:0})       // carriageway
}

export type PlateText={ref:string;station?:string}
/** A plate texture: exit id in a yellow field, then 出口 / Exit (and the station name on the
 * template exit). Original layout; no operator marks. Keyed by its text and colours only, so
 * identical plates share one texture across stations. Undefined without a DOM (tests). */
export function plateKey(b:Batch,_arch:ExitArchetype,pal:ExitPalette,t:PlateText){
  if(typeof document==='undefined'||!b.kit.has)return undefined
  const hex=(c:number)=>'#'+c.toString(16).padStart(6,'0')
  const key='exit-plate-'+pal.plate.toString(16)+'-'+pal.plateInk.toString(16)+'-'+pal.accent.toString(16)+'-'+(t.station??'')+'-'+t.ref
  if(!b.kit.has(key))b.kit.sign(key,canvasMap(448,112,(ctx,w,h)=>{
    ctx.fillStyle=hex(pal.plate);ctx.fillRect(0,0,w,h)
    let x=12
    if(t.ref){
      ctx.font='bold 64px '+font
      const box=Math.min(w*.55,Math.max(h-20,ctx.measureText(t.ref).width+24))
      ctx.fillStyle='#f6c51b';ctx.fillRect(10,10,box,h-20)
      ctx.fillStyle='#16191c';ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillText(t.ref,10+box/2,h/2+3,box-10)
      x=box+24
    }
    ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.fillStyle=hex(pal.plateInk)
    ctx.font='bold 42px '+font;ctx.fillText('出口',x,t.station?54:62,w-x-16)
    ctx.font='24px '+font;ctx.fillText(t.station?'Exit · '+t.station:'Exit',x,t.station?92:96,w-x-16)
    ctx.fillStyle=hex(pal.accent);ctx.fillRect(w-10,0,10,h)
  },true),.95)
  b.ownSign(key)
  return key
}
export type HousingOptions={lane:number;front?:number;cover?:number;steps?:boolean;atGrade?:boolean;seed:number;plate?:string;wallBottom?:number
  /** Lowest point of the back wall/blocks. A template housing keeps its back wall above the
   * ceiling of whatever passes underneath it (concourse or visual climb). */
  backBottom?:number}
/** Street housing over the top of a stair that descends toward -u. Its side walls, back wall
 * and roof cover the whole stair mouth; walls run down to wallBottom so no gap shows between the
 * housing and whatever lies below street level. */
export function housingParts(arch:ExitArchetype,pal:ExitPalette,o:HousingOptions):Housing{
  const s=archetypeSpecs[arch],L=o.lane,inner=L+s.pad,outer=inner+s.side
  const cover=o.cover??s.cover,u0=-cover,u1=Math.max(s.front,o.front??0),clear=s.clear
  const wb=o.wallBottom??u0*slope-.7,bb=Math.max(wb,o.backBottom??wb)
  /** Back wall piece clipped to the back-wall floor. */
  const back=(key:string,color:number,ua:number,ub:number,va:number,vb:number,y0:number,y1:number)=>{if(y1>Math.max(y0,bb)+.01)out.push(span(key,color,ua,ub,va,vb,Math.max(y0,bb),y1))}
  const out:Part[]=[]
  let v1=outer,uBack=u0-s.side
  // Landing floor at the mouth (2 cm below the frame base so it never z-fights a walk floor).
  // An at-grade entrance (no stair) is floored right back to its rear wall.
  out.push(span(arch==='glass'?'sf-terrazzo':'sf-granite',pal.floor,o.atGrade?u0:0,u1,-inner,inner,-.32,-.02))
  if(o.atGrade){
    out.push(span('glass',0x56646c,u0+.02,u0+.06,-L,L,-.02,2.3))
    out.push(span('light',0x6f7f88,u0+.06,u0+.08,-L+.1,L-.1,.1,2.2))
  }
  if(o.steps){
    const n=Math.ceil(cover/flight.tread)
    for(let j=1;j<=n;j++){
      const top=-j*flight.riser,ua=-j*flight.tread,ub=ua+flight.tread
      out.push(span('sf-granite',shade(pal.floor,1.08),ua,ub,-L,L,top-.45,top))
      out.push(span('paint',0xd9b446,ub-.05,ub-.01,-L+.05,L-.05,top,top+.008))
    }
    // The stair turns out of sight below: a dark return rather than a hole into the ground.
    out.push(span('gloom',0x020509,u0+.02,u0+.06,-L,L,wb,u0*slope+2.1))
  }
  let plate={u:u1+.05,y:clear-.32,inside:clear-.32}
  if(arch==='canopy'){
    const pt=1.05
    both(out,span('sf-granite',pal.wall,u0,u1,inner,outer,wb,pt))
    both(out,span('sf-granite',shade(pal.wall,.82),u0-.05,u1+.05,inner-.04,outer+.04,pt,pt+.07))
    back('sf-granite',pal.wall,uBack,u0,-outer,outer,wb,pt)
    back('exit-enamel',pal.trim,uBack,u0,-outer,outer,pt,clear)
    for(const u of [u0+.25,(u0+u1)/2,u1-.2])both(out,span('steel',pal.trim,u-.06,u+.06,inner+s.side/2-.06,inner+s.side/2+.06,pt,clear+.06))
    const r0=u0-.4,r1=u1+.6,lift=.06*(r1-r0)
    out.push(slab('sf-roof-sheet',pal.roof,r0,clear+.06,r1,clear+.06+lift,-outer-.4,outer+.4,.1))
    out.push(span('paint',pal.accent,r1,r1+.07,-outer-.42,outer+.42,clear+lift-.22,clear+lift+.16))
    both(out,span('paint',pal.trim,r0,r1,outer+.38,outer+.44,clear,clear+.14+lift/2))
    out.push(span('lamp',0xffffff,u0+.3,u1-.3,-.06,.06,clear+.01,clear+.04))
    plate={u:u1+.05,y:clear-.3,inside:clear-.3}
  }else if(arch==='glass'){
    both(out,span('sf-granite',0x4a4f53,u0,u1,inner,outer,wb,.22))
    both(out,span('glass',pal.glass,u0,u1,inner+.04,inner+.08,.22,clear))
    for(let u=u0;u<=u1+.01;u+=(u1-u0)/Math.max(2,Math.round((u1-u0)/1.25)))
      both(out,span('exit-anodized',pal.trim,u-.03,u+.03,inner,outer,.22,clear))
    both(out,span('exit-anodized',pal.trim,u0,u1,inner-.02,outer,clear-.08,clear+.1))
    back('glass',pal.glass,uBack+.04,uBack+.08,-inner,inner,wb,clear)
    back('exit-anodized',pal.trim,uBack,u0,-outer,outer,wb,.22)
    for(const v of [-inner/2,0,inner/2])back('exit-anodized',pal.trim,uBack,u0,v-.03,v+.03,.22,clear)
    back('exit-anodized',pal.trim,uBack,u0,-outer,outer,bb,bb+.08)
    out.push(span('glass',pal.glass,u0,u1,-outer,outer,clear+.1,clear+.14))
    for(let u=u0;u<=u1+.01;u+=(u1-u0)/Math.max(2,Math.round((u1-u0)/1.25)))
      out.push(span('exit-anodized',pal.trim,u-.03,u+.03,-outer,outer,clear+.1,clear+.18))
    out.push(span('exit-anodized',pal.wall,u1-.15,u1+.05,-outer,outer,clear-.06,clear+.44))
    both(out,span('light',pal.accent,u0+.2,u1-.2,inner-.05,inner-.02,clear-.14,clear-.08))
    plate={u:u1+.06,y:clear+.19,inside:clear-.34}
  }else if(arch==='building'){
    const wing=3+(o.seed%3)*.75,floors=3+o.seed%4,H=floors*3.05+.6,rear=u0-2.6,W=outer+wing
    uBack=rear;v1=W
    // Solid blocks around a hall, not one box: the hall stays open toward the street.
    both(out,span('exit-render',pal.wall,rear,u1,outer,W,-.25,H))
    out.push(span('exit-render',pal.wall,rear,u1,-outer,outer,clear+.5,H))
    back('exit-render',pal.wall,rear,u0,-outer,outer,wb,clear+.5)
    both(out,span('sf-terrazzo',0xd8d2c6,u0,u1,inner,outer,wb,clear+.5))
    out.push(span('base',0xe4e1d9,u0,u1,-inner,inner,clear,clear+.5))
    out.push(span('lamp',0xffffff,u0+.4,u1-.4,-.08,.08,clear-.03,clear))
    for(let f=1;f<floors;f++){
      out.push(span('glass',0x7d96a4,u1,u1+.06,-W+.35,W-.35,3.05*f+.85,3.05*f+2.35))
      out.push(span('exit-enamel',pal.trim,u1,u1+.09,-W,W,3.05*f+2.45,3.05*f+2.6))
      both(out,span('glass',0x7d96a4,rear+.6,u1-.4,W,W+.06,3.05*f+.85,3.05*f+2.35))
    }
    both(out,span('glass',0x9fb6c1,u1,u1+.05,outer+.45,W-.4,.3,clear-.05))
    both(out,span('light',0xa38d6c,u1-.5,u1-.45,outer+.5,W-.45,.35,clear-.3))
    both(out,span('sf-cast-concrete',0x9d9b95,u1,u1+.18,inner,outer+.3,-.02,clear))
    out.push(span('sf-cast-concrete',0x9d9b95,u1,u1+.18,-outer-.3,outer+.3,clear,clear+.56))
    out.push(span('paint',pal.accent,u1,u1+1.25,-outer-.6,outer+.6,clear+.62,clear+.74))
    out.push(span('exit-enamel',pal.trim,rear,u1+.05,-W,W,H,H+.35))
    plate={u:u1+.19,y:clear+.28,inside:clear-.32}
  }else if(arch==='kiosk'){
    both(out,span('sf-glazed-tile',pal.wall,u0,u1,inner,outer,wb,clear))
    back('sf-glazed-tile',pal.wall,uBack,u0,-outer,outer,wb,clear)
    both(out,span('sf-terracotta',shade(pal.trim,1.3),u0,u1,outer,outer+.03,-.02,.75))
    for(let u=u0+.7;u<u1-.5;u+=1.45)both(out,span('glass',pal.glass,u-.45,u+.45,outer,outer+.035,clear-.75,clear-.3))
    out.push(span('paint',pal.trim,uBack-.1,u1+.1,-outer-.05,outer+.05,clear,clear+.16))
    for(let i=0;i<4;i++){
      const a=uBack-.45+.6*i,z=u1+.45-.6*i,w=outer+.45-.42*i
      if(z-a<.5||w<.3)break
      out.push(span('sf-roof-sheet',shade(pal.roof,1-.05*i),a,z,-w,w,clear+.16+.18*i,clear+.34+.18*i))
    }
    both(out,span('paint',pal.trim,u1-.04,u1+.06,inner-.02,inner+.08,-.02,clear))
    out.push(span('lamp',0xfff2d8,u1-.1,u1+.02,-.25,.25,clear-.12,clear-.06))
    plate={u:u1+.07,y:clear-.3,inside:clear-.3}
  }else{
    both(out,span('exit-enamel',pal.wall,u0,u1,inner,outer,wb,1.3))
    both(out,span('glass',pal.glass,u0,u1,inner+.06,inner+.1,1.3,clear))
    for(let u=u0;u<=u1+.01;u+=1.6)both(out,span('sf-brushed-steel',pal.trim,u-.04,u+.04,inner,outer,1.3,clear))
    back('exit-enamel',pal.wall,uBack,u0,-outer,outer,wb,clear)
    out.push(span('exit-anodized',pal.roof,u0-.25,u1+.35,-outer-.25,outer+.25,clear,clear+.2))
    out.push(span('paint',pal.accent,u1+.3,u1+.37,-outer-.26,outer+.26,clear+.02,clear+.18))
    out.push(span('lamp',0xffffff,u0+.3,u1-.3,-.06,.06,clear-.04,clear-.01))
    const tower=liftTowerParts(pal,u1-1.15,outer+1.2,clear+1.7)
    out.push(...tower);v1=outer+2.3
  }
  // Exit plate facing the street and a second facing up the stair.
  const pw=Math.min(2*inner-.1,1.9),ph=pw/4
  out.push(span('paint',pal.plate,plate.u-.05,plate.u-.01,-pw/2-.03,pw/2+.03,plate.y-ph/2-.03,plate.y+ph/2+.03))
  out.push({key:o.plate??'paint',color:o.plate?0xffffff:pal.plate,u:plate.u,v:0,y:plate.y,w:pw,h:ph,l:1,plane:0})
  if(plate.inside!==plate.y)out.push(span('paint',pal.plate,u1-.32,u1-.26,-pw/2-.03,pw/2+.03,plate.inside-ph/2-.03,plate.inside+ph/2+.03))
  out.push({key:o.plate??'paint',color:o.plate?0xffffff:pal.plate,u:plate.inside!==plate.y?u1-.33:plate.u-.06,v:0,y:plate.inside,w:pw,h:ph,l:1,plane:Math.PI})
  return {arch,parts:out,footprint:{u0:uBack,u1:u1+(arch==='building'?.2:.05),v0:-v1,v1},inner,clear,wallBottom:wb,cover,front:u1}
}

/** Free-standing glass lift tower; the door faces +u. Base sits on the frame base level. */
export function liftTowerParts(pal:ExitPalette,uc:number,vc:number,height:number):Part[]{
  const a=1.05,out:Part[]=[]
  out.push(span('sf-granite',0x7f8180,uc-a-.12,uc+a+.12,vc-a-.12,vc+a+.12,-.35,.1))
  for(const du of [-a,a])for(const dv of [-a,a])out.push(span('sf-brushed-steel',pal.trim,uc+du-.06,uc+du+.06,vc+dv-.06,vc+dv+.06,.1,height))
  for(const dv of [-a,a])out.push(span('glass',pal.glass,uc-a,uc+a,vc+dv-.02,vc+dv+.02,.1,height-.8))
  out.push(span('glass',pal.glass,uc-a-.02,uc-a+.02,vc-a,vc+a,.1,height-.8))
  out.push(span('exit-enamel',pal.wall,uc-a-.03,uc+a+.03,vc-a-.03,vc+a+.03,height-.8,height))
  out.push(span('paint',pal.accent,uc-a-.05,uc+a+.05,vc-a-.05,vc+a+.05,height-.86,height-.8))
  out.push(span('sf-brushed-steel',0xb9bfc3,uc+a-.03,uc+a+.03,vc-.5,vc+.5,.1,2.2))
  out.push(span('exit-enamel',pal.wall,uc+a-.04,uc+a+.04,vc-a,vc+a,2.2,height-.8))
  out.push(span('light',0x9fe0b0,uc+a+.03,uc+a+.05,vc+.6,vc+.72,1.15,1.27))
  return out
}

export type ApronOptions={level:number;low:number;side:number;back:number;front:number;road?:number;pal:ExitPalette;seed:number;mouth?:{v0:number;v1:number}
  /** Absolute floor no skirt may go below (e.g. clear of the tunnel box). */
  deepFloor?:number
  /** Something occupied lies under the strip behind the housing (a concourse or the climb's
   * ceiling, top at absolute height `top`, |v| <= halfWidth): that part of the paving stays
   * a thin slab above it; with sides, the whole back strip does. */
  under?:{halfWidth:number;top:number;sides:boolean}}
/** Paved sidewalk around a housing footprint, as solid blocks whose sides drop to the lowest
 * terrain under them, so the housing never sits on a floating slab or on a visible gap. All parts
 * are absolute heights. Where something walkable or enclosed lies beneath, the paving stays a
 * slab above it instead of cutting into it. */
export function apronParts(f:Rect,o:ApronOptions):Part[]{
  const top=o.level,deep=Math.max(Math.min(o.low,o.level)-.3,o.deepFloor??-Infinity),out:Part[]=[]
  const thin=o.under?Math.min(top-.04,Math.max(top-.35,o.under.top+.01)):deep
  const R={u0:f.u0-o.back,u1:f.u1+o.front,v0:f.v0-o.side,v1:f.v1+o.side}
  const add=(u0:number,u1:number,v0:number,v1:number,bottom=deep,key='exit-paving',color=o.pal.paving,t=top)=>{
    if(u1-u0>.01&&v1-v0>.01&&t-bottom>.005)out.push({...span(key,color,u0,u1,v0,v1,bottom,t),abs:true})
  }
  if(o.under){
    const hw=o.under.halfWidth,side=o.under.sides?thin:deep
    add(R.u0,f.u0,R.v0,-hw,side);add(R.u0,f.u0,-hw,hw,thin);add(R.u0,f.u0,hw,R.v1,side)
  }else add(R.u0,f.u0,R.v0,R.v1)
  add(f.u1,R.u1-.2,R.v0,R.v1)
  add(f.u0,f.u1,R.v0,f.v0)
  add(f.u0,f.u1,f.v1,R.v1)
  add(R.u1-.2,R.u1,R.v0,R.v1,deep,'sf-granite',o.pal.kerb)
  // Tactile guidance from the kerb to the mouth.
  if(o.mouth)out.push({...span('ribs',0xffffff,f.u1,R.u1-.45,-.15,.15,top,top+.012),abs:true})
  if(o.road){
    add(R.u1,R.u1+o.road,R.v0-1.5,R.v1+1.5,deep,'exit-asphalt',0x3b3d3f,top-.15)
    for(let v=R.v0;v<R.v1;v+=4.5)out.push({...span('paint',0xe9e7de,R.u1+o.road/2-.06,R.u1+o.road/2+.06,v,v+2.2,top-.15,top-.142),abs:true})
    const n=1+o.seed%3
    for(let i=0;i<n;i++){
      const v=R.v0+.5+(R.v1-R.v0-1)*(i+.5)/n
      out.push({...span('steel',o.pal.trim,R.u1-.55,R.u1-.45,v-.05,v+.05,top,top+.85),abs:true})
    }
  }
  return out
}

const box=new T.BoxGeometry(),quad=new T.PlaneGeometry()
/** Place parts along a course: u adds to distance d0, v to track-right x0, y to the rail-relative
 * base level y0 (railhead datum at each part's own distance); abs parts convert from world height. */
export function emitCourse(b:Batch,parts:Part[],d0:number,x0:number,y0:number){
  for(const p of parts){
    const d=d0+p.u,y=p.abs?p.y-b.frame(d).y:y0+p.y
    if(p.plane!==undefined)b.place(quad,p.key,d,x0+p.v,y,p.w,p.h,1,p.color,Math.PI-p.plane)
    else b.place(box,p.key,d,x0+p.v,y,p.w,p.h,p.l,p.color,0,p.pitch??0)
  }
}
const o3=new T.Object3D()
/** Place parts at a world point: +u along the unit vector (sin yaw, cos yaw); base is absolute. */
export function emitWorld(b:Batch,parts:Part[],X:number,Z:number,yaw:number,base:number){
  const c=Math.cos(yaw),s=Math.sin(yaw)
  for(const p of parts){
    const lx=-p.v,lz=p.u
    o3.position.set(X+c*lx+s*lz,p.abs?p.y:base+p.y,Z-s*lx+c*lz)
    if(p.plane!==undefined){o3.rotation.set(0,yaw-p.plane,0,'YXZ');o3.scale.set(p.w,p.h,1)}
    else{o3.rotation.set(-(p.pitch??0),yaw,0,'YXZ');o3.scale.set(p.w,p.h,p.l)}
    o3.updateMatrix();b.add(p.plane!==undefined?quad:box,p.key,o3.matrix,p.color)
  }
}

/** Lowest and highest drawn terrain over a set of world points; nulls are ignored. */
export function sampleRelief(points:[number,number][],surface?:(x:number,z:number)=>number|null){
  let low=Infinity,high=-Infinity
  if(surface)for(const [x,z] of points){const h=surface(x,z);if(h===null||!Number.isFinite(h))continue;low=Math.min(low,h);high=Math.max(high,h)}
  return low<=high?{low,high}:null
}
/** Grid of world points covering a local rectangle, mapped by a caller-supplied frame. */
export function gridPoints(r:Rect,map:(u:number,v:number)=>[number,number],step=4){
  const out:[number,number][]=[]
  const nu=Math.max(1,Math.ceil((r.u1-r.u0)/step)),nv=Math.max(1,Math.ceil((r.v1-r.v0)/step))
  for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++)out.push(map(r.u0+(r.u1-r.u0)*i/nu,r.v0+(r.v1-r.v0)*j/nv))
  return out
}

/** Street entrance at a surveyed OSM point. The stair is a short visible descent into a dark
 * return inside a closed housing; there is no walkable stair or collision behind it. */
export function entranceHousing(b:Batch,arch:ExitArchetype,pal:ExitPalette,o:{X:number;Z:number;yaw:number;ground:number;surface?:(x:number,z:number)=>number|null;ref:string;seed:number;atGrade?:boolean;labelled?:boolean}){
  const c=Math.cos(o.yaw),s=Math.sin(o.yaw),map=(u:number,v:number):[number,number]=>[o.X-c*v+s*u,o.Z+s*v+c*u]
  let parts:Part[],foot:Rect
  if(arch==='lift'){
    parts=liftTowerParts(pal,0,0,3.9);foot={u0:-1.2,u1:1.2,v0:-1.2,v1:1.2}
  }else{
    const h=housingParts(arch,pal,{lane:.95,steps:!o.atGrade,atGrade:o.atGrade,wallBottom:o.atGrade?-.4:undefined,seed:o.seed,plate:o.labelled?plateKey(b,arch,pal,{ref:o.ref}):undefined})
    parts=h.parts;foot=h.footprint
  }
  const apron={side:.9,back:.6,front:1.4}
  const relief=sampleRelief(gridPoints({u0:foot.u0-apron.back,u1:foot.u1+apron.front,v0:foot.v0-apron.side,v1:foot.v1+apron.side},map,3),o.surface)
  const level=(relief?.high??o.ground)+.03,low=relief?.low??o.ground
  parts=parts.concat(apronParts(foot,{level,low,...apron,pal,seed:o.seed,mouth:arch==='lift'?undefined:{v0:-1,v1:1}}))
  emitWorld(b,parts,o.X,o.Z,o.yaw,level)
  return {level,low,footprint:foot,parts}
}
