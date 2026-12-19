import {stationMesh} from './station-models.ts'
import * as T from 'three'
import type {Course} from '../course.ts'
import {Batch,random,type Shade} from './geometry.ts'
import {canvasMap,latin,type Surfaces} from './materials.ts'
import {clamp} from '../lines.ts'
import {sitesFor} from '../crossings.ts'
import {lowerBound,mappedFormation,terrain} from '../infrastructure/ground.ts'
import {approachOf,tunnelPortals} from '../infrastructure/portals.ts'
import {spans} from './bridges.ts'
import {gapAt,plate,room} from './way.ts'

/**
 * Line-side scenery along open track (docs/scenery/trackside.md): catenary masts,
 * fences, noise barriers, signals, cable troughs, location boxes, km posts, speed
 * boards and slope vegetation. Everything here is generic and schematic: positions
 * come from spacing rules applied to the course's own geometry, structure and speed
 * data, never from a survey of real masts or signals. Placement is a pure function
 * of the course and the distance, so every visit draws the same scenery.
 */

/** Trackside batches are twice the length of the 60 m track batches (fewer draw calls). */
export const SECTION=120
/** Clear distance kept beyond each platform end (the station model owns that space). */
export const STATION_KEEP=12
export type Formation='station'|'tunnel'|'bridge'|'crossing'|'open'|'mapped'|'deck'
/** 0 low (structure only), 1 auto/default, 2 high (denser details, longer detail reach). */
export type Level=0|1|2
export const tracksideLevel=(quality:string):Level=>quality==='low'?0:quality==='high'?2:1
/** Track metres around the train within which the small details stay visible. */
export const detailReach=(level:Level)=>level===2?300:level===1?200:0

/** Contact wire spacing rule: 50 m on straight track, down to 25 m on the sharpest curves. */
export function mastSpacing(curvature:number){
  const radius=1/Math.max(1e-5,Math.abs(curvature))
  return clamp(25+radius/40,25,50)
}
/** Overhead (catenary) lines only; Ginza and Marunouchi run on a third rail (wire 0). */
export const overhead=(c:Course)=>c.line.train.wire>0

type Mast={d:number;kind:'portal'|'mapped'}
type Signal={d:number;aspect:'G'|'Y';role:'departure'|'block'|'home'}
type Board={d:number;kmh:number;rise:boolean}
type Plan={key:string;masts:Mast[];signals:Signal[];posts:{d:number;km:number}[];boards:Board[]}
const plans=new WeakMap<Course,Plan>()
const trusses=new WeakMap<Course,[number,number][]>()

function trussed(c:Course,d:number){
  let list=trusses.get(c)
  if(!list){list=spans(c).filter(s=>s.truss).map(s=>[s.a,s.b]);trusses.set(c,list)}
  return list.some(([a,b])=>a<d&&d<b)
}
/** The open-track formation that trackSection() draws at d (mirrors its branches). */
export function formationAt(c:Course,d:number):Formation{
  const st=c.nearest(d)
  if(Math.abs(st.d-d)<st.half)return 'station'
  if(c.tunnel(d))return 'tunnel'
  const extra=c.track.infra
  if(extra?.bridge&&extra.bridge[0]<=d&&d<extra.bridge[1])return 'bridge'
  if(extra?.truss?.some(s=>s[0]<=d&&d<s[1]))return 'bridge'
  if(sitesFor(c).some(s=>Math.abs(d-s.d)<s.cut))return 'crossing'
  const kind=c.structure(d)
  if(extra?.profile&&(kind==='surface'||kind==='embankment'))return 'open'
  if(mappedFormation(extra,d))return 'mapped'
  if(trussed(c,d))return 'bridge'
  return 'deck'
}
const nearStation=(c:Course,d:number,keep=STATION_KEEP)=>{const st=c.nearest(d);return Math.abs(st.d-d)<st.half+keep}
const nearTunnel=(c:Course,d:number,r=8)=>c.tunnel(d-r)||c.tunnel(d)||c.tunnel(d+r)
const nearCrossing=(c:Course,d:number,r=3)=>sitesFor(c).some(s=>Math.abs(d-s.d)<s.cut+r)
const overWater=(c:Course,d:number,r=10)=>!!c.track.water?.some(([a,b])=>d>a-r&&d<b+r)
const kinks=new WeakMap<Course,number[]>()
/** Radius under 100 m within 30 m of d, or within 160 m of a reversal of the drawn path (radius
 * under 20 m: a course-data hairpin where the path folds back onto itself). No line-side objects there. */
