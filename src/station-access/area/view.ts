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
import {drawProps,placeProps,propInfo,solidTest,type PropPlace} from '../concourse-props.ts'
import {concourseFront,drawFronts,type Shop} from '../shopfronts.ts'
import {finishMetres,finishTexture,worldUV} from '../../scene/passage-finishes.ts'
import {drawSlabs,exitTopGroup,flightBoxes,mergeBuckets,signPlaque,type Box,type Climb,type Keep,type Slab} from '../corridor-build.ts'
import {provisionalHouse,styleFor,type Ground} from '../exit-street.ts'
import type {Light,StreetInput,HouseMaterials} from '../exit-scene.ts'
import {outdoorLight,skyDome} from '../exit-scene.ts'
import type {Part} from '../headhouse-parts.ts'
import type {Complex} from '../complex.ts'
import {staysBelow} from '../complex.ts'
import type {RealExit} from '../exits.ts'
import {AREA,hull,subtractPoly,shaftPoly,type AreaPlan,type XZ} from './plan.ts'
import {AreaIndex,type AreaWalker} from './walker.ts'
import {vestibuleFor,type VBlock,type Vestibule} from './vestibule.ts'
import type {Sign} from '../guided-view.ts'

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
/** Distances (m) out from an unpaid concourse node along its way tried for an exit board, in order (p55). */
const EXIT_BOARD_AT=[4.2,5.4,6.6,7.8,3.4]
/** A sign plaque (corridor-build.ts signPlaque: a plane with its canvas text). */
export const isPlaque=(o:T.Object3D):o is T.Mesh=>(o as T.Mesh).isMesh&&(o as T.Mesh).geometry?.type==='PlaneGeometry'&&!!((o as T.Mesh).material as T.MeshBasicMaterial)?.map?.isTexture&&((o as T.Mesh).material as T.MeshBasicMaterial).map instanceof T.CanvasTexture
export const hungOf=(o:T.Mesh):Hung=>{const g=(o.geometry as T.PlaneGeometry).parameters;return {x:o.position.x,y:o.position.y,z:o.position.z,yaw:o.rotation.y,w:g.width,h:g.height}}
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
  private shopped=false
  private complex:Complex;private signs:AreaSigns
  /** Exit boards of the unpaid concourses with no place clear of the other boards (line: exits), p55. */
  readonly boardsLeftOut:string[]=[]
  /** What each doorway shows beyond its door line (area/vestibule.ts), in plan.portals order. */
  readonly vestibules:Vestibule[]=[]
  /** Concourse props placed (drawn once their models load). */
  props=0
  /** Where they stand: placed with the scene, synchronously, from the plan alone (the same for every build of a plan). */
  readonly propPlaces:readonly PropPlace[]
  /** Their models are in (or left out where one did not load): drawProps has finished. */
  propsDrawn=false
  readonly buildMs:number
  constructor(plan:AreaPlan,complex:Complex,signs:AreaSigns,light:Light='day',index=new AreaIndex(plan)){
    const t0=performance.now()
    this.plan=plan;this.index=index;this.light=light;this.complex=complex;this.signs=signs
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
      solid(mx,w.y+1.5,mz,AREA.wallThick,3.6,l+.14,0xd5d1c5,yaw)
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
      const s=signs.exit(e),p=signPlaque(s.ja,s.en,s.accent,2.3,.52,keep);p.position.set(t.x+t.ux*.4,t.y+2.6,t.z+t.uz*.4);p.rotation.y=yaw;scene.add(p)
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
      for(const side of [-1,1]){const p=signPlaque(s.ja,s.en,s.accent,2.3,.52,keep);p.position.set(g.x+g.ux*side*1.6,g.y+2.45,g.z+g.uz*side*1.6);p.rotation.y=yaw+(side<0?0:Math.PI);scene.add(p)}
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
      sp.position.set(p.x-p.ux*.02,p.y+2.75,p.z-p.uz*.02);sp.rotation.y=yaw+Math.PI;scene.add(sp)
    }
    // ---- Direction boards: over each platform stair mouth (line, direction), each exit stair mouth (its number).
    for(const [face,t] of Object.entries(plan.stairTops)){
      const s=signs.face(face),yaw=Math.atan2(t.ux,t.uz)+Math.PI,p=signPlaque(s.ja,s.en,s.accent,2.3,.52,keep)
      p.position.set(t.x-t.ux*.5,t.y+2.6,t.z-t.uz*.5);p.rotation.y=yaw;scene.add(p)
    }
    for(const r of plan.runs)if(r.kind==='landing'&&r.to.startsWith('F:')){
      const e=complex.exit(r.to.slice(2));if(!e)continue
      const s=signs.exit(e),ux=(r.b.x-r.a.x)/(Math.hypot(r.b.x-r.a.x,r.b.z-r.a.z)||1),uz=(r.b.z-r.a.z)/(Math.hypot(r.b.x-r.a.x,r.b.z-r.a.z)||1)
      const p=signPlaque(s.ja,s.en,s.accent,2.3,.52,keep);p.position.set(r.b.x-ux*.6,r.b.y+2.6,r.b.z-uz*.6);p.rotation.y=Math.atan2(ux,uz)+Math.PI;scene.add(p)
    }
    // At each line's unpaid concourse: boards to the exits leaving it, grouped by the way their corridor leaves.
    // p55 (新橋 B1 改札外: two boards of neighbouring ways met at a corner, each through the other's text): every board
    // hung so far is kept, and a board goes at the first distance out along its way (4.2 m, then further, then nearer)
    // where it clashes with none of them and its centre hangs over the floor of its concourse; where there is none it is
    // left out (boardsLeftOut).
    const hung:Hung[]=[]
    for(const o of scene.children)if(isPlaque(o))hung.push(hungOf(o))
    const overFloor=(x:number,z:number,y:number)=>index.at(x,z).some(o=>o.s.kind==='floor'&&Math.abs(o.h-y)<.05)
    for(const line of complex.lines){
      const U=plan.nodes['U:'+line];if(!U)continue
      const ways=new Map<number,RealExit[]>()
      for(const r of plan.runs)if(r.kind==='corridor'&&r.from==='U:'+line&&r.role&&'exit' in r.role){
        const e=complex.exit(r.role.exit);if(!e)continue
        const ang=Math.round(Math.atan2(r.b.z-r.a.z,r.b.x-r.a.x)/(Math.PI/6)),l=ways.get(ang)??[];l.push(e);ways.set(ang,l)
      }
      for(const [ang,list] of [...ways].sort((a,b)=>a[0]-b[0])){
        const t=ang*Math.PI/6,ux=Math.cos(t),uz=Math.sin(t),yaw=Math.atan2(ux,uz)+Math.PI,y=U.y+2.55
        // (Then, where no place is clear for it, a narrower board: 1.9 m, its text drawn condensed to fit.)
        const spot=[2.6,1.9].flatMap(w=>EXIT_BOARD_AT.map(d=>({x:U.x+ux*d,y,z:U.z+uz*d,yaw,w,h:.52}))).find(b=>{
          if(clear.blocks(b.x,b.y,b.z,b.w,b.h,.02,yaw-Math.PI)||!overFloor(b.x,b.z,U.y))return false
          return !hung.some(o=>boardsClash(o,b))
        })
        const labels=list.map(e=>e.label).slice(0,6).join('・')+(list.length>6?' …':'')
        if(!spot){this.boardsLeftOut.push(line+': '+labels);continue}
        const p=signPlaque('出口 '+labels+' →','Exit '+labels+' →','#d8a23a',spot.w,.52,keep);p.position.set(spot.x,y,spot.z);p.rotation.y=yaw;p.name='area-exit-board';scene.add(p);hung.push(spot)
      }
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
    const {group,mats,disposables}=exitTopGroup(c,street,ground,this.light,this.skipFor(c),full?{sky:false,spot:false,cut}:{radius:10,step:2,sky:false,spot:false,cut})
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
    for(const d of drawFronts(group,fronts,{fog:true,skip:b=>this.clear.blocks(b.x,b.y,b.z,b.w,b.h,b.d,b.yaw)||this.offWall(b.x,b.y,b.z,b.w,Math.min(b.d,.3),b.yaw)}))this.extra.push({g:d instanceof T.BufferGeometry?d:undefined,m:d instanceof T.Material?d:undefined,t:d instanceof T.Texture?d:undefined})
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
