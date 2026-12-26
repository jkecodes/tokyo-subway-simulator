/**
 * First-person view of a whole station area (area/plan.ts) as ONE scene: every corridor, landing, joint, stair,
 * gate line, transfer doorway and exit top of the complex, drawn with the guided walk's builders
 * (corridor-build.ts: flights with their closed undersides, platform slabs, exit tops, plaques, metre-scaled
 * finishes) and the same concourse props and shop fronts. Floors and ceilings are the plan's convex floor pieces
 * (less stair shafts) as flat polygons with world-metre UVs, so where corridors overlap the same tile lies on the
 * same tile (no visible flicker); walls, fences and shaft walls stand on the plan's wall segments. Everything
 * of one finish is one merged mesh; plain colours are one instanced mesh each.
 */
import type {Painter} from '../../scene/venue.ts'
import * as T from 'three'
import {OBB} from 'three/addons/math/OBB.js'
import {drawProps,placeProps,propInfo,propSize,propSpan,solidTest,type PropPlace} from '../concourse-props.ts'
import {placeAreaMachines,shopOnMachine,type MachinePlace} from './machines.ts'
import {concourseFront,drawFronts,type Shop} from '../shopfronts.ts'
import {finishMetres,finishTexture,worldUV} from '../../scene/passage-finishes.ts'
import {drawSlabs,exitTopGroup,flightBoxes,mergeBuckets,signPlaque,signRows,SIGN_ROW,type Box,type Climb,type Keep,type Slab} from '../corridor-build.ts'
import {provisionalHouse,styleFor,type Ground} from '../exit-street.ts'
import type {Light,StreetInput,HouseMaterials} from '../exit-scene.ts'
import {outdoorLight,skyDome} from '../exit-scene.ts'
import type {Part} from '../headhouse-parts.ts'
import type {Complex} from '../complex.ts'
import {staysBelow} from '../complex.ts'
import type {RealExit} from '../exits.ts'
import {AREA,hull,insidePoly,subtractPoly,shaftPoly,type AreaPlan,type XZ} from './plan.ts'
import {AreaIndex,type AreaWalker} from './walker.ts'
import {drawnWall,vestibuleFor,type VBlock,type Vestibule} from './vestibule.ts'
import {stationAir,streetAir,type StationAir} from './station-air.ts'
import type {Sign} from '../guided-view.ts'
import {tr} from '../../i18n.ts'

export interface AreaSigns{
  face:(face:string)=>Sign
  exit:(exit:RealExit)=>Sign
  gate:(line:string)=>Sign
  /** A transfer doorway toward `line` (paid: in-gate transfer; unpaid: the other line's concourse). */
  portal:(line:string,paid:boolean,way?:'gate'|'platform')=>Sign
  exitLabel:(e:RealExit)=>{title:string;sub:string}
  /** Station code of the line an exit's corridor leaves from (its headhouse's operator). */
  code:(e:RealExit)=>string
}
const P_STEP=1.2,CELL=2,K=65536
/** Walkable air of the area (the walker's body, 0.2 m radius at three heights, over every run at a 0.5 m pitch
 * across and along): a scenery box that would stand in it is left out in 1.2 m pieces, as the guided walk's
 * WalkClearance does along its one line. */
class AreaClearance{
  private grid=new Map<number,number[]>()
  constructor(plan:AreaPlan){
    const add=(x:number,y:number,z:number)=>{const k=(Math.floor(x/CELL)+K/2)*K+Math.floor(z/CELL)+K/2;let l=this.grid.get(k);if(!l)this.grid.set(k,l=[]);l.push(x,y,z)}
    for(const r of plan.runs){
      const dx=r.b.x-r.a.x,dz=r.b.z-r.a.z,dy=r.b.y-r.a.y,l=Math.hypot(dx,dz),n=Math.max(1,Math.ceil(l/.5)),half=r.half-.45
      const px=-dz/(l||1),pz=dx/(l||1),m=Math.max(0,Math.floor(half/.5))
      for(let i=0;i<=n;i++)for(let j=-m;j<=m;j++){const f=i/n,o=j*(half/(m||1));for(const h of [.3,1,1.8])add(r.a.x+dx*f+px*o,r.a.y+dy*f+h,r.a.z+dz*f+pz*o)}
    }
  }
  private q=new T.Quaternion();private e=new T.Euler();private ex=new T.Vector3();private ey=new T.Vector3();private ez=new T.Vector3()
  blocks(x:number,y:number,z:number,w:number,h:number,d:number,yaw=0,pitch=0){
    this.q.setFromEuler(this.e.set(pitch,yaw,0,'YXZ'))
    const ex=this.ex.set(1,0,0).applyQuaternion(this.q),ey=this.ey.set(0,1,0).applyQuaternion(this.q),ez=this.ez.set(0,0,1).applyQuaternion(this.q)
    const r=.2,hx=w/2+r,hy=h/2,hz=d/2+r,reach=Math.hypot(hx,hy,hz)
    for(let i=Math.floor((x-reach)/CELL);i<=Math.floor((x+reach)/CELL);i++)for(let j=Math.floor((z-reach)/CELL);j<=Math.floor((z+reach)/CELL);j++){
      const l=this.grid.get((i+K/2)*K+j+K/2);if(!l)continue
      for(let n=0;n<l.length;n+=3){const vx=l[n]-x,vy=l[n+1]-y,vz=l[n+2]-z
        if(Math.abs(vx*ex.x+vy*ex.y+vz*ex.z)<hx&&Math.abs(vx*ez.x+vy*ez.y+vz*ez.z)<hz&&Math.abs(vx*ey.x+vy*ey.y+vz*ey.z)<hy)return true}
    }
    return false
  }
  pieces(x:number,y:number,z:number,w:number,h:number,d:number,yaw=0,pitch=0){
    const out:T.Matrix4[]=[],q=new T.Quaternion().setFromEuler(new T.Euler(pitch,yaw,0,'YXZ'))
    const ex=new T.Vector3(1,0,0).applyQuaternion(q),ez=new T.Vector3(0,0,1).applyQuaternion(q)
    const nx=w>P_STEP*1.35?Math.ceil(w/P_STEP):1,nz=d>P_STEP*1.35?Math.ceil(d/P_STEP):1,pw=w/nx,pd=d/nz,s=new T.Vector3(pw,h,pd),c=new T.Vector3()
    for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
      const u=w*((i+.5)/nx-.5),v=d*((j+.5)/nz-.5)
      c.set(x+ex.x*u+ez.x*v,y+ex.y*u+ez.y*v,z+ex.z*u+ez.z*v)
      if(this.blocks(c.x,c.y,c.z,pw,h,pd,yaw,pitch))continue
      out.push(new T.Matrix4().compose(c,q,s))
    }
    return out
  }
}
/** A hanging sign board: centre, rotation about y (three.js: its face looks along +z turned by yaw), width, height. */
export interface Hung{x:number;y:number;z:number;yaw:number;w:number;h:number}
/** Distances (m) out from an unpaid concourse node along its way tried for an exit board, in order (p55; p57 to 15 m). */
const EXIT_BOARD_AT=[4.2,5.4,6.6,7.8,9,10.2,11.4,12.6,13.8,15,3.4,2.6]
/** The places tried for a row of exit boards across its way, best first (p57): `d` m out along the way, its centre
 * `y` m over the concourse floor. One board: 2.6 m wide on the way's line at each of EXIT_BOARD_AT, then 0.8 m to a
 * side, then all those hung 0.25 m lower; then the same with a 1.9 m board. Two boards side by side (0.2 m apart): 2.1 m, then
 * 1.9 m, wide. */
const EXIT_BOARD_SPOTS=[2.6,1.9].flatMap(w=>[2.55,2.3].flatMap(y=>[0,-.8,.8].flatMap(s=>EXIT_BOARD_AT.map(d=>({d,y,boards:[{s,w}]})))))
const EXIT_PAIR_SPOTS=[2.1,1.9].flatMap(w=>[2.55,2.3].flatMap(y=>EXIT_BOARD_AT.map(d=>({d,y,boards:[{s:-(w+.2)/2,w},{s:(w+.2)/2,w}]}))))
/** The narrowest a board's text is drawn (glyph width over its natural width): signPlaque draws its Japanese line in
 * 56 px and its English line in 36 px on a 768 × 172 canvas, each condensed into 706 px where longer, and the canvas
 * is stretched onto the board's own width and height. Full-width (Japanese) characters count a whole em, the others
 * 0.58 em (an estimate: no fonts are measured). */