const sharp=(c:Course,d:number)=>{
  let list=kinks.get(c)
  if(!list){
    list=[]
    for(let e=-500;e<c.length+500;e+=4)if(Math.abs(c.curvature(e))>.05&&!(list.length&&e-list.at(-1)!<40))list.push(e)
    kinks.set(c,list)
  }
  return list.some(e=>Math.abs(e-d)<160)||[-30,-20,-10,0,10,20,30].some(k=>Math.abs(c.curvature(d+k))>.01)
}
const approach=(c:Course,d:number)=>tunnelPortals(c).length>0&&!!approachOf(c,d)
/** A long Tōzai river crossing keeps the old rule: no portal frames over the water. */
const longRiver=(c:Course,d:number)=>c.line.code==='T'&&!!c.track.water?.some(([u,v])=>v-u>400&&Math.abs((u+v)*.5-d)<529)
/** Where open-air line-side objects may stand at all. */
export function lineside(c:Course,d:number){
  const f=formationAt(c,d)
  return (f==='open'||f==='mapped'||f==='deck')&&!nearStation(c,d)&&!nearTunnel(c,d)&&!nearCrossing(c,d)&&!sharp(c,d)
}
export function mastAllowed(c:Course,d:number){
  if(!overhead(c))return false
  const f=formationAt(c,d),ok=(g:Formation)=>g==='open'||g==='mapped'||g==='deck'
  if(!ok(f)||!ok(formationAt(c,d-3))||!ok(formationAt(c,d+3)))return false
  return !nearStation(c,d,6)&&!nearTunnel(c,d,6)&&!nearCrossing(c,d,2)&&!longRiver(c,d)&&!sharp(c,d)&&
    (mappedFormation(c.track.infra,d)||[-2.29,-2.7,gapAt(c,d)+2.29,gapAt(c,d)+2.7].every(x=>clearOfWays(c,d,x,.1)))
}
/** No drawn mapped way (or crossover) within a train half-width + 0.35 m of a post at x (half-width hw). */
export function clearOfWays(c:Course,d:number,x:number,hw:number){
  const w=c.line.train.width/2+.35+hw
  return !sideTracks(c,d).some(n=>n.drawn&&Math.abs(n.x-x)<w)
}

/** Mapped neighbouring ways at d: lateral offset (m right of the ridden track) and railhead height. */
export function sideTracks(c:Course,d:number){
  const extra=c.track.infra,rows=extra?.neighbors,out:{x:number;y:number;service:string;drawn:boolean}[]=[]
  if(!rows?.length)return out
  const p=c.frame(d)
  for(let i=lowerBound(rows,d-40);i<rows.length&&rows[i][0]<d+40;i++){
    const [rd,x0,z0,h0,x1,z1,h1,,service]=rows[i]
    const u0=(x0-p.x)*p.dx+(z0-p.z)*p.dz,u1=(x1-p.x)*p.dx+(z1-p.z)*p.dz
    if(Math.min(u0,u1)>6||Math.max(u0,u1)<-6)continue
    const t=u1===u0?.5:clamp(-u0/(u1-u0),0,1),x=x0+(x1-x0)*t,z=z0+(z1-z0)*t
    out.push({x:-(x-p.x)*p.dz+(z-p.z)*p.dx,y:h0+(h1-h0)*t,service,drawn:mappedFormation(extra,rd)})
  }
  return out
}

