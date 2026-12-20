import type {Shop} from './shopfronts.ts'
import type {StreetTile} from '../streets/geometry.ts'
import {unpackCells,footwayGraph,footwayPath,type XY,type Way,type Footprint} from '../shibuya/footways.ts'
import type {RealExit} from './exits.ts'
import {exitStyle,widestNear,type HouseStyle} from './headhouse-style.ts'

/** Surfacing at a real exit, for every station (docs/stations/exits-system.md).
 *
 * Sources, best first: the urban neighbourhood packs (public/data/urban, OSM footprints with
 * cartographic heights and the street line work), else the simplified zoom-13 OSM basemap
 * (public/data/city13.bin: street lines only; its building layer is merged blocks, so no
 * buildings are drawn from it). Terrain is the GSI DEM everywhere. Exit headhouses stand on the
 * mapped OSM outline the entrance node lies on; elsewhere on a small procedural surround that
 * keeps out of every train envelope and every mapped building, or on nothing at all. */
export type Sampler=(x:number,z:number)=>number|null
export type Ground=(x:number,z:number)=>number

/** Basemap street classes (scripts/basemap.py kinds) → estimated width, metres. */
const CITY_WIDTH:Record<number,number>={8:3.2,9:7,10:10,11:14}
const CITY_SCALE=6378137*Math.cos(35.68*Math.PI/180)
const CITY_X=CITY_SCALE*(Math.PI+139.75*Math.PI/180),CITY_Y=CITY_SCALE*(Math.PI-Math.asinh(Math.tan(35.68*Math.PI/180)))
/** Street lines of the zoom-13 basemap within `radius` of (x, z). Lines only; never buildings. */
export function cityStreets(raw:Int16Array,x:number,z:number,radius:number):Way[]{
  const size=2*Math.PI*CITY_SCALE/8192,ways:Way[]=[]
  const tx=Math.floor((x+CITY_X)/size),ty=Math.floor((z+CITY_Y)/size)
  let off=0
  while(off<raw.length){
    const zoom=raw[off],X=raw[off+1]&65535,Y=raw[off+2]&65535,layers=raw[off+3];off+=4
    if(zoom!==13)throw Error('Invalid city tile')
    const near=Math.abs(X-tx)<=1&&Math.abs(Y-ty)<=1,ox=X*size-CITY_X,oy=Y*size-CITY_Y
    for(let k=0;k<layers;k++){
      const kind=raw[off],count=raw[off+1]&65535;off+=2
      for(let n=0;n<count;n++){
        const l=raw[off++]
        if(near&&CITY_WIDTH[kind]){
          const path:XY[]=[]
          for(let j=0;j<l;j++)path.push([ox+raw[off+2*j]*size/4096,oy+raw[off+2*j+1]*size/4096])
          if(path.some(p=>Math.hypot(p[0]-x,p[1]-z)<radius))ways.push({width:CITY_WIDTH[kind],path})
        }
        off+=2*l
      }
    }
  }
  return ways
}
/** Urban-pack cell keys ("i,j", 256 m) within `radius` of (x, z). */
export function cellsNear(x:number,z:number,radius:number){
  const out:string[]=[]
  for(let i=Math.floor((x-radius)/256);i<=Math.floor((x+radius)/256);i++)for(let j=Math.floor((z-radius)/256);j<=Math.floor((z+radius)/256);j++)out.push(i+','+j)
  return out
}
export function urbanNear(cells:Record<string,StreetTile>,x:number,z:number,radius:number){
  return unpackCells(cells,cellsNear(x,z,radius))
}

/** A running train's swept space near an exit, sampled every 2 m of track. */
export type TrackSample={x:number;z:number;bottom:number;top:number;half:number}
type CourseLike={length:number;line:{train:{width:number;height:number}};frame(d:number):{x:number;y:number;z:number}}
/** Index of track envelope samples on a 64 m grid. Envelope: rail head − 0.3 m to roof + 0.3 m,
 * half the body width + 0.4 m either side. */