export function signFit(ja:string,en:string,w:number,h:number){
  const px=(s:string,size:number)=>[...s].reduce((n,c)=>n+(/[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/.test(c)?size:size*.58),0)
  return Math.min(1,706/px(ja,56),702/px(en,36))*(w/h)/(768/172)
}
/** signFit of a board as drawn (its userData.sign, corridor-build.ts): a sign of rows (signRows: 50 and 32 px on 150 px
 * a row) by its narrowest row; its width as hung (`w`, the board's own width times its scale). */
export function boardFit(sign:{ja:string;en:string;height:number;rows?:{ja:string;en:string}[]},w:number){
  if(!sign.rows)return signFit(sign.ja,sign.en,w,sign.height)
  const px=(s:string,size:number)=>[...s].reduce((n,c)=>n+(/[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/.test(c)?size:size*.58),0)
  return Math.min(...sign.rows.map(r=>Math.min(1,706/px(r.ja,50),702/px(r.en,32))))*(w/SIGN_ROW)/(768/150)
}
/** One board's text for the signs of several ways (p57): those that end the same (「…　のりかえ」, 「…　方面」) name
 * their lines or exits together before it (「山手線・京浜東北線　のりかえ」, English 「Transfer · Yamanote · Keihin」),
 * the others follow after 「・」. */
export function mergedSign(parts:readonly {ja:string;en:string}[]){
  const ja=new Map<string,string[]>(),en=new Map<string,string[]>()
  for(const p of parts){
    const k=p.ja.lastIndexOf('　'),key=k>0?p.ja.slice(k):'',name=k>0?p.ja.slice(0,k):p.ja,l=ja.get(key)??[]
    if(!l.includes(name))l.push(name);ja.set(key,l)
    const e=p.en.indexOf(' · '),ek=e>0?p.en.slice(0,e+3):'',en1=e>0?p.en.slice(e+3):p.en,le=en.get(ek)??[]
    if(!le.includes(en1))le.push(en1);en.set(ek,le)
  }
  return {ja:[...ja].map(([k,l])=>l.join('・')+k).join('・'),en:[...en].map(([k,l])=>k+l.join(' · ')).join(' / ')}
}
/** The moves tried for a sign that meets another (p57), first first: slid along its face up to 0.7 m (s), then drawn
 * narrower (w: 2 m, then 1.7 m, its text condensed, not below SIGN_FIT), then hung 0.2 or 0.35 m lower (y), then out
 * 0.4 or 0.8 m in front of its door or stair mouth (n, over floor). */
const SIGN_TRIES=[0,.4,.8].flatMap(n=>[0,-.2,-.35].flatMap(y=>[0,2,1.7].flatMap(w=>[0,.25,-.25,.45,-.45,.7,-.7].map(s=>({s,w,y,n}))))).slice(1)
/** The moves tried for a board that still meets another once all are hung (p58), smallest first: n m out along its
 * face's normal (toward its readers; back from them where negative), s m along its face, y m up or down, drawn
 * narrower (w: 2, 1.85 or 1.7 m). By kind: an exit board along its way, back or forth up to 6 m; a gate sign from
 * 0.8 m before the gate line (n = 2.4; over it at 1.6) to 2.5 m further beyond it; a doorway's or a stair mouth's sign
 * out over the floor in front of it up to 3 m; a wall sign (a doorway's passage) along its wall only. */
const REPAIR_MOVES=(()=>{
  const at=(ns:number[],ss:number[])=>ns.flatMap(n=>ss.flatMap(s=>[0,-.2,.15,-.35].flatMap(y=>[0,2,1.85,1.7].map(w=>({n,s,y,w})))))
    .filter(t=>t.n||t.s||t.y||t.w).sort((p,q)=>cost(p)-cost(q))
  const cost=(t:{n:number;s:number;y:number;w:number})=>Math.abs(t.n)+1.5*Math.abs(t.s)+3*Math.abs(t.y)+(t.w?.6+(2.6-t.w):0)
  const S=[0,.25,-.25,.45,-.45,.7,-.7,1,-1]
  return {
    exit:at([0,-.6,.6,-1.2,1.2,-1.8,1.8,-2.4,2.4,-3,3,-4,4,-5,5,-6,6],S.slice(0,7)),
    gate:at([0,.4,.8,1.2,1.6,-.4,-.8,-1.2,2,-1.6,2.4,-2,-2.5],S),
    mouth:at([0,.4,.8,1.2,1.6,2,2.5,3],S),
    wall:at([0],S),
  }
})()
/** No sign is drawn narrower than this when it is narrowed to keep clear of another (p57). */
export const SIGN_FIT=.6
/** Exit boards are never drawn narrower than this where their numbers can be split (p57). */
export const EXIT_BOARD_FIT=.75
/** The least gap (m) kept round an exit board, at its height, to anything drawn as a solid box (walls, door walls and
 * posts, a doorway's vestibule, bulkheads) (p62, QA p60, 銀座: the right end of 「出口 B10 →」 hung 0.14 m from the
 * exit B10 corridor's side wall, by a corner, and read as touching it). */
export const EXIT_BOARD_WALL_GAP=.3
/** Solid boxes (instance matrices of unit boxes) for boardNearSolid, each with its OBB and inverse, by 4 m cell. */
export class SolidBoxes{
  private cells=new Map<number,{o:OBB;r:number;inv:T.Matrix4;x:number;z:number}[]>()
  constructor(boxes:readonly T.Matrix4[]){
    const unit=new T.Box3(new T.Vector3(-.5,-.5,-.5),new T.Vector3(.5,.5,.5))
    for(const m of boxes){
      const o=new OBB().fromBox3(unit).applyMatrix4(m),r=o.halfSize.length(),e={o,r,inv:m.clone().invert(),x:o.center.x,z:o.center.z}
      for(let i=Math.floor((e.x-r)/4);i<=Math.floor((e.x+r)/4);i++)for(let j=Math.floor((e.z-r)/4);j<=Math.floor((e.z+r)/4);j++){
        const k=(i+K/2)*K+j+K/2;let l=this.cells.get(k);if(!l)this.cells.set(k,l=[]);l.push(e)}
    }
  }
  /** The boxes reaching within `r` m (in plan) of (x, z). */
  near(x:number,z:number,r:number){
    const out=new Set<{o:OBB;r:number;inv:T.Matrix4;x:number;z:number}>()
    for(let i=Math.floor((x-r)/4);i<=Math.floor((x+r)/4);i++)for(let j=Math.floor((z-r)/4);j<=Math.floor((z+r)/4);j++)
      for(const e of this.cells.get((i+K/2)*K+j+K/2)??[])if(Math.hypot(e.x-x,e.z-z)<e.r+r)out.add(e)
    return [...out]
  }
}
/** Whether a board is too near the solid boxes: one of them within `gap` of it in plan, at its height (an OBB of the
 * board grown by `gap` each way across and through it), or, read from straight in front of it (2.5, 3, 4 and 5 m out
 * along its face's normal where `floor` gives a floor there, eyes 1.64 m over it), one stands before either end (0.03 m
 * in from it, at its top, middle and bottom). */
export function boardNearSolid(b:Hung,boxes:SolidBoxes,floor:(x:number,z:number)=>number|undefined,gap=EXIT_BOARD_WALL_GAP){
  const q=new OBB();q.center.set(b.x,b.y,b.z);q.halfSize.set(b.w/2+gap,b.h/2,gap);q.rotation.setFromMatrix4(new T.Matrix4().makeRotationY(b.yaw))
  const qr=q.halfSize.length()
  for(const e of boxes.near(b.x,b.z,qr))if(e.o.center.distanceTo(q.center)<=e.r+qr&&e.o.intersectsOBB(q))return true
  const ux=Math.cos(b.yaw),uz=-Math.sin(b.yaw),nx=Math.sin(b.yaw),nz=Math.cos(b.yaw)
  const unit=new T.Box3(new T.Vector3(-.5,-.5,-.5),new T.Vector3(.5,.5,.5)),ray=new T.Ray(),hit=new T.Vector3()
  for(const d of [2.5,3,4,5]){
    const f=floor(b.x+nx*d,b.z+nz*d);if(f===undefined)continue
    const eye=new T.Vector3(b.x+nx*d,f+1.64,b.z+nz*d),near=boxes.near(b.x+nx*d/2,b.z+nz*d/2,d/2+b.w/2+.1)
    for(const sgn of [1,-1])for(const dy of [-b.h/2+.03,0,b.h/2-.03]){
      const p=new T.Vector3(b.x+ux*sgn*(b.w/2-.03),b.y+dy,b.z+uz*sgn*(b.w/2-.03)),l=p.distanceTo(eye)
      for(const {inv} of near){
        ray.origin.copy(eye).applyMatrix4(inv);ray.direction.copy(p).applyMatrix4(inv).sub(ray.origin)
        // (In the box's own space the direction is not of unit length: the hit's fraction of the way is compared.)
        const dl=ray.direction.length();ray.direction.divideScalar(dl)
        if(ray.intersectBox(unit,hit)&&hit.distanceTo(ray.origin)<dl*(1-.01/l))return true
      }
    }
  }
  return false
}
/** The exit numbers of one way on the boards of its rows (in order): all on one 2.6 m board where they read at
 * EXIT_BOARD_FIT there, else split onto 2.1 m boards that each do (a lone long number on its own), two to a row
 * (p57: past six exits the rest were cut to 「…」, and boards of one way one behind the other showed under each other). */
export function exitBoardRows(labels:readonly string[]):string[][]{
  const fits=(l:readonly string[],w:number)=>{const t=l.join('・');return signFit('出口 '+t+' →','Exit '+t+' →',w,.52)>=EXIT_BOARD_FIT}
  if(fits(labels,2.6))return [[labels.join('・')]]
  const out:string[]=[];let cur:string[]=[]
  for(const l of labels){if(cur.length&&!fits([...cur,l],2.1)){out.push(cur.join('・'));cur=[l]}else cur.push(l)}
  if(cur.length)out.push(cur.join('・'))
  // (p62: a lone name too long to read at EXIT_BOARD_FIT on a 2.1 m board keeps a row of its own, on a 2.6 m board.
  // 新宿 from a 大江戸線 train, English: 「出口 N side, ~257 m, east (unnumbered) →」 beside 「出口 6 …」 on 2.1 m was drawn
  // at 0.50 of its letters' width.)
  const rows:string[][]=[];let pair:string[]=[]
  for(const b of out){if(!fits([b],2.1)){if(pair.length)rows.push(pair);rows.push([b]);pair=[]}else if(pair.push(b)===2){rows.push(pair);pair=[]}}
  if(pair.length)rows.push(pair)
  return rows
}
/** An exit as named on a direction board that would otherwise need more than one row of boards for its way (p58,
 * 東京 and 新宿: up to five unnumbered exits of one side down one short way, each alone on a board, the boards one
 * behind the other): an unnumbered exit named by its compass side and its distance from the station centre
 * (exits.ts unnumberedNames: 「南東側 約430m（番号なし）」, or with the side it lies on among others of that name,
 * 「北側 約257m・西寄り（番号なし）」) by its side alone (「南東側（番号なし）」), named once for all of that side. Every other
 * exit by its label. */
export function exitBoardLabel(e:Pick<RealExit,'label'|'names'>){
  const n=e.names;if(!n)return e.label
  return tr(n.ja.replace(/^(.+側) 約\d+m(・[^（）]+)?（番号なし）$/,'$1（番号なし）'),n.en.replace(/^(.+ side), ~\d+ m(, [^()]+)? \(unnumbered\)$/,'$1 (unnumbered)'),
    n.zh.replace(/^(.+側) 約\d+m(・[^（）]+)?（無編號）$/,'$1（無編號）'))
}
/** A sign plaque (corridor-build.ts signPlaque: a plane with its canvas text). */
export const isPlaque=(o:T.Object3D):o is T.Mesh=>(o as T.Mesh).isMesh&&(o as T.Mesh).geometry?.type==='PlaneGeometry'&&!!((o as T.Mesh).material as T.MeshBasicMaterial)?.map?.isTexture&&((o as T.Mesh).material as T.MeshBasicMaterial).map instanceof T.CanvasTexture
export const hungOf=(o:T.Mesh):Hung=>{const g=(o.geometry as T.PlaneGeometry).parameters;return {x:o.position.x,y:o.position.y,z:o.position.z,yaw:o.rotation.y,w:g.width*o.scale.x,h:g.height*o.scale.y}}
/** A board's two ends in plan. */
export const boardEnds=(b:Hung):[XZ,XZ]=>{const ux=Math.cos(b.yaw),uz=-Math.sin(b.yaw);return [[b.x-ux*b.w/2,b.z-uz*b.w/2],[b.x+ux*b.w/2,b.z+uz*b.w/2]]}
/** Two boards that cross or touch (plan segments within `gap` m, heights overlapping): one shows through the other. */
export function boardsClash(a:Hung,b:Hung,gap=.15){
  if(Math.abs(a.y-b.y)>=(a.h+b.h)/2)return false
  const [p1,p2]=boardEnds(a),[p3,p4]=boardEnds(b)
  const cr=(o:XZ,q:XZ,r:XZ)=>(q[0]-o[0])*(r[1]-o[1])-(q[1]-o[1])*(r[0]-o[0])
  if(cr(p1,p2,p3)*cr(p1,p2,p4)<0&&cr(p3,p4,p1)*cr(p3,p4,p2)<0)return true
  const pd=(p:XZ,q:XZ,r:XZ)=>{const dx=r[0]-q[0],dz=r[1]-q[1],t=Math.max(0,Math.min(1,((p[0]-q[0])*dx+(p[1]-q[1])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(q[0]+dx*t-p[0],q[1]+dz*t-p[1])}
  return Math.min(pd(p1,p3,p4),pd(p2,p3,p4),pd(p3,p1,p2),pd(p4,p1,p2))<gap
}
/** What a reader of the hanging boards can see: the floor under a place (its height near `near`, undefined where there
 * is none), and whether a wall of the area stands between an eye and a point. */
export interface Sight{floor:(x:number,z:number,near:number)=>number|undefined;blocked?:(e:{x:number;y:number;z:number},p:{x:number;y:number;z:number})=>boolean}
/** Where a hanging board is read from (p57, QA 銀座 from a 日比谷線 train: from 2.3 m before the 日比谷線 gate the
 * 「出口 B10 →」 board 3.6 m beyond the gate sign showed across its lower edge): out in front of its face at 2.5 and 4 m,
 * straight on and 0.45 and 0.9 m to either side, eyes 1.64 m over the floor there (none where no floor is under the place). */
export function readPlaces(b:Hung,sight:Sight){
  const nx=Math.sin(b.yaw),nz=Math.cos(b.yaw),px=Math.cos(b.yaw),pz=-Math.sin(b.yaw),out:{x:number;y:number;z:number}[]=[]
  for(const d of [2.5,4])for(const s of [-.9,-.45,0,.45,.9]){
    const x=b.x+nx*d+px*s,z=b.z+nz*d+pz*s,f=sight.floor(x,z,b.y-2.6)
    if(f!==undefined)out.push({x,y:f+1.64,z})
  }
  return out
}
/** A board's outline as seen from an eye looking level toward `at` (tangent space: across and up over the depth),
 * and its nearest depth; undefined where any corner is not well in front of the eye. */
function seen(b:Hung,eye:{x:number;y:number;z:number},at:{x:number;z:number}){
  let fx=at.x-eye.x,fz=at.z-eye.z;const l=Math.hypot(fx,fz)||1;fx/=l;fz/=l
  const ux=Math.cos(b.yaw),uz=-Math.sin(b.yaw),r={x0:Infinity,x1:-Infinity,y0:Infinity,y1:-Infinity,near:Infinity}
  for(const [a,c] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
    const vx=b.x+ux*a*b.w/2-eye.x,vz=b.z+uz*a*b.w/2-eye.z,vy=b.y+c*b.h/2-eye.y,depth=vx*fx+vz*fz
    if(depth<.4)return undefined
    const sx=(vx*fz-vz*fx)/depth,sy=vy/depth
    r.x0=Math.min(r.x0,sx);r.x1=Math.max(r.x1,sx);r.y0=Math.min(r.y0,sy);r.y1=Math.max(r.y1,sy);r.near=Math.min(r.near,depth)
  }
  return r
}
/** Two boards on one level one of which, read from in front of the other (readPlaces), stands across it on the view
 * (with `margin`, about 0.5° of the view, between them), nearer it or up to `behind` m beyond it, no wall between:
 * the one hides part of the other's text, or the two read as one board. Boards touching in plan are boardsClash. */
export function boardsHide(a:Hung,b:Hung,sight:Sight,margin=.008,behind=6){
  // (Too far apart to meet on the view: read from at most 4 m and 0.9 m to a side, the other at most `behind` beyond.)
  if(Math.abs(a.y-b.y)>1.5||Math.hypot(a.x-b.x,a.z-b.z)>4+.9+4.4+behind+(a.w+b.w)/2)return false
  let seenBy=placesOf.get(sight);if(!seenBy)placesOf.set(sight,seenBy=new WeakMap())
  for(const [o,q] of [[a,b],[b,a]] as const){
    let eyes=seenBy.get(o);if(!eyes){const e=readPlaces(o,sight);seenBy.set(o,eyes=e.map(eye=>({eye,so:seen(o,eye,o)})))}
    for(const {eye,so} of eyes){
      if(!so)continue
      const sq=seen(q,eye,o);if(!sq||sq.near>so.near+behind)continue
      if(sq.x0<so.x1+margin&&sq.x1>so.x0-margin&&sq.y0<so.y1+margin&&sq.y1>so.y0-margin&&!sight.blocked?.(eye,o)&&!sight.blocked?.(eye,q))return true
    }
  }
  return false
}
/** The read places of each board (per Sight) and its outline seen from each, worked out once. */
const placesOf=new WeakMap<Sight,WeakMap<Hung,{eye:{x:number;y:number;z:number};so:ReturnType<typeof seen>}[]>>()
/** An area's Sight: its level floors (stairs are not where boards are read from) and its edge walls (a wall stands
 * from just under its floor to 3.3 m over it; fare fences and stair shafts are low or open, so are seen over). */
export function areaSight(plan:AreaPlan,index:AreaIndex):Sight{
  const walls=plan.walls.filter(w=>w.kind==='wall')
  const cr=(o:XZ,q:XZ,r:XZ)=>(q[0]-o[0])*(r[1]-o[1])-(q[1]-o[1])*(r[0]-o[0])
  // The walls by 4 m cell of their extent in plan (p58: looked up only in the cells a sight line's extent covers).
  const C=4,cells=new Map<number,typeof walls>(),key=(i:number,j:number)=>(i+K/2)*K+j+K/2
  for(const w of walls){
    for(let i=Math.floor(Math.min(w.a[0],w.b[0])/C);i<=Math.floor(Math.max(w.a[0],w.b[0])/C);i++)
      for(let j=Math.floor(Math.min(w.a[1],w.b[1])/C);j<=Math.floor(Math.max(w.a[1],w.b[1])/C);j++){const k=key(i,j);let l=cells.get(k);if(!l)cells.set(k,l=[]);l.push(w)}
  }
  // The level floors by 2 m cell (p58: what index.at(x, z) gives of them, its floors nowhere near `near` not tested).
  const floors=new Map<number,typeof plan.shapes>()
  for(const f of plan.shapes)if(f.kind==='floor'){
    const xs=f.poly.map(p=>p[0]),zs=f.poly.map(p=>p[1])
    for(let i=Math.floor(Math.min(...xs)/2);i<=Math.floor(Math.max(...xs)/2);i++)for(let j=Math.floor(Math.min(...zs)/2);j<=Math.floor(Math.max(...zs)/2);j++){const k=key(i,j);let l=floors.get(k);if(!l)floors.set(k,l=[]);l.push(f)}
  }
  return {
    floor:(x,z,near)=>{
      let b:number|undefined
      for(const f of floors.get(key(Math.floor(x/2),Math.floor(z/2)))??[]){
        if(Math.abs(f.y0-near)>=.6||b!==undefined&&Math.abs(f.y0-near)>=Math.abs(b-near)||!insidePoly(f.poly,x,z,-1e-6)||index.shafts.get(f.id)?.some(p=>insidePoly(p,x,z,-1e-6)))continue
        b=f.y0
      }
      return b
    },
    blocked:(e,p)=>{
      const p1:XZ=[e.x,e.z],p2:XZ=[p.x,p.z],lo=Math.min(e.y,p.y),hi=Math.max(e.y,p.y)
      for(let i=Math.floor(Math.min(e.x,p.x)/C);i<=Math.floor(Math.max(e.x,p.x)/C);i++)for(let j=Math.floor(Math.min(e.z,p.z)/C);j<=Math.floor(Math.max(e.z,p.z)/C);j++){
        const l=cells.get(key(i,j));if(!l)continue
        for(const w of l)if(w.y-.3<hi&&w.y+3.3>lo&&cr(p1,p2,w.a)*cr(p1,p2,w.b)<0&&cr(w.a,w.b,p1)*cr(w.a,w.b,p2)<0)return true
      }
      return false
    },
  }
}
export interface AreaStats{triangles:number;drawCalls:number;meshes:number;buildMs:number}
export class AreaView{
  readonly scene=new T.Scene();readonly camera=new T.PerspectiveCamera(66,1,.05,420)
  readonly plan:AreaPlan;readonly index:AreaIndex;readonly light:Light
  /** Camera yaw (0 looks along −z, as three.js) and pitch, radians. */
  yaw=0;pitch=0
  private extra:{g?:T.BufferGeometry;m?:T.Material;t?:T.Texture}[]=[]
  private inst:T.InstancedMesh[]=[];private mats:T.Material[]=[];private geom?:T.BoxGeometry
  private disposed=false
  /** Street openings (exit key → the stair or level run that comes up to the street). */
  readonly climbs=new Map<string,Climb>()
  private tops=new Map<string,{group:T.Group;mats:HouseMaterials;disposables:{dispose():void}[];full:boolean}>()
  private sky?:{group:T.Object3D;dispose:{dispose():void}[]}
  private spots:T.SpotLight[]=[]
  private clear:AreaClearance
  private air?:StationAir
  private shopped=false
  private complex:Complex;private signs:AreaSigns
  /** Exit boards of the unpaid concourses with no place clear of the other boards (line: exits), p55. */
  readonly boardsLeftOut:string[]=[]
  /** What each doorway shows beyond its door line (area/vestibule.ts), in plan.portals order. */
  readonly vestibules:Vestibule[]=[]
  /** The boards that, as hung, still meet another (boardsClash or boardsHide; each marked userData.crowded): no place
   * or move tried was clear of it (p57: the JR concourses drawn as a schematic, all lines' doorways at one gate point). */
  readonly boardsCrowded:string[]=[]
  /** Exit boards left too near a wall or another solid (boardNearSolid): no slide along their face or move along their
   * way kept them clear of it and of the other boards (p62). */
  readonly boardsAtWall:string[]=[]
  /** What a reader of the area's hanging boards sees (boardsHide): its floors and its edge walls (p57). */
  readonly sight:Sight
  /** Concourse props placed (drawn once their models load). */
  props=0
  /** Where they stand: placed with the scene, synchronously, from the plan alone (the same for every build of a plan). */
  readonly propPlaces:readonly PropPlace[]
  /** Their models are in (or left out where one did not load): drawProps has finished. */
  propsDrawn=false
  /** p65: the ticket machines outside the gates (area/machines.ts), placed with the scene after the wall props, against
   * the walls of the gate lines in `opts.machines`; drawn by the area's owner (StationArea), which also makes them solid. */
  readonly machinePlaces:readonly MachinePlace[]
  readonly buildMs:number
  constructor(plan:AreaPlan,complex:Complex,signs:AreaSigns,light:Light='day',index=new AreaIndex(plan),opts:{machines?:Iterable<string>}={}){
    const t0=performance.now()
    this.plan=plan;this.index=index;this.light=light;this.complex=complex;this.signs=signs;this.sight=areaSight(plan,index)
    const scene=this.scene,keep:Keep=d=>this.extra.push(d)
    scene.background=new T.Color(0x2e3134);scene.fog=new T.Fog(0x2e3134,40,140)
    scene.add(new T.HemisphereLight(0xfff8ec,0x6e6a64,2.1))
    const clear=this.clear=new AreaClearance(plan)
    const buckets=new Map<number,T.Matrix4[]>()
    const put=(col:number,m:T.Matrix4[])=>{const q=buckets.get(col)??[];q.push(...m);buckets.set(col,q)}
    /** Scenery box, left out where it would stand in the walkable air. */
    const box:Box=(x,y,z,w,h,d,col,yaw=0,pitch=0)=>put(col,clear.pieces(x,y,z,w,h,d,yaw,pitch))
    /** A box that must stand as it is (walls on the area's edge, gate pedestals): no clearance cut. */
    const solid:Box=(x,y,z,w,h,d,col,yaw=0,pitch=0)=>put(col,[new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(pitch,yaw,0,'YXZ')),new T.Vector3(w,h,d))])
    // ---- Floors and ceilings: the plan's floor pieces, less every shaft through them.
    const floorPos:number[]=[],ceilPos:number[]=[]
    for(const s of plan.shapes){
      if(s.kind!=='floor'||s.slab)continue
      let pieces:XZ[][]=[s.poly],over:XZ[][]=[s.poly]
      for(const id of s.shafts){
        const o=plan.shapes[id],cut=shaftPoly(o);pieces=pieces.flatMap(p=>subtractPoly(p,cut))
        // The ceiling is open only over a stair that rises through it; one that passes below this floor keeps it.
        if(Math.max(o.y0,o.y1)>s.y0+.05)over=over.flatMap(p=>subtractPoly(p,cut))
      }
      // CCW in (x, z) is clockwise seen from above (+y): wind the floor so its face looks up, the ceiling's down.
      for(const p of pieces)for(let i=1;i<p.length-1;i++)floorPos.push(p[0][0],s.y0,p[0][1],p[i+1][0],s.y0,p[i+1][1],p[i][0],s.y0,p[i][1])
      const c=s.y0+AREA.ceiling+.08
      for(const p of over)for(let i=1;i<p.length-1;i++)ceilPos.push(p[0][0],c,p[0][1],p[i][0],c,p[i][1],p[i+1][0],c,p[i+1][1])
    }
    for(const [pos,kind] of [[floorPos,'floor-tile'],[ceilPos,'ceiling-panel']] as const){
      if(!pos.length)continue
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.computeVertexNormals();worldUV(g,finishMetres[kind])
      const t=finishTexture(kind),m=new T.MeshStandardMaterial({map:t,roughness:kind==='floor-tile'?.55:.8});m.name='area-'+kind
      const mesh=new T.Mesh(g,m);mesh.name='area-'+kind;keep({g,m,t});scene.add(mesh)
    }
    // ---- Walls (the area's edge), fare fences (paid/unpaid partition) and shaft walls.
    for(const w of plan.walls){
      const [ax,az]=w.a,[bx,bz]=w.b,l=Math.hypot(bx-ax,bz-az);if(l<.02)continue
      const ux=(bx-ax)/l,uz=(bz-az)/l,yaw=Math.atan2(ux,uz)
      // The wall stands just outside the floor's edge (CCW floor: outside is to the right of a→b).
      const s=plan.shapes[w.shape],out=w.kind==='shaft'?0:AREA.wallOff,ox=uz*out,oz=-ux*out,mx=(ax+bx)/2+ox,mz=(az+bz)/2+oz
      if(w.kind==='fence'){
        solid(mx,w.y+.05,mz,.12,.1,l+.02,0x8c9496,yaw)
        solid(mx,w.y+1.1,mz,.06,.05,l+.02,0xb8c0c2,yaw)
        solid(mx,w.y+.58,mz,.025,.95,l,0xa9c6cf,yaw)
        // Above the partition the ceiling bulkhead, so the two ceilings meet.
        solid(mx,w.y+AREA.ceiling-.15,mz,.1,.5,l+.02,0xe4e1d8,yaw)
        continue
      }
      if(s.kind==='slope')continue // a stair's sides are its flight's own walls
      // Stopped inside the door wall of a doorway it runs up to from behind (area/vestibule.ts), not out through its sign.
      const d=drawnWall(plan.portals,w);if(!d)continue
      solid((d.a[0]+d.b[0])/2,w.y+1.5,(d.a[1]+d.b[1])/2,AREA.wallThick,3.6,Math.hypot(d.b[0]-d.a[0],d.b[1]-d.a[1]),0xd5d1c5,yaw)
    }
    // ---- Stairs: treads, closed underside, walls and ceiling (or the walls up to the street), bulkheads at mouths.
    const slabs:Slab[]=[]
    for(const r of plan.runs){
      if(r.kind==='platform'){
        const f=complex.face((r.role as {platform:string[]}).platform[0])
        if(f)slabs.push({x:r.a.x+(r.b.x-r.a.x)/2,z:r.a.z+(r.b.z-r.a.z)/2,floor:r.a.y/4,ax:f.ax,az:f.az,length:24,width:7,track:f.side,island:f.side>0})
        continue
      }
      if(r.kind!=='stair')continue
      const exit=r.role&&'exit' in r.role?complex.exit(r.role.exit):undefined,top=exit?plan.exitTops[exit.key]:undefined
      const climbing=!!exit&&!staysBelow(exit)&&Math.abs(r.b.y)<.01&&r.a.y< -.1
      const lo=r.a.y<r.b.y?r.a:r.b
      flightBoxes(r.a,r.b,{width:AREA.stairHalf*2,climbing,box,wall:solid,baseFloor:(_x,_z,floor)=>floor-.2})
      // A flight's side walls follow its pitch, so above its top step their ends lean back down the stair: a
      // plumb wall piece on each side closes that wedge up to the bulkhead (not at a street opening).
      if(!climbing){
        const hi=r.a.y>r.b.y?r.a:r.b,o=hi===r.a?r.b:r.a,l=Math.hypot(o.x-hi.x,o.z-hi.z),vx=(o.x-hi.x)/l,vz=(o.z-hi.z)/l,yaw=Math.atan2(vx,vz)
        const k=Math.min(2.4,l),bottom=hi.y-k*Math.abs(o.y-hi.y)/l-.3,top=hi.y+3.46
        for(const side of [-1,1]){const lx=vz*side*(AREA.stairHalf+.1),lz=-vx*side*(AREA.stairHalf+.1)
          solid(hi.x+vx*(k/2-.05)+lx,(top+bottom)/2,hi.z+vz*(k/2-.05)+lz,.12,top-bottom,k+.1,0xd8d4ca,yaw)}
      }
      // At each level end the flight's ceiling stands higher than the floor's: a bulkhead across the mouth.
      for(const [m,o] of [[r.a,r.b],[r.b,r.a]] as const){
        if(climbing&&m===r.b)continue
        const l=Math.hypot(o.x-m.x,o.z-m.z),vx=(o.x-m.x)/l,vz=(o.z-m.z)/l,platform=r.role&&'platform' in r.role&&m===r.b
        const bottom=m.y+(platform?3.26:3.02),top=m.y+(platform?3.72:3.46)
        solid(m.x-vx*.04,(top+bottom)/2,m.z-vz*.04,AREA.stairHalf*2+.36,top-bottom,.12,0xd8d4ca,Math.atan2(vx,vz))
      }
      // A stair to the street (up from below, or down from an upper concourse): its top opens onto the street.
      if(exit&&top&&!staysBelow(exit)&&Math.abs(r.b.y)<.01)this.climbs.set(exit.key,{a:r.a.y<r.b.y?lo:r.a,b:r.b,ux:top.ux,uz:top.uz})
    }
    for(const r of plan.runs)if(r.kind==='corridor'&&r.role&&'exit' in r.role&&r.to.startsWith('E:')){
      const e=complex.exit(r.role.exit),t=plan.exitTops[r.role.exit]
      if(e&&t&&!staysBelow(e))this.climbs.set(e.key,{a:r.a,b:r.b,ux:t.ux,uz:t.uz})
    }
    // A dead end where an exit stays below (an underground mall or a building): a closed doorway with its sign.
    for(const [key,t] of Object.entries(plan.exitTops))if(t.below){
      const e=complex.exit(key)!,yaw=Math.atan2(t.ux,t.uz)
      box(t.x-t.ux*.1,t.y+1.15,t.z-t.uz*.1,1.8,2.3,.08,0x3b4045,yaw)
      const s=signs.exit(e),p=signPlaque(s.ja,s.en,s.accent,2.3,.52,keep);p.position.set(t.x+t.ux*.4,t.y+2.6,t.z+t.uz*.4);p.rotation.y=yaw;p.name='area-below-sign';scene.add(p)
    }
    drawSlabs(scene,slabs,box,(x,y,z,w,d,yaw)=>!clear.blocks(x,y,z,w,.02,d,yaw),keep,'area')
    // ---- Gate lines: pedestals with their readers, the gate sign on both sides.
    for(const g of plan.gates){
      const yaw=Math.atan2(g.ux,g.uz)
      for(const lat of AREA.pedestals){
        const x=g.x-g.uz*lat,z=g.z+g.ux*lat
        solid(x,g.y+.49,z,AREA.pedestalWidth,.98,AREA.pedestalDepth,0x8e9a9c,yaw)
        solid(x,g.y+1.02,z,.24,.025,.35,0x30a8ca,yaw)
      }
      const s=signs.gate(g.line)
      for(const side of [-1,1]){const p=signPlaque(s.ja,s.en,s.accent,2.3,.52,keep);p.position.set(g.x+g.ux*side*1.6,g.y+2.45,g.z+g.uz*side*1.6);p.rotation.y=yaw+(side<0?0:Math.PI);p.name='area-gate-sign';scene.add(p)}
    }
    // ---- Transfer doorways: the door wall open onto the start of the passage beyond (area/vestibule.ts, p57: it was
    // a dark door panel that read as a black hole), its sign above, a wall sign where the passage turns.
    const taken:XZ[][]=[]
    // What else stands beyond the plan's shapes there: each platform slab with its track beds (drawSlabs above).
    const blocks:VBlock[]=slabs.map(q=>{const px=q.az,pz=-q.ax,l=q.length/2+.3,w=q.width/2+3.4,y=q.floor*4
      return {poly:hull([[q.x+q.ax*l+px*w,q.z+q.az*l+pz*w],[q.x+q.ax*l-px*w,q.z+q.az*l-pz*w],[q.x-q.ax*l+px*w,q.z-q.az*l+pz*w],[q.x-q.ax*l-px*w,q.z-q.az*l-pz*w]]),y0:y-1.3,y1:y+3.8}})
    for(const p of plan.portals){
      const yaw=Math.atan2(p.ux,p.uz),px=-p.uz,pz=p.ux
      // The floor and the ceiling carried on over the door line to the door wall (no gap under or over it).
      solid(p.x+p.ux*.15,p.y-.06,p.z+p.uz*.15,p.half*2+.5,.12,.5,0x8e8a80,yaw)
      solid(p.x+p.ux*.15,p.y+AREA.ceiling+.12,p.z+p.uz*.15,p.half*2+.5,.12,.5,0xe4e1d8,yaw)
      for(const side of [-1,1])solid(p.x+p.ux*.08+px*side*1.35,p.y+1.25,p.z+p.uz*.08+pz*side*1.35,.1,2.5,.1,0xb8c0c2,yaw)
      // A doorway pair within one line's own paid side (a platform stair's landing to its paid concourse, a mezzanine):
      // its sign says which way it goes, not のりかえ (p57, 銀座: 「青山線 のりかえ」 over the way to the 銀座線's own gates).
      const K=p.zone==='paid'&&p.toLine===p.line?plan.nodes['K:'+p.line]:undefined,q=plan.portals[p.to]
      const way=K&&q?(Math.hypot(q.x-K.x,q.z-K.z)<Math.hypot(p.x-K.x,p.z-K.z)?'gate' as const:'platform' as const):undefined
      const v=vestibuleFor(plan,index,p,taken,blocks);this.vestibules.push(v)
      for(const b of v.boxes)solid(b.x,b.y,b.z,b.w,b.h,b.d,b.col,b.yaw)
      const s=signs.portal(p.toLine,p.zone==='paid',way),sp=signPlaque(s.ja,s.en,s.accent,2.6,.58,keep)
      if(v.sign){const a=v.sign.arrow,w=signPlaque(a==='←'?a+' '+s.ja:a?s.ja+' '+a:s.ja,a==='←'?a+' '+s.en:a?s.en+' '+a:s.en,s.accent,2.3,.52,keep)
        w.position.set(v.sign.x,v.sign.y,v.sign.z);w.rotation.y=v.sign.yaw;w.name='area-vestibule-sign';scene.add(w)}
      sp.position.set(p.x-p.ux*.02,p.y+2.75,p.z-p.uz*.02);sp.rotation.y=yaw+Math.PI;sp.name='area-portal-sign';scene.add(sp)
    }
    // ---- Direction boards: over each platform stair mouth (line, direction), each exit stair mouth (its number).
    for(const [face,t] of Object.entries(plan.stairTops)){
      const s=signs.face(face),yaw=Math.atan2(t.ux,t.uz)+Math.PI,p=signPlaque(s.ja,s.en,s.accent,2.3,.52,keep)
      p.position.set(t.x-t.ux*.5,t.y+2.6,t.z-t.uz*.5);p.rotation.y=yaw;p.name='area-stair-sign';scene.add(p)
    }
    for(const r of plan.runs)if(r.kind==='landing'&&r.to.startsWith('F:')){
      const e=complex.exit(r.to.slice(2));if(!e)continue
      const s=signs.exit(e),ux=(r.b.x-r.a.x)/(Math.hypot(r.b.x-r.a.x,r.b.z-r.a.z)||1),uz=(r.b.z-r.a.z)/(Math.hypot(r.b.x-r.a.x,r.b.z-r.a.z)||1)
      const p=signPlaque(s.ja,s.en,s.accent,2.3,.52,keep);p.position.set(r.b.x-ux*.6,r.b.y+2.6,r.b.z-uz*.6);p.rotation.y=Math.atan2(ux,uz)+Math.PI;p.name='area-exit-foot-sign';scene.add(p)
    }
    // At each line's unpaid concourse: boards to the exits leaving it, grouped by the way their corridor leaves.
    // p55 (新橋 B1 改札外: two boards of neighbouring ways met at a corner, each through the other's text): every board
    // hung so far is kept, and a board goes at the first place out along its way where it clashes with none of them and
    // its centre hangs over the floor of its concourse; where there is none it is left out (boardsLeftOut).
    // p57 (QA 銀座 from a 日比谷線 train: 「出口 B10 →」 showed across the 日比谷線 gate sign, seen through the gate): nor
    // where, read from in front of it or of any board hung before it, the one stands across the other on the view
    // (boardsHide). The places tried, best first (EXIT_BOARD_SPOTS): 4.2 m out, then further along the way (to 15 m),
    // then nearer, then 0.8 m to a side, then hung 0.25 m lower, then a narrower 1.9 m board. The exits of a way go on as
    // many boards as their numbers need, two side by side to a row (exitBoardRows). The rows of a concourse with the
    // fewest places go first.
    const meets=(o:Hung,q:Hung)=>boardsClash(o,q)||boardsHide(o,q,this.sight)
    /** Move a sign clear of `others` (SIGN_TRIES, the first clear one): false where none is (it stays). */
    const settle=(b:T.Mesh,others:readonly Hung[],meet=meets)=>{
      const h=hungOf(b),ux=Math.cos(h.yaw),uz=-Math.sin(h.yaw),nx=Math.sin(h.yaw),nz=Math.cos(h.yaw),sign=b.userData.sign
      const near=others.filter(o=>Math.hypot(o.x-h.x,o.z-h.z)<24)
      return SIGN_TRIES.some(t=>{
        const w=t.w&&t.w<h.w?t.w:h.w,c:Hung={...h,x:h.x+ux*t.s+nx*t.n,z:h.z+uz*t.s+nz*t.n,y:h.y+t.y,w}
        if(sign&&w<h.w&&boardFit(sign,w)<SIGN_FIT||near.some(o=>meet(o,c)))return false
        if(t.n&&this.sight.floor(c.x,c.z,c.y-2.6)===undefined)return false
        b.position.set(c.x,c.y,c.z);b.scale.x*=w/h.w;return true
      })
    }
    /** One board naming the ways of two signs (mergedSign), hung from the top of `a` where `a` is: where the names read
     * narrower than SIGN_FIT on one row, on two rows (p57). */
    const mergeSigns=(a:T.Mesh,b:T.Mesh)=>{
      const sa=a.userData.sign,sb=b.userData.sign
      const parts=[...(sa.parts??[sa]),...(sb.parts??[sb])],t=mergedSign(parts),base=sa.base??sa
      const accent=parts.every(p=>p.accent===parts[0].accent)?parts[0].accent:'#6d7b84',top=a.position.y+(sa.top??sa.height/2)
      const half=Math.ceil(parts.length/2),rows=[mergedSign(parts.slice(0,half)),mergedSign(parts.slice(half))]
      const two=signFit(t.ja,t.en,base.width,base.height)<SIGN_FIT&&parts.length>1
      const m=two?signRows(rows,accent,base.width,keep):signPlaque(t.ja,t.en,accent,base.width,base.height,keep)
      Object.assign(m.userData.sign,{parts,base,top:two?SIGN_ROW:base.height/2})
      m.position.copy(a.position);m.position.y=top-(two?SIGN_ROW:base.height/2);m.rotation.copy(a.rotation);m.scale.copy(a.scale);m.name=a.name
      return m
    }
    // ---- p57: the signs hung so far (gates, doorways, stair mouths, exit stair feet) read on their own.
    // Signs that face the same way (within 30°) and touch (boardsClash) share one board naming all their ways
    // (mergedSign): two doorways on one spot (銀座 from a 日比谷線 train: the passage doorway off the 日比谷線 unpaid
    // concourse on the exit B2 doorway pair's door, p55), the transfer doorways of lines sharing one gate point (東京 JR:
    // where their names read narrower than SIGN_FIT on one row, on a board of two rows hung from the same top). A sign
    // that, read from in front of it or of another, stands across the other on the view (boardsHide) or touches it
    // (boardsClash) is moved (SIGN_TRIES); where none of these is clear it stays (or takes the first move touching none),
    // and is named in boardsCrowded.
    {
      let fixed=scene.children.filter(isPlaque) as T.Mesh[]
      for(let merged=true;merged;){
        merged=false
        for(let i=0;i<fixed.length&&!merged;i++)for(let j=i+1;j<fixed.length&&!merged;j++){
          const a=fixed[i],b=fixed[j],ha=hungOf(a),hb=hungOf(b),sa=a.userData.sign,sb=b.userData.sign
          if(!sa||!sb||Math.cos(ha.yaw-hb.yaw)<Math.cos(Math.PI/6)||!boardsClash(ha,hb))continue
          const m=mergeSigns(a,b)
          scene.remove(a,b);scene.add(m);fixed=fixed.map(o=>o===a?m:o).filter(o=>o!==b);merged=true
        }
      }
      for(const b of fixed){
        const h=hungOf(b);if(!fixed.some(o=>o!==b&&meets(hungOf(o),h)))continue
        // (Where no move is clear of the others on the view, at least one that touches none of them, if it touches one.)
        const others=fixed.filter(o=>o!==b).map(hungOf)
        if(!settle(b,others)&&others.some(o=>boardsClash(o,h)))settle(b,others,boardsClash)
      }
    }
    const before=scene.children.filter(isPlaque) as T.Mesh[],hung:Hung[]=before.map(hungOf)
    const overFloor=(x:number,z:number,y:number)=>index.at(x,z).some(o=>o.s.kind==='floor'&&Math.abs(o.h-y)<.05)
    const free=(by:readonly Hung[],b:Hung)=>!by.some(o=>boardsClash(o,b)||boardsHide(o,b,this.sight))
    for(const line of complex.lines){
      const U=plan.nodes['U:'+line];if(!U)continue
      const ways=new Map<number,RealExit[]>()
      for(const r of plan.runs)if(r.kind==='corridor'&&r.from==='U:'+line&&r.role&&'exit' in r.role){
        const e=complex.exit(r.role.exit);if(!e)continue
        const ang=Math.round(Math.atan2(r.b.z-r.a.z,r.b.x-r.a.x)/(Math.PI/6)),l=ways.get(ang)??[];l.push(e);ways.set(ang,l)
      }
      const jobs=[...ways].sort((a,b)=>a[0]-b[0]).flatMap(([ang,list])=>{
        const t=ang*Math.PI/6,ux=Math.cos(t),uz=Math.sin(t),yaw=Math.atan2(ux,uz)+Math.PI
        // (A way whose exits need more than one row of boards: its unnumbered exits named by side only, p58, where that
        // takes fewer boards or, p62, fewer rows.)
        let rows=exitBoardRows(list.map(e=>e.label))
        if(rows.length>1){const short=exitBoardRows([...new Set(list.map(exitBoardLabel))]);if(short.flat().length<rows.flat().length||short.length<rows.length)rows=short}
        return rows.map(labels=>{
          const text=(l:string,w:number)=>signFit('出口 '+l+' →','Exit '+l+' →',w,.52),widest=labels.length>1?2.1:2.6
          const spots=(labels.length>1?EXIT_PAIR_SPOTS:EXIT_BOARD_SPOTS).map(o=>o.boards.map(q=>({x:U.x+ux*o.d-uz*q.s,y:U.y+o.y,z:U.z+uz*o.d+ux*q.s,yaw,w:q.w,h:.52})))
            .filter(row=>row.every((b,i)=>text(labels[i],b.w)>=Math.min(EXIT_BOARD_FIT*.8,text(labels[i],widest)-1e-9)&&!clear.blocks(b.x,b.y,b.z,b.w,b.h,.02,yaw-Math.PI)&&overFloor(b.x,b.z,U.y)))
          return {labels,spots}
        })
      }).sort((a,b)=>a.spots.length-b.spots.length)
      const known=new Map<Hung,boolean>(),clearOfHung=(b:Hung)=>{let v=known.get(b);if(v===undefined)known.set(b,v=free(hung,b));return v}
      // Each row at the first of its places clear of the boards hung so far; where one is left with none, the
      // concourse is tried again with the rows left out going first (up to 6 times; the try leaving out fewest kept).
      let best:{placed:{labels:string;spot:Hung}[];left:typeof jobs}|undefined,order=jobs
      for(let k=0;k<6;k++){
        const mine:Hung[]=[],placed:{labels:string;spot:Hung}[]=[],left:typeof jobs=[]
        for(const j of order){
          const row=j.spots.find(r=>r.every(b=>clearOfHung(b)&&free(mine,b)))
          if(row){mine.push(...row);row.forEach((spot,i)=>placed.push({labels:j.labels[i],spot}))}else left.push(j)
        }
        if(!best||left.length<best.left.length)best={placed,left}
        if(!left.length)break
        order=[...left,...order.filter(j=>!left.includes(j))]
      }
      const crowded:{labels:string;spot:Hung}[]=[]
      for(const {spot} of best!.placed)hung.push(spot)
      // Where a row has no such place: one where a single sign hung before it is in the way and can move clear of it and
      // of the rest (settle); else its first place touching no board (p55's rule) all the same, named in boardsCrowded;
      // only where there is none of those either is it left out.
      for(const j of best!.left){
        // First a place where one sign hung before (not an exit board) stands in the way and can itself move clear.
        let moved:Hung[]|undefined
        for(const r of j.spots.slice(0,30)){
          const by=before.filter((_,i)=>r.some(b=>meets(hung[i],b)));if(by.length!==1)continue
          const i=before.indexOf(by[0]),rest=hung.filter((_,k)=>k!==i)
          if(r.some(b=>!free(rest,b)))continue
          if(settle(by[0],[...rest,...r])){hung[i]=hungOf(by[0]);known.clear();moved=r;break}
        }
        if(moved){hung.push(...moved);moved.forEach((spot,i)=>best!.placed.push({labels:j.labels[i],spot}));continue}
        const row=j.spots.find(r=>r.every(b=>!hung.some(o=>boardsClash(o,b))))
        if(!row){this.boardsLeftOut.push(...j.labels.map(l=>line+': '+l));continue}
        row.forEach((spot,i)=>{hung.push(spot);crowded.push({labels:j.labels[i],spot})})
      }
      for(const {labels,spot} of [...best!.placed,...crowded]){
        const p=signPlaque('出口 '+labels+' →','Exit '+labels+' →','#d8a23a',spot.w,.52,keep);p.position.set(spot.x,spot.y,spot.z);p.rotation.y=spot.yaw;p.name='area-exit-board';scene.add(p)
      }
    }
    // ---- p58: every board of the area read on its own (QA p57: 東京, 上野, 赤坂見附, 大手町 from a 三田線 train and 新宿
    // still had boards across each other, boardsCrowded). Once all are hung, each board that still meets another
    // (boardsClash or boardsHide, the same sight check) is, in turn, the first of these that leaves it clear of every
    // other board: moved, the smallest move first (REPAIR_MOVES: along its face, out toward its readers or back from
    // them, a little higher or lower, narrower); shared with one it meets that faces the same way (within 30°) on one
    // board (signs of ways that end the same named together, mergedSign; two exit boards, or a doorway's way and an exit
    // board, as two rows); the two moved together where they meet only each other (pairMove); moved where it meets the
    // one and at most one other, those then moved (moveBoth); in a second run, also an exit board shared with another
    // exit board of its way that it does not meet (stacked as two rows where that one hangs). Where a round clears
    // none, a round only lessens the crossings; then clearing again (`rounds`). Nothing here changes a gate, a doorway,
    // a fence or a walk: only where the boards hang and how they are lettered.
    {
      let all=scene.children.filter(isPlaque) as T.Mesh[]
      const H=new Map<T.Mesh,Hung>(all.map(m=>[m,hungOf(m)]))
      const floorOf=new Map<T.Mesh,number>()
      for(const m of all){const h=H.get(m)!;floorOf.set(m,this.sight.floor(h.x,h.z,h.y-2.6)??h.y-2.6)}
      const close=(a:Hung,b:Hung)=>Math.abs(a.y-b.y)<1.5&&Math.hypot(a.x-b.x,a.z-b.z)<24
      const hits=(m:T.Mesh,h:Hung,skip?:T.Mesh)=>all.filter(o=>o!==m&&o!==skip&&close(H.get(o)!,h)&&meets(H.get(o)!,h))
      /** Whether `h` (a place for `m`) meets any other board: those touching it looked for first. */
      let last:T.Mesh|undefined
      const any=(m:T.Mesh,h:Hung,skip?:T.Mesh)=>{
        // (The board that stood in the way of the last place tried is looked at first: most often it is again.)
        if(last&&last!==m&&last!==skip&&all.includes(last)){const o=H.get(last)!;if(close(o,h)&&meets(o,h))return true}
        const by=all.filter(o=>o!==m&&o!==skip&&close(H.get(o)!,h))
        last=by.find(o=>boardsClash(H.get(o)!,h))??by.find(o=>boardsHide(H.get(o)!,h,this.sight))
        return !!last
      }
      /** A place for a board on its own level: over its floor, its ends not through a wall of the area (unless they were
       * where it hung, `was`), its bottom at least 1.95 m and its top at most AREA.ceiling − 0.16 m over that floor (the
       * ceiling lights hang 2.96–3.0 m; a board already higher may stay as high). */
      const fits=(m:T.Mesh,c:Hung,was:Hung)=>{
        const f=floorOf.get(m)!,g=this.sight.floor(c.x,c.z,f)
        if(g===undefined||Math.abs(g-f)>.05)return false
        if(c.y-c.h/2<f+1.95-1e-6||(c.y+c.h/2>f+AREA.ceiling-.16+1e-6&&c.y>was.y+1e-6))return false
        const mid={x:c.x,y:f+2.5,z:c.z},from={x:was.x,y:f+2.5,z:was.z}
        if(this.sight.blocked?.(from,mid))return false
        // (Its ends through a wall only where they were as it hung.)
        const through=(b:Hung)=>{const o={x:b.x,y:f+2.5,z:b.z};return boardEnds({...b,w:b.w-.3}).some(([x,z])=>this.sight.blocked?.(o,{x,y:f+2.5,z}))}
        return !through(c)||through(was)
      }
      const kind=(m:T.Mesh):keyof typeof REPAIR_MOVES=>m.userData.kind??(m.name==='area-exit-board'?'exit':m.name==='area-gate-sign'?'gate':m.name==='area-vestibule-sign'?'wall':'mouth')
      /** The places of REPAIR_MOVES for `m` that fit (smallest move first). */
      function*places(m:T.Mesh){
        const h=H.get(m)!,sign=m.userData.sign,ux=Math.cos(h.yaw),uz=-Math.sin(h.yaw),nx=Math.sin(h.yaw),nz=Math.cos(h.yaw)
        for(const t of REPAIR_MOVES[kind(m)]){
          const w=t.w&&t.w<h.w?t.w:h.w;if(t.w&&w===h.w)continue
          if(sign&&w<h.w&&boardFit(sign,w)<SIGN_FIT)continue
          const c:Hung={...h,x:h.x+ux*t.s+nx*t.n,z:h.z+uz*t.s+nz*t.n,y:h.y+t.y,w}
          if(fits(m,c,h))yield c
        }
      }
      const put=(m:T.Mesh,c:Hung)=>{const h=H.get(m)!;m.position.set(c.x,c.y,c.z);m.scale.x*=c.w/h.w;H.set(m,c)}
      /** `m` at the first of its places (up to `limit` of them, 900 at most) clear of every other board. */
      const move=(m:T.Mesh,limit=900)=>{let n=0;for(const c of places(m)){if(!any(m,c)){put(m,c);return true}if(++n>=limit)break}return false}
      /** `m` moved where it meets `o` and at most one other board, and those then moved clear of every board (the first
       * 30 such places of `m`, the first 200 of each). */
      const moveBoth=(m:T.Mesh,o:T.Mesh)=>{
        const was=H.get(m)!;let n=0
        for(const c of places(m)){
          const by=hits(m,c);if(!by.includes(o)&&by.length||by.length>2)continue
          // (Each board then in its way moved clear in turn: two at most.)
          put(m,c);const back=by.map(q=>[q,H.get(q)!] as const)
          if(by.every(q=>move(q,200)))return true
          for(const [q,h] of back)put(q,h)
          put(m,was);if(++n>=30)break
        }
        return false
      }
      /** One board for `a` and `b` (facing the same way), hung where `a` is or `b` is, or moved from there; none where
       * neither is clear (or, `lessen`, where it meets as many boards as the two did). */
      const share=(a:T.Mesh,b:T.Mesh,lessen=false)=>{
        const sa=a.userData.sign,sb=b.userData.sign,ha=H.get(a)!,hb=H.get(b)!
        if(!sa||!sb||Math.cos(ha.yaw-hb.yaw)<Math.cos(Math.PI/6)-1e-6||Math.hypot(ha.x-hb.x,ha.z-hb.z)>(kind(a)==="exit"?8:3.5))return false
        const ka=kind(a),kb=kind(b)
        if(ka==='wall'||kb==='wall'||ka==='exit'&&kb==='gate'||ka==='gate'&&kb==='exit')return false
        const exit=ka==='exit'||kb==='exit'
        // (What the two meet, other than each other, as they hang.)
        const before=lessen?new Set([...hits(a,ha),...hits(b,hb)].filter(q=>q!==a&&q!==b)).size:0
        const made:T.Mesh[]=[]
        if(exit){
          // Two exit boards (of one way, or of two ways 30° apart), or an exit board and a doorway's or a stair mouth's
          // sign facing the same way (within 30°): one board of two rows (each row its own accent), its top where the
          // sign's was, or 2.94 m over the floor where an exit board was; as wide as the wider of the two, else as the
          // narrower (where its rows read there).
          const row=(q:{ja:string;en:string;accent:string;rows?:{ja:string;en:string;accent?:string}[]})=>q.rows??[{ja:q.ja,en:q.en,accent:q.accent}]
          const rows=ka==='exit'&&kb!=='exit'?[...row(sb),...row(sa)]:[...row(sa),...row(sb)]
          if(rows.length>2)return false
          const least=Math.min(SIGN_FIT,boardFit(sa,ha.w),boardFit(sb,hb.w))-1e-9
          for(const w of new Set([Math.max(ha.w,hb.w),Math.min(ha.w,hb.w)]))if(boardFit({ja:'',en:'',height:SIGN_ROW*rows.length,rows},w)>=least){
            const m=signRows(rows,'#d8a23a',w,keep);m.name='area-exit-board';made.push(m)
          }
        }else{
          const m=mergeSigns(a,b)
          if(boardFit(m.userData.sign,hungOf(m).w)>=SIGN_FIT-1e-9)made.push(m)
        }
        for(const m of made)for(const [o,ho] of [[a,ha],[b,hb]] as const){
          m.rotation.copy(o.rotation);m.scale.x=1
          const f=floorOf.get(o)!,top=kind(o)==='exit'?f+2.94:ho.y+(o.userData.sign.top??o.userData.sign.height/2)
          m.userData.kind=kind(o)
          m.position.set(ho.x,top-hungOf(m).h/2,ho.z);floorOf.set(m,f);H.set(m,hungOf(m))
          const h=H.get(m)!
          all=all.filter(q=>q!==a&&q!==b);all.push(m)
          if(fits(m,h,ho)&&(lessen?hits(m,h).length<before:!any(m,h))||!lessen&&(move(m,300)||fits(m,h,ho)&&pairWith(m))){scene.remove(a,b);scene.add(m);return true}
          all=all.filter(q=>q!==m);all.push(a,b)
        }
        return false
      }
      /** Two boards that meet only each other: each at one of its places (or where it is) clear of every other board
       * (the first 400 of each), the two clear of each other, the least moved first. */
      const pairMove=(a:T.Mesh,b:T.Mesh)=>{
        const own=(m:T.Mesh,o:T.Mesh)=>{const out:Hung[]=[],h=H.get(m)!;if(!any(m,h,o))out.push(h);for(const c of places(m)){if(!any(m,c,o))out.push(c);if(out.length>=400)break}return out}
        const A=own(a,b);if(!A.length)return false
        const B=own(b,a)
        for(let k=0;k<A.length+B.length;k++)for(let i=Math.max(0,k-B.length+1);i<=Math.min(k,A.length-1);i++){
          const pa=A[i],pb=B[k-i];if(meets(pa,pb))continue
          put(a,pa);put(b,pb);return true
        }
        return false
      }
      /** `m` where it meets one board only, the two then moved clear of each other and of the rest (pairMove). */
      const pairWith=(m:T.Mesh)=>{const by=hits(m,H.get(m)!);return by.length===1&&pairMove(m,by[0])}
      /** `m` at the first of its places (up to 300) meeting fewer boards than it does as hung, the fewest found. */
      const fewer=(m:T.Mesh)=>{
        let best:Hung|undefined,most=hits(m,H.get(m)!).length,k=0
        for(const c of places(m)){const n=hits(m,c).length;if(n<most){most=n;best=c;if(!n)break}if(++k>=300)break}
        if(best)put(m,best);return !!best
      }
      // (A board tried in vain is tried again only once a board within 25 m of it has moved or been shared since.)
      const tried=new Map<T.Mesh,number>(),moved:{x:number;z:number}[]=[]
      const stale=(m:T.Mesh)=>{const k=tried.get(m);if(k===undefined)return false;const h=H.get(m)!;return !moved.slice(k).some(p=>Math.hypot(p.x-h.x,p.z-h.z)<25)}
      /** The rounds (14 at most): where one clears none, a round that only lessens, each board still crowded moved where
       * it meets fewer boards or shared with one it meets where the shared board meets fewer than the two did (each such
       * step leaves fewer pairs meeting in the area, so the rounds end), then clearing again. The rounds, the crowded boards taken most crossed first (`order` 0), least first (1), or in the order hung (2);
       * with `stack`, an exit board may also be stacked over another exit board of its way that it does not meet. */
      const rounds=(order:number,stack:boolean)=>{
        let lessen=false
        for(let round=0;round<14;round++){
          const crowded=all.map((m,i)=>({m,i,n:hits(m,H.get(m)!).length})).filter(q=>q.n).sort((p,q)=>order===0?q.n-p.n:order===1?p.n-q.n:p.i-q.i).map(q=>q.m)
          if(!crowded.length)break
          let changed=false
          for(const m of crowded){
            if(!all.includes(m)||!lessen&&stale(m))continue
            const by=hits(m,H.get(m)!);if(!by.length)continue
            const h=H.get(m)!
            if(lessen?fewer(m)||by.some(o=>share(m,o,true)):move(m)||by.some(o=>share(m,o))||by.length===1&&pairMove(m,by[0])||by.length<=2&&by.some(o=>moveBoth(m,o))||stack&&kind(m)==='exit'&&all.some(o=>o!==m&&!by.includes(o)&&kind(o)==='exit'&&share(m,o))){changed=true;moved.push({x:h.x,z:h.z});tried.delete(m)}
            else if(!lessen)tried.set(m,moved.length)
          }
          if(!changed&&lessen)break
          lessen=!changed
        }
      }
      // Where boards are still crowded after the rounds, they are run again from the boards as first hung: with exit
      // boards stacked, then in other orders (four runs at most); the run leaving the fewest crowded is kept.
      type State={m:T.Mesh;p:T.Vector3;s:number}[]
      const state=():State=>all.map(m=>({m,p:m.position.clone(),s:m.scale.x}))
      const restore=(st:State)=>{
        for(const m of scene.children.filter(isPlaque))scene.remove(m)
        for(const {m,p,s} of st){m.position.copy(p);m.scale.x=s;scene.add(m)}
        all=st.map(q=>q.m);H.clear();for(const m of all)H.set(m,hungOf(m))
      }
      const first=state();let best:State|undefined,fewest=Infinity
      for(const [k,[order,stack]] of ([[0,false],[0,true],[1,false],[2,true]] as const).entries()){
        if(k)restore(first)
        tried.clear();moved.length=0;last=undefined
        rounds(order,stack)
        const n=all.filter(m=>hits(m,H.get(m)!).length).length
        if(n<fewest){fewest=n;best=state()}
        if(!n)break
      }
      if(best&&fewest>0)restore(best)
      // p62 (QA p60, 銀座 「出口 B10 →」: its right end hung 0.14 m from the corridor's side wall, by a corner; from a 丸ノ内線
      // train that end hung behind the corner): an exit board too near the solid boxes drawn so far (boardNearSolid:
      // within EXIT_BOARD_WALL_GAP of one, or an end hidden behind one from straight in front) is slid along its face
      // (0.05 m steps, up to 0.7 m), else also moved along its way (0.3 m steps, up to 1.2 m, toward its readers
      // first), the least move first, to the first place that is not, fits (over its floor, not through a wall) and
      // meets no other board. Its width and lettering stay. Where there is none it stays, named in boardsAtWall.
      {
        const boxes=new SolidBoxes([...buckets.values()].flat())
        const tight=(m:T.Mesh,h:Hung)=>boardNearSolid(h,boxes,(x,z)=>this.sight.floor(x,z,floorOf.get(m)!))
        const tries=[0,.3,-.3,.6,-.6,.9,-.9,1.2,-1.2].flatMap(n=>Array.from({length:29},(_,i)=>(i-14)*.05).map(s=>({n,s:Math.round(s*100)/100})))
          .filter(t=>t.n||t.s).sort((p,q)=>Math.abs(p.n)+1.5*Math.abs(p.s)-Math.abs(q.n)-1.5*Math.abs(q.s))
        for(const m of all){
          if(m.name!=='area-exit-board')continue
          const h=H.get(m)!;if(!tight(m,h))continue
          const ux=Math.cos(h.yaw),uz=-Math.sin(h.yaw),nx=Math.sin(h.yaw),nz=Math.cos(h.yaw)
          const to=tries.map(t=>({...h,x:h.x+ux*t.s+nx*t.n,z:h.z+uz*t.s+nz*t.n})).find(c=>fits(m,c,h)&&!tight(m,c)&&!any(m,c))
          if(to)put(m,to);else this.boardsAtWall.push(m.userData.sign?.ja.replace('\n',' / ')??m.name)
        }
      }
    }
    // The signs that, as hung, still meet another on the view (boardsCrowded; userData.crowded).
    {
      const all=scene.children.filter(isPlaque) as T.Mesh[],hs=all.map(hungOf)
      for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++)if(meets(hs[i],hs[j]))all[i].userData.crowded=all[j].userData.crowded=true
      for(const m of all)if(m.userData.crowded)this.boardsCrowded.push(m.userData.sign?.ja.replace('\n',' / ')??m.name)
    }
    // ---- Ceiling lights along every level corridor, and the gold guide line on its floor.
    for(const r of plan.runs){
      if(r.kind!=='corridor')continue
      const dx=r.b.x-r.a.x,dz=r.b.z-r.a.z,l=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz)
      for(let k=2;k<l-1;k+=5){const f=k/l;box(r.a.x+dx*f,r.a.y+AREA.ceiling-.12,r.a.z+dz*f,.22,.04,1.5,0xfffae2,yaw)}
    }
    // ---- Street openings: provisional headhouse (no map data yet) until upgrade() brings the street.
    for(const [key,c] of this.climbs){const e=complex.exit(key);if(e)this.top(key,c,this.provisional(e),false)}
    const lit=outdoorLight(light)
    for(let i=0;i<2;i++){const s=new T.SpotLight(lit.spot.color,0,30,.75,.7,1.1);scene.add(s,s.target);this.spots.push(s)}
    // ---- Props on the corridor walls (posters, hydrant and AED cabinets, departure frames: concourse-props.ts).
    const runs=plan.runs.filter(r=>r.kind==='corridor'&&Math.hypot(r.b.x-r.a.x,r.b.z-r.a.z)>=3).map(r=>({a:r.a,b:r.b,width:4.4}))
    const readers=plan.gates.map(g=>({x:g.x,y:g.y,z:g.z,ux:g.ux,uz:g.uz}))
    const places=placeProps(runs,readers,(x,y,z,w,h,d,yaw)=>clear.blocks(x,y,z,w,h,d,yaw)||this.offWall(x,y,z,w,d,yaw),solidTest([...buckets.values()].flat()))
    this.props=places.length;this.propPlaces=places
    // ---- Ticket machines by the gates (p65), clear of the props just placed and of every box drawn so far.
    const propBoxes=places.map(p=>{const [w,,d]=propSize[p.name],[lo,hi]=propSpan(p.name);return {x:p.x,y:p.y+(hi-lo)/2,z:p.z,w,h:lo+hi,d,yaw:p.yaw}})
    const machineLines=[...opts.machines??[]]
    this.machinePlaces=machineLines.length?placeAreaMachines(plan,index,machineLines,propBoxes,solidTest([...buckets.values()].flat())):[]
    void drawProps(scene,places,false,propInfo({path:plan.gates.map(g=>g.node),complex})).then(d=>{if(this.disposed)d.forEach(x=>x.dispose());else{this.extra.push(...d.map(m=>({m:m as T.Material})));this.propsDrawn=true}})
    const merged=mergeBuckets(scene,buckets,keep,'area-');this.geom=merged.geom;this.mats=[...merged.mats.values()];this.inst=merged.inst
    this.buildMs=performance.now()-t0
  }
  /** A wall-mounted box with no wall behind it (a junction's opening): no level floor edge within 0.5 m of its back. */
  private offWall(bx:number,y:number,bz:number,_w:number,d:number,_yaw:number){
    for(const w of this.plan.walls){
      if(w.kind!=='wall'||Math.abs(w.y-(y-1.2))>2.2)continue
      const [ax,az]=w.a,[cx,cz]=w.b,l=Math.hypot(cx-ax,cz-az)||1,t=((bx-ax)*(cx-ax)+(bz-az)*(cz-az))/(l*l)
      if(t<-.05||t>1.05)continue
      const off=Math.abs((bx-ax)*(cz-az)-(bz-az)*(cx-ax))/l
      if(off<d/2+.6)return false
    }
    return true
  }
  private provisional(e:RealExit):StreetInput{
    const t=this.plan.exitTops[e.key],inward:[number,number]=t?[t.ux,t.uz]:[1,0],rises=!staysBelow(e)&&(t?this.plan.nodes['F:'+e.key]?.y??0:0)<0
    const h=provisionalHouse(e,inward,rises)
    return {houses:[{exit:e,house:h,style:styleFor(e,h,rises,this.signs.code(e),undefined),label:this.signs.exitLabel(e)}],ways:[],buildings:[],path:[[e.x,e.z]]}
  }
  /** Parts of the street that would stand where people walk: probes along the exit's stair and just outside. */
  private skipFor(c:Climb){
    const probes:{x:number;y:number;z:number}[]=[],run=Math.hypot(c.a.x-c.b.x,c.a.z-c.b.z)
    for(let d=0;d<=run+.01;d+=.4){const f=d/(run||1),x=c.b.x+(c.a.x-c.b.x)*f,z=c.b.z+(c.a.z-c.b.z)*f,y=c.b.y+(c.a.y-c.b.y)*f;for(const h of [.25,1.2,2.1])probes.push({x,y:y+h,z})}
    for(let u=.4;u<2.2;u+=.4)for(const h of [.25,1.2,2.1])probes.push({x:c.b.x-c.ux*u,y:h,z:c.b.z-c.uz*u})
    return (p:Part)=>probes.some(q=>{const dx=q.x-p.x,dz=q.z-p.z,s=Math.sin(p.yaw),co=Math.cos(p.yaw),lx=dx*co-dz*s,lz=dx*s+dz*co;return Math.abs(lx)<p.w/2+.15&&Math.abs(lz)<p.d/2+.15&&Math.abs(q.y-p.y)<p.h/2})
  }
  private top(key:string,c:Climb,street:StreetInput,full:boolean,ground:Ground=()=>0){
    const old=this.tops.get(key);if(old){old.group.removeFromParent();old.disposables.forEach(d=>d.dispose());old.mats.dispose()}
    // No terrain over the station's own floor where it is near street level (a concourse at the street).
    const cut=(x:number,z:number)=>this.index.at(x,z).some(o=>Math.abs(o.h)<1.2)
    // Nor any of the street inside the station, where the ground falls below its ceilings (p60, 上野).
    this.air??=stationAir(this.plan,this.vestibules)
    const {group,mats,disposables}=exitTopGroup(c,street,ground,this.light,this.skipFor(c),{...(full?{}:{radius:10,step:2}),sky:false,spot:false,cut,air:streetAir(this.air,c.b,[...this.climbs.values()].map(q=>q.b))})
    this.scene.add(group);this.tops.set(key,{group,mats,disposables,full})
  }
  /** Show the real street (map data, headhouse placed from it) at an exit top. `ground` is relative to the exit. */
  upgrade(key:string,street:StreetInput,ground:Ground){
    const c=this.climbs.get(key);if(!c||this.disposed)return false
    this.top(key,c,street,true,ground)
    // Keep the four nearest full streets; the others go back to their provisional top.
    const full=[...this.tops].filter(([,t])=>t.full).map(([k])=>k)
    if(full.length>4){const far=full.filter(k=>k!==key).sort((a,b)=>this.distance(b)-this.distance(a))[0];const e=this.complex.exit(far),fc=this.climbs.get(far);if(e&&fc)this.top(far,fc,this.provisional(e),false)}
    return true
  }
  private eye={x:0,y:0,z:0}
  private distance(key:string){const c=this.climbs.get(key);return c?Math.hypot(c.b.x-this.eye.x,c.b.z-this.eye.z):Infinity}
  /** Exits whose street opening is within `r` m of the walker, nearest first. */
  nearExits(r:number){return [...this.climbs.keys()].filter(k=>this.distance(k)<r).sort((a,b)=>this.distance(a)-this.distance(b))}
  /** Real shops in the station (inStation) on the walls of the area's level corridors within 12 m. Once. */
  addShops(shops:readonly Shop[]){
    if(this.shopped||!shops.length||this.disposed)return 0;this.shopped=true
    const segments=this.plan.runs.filter(r=>r.kind==='corridor').map(r=>({a:r.a,b:r.b,width:4.4}))
    const fronts=shops.map(q=>concourseFront(q,segments)).filter(f=>!!f)
    const group=new T.Group();group.name='concourse-shops'
    for(const d of drawFronts(group,fronts,{fog:true,skip:b=>this.clear.blocks(b.x,b.y,b.z,b.w,b.h,b.d,b.yaw)||shopOnMachine(this.machinePlaces,b)||this.offWall(b.x,b.y,b.z,b.w,Math.min(b.d,.3),b.yaw)}))this.extra.push({g:d instanceof T.BufferGeometry?d:undefined,m:d instanceof T.Material?d:undefined,t:d instanceof T.Texture?d:undefined})
    this.scene.add(group)
    return fronts.length
  }
  render(r:Painter,aspect:number,w:AreaWalker){
    this.eye={x:w.x,y:w.y,z:w.z}
    this.camera.aspect=aspect;this.camera.updateProjectionMatrix();this.camera.position.set(w.x,w.y+1.64,w.z)
    this.camera.rotation.set(this.pitch,this.yaw,0,'YXZ')
    // One sky dome (at the nearest street opening) and daylight down the two nearest openings.
    const near=this.nearExits(170)
    if(near.length){
      const c=this.climbs.get(near[0])!
      if(!this.sky){const d:{dispose():void}[]=[],g=skyDome(this.light,{x:0,y:0,z:0},170,d);this.scene.add(g);this.sky={group:g,dispose:d}}
      this.sky.group.position.set(c.b.x,0,c.b.z);this.sky.group.visible=true
    }else if(this.sky)this.sky.group.visible=false
    const lit=outdoorLight(this.light)
    this.spots.forEach((s,i)=>{
      const k=near[i],c=k?this.climbs.get(k):undefined
      if(!c||this.distance(k)>40){s.intensity=0;return}
      s.intensity=lit.spot.i;s.position.set(c.b.x-c.ux*.6,3.2,c.b.z-c.uz*.6);s.target.position.set(c.a.x,c.a.y,c.a.z);s.target.updateMatrixWorld()
    })
    r.setRenderTarget(null);r.render(this.scene,this.camera)
  }
  /** Triangles, draw calls and meshes of the scene (instances counted), and the build time. */
  stats():AreaStats{
    let triangles=0,drawCalls=0,meshes=0
    this.scene.traverse(o=>{
      const m=o as T.Mesh;if(!m.isMesh||!m.geometry)return
      const g=m.geometry,n=(g.index?g.index.count:g.getAttribute('position').count)/3,k=(m as T.InstancedMesh).isInstancedMesh?(m as T.InstancedMesh).count:1
      triangles+=n*k;drawCalls+=Array.isArray(m.material)?m.material.length:1;meshes++
    })
    return {triangles,drawCalls,meshes,buildMs:this.buildMs}
  }
  dispose(){
    this.disposed=true
    this.tops.forEach(t=>{t.disposables.forEach(d=>d.dispose());t.mats.dispose()});this.tops.clear()
    this.sky?.dispose.forEach(d=>d.dispose())
    this.extra.forEach(e=>{e.t?.dispose();e.m?.dispose();e.g?.dispose()});this.inst.forEach(m=>m.dispose());this.mats.forEach(m=>m.dispose());this.geom?.dispose()
    this.scene.clear()
  }
}