/** Lateral post positions of a mapped (multi-track) portal frame, or null where none fits. */
export function mappedFrame(c:Course,d:number){
  const y=c.frame(d).y,near=sideTracks(c,d).filter(n=>Math.abs(n.x)<40)
  const level=near.filter(n=>n.service!=='switch'&&Math.abs(n.x)<18&&Math.abs(n.y-y)<1.2)
  const centres=[0,...level.map(n=>n.x)],heights=[0,...level.map(n=>n.y-y)]
  const l=Math.min(...centres)-2.6,r=Math.max(...centres)+2.6
  if(r-l>34)return null
  // The opposite train runs at gapAt() whether or not a mapped way is drawn there.
  const clear=c.line.train.width/2+.45,gap=gapAt(c,d)
  if([l,r].some(x=>Math.abs(x)<clear||Math.abs(x-gap)<clear))return null
  if(near.some(n=>!level.includes(n)&&(Math.abs(n.x-l)<2.4||Math.abs(n.x-r)<2.4||(n.x>l&&n.x<r&&Math.abs(n.y-y)>=1.2))))return null
  return {l,r,centres,heights}
}

function buildPlan(c:Course):Plan{
  const start=Math.max(-300,c.stations[0].d-400),end=Math.min(c.length+300,c.stations.at(-1)!.d+400)
  const masts:Mast[]=[]
  if(overhead(c)){
    let d=start
    while(d<end){
      if(!mastAllowed(c,d)){d+=2;continue}
      // First mast of a run stands at the start of the run (end of a station, portal or crossing).
      masts.push({d,kind:mappedFormation(c.track.infra,d)?'mapped':'portal'})
      const step=mastSpacing(c.curvature(d))
      let e=d+2,last=d
      while(e<=d+step&&mastAllowed(c,e)){last=e;e+=2}
      if(e>d+step){d+=step;continue}
      // A blocked stretch lies within this span: close the run at its last open point.
      if(last-d>10)masts.push({d:last,kind:mappedFormation(c.track.infra,last)?'mapped':'portal'})
      d=e
    }
    // A mapped frame needs room between the mapped ways; drop the ones that do not fit.
    // Try up to 10 m either way before giving one up (the span then stays longer there).
    for(let i=masts.length-1;i>=0;i--){
      const m=masts[i]
      if(m.kind!=='mapped'||mappedFrame(c,m.d))continue
      const lo=i?masts[i-1].d+10:-Infinity,hi=i+1<masts.length?masts[i+1].d-10:Infinity
      const shift=[2,-2,4,-4,6,-6,8,-8,10,-10].map(k=>m.d+k).find(e=>e>lo&&e<hi&&mastAllowed(c,e)&&mappedFormation(c.track.infra,e)&&mappedFrame(c,e))
      if(shift===undefined)masts.splice(i,1);else m.d=shift
    }
  }
  const clearOfMasts=(d:number)=>!masts.some(m=>Math.abs(m.d-d)<4)
  const signals:Signal[]=[]
  /** Shift a wanted position forward (up to 40 m) to the first spot where a line-side object fits. */
  const settle=(d:number)=>{
    for(let k=0;k<=40;k+=2){
      const e=d+k
      if(lineside(c,e)&&clearOfMasts(e)&&leftRoom(c,e))return e
    }
    return null
  }
  const add=(d:number|null,aspect:Signal['aspect'],role:Signal['role'])=>{
    if(d===null||signals.some(s=>Math.abs(s.d-d)<60))return
    signals.push({d,aspect,role})
  }
  for(let i=0;i+1<c.stations.length;i++){
    const a=c.stations[i],b=c.stations[i+1]
    const from=a.d+a.half+10,to=b.d-b.half-90
    add(settle(from),'G','departure')
    const length=to-from,n=Math.floor(length/600)
    for(let k=1;k<=n;k++)add(settle(from+length*k/(n+1)),'G','block')
    if(length>150)add(settle(to),'Y','home')
  }
  signals.sort((p,q)=>p.d-q.d)
  const taken=(d:number)=>!clearOfMasts(d)||signals.some(s=>Math.abs(s.d-d)<4)
  const posts:{d:number;km:number}[]=[]
  for(let d=start,prev=Math.floor(c.chainage(start)/100);d<end;d+=2){
    const km=Math.floor(c.chainage(d)/100)
    if(km!==prev){
      prev=km
      for(const e of [d,d+3,d+6])if(lineside(c,e)&&!taken(e)&&leftRoom(c,e)){posts.push({d:e,km});break}
    }
  }
  const boards:Board[]=[]
  const runs=speedRuns(c,start,end)
  for(const r of runs){
    for(const e of [r.d,r.d+4,r.d+8,r.d+12])if(lineside(c,e)&&!taken(e)&&leftRoom(c,e)&&!posts.some(p=>Math.abs(p.d-e)<3)){boards.push({d:e,kmh:r.kmh,rise:r.rise});break}
  }
  return {key:'',masts,signals,posts,boards}
}
/** Space on the left of the ridden track for a line-side post (no mapped way within reach). */
function leftRoom(c:Course,d:number){return room(c,d,3.3)[0]<=-2.7}