export class TrackIndex{
  private cells=new Map<string,TrackSample[]>()
  constructor(courses:CourseLike[],near?:{x:number;z:number;r:number}){
    for(const c of courses){
      const half=c.line.train.width/2+.4,h=c.line.train.height
      for(let d=0;d<=c.length;d+=2){
        const f=c.frame(d)
        if(near&&Math.hypot(f.x-near.x,f.z-near.z)>near.r)continue
        const k=Math.floor(f.x/64)+','+Math.floor(f.z/64),list=this.cells.get(k)??[]
        list.push({x:f.x,z:f.z,bottom:f.y-.3,top:f.y+h+.3,half});this.cells.set(k,list)
      }
    }
  }
  near(x:number,z:number,r:number){
    const out:TrackSample[]=[]
    for(let i=Math.floor((x-r)/64);i<=Math.floor((x+r)/64);i++)for(let j=Math.floor((z-r)/64);j<=Math.floor((z+r)/64);j++)for(const s of this.cells.get(i+','+j)??[])if(Math.hypot(s.x-x,s.z-z)<=r)out.push(s)
    return out
  }
}
const area=(r:XY[])=>Math.abs(r.reduce((s,p,i)=>{const q=r[(i+1)%r.length];return s+p[0]*q[1]-q[0]*p[1]},0))/2
export const edgeDistance=(p:XY,a:XY,b:XY)=>{const dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz||1,t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/l));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dz)}
export function inside(p:XY,r:XY[]){let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [xi,zi]=r[i],[xj,zj]=r[j];if((zi>p[1])!==(zj>p[1])&&p[0]<(xj-xi)*(p[1]-zi)/(zj-zi)+xi)c=!c}return c}
/** Plan distance from a point to a polygon (0 inside). */
export function ringDistance(p:XY,r:XY[]){return inside(p,r)?0:Math.min(...r.map((a,i)=>edgeDistance(p,a,r[(i+1)%r.length])))}
export function ringsOverlap(a:XY[],b:XY[]){
  if(a.some(p=>inside(p,b))||b.some(p=>inside(p,a)))return true
  for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++){
    const p=a[i],q=a[(i+1)%a.length],r=b[j],s=b[(j+1)%b.length]
    const d=(q[0]-p[0])*(s[1]-r[1])-(q[1]-p[1])*(s[0]-r[0]);if(Math.abs(d)<1e-9)continue
    const t=((r[0]-p[0])*(s[1]-r[1])-(r[1]-p[1])*(s[0]-r[0]))/d,u=((r[0]-p[0])*(q[1]-p[1])-(r[1]-p[1])*(q[0]-p[0]))/d
    if(t>0&&t<1&&u>0&&u<1)return true
  }
  return false
}
/** A structure at an exit: plan outline, its vertical extent, and the stair well inside it. */
export interface Headhouse{
  kind:'osm'|'procedural'|'none'
  /** Unit direction from the exit into the structure (down the stair). The player surfaces facing −inward. */
  ux:number;uz:number
  /** Plan outline (walls + roof); empty for 'none'. */
  ring:XY[]
  /** Stair well: from the exit, `length` along inward, `width` across. Zero for 'none' and portals. */
  length:number;width:number
  /** Lowest and highest point of the structure (absolute metres). */
  bottom:number;top:number
  /** Roof height above the floor (walls). */
  height:number
  /** OSM way the outline comes from, when kind is 'osm'. */
  osm?:number
  /** A procedural surround standing in for the small mapped structure the entrance node lies on (too small
   * for the stair, or not a stair well): the street scene draws the surround instead of that outline. */
  replaces?:XY[]
  /** kind 'none' because the entrance is a doorway in a larger mapped building (set whether or not the outline
   * carries an OSM id: the p28 station packs keep no ids). */
  doorway?:boolean
  /** Why no structure stands here, when kind is 'none'. */
  reason?:string
  /** Every clear orientation enters an estimated carriageway (or the exit point lies in one). */
  roadConflict?:boolean
}
export function wellContains(h:Headhouse,x0:number,z0:number,px:number,pz:number,margin=0){
  if(!h.length)return false
  const u=(px-x0)*h.ux+(pz-z0)*h.uz,v=(px-x0)*-h.uz+(pz-z0)*h.ux
  return u>-margin&&u<h.length+margin&&Math.abs(v)<h.width/2+margin
}
const rect=(x:number,z:number,ux:number,uz:number,u0:number,u1:number,w:number):XY[]=>{
  const vx=-uz,vz=ux;return [[x+ux*u0+vx*w/2,z+uz*u0+vz*w/2],[x+ux*u1+vx*w/2,z+uz*u1+vz*w/2],[x+ux*u1-vx*w/2,z+uz*u1-vz*w/2],[x+ux*u0-vx*w/2,z+uz*u0-vz*w/2]]
}
/** Does a structure with this outline and vertical extent enter any train envelope? */
export function hitsTrack(ring:XY[],bottom:number,top:number,tracks:TrackIndex){
  if(!ring.length)return false
  const cx=ring.reduce((s,p)=>s+p[0],0)/ring.length,cz=ring.reduce((s,p)=>s+p[1],0)/ring.length
  const r=Math.max(...ring.map(p=>Math.hypot(p[0]-cx,p[1]-cz)))+4
  return tracks.near(cx,cz,r).some(s=>s.top>bottom&&s.bottom<top&&ringDistance([s.x,s.z],ring)<s.half)
}
export const WELL_DEPTH=4.6
/** Carriageway polygons of the mapped ways wider than 4 m (avenues), each segment a rectangle
 * of the estimated road width. Narrower ways are walked in the carriageway, as in most Tokyo
 * side streets, so they do not exclude a structure. */