/** Speed in force along the course: the zone limit, or the curve speed the course's own
 * advisory uses (same formula as Course), rounded down to 5 km/h. Returns the starts of
 * stretches at least 60 m long where that value changes. */
export function speedRuns(c:Course,start:number,end:number){
  const zone=(d:number)=>c.limit(d)
  const curve=(d:number)=>Math.max(28,Math.sqrt(1.02/Math.max(.0001,Math.abs(c.curvature(d))))*3.6)
  const value=(d:number)=>{
    let v=zone(d)
    // A restriction applies to the whole train: lowest value over one train length ahead.
    for(let k=0;k<=c.halfTrain*2;k+=10)v=Math.min(v,curve(d+k))
    return Math.max(25,Math.floor(v/5)*5)
  }
  const raw:{d:number;kmh:number}[]=[]
  let prev=-1
  for(let d=start;d<end;d+=10){
    const v=value(d)
    if(v!==prev){raw.push({d,kmh:v});prev=v}
  }
  // Merge short wiggles: keep a value only if it lasts at least 60 m.
  const out:{d:number;kmh:number;rise:boolean}[]=[]
  for(let i=0;i<raw.length;i++){
    const next=raw[i+1]?.d??end
    if(next-raw[i].d<60)continue
    const last=out.at(-1)
    if(last&&last.kmh===raw[i].kmh)continue
    out.push({...raw[i],rise:!!last&&raw[i].kmh>last.kmh})
  }
  // The first value at the course start is the line's own limit, not a board.
  return out.slice(1)
}

export function tracksidePlan(c:Course):Plan{
  const key=sitesFor(c).length+':'+(c.track.infra?'i':'')
  let p=plans.get(c)
  if(!p||p.key!==key){p=buildPlan(c);p.key=key;plans.set(c,p)}
  return p
}

const shrub=new T.IcosahedronGeometry(.5,0)
const tmp=new T.Object3D()
function materials(kit:Surfaces){
  if(!kit.has('ts-fence')){
    const map=canvasMap(256,128,(ctx,w,h)=>{
      ctx.clearRect(0,0,w,h)
      ctx.strokeStyle='#d8dcd9';ctx.lineWidth=3
      for(let x=-h;x<w+h;x+=16){
        ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+h,h);ctx.stroke()
        ctx.beginPath();ctx.moveTo(x+h,0);ctx.lineTo(x,h);ctx.stroke()
      }
      ctx.lineWidth=8;ctx.strokeRect(0,0,w,h)
    })
    kit.keep(map)
    kit.set('ts-fence',new T.MeshStandardMaterial({map,alphaTest:.5,roughness:.45,metalness:.55}))
  }
  if(!kit.has('ts-wire'))kit.set('ts-wire',new T.MeshStandardMaterial({roughness:.33,metalness:.76}))
  if(!kit.has('ts-leaf'))kit.set('ts-leaf',new T.MeshStandardMaterial({roughness:.92,flatShading:true}))
}
/** A speed board: an original design (number on white; amber top bar where the limit falls,
 * green bottom bar where it rises). Not a reproduction of any operator's sign. */
function board(kit:Surfaces,kmh:number,rise:boolean){
  const key='ts-speed-'+kmh+(rise?'r':'f')
  if(!kit.has(key))kit.sign(key,canvasMap(128,128,(ctx,w,h)=>{
    ctx.fillStyle='#1d2126';ctx.fillRect(0,0,w,h)
    ctx.fillStyle='#f2f1ea';ctx.fillRect(6,6,w-12,h-12)
    ctx.fillStyle=rise?'#2f9a5a':'#e6962a'
    if(rise)ctx.fillRect(6,h-30,w-12,24);else ctx.fillRect(6,6,w-12,24)
    ctx.fillStyle='#14171b';ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.font='800 62px '+latin;ctx.fillText(String(kmh),w/2,h*.53,w*.86)
  }),.9)
  return key
}

/** Ground height relative to the railhead at a track-local spot (null where the DEM has none). */
function groundAt(c:Course,d:number,x:number){
  if(!terrain)return null
  const p=c.place(d,x),g=terrain.at(p.x,p.z)
  return g===null?null:g-c.frame(d).y
}
/** Runs of distances in [a,z) where test() holds, sampled every `step` metres. */
function runs(a:number,z:number,step:number,test:(d:number)=>boolean){
  const out:[number,number][]=[]
  let open:number|null=null,last=a
  for(let d=a;d<z+step-1e-6;d+=step){
    const at=Math.min(d,z),ok=d<z+1e-6&&test(Math.min(at,z-1e-3))
    if(ok&&open===null)open=at
    if(ok)last=at
    if(!ok&&open!==null){if(last>open)out.push([open,last]);open=null}
  }
  if(open!==null&&last>open)out.push([open,last])
  return out
}
const grid=(a:number,z:number,step:number,fn:(d:number,i:number)=>void,off=0)=>{
  for(let i=Math.ceil((a-off)/step);i*step+off<z-1e-6;i++)fn(i*step+off,i)
}

function portalFrame(b:Batch,d:number,f:Formation){
  const c=b.course,gap=gapAt(c,d),m=f==='deck'?2.29:approach(c,d)?2.35:2.7,top=6.5
  for(const x of [-m,gap+m]){
    const g=f==='deck'?null:groundAt(c,d,x)
    const base=f==='deck'?-.36:Math.min(-.45,clamp(g??-.45,-4,0))
    if(!b.model('mast',d,x,(base+top)/2,.2,top-base,.2))b.box('steel',d,x,(base+top)/2,.2,top-base,.2,0x737778)
    b.box('base',d,x,base+.28,.36,.6,.36,0x999a91)
  }
  b.box('steel',d,gap/2,top-.18,gap+2*m+.3,.3,.22,0x777f83)
  for(const x of [0,gap])hanger(b,d,x,top-.33)
}
function hanger(b:Batch,d:number,x:number,beam:number,dy=0){
  const wire=b.course.line.train.wire+dy
  b.box('rubber',d,x,(wire+beam)/2,.039,beam-wire,.039,0x474b47)
  b.pole('paint',d,x,beam-.45,.09,.42,0xada99f)
}
function mappedMast(b:Batch,d:number){
  const frame=mappedFrame(b.course,d)
  if(!frame)return
  const top=6.5
  for(const x of [frame.l,frame.r]){
    const base=Math.min(-.45,clamp(groundAt(b.course,d,x)??-.45,-4,0))
    if(!b.model('mast',d,x,(base+top)/2,.2,top-base,.2))b.box('steel',d,x,(base+top)/2,.2,top-base,.2,0x737778)
    b.box('base',d,x,base+.28,.36,.6,.36,0x999a91)
  }
  b.box('steel',d,(frame.l+frame.r)/2,top-.18,frame.r-frame.l+.3,.3,.22,0x777f83)
  // Visual neighbour heights are not surveyed; never drop a hanger into a running envelope.
  frame.centres.forEach((x,i)=>hanger(b,d,x,top-.33,Math.max(-.5,frame.heights[i])))
}
/** Contact and messenger wires over the mapped neighbouring ways that adjacentWays() lays. */
function neighbourWires(b:Batch,a:number,z:number){
  const c=b.course,extra=c.track.infra,rows=extra?.neighbors,wire=c.line.train.wire
  if(!rows?.length||!wire)return
  for(let i=lowerBound(rows,a);i<rows.length&&rows[i][0]<z;i++){
    const [d,x0,z0,h0,x1,z1,h1,,service]=rows[i]
    if(service==='switch'||!mappedFormation(extra,d)||c.tunnel(d))continue
    if(Math.hypot(x1-x0,z1-z0)<.35)continue
    const p=c.frame(d)
    if(Math.abs(-(x0-p.x)*p.dz+(z0-p.z)*p.dx)>25)continue // far yard tracks: no wire
    // Visual neighbour heights are not surveyed: a way drawn lower than the ridden track would
    // put its wire through the ridden or opposite train. Leave such a span without a wire.
    if(!wireClear(c,d,[x0,h0+wire,z0],[x1,h1+wire,z1]))continue
    for(const [h,r] of [[wire,.011],[wire+.1,.008]] as const)
      b.rod('ts-wire',new T.Vector3(x0,h0+h,z0),new T.Vector3(x1,h1+h,z1),r,0x958679)
  }
}
function wireClear(c:Course,d:number,a:number[],b:number[]){
  const t=c.line.train,w=t.width/2+.3
  for(let k=0;k<=8;k++){
    const f=k/8,x=a[0]+(b[0]-a[0])*f,y=a[1]+(b[1]-a[1])*f,z=a[2]+(b[2]-a[2])*f
    let e=d
    for(let n=0;n<3;n++){const p=c.frame(e);e+=(x-p.x)*p.dx+(z-p.z)*p.dz}
    const p=c.frame(e),lx=(x-p.x)*-p.dz+(z-p.z)*p.dx,ly=y-p.y
    if(ly<t.height+.4&&ly>-.5&&(Math.abs(lx)<w||Math.abs(lx-gapAt(c,e))<w))return false
    for(const n of sideTracks(c,e)){
      const above=y-n.y
      if(n.drawn&&n.service!=='switch'&&Math.abs(lx-n.x)<w&&above<t.height+.4&&above>-.5)return false
    }
  }
  return true
}
function signal(b:Batch,s:Signal,x:number){
  const d=s.d
  b.pole('steel',d,x,1.75,.07,4.1,0x6a6e70)
  if(!b.model('signal',d-.016,x,3.45,.50,1.24,.232)){
    b.box('rubber',d,x,3.45,.36,1.1,.2,0x15171a)
    b.box('rubber',d-.12,x,3.45,.5,1.24,.025,0x1d2024)
  }
  const lamps:[number,'G'|'Y'|'R'][]=[[3.83,'G'],[3.58,'Y'],[3.33,'R'],[3.08,'Y']]
  for(const [y,colour] of lamps){
    const lit=(s.aspect==='G'&&y===3.83)||(s.aspect==='Y'&&y===3.58)
    const shade:Shade=lit?(colour==='G'?new T.Color(.025,2.52,1.16):colour==='Y'?new T.Color(2.6,1.55,.08):new T.Color(2.8,.05,.02)):0x262626
    b.box(lit?'light':'base',d-.14,x,y,.13,.13,.03,shade)
  }
  // Number plate below the head: aspect and role are schematic.
  b.box('paint',d-.12,x,2.68,.26,.2,.02,s.role==='home'?0xe9e5d8:0x2c3036)
}