export function carriageways(ways:readonly Way[]):XY[][]{
  const out:XY[][]=[]
  for(const w of ways){
    if(w.width<=4)continue
    for(let i=1;i<w.path.length;i++){
      const a=w.path[i-1],b=w.path[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<.05)continue
      const ux=(b[0]-a[0])/l,uz=(b[1]-a[1])/l,h=w.width/2
      out.push([[a[0]-uz*h,a[1]+ux*h],[b[0]-uz*h,b[1]+ux*h],[b[0]+uz*h,b[1]-ux*h],[a[0]+uz*h,a[1]-ux*h]])
    }
  }
  return out
}
/** Does a plan outline enter a carriageway? */
export const onCarriageway=(ring:XY[],roads:readonly XY[][])=>ring.length>=3&&roads.some(r=>ringsOverlap(ring,r))
/** Choose the exit's structure. `rises`: the walk comes up a stair from below (underground
 * concourse) — a covered stair well; otherwise a shallow doorway portal on the ground. */
export function placeHeadhouse(exit:{x:number;z:number},inward:[number,number],rises:boolean,buildings:Footprint[],tracks:TrackIndex,ground:Ground,roads:readonly XY[][]=[]):Headhouse{
  const p:XY=[exit.x,exit.z],top=ground(exit.x,exit.z)
  const span=(ring:XY[],depth:number,height:number)=>{const hs=ring.map(([x,z])=>ground(x,z));return {bottom:Math.min(...hs)-depth,top:Math.max(...hs)+height}}
  // 1. The small mapped structure whose outline the entrance node lies on (OSM building way).
  // On its outline, or inside it (上野 OSM 5002532910 lies 1.4 m inside a 9 m² outline).
  const shelter=buildings.find(b=>b.ring.length>=3&&area(b.ring)<400&&area(b.ring)>4&&(inside(p,b.ring)||b.ring.some((a,i)=>edgeDistance(p,a,b.ring[(i+1)%b.ring.length])<.6)))
  if(shelter&&rises){
    const w=wellIn(p,shelter.ring)
    if(w){
      const height=Math.max(3,shelter.height),s=span(shelter.ring,WELL_DEPTH+.6,height+.3)
      if(!hitsTrack(shelter.ring,s.bottom,s.top,tracks))return {kind:'osm',ux:w.ux,uz:w.uz,ring:shelter.ring,length:w.length,width:w.width,height,...s,osm:(shelter as Footprint&{osm?:number}).osm}
    }
  }
  // 1b. The entrance node lies in the wall of a larger mapped building: the stair is inside it.
  // Also when the node lies just inside the outline (within 2 m of its wall): mapped entrance nodes and
  // building outlines disagree by a metre or so (九段下 3b is 0.76 m inside a 26-storey tower).
  const host=buildings.find(b=>{
    if(b.ring.length<3||area(b.ring)<400)return false
    const d=Math.min(...b.ring.map((a,i)=>edgeDistance(p,a,b.ring[(i+1)%b.ring.length])))
    return d<1||(d<2&&inside(p,b.ring))
  })
  if(host){
    const r=host.ring,k=r.map((a,i)=>edgeDistance(p,a,r[(i+1)%r.length])).reduce((b,d,i,all)=>d<all[b]?i:b,0),a=r[k],b=r[(k+1)%r.length],el=Math.hypot(b[0]-a[0],b[1]-a[1])||1
    let ux=-(b[1]-a[1])/el,uz=(b[0]-a[0])/el
    // Inward = into the building past the wall: step the node's own distance from the wall plus 0.8 m, so a node
    // that already lies inside the outline does not read both directions as inside.
    const dw=edgeDistance(p,a,b)+.8
    if(!inside([p[0]+ux*dw,p[1]+uz*dw],r)){ux=-ux;uz=-uz}
    return {kind:'none',ux,uz,ring:[],length:0,width:0,height:0,bottom:top,top,osm:(host as Footprint&{osm?:number}).osm,doorway:true,reason:'the entrance is a doorway in a mapped building; its stair is inside that building'}
  }
  // 2. A procedural surround: try the preferred direction first, then turned. It stays clear of
  // mapped buildings, train envelopes and avenue carriageways (a structure stands on the pavement).
  // If the exit point itself is inside an estimated carriageway (the road widths are estimates),
  // the road test is dropped rather than losing the structure; `roadConflict` says so.
  const [ix,iz]=inward,others=buildings.filter(b=>b!==shelter&&b.ring.length>=3)
  const length=rises?7.4:1.6,width=rises?2.8:3,height=rises?2.9:3.1
  const conflict=roads.some(r=>inside(p,r))
  // The doorway should open onto the street, not 1 m from a wall (銀座 A11): an orientation whose 2 m in front
  // of the door is clear of mapped buildings is preferred, within each road pass.
  for(const useRoads of conflict?[false]:[true,false])for(const front of [true,false])for(const turn of [0,Math.PI/2,-Math.PI/2,Math.PI/4,-Math.PI/4,3*Math.PI/4,-3*Math.PI/4,Math.PI]){
    const c=Math.cos(turn),s=Math.sin(turn),ux=ix*c-iz*s,uz=ix*s+iz*c
    const ring=rect(exit.x,exit.z,ux,uz,-.15,length+.35,width+.5)
    if(others.some(b=>ringsOverlap(ring,b.ring)))continue
    if(front){const apron=rect(exit.x,exit.z,ux,uz,-2.2,-.15,width);if(others.some(b=>ringsOverlap(apron,b.ring)))continue}
    if(useRoads&&onCarriageway(ring,roads))continue
    const v=span(ring,rises?WELL_DEPTH+.6:.4,height+.3)
    if(hitsTrack(ring,v.bottom,v.top,tracks))continue
    return {kind:'procedural',ux,uz,ring,length:rises?length:0,width:rises?width:0,height,...v,...(useRoads?{}:{roadConflict:true}),...(shelter?{replaces:shelter.ring}:{})}
  }
  return {kind:'none',ux:ix,uz:iz,ring:[],length:0,width:0,height:0,bottom:top,top,reason:'every orientation meets a train envelope or a mapped building'}
}
/** The structure an exit gets before its street data is loaded: a procedural surround straight
 * along the stair (the walk's own direction), with nothing around it to avoid. */