/** The line-side objects of one SECTION: `main` (structure, catenary, signals, boards) and
 * `detail` (troughs, boxes, km posts, vegetation), which the caller hides beyond detailReach. */
export function tracksideSection(c:Course,kit:Surfaces,a:number,z:number,level:Level){
  materials(kit)
  const plan=tracksidePlan(c)
  const main=new Batch(c,kit,'Trackside '+Math.round(a))
  const detail=level>0?new Batch(c,kit,'Trackside detail '+Math.round(a)):undefined
  // Catenary.
  for(const m of plan.masts)if(m.d>=a&&m.d<z){
    if(m.kind==='mapped')mappedMast(main,m.d)
    else portalFrame(main,m.d,formationAt(c,m.d))
  }
  if(overhead(c))neighbourWires(main,a,z)
  // Edges: fences beside at-grade and embankment formations, noise barriers on viaducts.
  grid(a,z,2.5,d=>fence(main,d))
  for(const [l,r] of runs(a,z,2,d=>barrierAt(c,d))){
    for(const side of [-1,1]){
      const shift=side<0?undefined:(d:number)=>gapAt(c,d)
      const x=side*2.6
      main.sweep('glass',l,r,[[x,.86],[x,2.16]],0xcfe3df,1,2,shift)
      main.sweep('steel',l,r,[[x-.05,2.14],[x-.05,2.22],[x+.05,2.22],[x+.05,2.14]],0x8d9496,1,2,shift)
      // Fit each short bay to both ends of the parapet; keep the swept glass on curves.
      if(stationMesh('noise-wall')){
        for(let d=l;d<r;d+=2){
          const end=Math.min(d+2,r),mid=(d+end)/2
          const offset=(u:number)=>x+(shift?shift(u):0)
          const diff=main.coord(end,offset(end),0).sub(main.coord(d,offset(d),0))
          const yaw=Math.atan2(-diff.x,-diff.z)-main.frame(mid).yaw
          main.model('noise-wall',mid,offset(mid),1.53,.07,1.4,Math.hypot(diff.x,diff.z),yaw)
        }
      }else grid(l,r,2,d=>main.box('steel',d,(shift?shift(d):0)+x,1.53,.07,1.4,.12,0x7c8386))
    }
  }
  for(const s of plan.signals)if(s.d>=a&&s.d<z){
    const f=formationAt(c,s.d)
    signal(main,s,f==='deck'?-2.3:-2.45)
    // Use only existing schematic cabinet sites; this does not imply a mapped turnout.
    if(detail&&!detail.model('switch-box',s.d+2.2,f==='deck'?-2.33:-3.05,.15,.3,.9,.62))
      detail.box('paint',s.d+2.2,f==='deck'?-2.33:-3.05,.15,.3,.9,.62,0x9fa5a6)
  }
  for(const p of plan.boards)if(p.d>=a&&p.d<z){
    const key=board(kit,p.kmh,p.rise)
    main.ownSign(key)
    main.pole('steel',p.d,-2.35,.9,.04,2.5,0x80868a)
    main.box('paint',p.d,-2.35,1.95,.5,.5,.03,0x1d2126)
    main.face(key,p.d-.02,-2.35,1.95,.46,.46,0)
  }
  if(!detail)return {main:main.finish(),detail}
  // Cable trough along the left shoulder.
  for(const [l,r] of runs(a,z,2,d=>lineside(c,d)&&clearOfWays(c,d,-2.04,.14)))
    detail.sweep('cement',l,r,[[-2.18,-.38],[-2.18,-.14],[-1.9,-.14],[-1.9,-.38]],0x9b9a93,1.2,4)
  for(const p of plan.posts)if(p.d>=a&&p.d<z){
    const key=plate(kit,'km'+p.km,(p.km/10).toFixed(1))
    detail.ownSign(key)
    const x=formationAt(c,p.d)==='deck'?-2.4:-2.6
    detail.box('cement',p.d,x,.05,.12,.8,.12,0xdedbd2)
    detail.face(key,p.d-.065,x,.3,.24,.12,0)
  }
  vegetation(detail,a,z,level)
  return {main:main.finish(),detail:detail.finish()}
}