export function provisionalHouse(exit:{x:number;z:number},inward:[number,number],rises:boolean):Headhouse{
  const [ux,uz]=inward,length=rises?7.4:1.6,width=rises?2.8:3,height=rises?2.9:3.1
  return {kind:'procedural',ux,uz,ring:rect(exit.x,exit.z,ux,uz,-.15,length+.35,width+.5),length:rises?length:0,width:rises?width:0,height,bottom:-WELL_DEPTH-.6,top:height+.3}
}
/** Stair well inside a mapped outline: straight in through the edge the entrance lies on. */
function wellIn(p:XY,r:XY[]){
  const cx=r.reduce((s,q)=>s+q[0],0)/r.length,cz=r.reduce((s,q)=>s+q[1],0)/r.length
  const k=r.map((a,i)=>edgeDistance(p,a,r[(i+1)%r.length])).reduce((b,d,i,all)=>d<all[b]?i:b,0)
  const a=r[k],b=r[(k+1)%r.length],el=Math.hypot(b[0]-a[0],b[1]-a[1]);if(el<.3)return
  const flip=((cx-p[0])*-(b[1]-a[1])+(cz-p[1])*(b[0]-a[0]))<0?-1:1
  const ux=-(b[1]-a[1])/el*flip,uz=(b[0]-a[0])/el*flip
  const reach=(dx:number,dz:number,ox:number,oz:number,far=false)=>{let best=far?-Infinity:Infinity;for(let i=0;i<r.length;i++){const a=r[i],b=r[(i+1)%r.length],ex=b[0]-a[0],ez=b[1]-a[1],den=dx*ez-dz*ex;if(Math.abs(den)<1e-9)continue;const t=((a[0]-ox)*ez-(a[1]-oz)*ex)/den,s=((a[0]-ox)*dz-(a[1]-oz)*dx)/den;if(t>.05&&s>=0&&s<=1)best=far?Math.max(best,t):Math.min(best,t)}return best}
  let length=Math.min(12,reach(ux,uz,p[0],p[1],true)-.6)
  if(!(length>2))return
  const side=(u:number)=>{const mx=p[0]+ux*u,mz=p[1]+uz*u;return Math.min(reach(-uz,ux,mx,mz),reach(uz,-ux,mx,mz))}
  const width=Math.min(3.2,2*Math.min(side(1),side(length/2),side(length-1))-.7)
  if(!(width>1.2))return
  const within=(u:number,v:number)=>inside([p[0]+ux*u-uz*v,p[1]+uz*u+ux*v],r)
  while(length>2&&!(within(length+.25,width/2+.25)&&within(length+.25,-width/2-.25)))length-=.25
  return length>2?{ux,uz,length,width}:undefined
}

/** Where the player stands on arrival: this far out of the exit, past the open well. */
export const SPAWN_OUT=2.2
export interface ExitStreet{
  exit:RealExit;house:Headhouse
  /** Headhouse archetype and materials (headhouse-style.ts), shared with the view up the stair. */
  style:HouseStyle
  /** Street point just outside the exit where the player stands on arrival, facing out. */
  spawn:XY
  /** Walkable guided path: spawn → out of the door → along mapped footways → the target's spawn. */
  path:XY[]
  /** Another street exit of the same station the path leads to, if a mapped footway reaches one. */
  target?:{exit:RealExit;house:Headhouse;style:HouseStyle;spawn:XY}
  /** Where the street line work came from. */
  data:'urban'|'basemap'|'none'
  mapped:boolean
  ways:Way[];buildings:Footprint[]
  /** Real shops near the exit (OSM, public/data/shops/), drawn as ground-floor shopfronts. */
  shops:Shop[]
}
type Side={inward:(e:RealExit)=>[number,number];rises:(e:RealExit)=>boolean
  /** Station or line code of the line the exit's corridor leaves from (operator of the headhouse). */
  code?:(e:RealExit)=>string}
/** Archetype and materials of one exit, from what the data says about it. */
export function styleFor(e:RealExit,house:Headhouse,rises:boolean,code:string,ways:readonly Way[]|undefined){
  return exitStyle({exit:e,code,rises,house,street:ways&&ways.length?widestNear(ways,e.x,e.z):undefined})
}
/** The street model at one exit. `others` are the station's other exits. */
export function exitStreet(o:Side&{exit:RealExit;others:RealExit[];ways:Way[];buildings:Footprint[];data:ExitStreet['data'];tracks:TrackIndex;ground:Ground;shops?:Shop[]}):ExitStreet{
  const roads=carriageways(o.ways),code=o.code??(()=>'G')
  const place=(e:RealExit)=>placeHeadhouse(e,o.inward(e),o.rises(e),o.buildings,o.tracks,o.ground,roads)
  const {exit}=o,house=place(exit),style=styleFor(exit,house,o.rises(exit),code(exit),o.ways)
  const spawn=spawnOf(exit,house),out:XY=[spawn[0]-house.ux*1.5,spawn[1]-house.uz*1.5]
  const graph=footwayGraph(sidewalks(o.ways),Infinity,1.6)
  const base={exit,house,style,spawn,data:o.data,ways:o.ways,buildings:o.buildings,shops:(o.shops??[]).filter(q=>!q.inStation&&Math.hypot(q.x-exit.x,q.z-exit.z)<260)}
  if(graph.nodes.size>1){
    const near=o.others.filter(t=>t.key!==exit.key&&t.connects==='street').map(t=>({t,d:Math.hypot(t.x-exit.x,t.z-exit.z)})).filter(q=>q.d>25&&q.d<450).sort((a,b)=>a.d-b.d)
    for(const {t} of near){
      const th=place(t),ts=spawnOf(t,th)
      const r=footwayPath(graph,out,ts)
      if(r&&r.gaps[0]<25&&r.gaps[1]<25&&r.length<900)return {...base,path:clean([spawn,out,...r.path,ts]),target:{exit:t,house:th,style:styleFor(t,th,o.rises(t),code(t),o.ways),spawn:ts},mapped:true}
    }
    // No other exit reachable: a stroll to the mapped footway point about 60 m out.
    const aim:XY=[exit.x-house.ux*60,exit.z-house.uz*60]
    let best:XY|undefined,bd=Infinity
    for(const q of graph.nodes.values()){const d=Math.hypot(q[0]-aim[0],q[1]-aim[1]);if(d<bd&&Math.hypot(q[0]-exit.x,q[1]-exit.z)>20){bd=d;best=q}}
    const r=best&&footwayPath(graph,out,best)
    if(r&&r.gaps[0]<25)return {...base,path:clean([spawn,out,...r.path]),mapped:true}
  }
  // No mapped footway at all: a short apron straight out of the exit, and no further.
  return {...base,path:[spawn,out,[exit.x-house.ux*(SPAWN_OUT+12),exit.z-house.uz*(SPAWN_OUT+12)]],mapped:false}
}
export const spawnOf=(e:{x:number;z:number},h:Headhouse):XY=>[e.x-h.ux*SPAWN_OUT,e.z-h.uz*SPAWN_OUT]
/** Pedestrian lines: narrow ways as mapped (footways, alleys, minor streets walked in the
 * carriageway as in most Tokyo side streets); a wider road becomes its two kerbside sidewalks,
 * 1.2 m outside the estimated carriageway, so nobody walks down the middle of an avenue. */