/** Fence panel of 2.5 m starting at d on each side of an at-grade or embankment formation. */
function fence(b:Batch,d:number){
  const c=b.course,mid=d+1.25
  if(formationAt(c,mid)!=='open'||!lineside(c,d)||!lineside(c,d+2.5)||approach(c,mid))return
  const kind=c.structure(mid),gap=gapAt(c,mid),dh=c.frame(mid).y-c.surfaceLevel(mid)
  const bank=kind==='embankment'&&dh>.6
  const [l,r]=room(c,mid,(bank?2.4+1.4*dh:3.4)+1+gap)
  for(const side of [-1,1]){
    const x=side<0?(bank?-(2.4+1.4*dh)-.6:-3.4):Math.max(gap+3.4,bank?6.5+1.4*dh+.6:0)
    if(side<0?x<l:x>r)continue
    const g=groundAt(c,mid,x)
    const base=clamp(g??(bank?-dh:-.4),bank?-dh-1:-1.5,.3)
    b.box('ts-fence',mid,x,base+.8,.03,1.4,2.5,0xffffff)
    b.box('steel',d,x,base+.75,.06,1.55,.06,0x8b9193)
  }
}
/** Noise barrier panels atop the parapet of viaduct/elevated decks (not over water). */
function barrierAt(c:Course,d:number){
  if(formationAt(c,d)!=='deck'||!lineside(c,d)||overWater(c,d))return false
  const k=c.structure(d)
  if(k!=='viaduct'&&k!=='elevated')return false
  // Not where the tracks spread or close quickly (a swept panel would cut across), nor beside a mapped way.
  const gap=gapAt(c,d),[l,r]=room(c,d,3.2)
  return Math.abs(gapAt(c,d+2)-gap)<.2&&Math.abs(gapAt(c,d-2)-gap)<.2&&l<=-2.9&&r>=gap+2.9&&clearOfWays(c,d,-2.6,.1)&&clearOfWays(c,d,gap+2.6,.1)
}
/** Low shrubs on embankment slopes and on the fill behind retaining walls. */
function vegetation(b:Batch,a:number,z:number,level:Level){
  const c=b.course,per=level===2?2:1
  grid(a,z,5,d=>{
    if(!lineside(c,d))return
    const f=formationAt(c,d),rng=random(Math.imul(Math.round(d*4)+7,2654435761)^c.line.code.charCodeAt(0)*977^(c.dir>0?17:3))
    const gap=gapAt(c,d),place:[number,number][]=[]
    if(f==='open'){
      const dh=c.frame(d).y-c.surfaceLevel(d)
      if(c.structure(d)==='embankment'&&dh>.8){
        // On each slope, between the shoulder and the fence at the toe.
        for(let n=0;n<per*2;n++){
          const t=.15+rng()*.7,side=n%2?1:-1
          const x0=side<0?-2.2:6.2,x1=side<0?-(2.4+1.4*dh):6.5+1.4*dh
          place.push([x0+(x1-x0)*t,-.43+(-dh+.43)*t])
        }
      }
    }else if(f==='deck'&&!approach(c,d)&&!overWater(c,d)){
      const upper=c.surfaceLevel(d)-c.frame(d).y
      // cutWalls() draws a retaining wall with level fill behind it where the ground is near or above the rail.
      if(upper>-.8&&upper<12)for(let n=0;n<per;n++){
        const side=rng()<.5?-1:1,x=side<0?-(3.5+rng()*3.5):gap+3.5+rng()*3.5
        place.push([x,upper-.03])
      }
    }
    if(!place.length)return
    const [l,r]=room(c,d,8+gap)
    for(const [x,y] of place){
      if(x<l||x>r||rng()<.25)continue
      const s=.55+rng()*.75,e=d+rng()*4
      if(!lineside(c,e)||!clearOfWays(c,e,x,.6))continue
      const p=b.coord(e,x,y+s*.32)
      tmp.position.copy(p);tmp.rotation.set(0,rng()*6.28,0);tmp.scale.set(s*(1+rng()*.5),s*.8,s*(1+rng()*.5));tmp.updateMatrix()
      b.add(shrub,'ts-leaf',tmp.matrix,new T.Color().setHSL(.24+rng()*.08,.38+rng()*.2,.2+rng()*.1))
    }
  })
}

/** Streams trackside sections around the train, mirroring the 60 m track batches. */
export class Trackside{
  private parts=new Map<number,{main:Batch;detail?:Batch}>()
  private level:Level|-1=-1
  private course?:Course
  update(c:Course,kit:Surfaces,scene:T.Scene,d:number,quality:string){
    const level=tracksideLevel(quality)
    if(level!==this.level||c!==this.course){this.clear();this.level=level;this.course=c}
    const key=Math.floor(d/SECTION),back=Math.ceil((c.halfTrain+105)/SECTION),front=Math.ceil((c.halfTrain+330)/SECTION)
    for(const [i,p] of this.parts)if(i<key-back||i>key+front){p.main.dispose();p.detail?.dispose();this.parts.delete(i)}
    for(let i=key-back;i<=key+front;i++){
      let p=this.parts.get(i)
      if(!p){
        p=tracksideSection(c,kit,i*SECTION,(i+1)*SECTION,level)
        this.parts.set(i,p);scene.add(p.main.group);if(p.detail)scene.add(p.detail.group)
      }
      if(p.detail)p.detail.group.visible=Math.abs((i+.5)*SECTION-d)<detailReach(level)+SECTION/2
    }
  }
  clear(){for(const p of this.parts.values()){p.main.dispose();p.detail?.dispose()}this.parts.clear()}
  dispose(){this.clear();this.course=undefined}
}