export function sidewalks(ways:Way[]):Way[]{
  const out:Way[]=[]
  for(const w of ways){
    if(w.width<=4||w.path.length<2){out.push(w);continue}
    for(const side of [-1,1]){
      const o=side*(w.width/2+1.2),n=w.path.length,path:XY[]=[]
      for(let i=0;i<n;i++){
        const a=w.path[Math.max(0,i-1)],b=w.path[Math.min(n-1,i+1)],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)
        if(l<1e-6)continue
        path.push([w.path[i][0]-dz/l*o,w.path[i][1]+dx/l*o])
      }
      if(path.length>1)out.push({width:2,path})
    }
  }
  return out
}
function clean(p:XY[]){return p.filter((q,i)=>i===0||Math.hypot(q[0]-p[i-1][0],q[1]-p[i-1][1])>.05)}
/** Terrain grid over the walk's surroundings; cells under an open well are left out. */
export function terrainGrid(path:XY[],ground:Ground,cut:(x:number,z:number)=>boolean,R=150,step=1.5){
  const xs=path.map(p=>p[0]),zs=path.map(p=>p[1])
  const x0=Math.min(...xs)-R,z0=Math.min(...zs)-R,nx=Math.ceil((Math.max(...xs)+R-x0)/step),nz=Math.ceil((Math.max(...zs)+R-z0)/step)
  const heights=new Float32Array((nx+1)*(nz+1)),open=new Uint8Array(nx*nz)
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++)heights[j*(nx+1)+i]=ground(x0+i*step,z0+j*step)
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++)open[j*nx+i]=cut(x0+(i+.5)*step,z0+(j+.5)*step)?1:0
  return {x0,z0,nx,nz,step,heights,open}
}
export type TerrainGrid=ReturnType<typeof terrainGrid>
/** Height of the drawn terrain mesh at (x, z), triangles split a–c–b / b–c–d; null over a hole. */
export function meshHeight(g:TerrainGrid,x:number,z:number){
  const u=(x-g.x0)/g.step,v=(z-g.z0)/g.step,i=Math.floor(u),j=Math.floor(v)
  if(i<0||j<0||i>=g.nx||j>=g.nz||g.open[j*g.nx+i])return null
  const f=u-i,h=v-j,a=g.heights[j*(g.nx+1)+i],b=g.heights[j*(g.nx+1)+i+1],c=g.heights[(j+1)*(g.nx+1)+i],d=g.heights[(j+1)*(g.nx+1)+i+1]
  return f+h<=1?a+(b-a)*f+(c-a)*h:d+(c-d)*(1-f)+(b-d)*(1-h)
}
/** Ground that never returns null inside the scene: DEM, else the last sampled value. */
export function groundOf(sample:Sampler,fallback:number):Ground{
  let last=fallback
  return (x,z)=>{const y=sample(x,z);if(y!==null)last=y;return y??last}
}
