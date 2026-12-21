// Headless, geometric clearance audit of every platform the game builds (docs/stations/clearance-audit.md).
// Importing it patches Batch and Station prototypes to record primitives: use it in its own process.
// No renderer and no pixels: Station is built with its Batch primitives recorded as boxes in
// course-local metres (d along the track, x to the right, y above the railhead), and checked
// against the stair, its landing, the platform edges, the walls, the walkway and the train envelope.
import {readFileSync} from 'node:fs'
import * as T from 'three'

const root=new URL('../../',import.meta.url)
globalThis.location??={search:'',href:'http://localhost/'}
globalThis.navigator??={languages:['ja'],language:'ja'}
globalThis.Path2D??=class{moveTo(){}lineTo(){}closePath(){}}
const context=()=>new Proxy({},{get(t,k){
  if(k in t)return t[k]
  if(k==='measureText')return s=>({width:String(s).length*10,actualBoundingBoxAscent:8,actualBoundingBoxDescent:2})
  if(k==='getImageData')return (x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h})
  if(k==='createLinearGradient'||k==='createRadialGradient'||k==='createPattern')return ()=>({addColorStop(){}})
  if(k==='canvas')return {width:256,height:256}
  return ()=>{}
},set(t,k,v){t[k]=v;return true}})
globalThis.document??={createElement:()=>({width:256,height:256,style:{},getContext:context,toDataURL:()=>''}),documentElement:{lang:'ja'},fonts:{check:()=>true}}
globalThis.window??={matchMedia:()=>({matches:false,addEventListener(){}}),devicePixelRatio:1}
globalThis.localStorage??={getItem:()=>null,setItem(){}}
export const readPublic=s=>readFileSync(new URL('public'+s,root))
const realFetch=globalThis.fetch
globalThis.fetch=async p=>new Response(readPublic(p))
const {networkFrom}=await import(new URL('src/lines.ts',root).href)
const {Course,loadTracks}=await import(new URL('src/course.ts',root).href)
const {Station}=await import(new URL('src/scene/station.ts',root).href)
const {Batch}=await import(new URL('src/scene/geometry.ts',root).href)
const {gapAt}=await import(new URL('src/scene/way.ts',root).href)
const {opposingRoom}=await import(new URL('src/scene/clearance.ts',root).href)
const {stationStairSpec,stairOpening}=await import(new URL('src/station-access/geometry.ts',root).href)
const {kandaFace,jrDecks}=await import(new URL('src/station-realism/kanda.ts',root).href)
const {clamp}=await import(new URL('src/lines.ts',root).href)
const groundModule=await import(new URL('src/infrastructure/ground.ts',root).href)
export const network=networkFrom(JSON.parse(readPublic('/data/rail.json')))
export const tracks=await loadTracks()
if(process.env.STATION_MODELS){
  const {prepareStationModels,stationAssets,stationMesh}=await import('../../src/scene/station-models.ts')
  await prepareStationModels(process.env.STATION_MODELS==='low')
  for(const name of stationAssets)if(!stationMesh(name))throw Error('Missing audit model '+name)
  // Record the GLB's fitted envelope through the same transform as ordinary boxes.
  Batch.prototype.place=function(shape,key,d,x,y,w,h,l,c,ry,rx,rz){
    placed(this,key,'box',d,x,y,w,h,l,ry,rx,rz)
  }
}
globalThis.fetch=realFetch

/** Thresholds (metres). Game design clearances, not a published standard. */
export const LIMITS={
  /** Clear depth in front of the bottom (platform end) of a stair or escalator. */
  landing:1.5,
  /** Platform-edge safety strip kept free of furniture (yellow-line zone). */
  edge:1.0,
  /** Walking starts behind the edge's tactile warning row (the game draws it to 0.79 m from the edge). */
  tactile:.8,
  /** Narrowest free walkway along the platform, between edge strips, walls and furniture. */
  walkway:.9,
  /** Headroom kept above each tread and the landing. */
  headroom:2.0,
  /** Wall-mounted strip: posters, boards and dado trims may stand this far off a wall. */
  wallMount:.4,
  /** Sampling step along long primitives (sweeps) for the envelope check. */
  step:1,
  /** Overlaps smaller than this are rounding, not clipping. */
  eps:.02
}

// ---- capture ---------------------------------------------------------------------------------
let sink=null,tag='none'
const corners=[]
for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5])corners.push(new T.Vector3(x,y,z))
const euler=new T.Euler(),v=new T.Vector3()
/** Local AABB of a unit shape scaled (w across, h up, l along) and turned (rx, ry, rz) as Batch.place does. */
function placed(self,key,shape,d,x,y,w,h,l,ry=0,rx=0,rz=0){
  if(!sink)return
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,d0=Infinity,d1=-Infinity
  if(!rx&&!ry&&!rz){x0=x-w/2;x1=x+w/2;y0=y-h/2;y1=y+h/2;d0=d-l/2;d1=d+l/2}
  else{
    euler.set(rx,ry,rz,'YXZ')
    // three: X = across (x), Y = up, Z = backwards along the track (−d).
    for(const c of corners){
      v.set(c.x*w,c.y*h,c.z*l).applyEuler(euler)
      x0=Math.min(x0,x+v.x);x1=Math.max(x1,x+v.x);y0=Math.min(y0,y+v.y);y1=Math.max(y1,y+v.y);d0=Math.min(d0,d-v.z);d1=Math.max(d1,d-v.z)
    }
  }
  sink.push({tag,batch:self.group.name,shape,key,d0,d1,x0,x1,y0,y1})
}
const origCoord=Batch.prototype.coord
Batch.prototype.box=function(key,d,x,y,w,h,l,c,ry,rx,rz){placed(this,key,'box',d,x,y,w,h,l,ry,rx,rz)}
Batch.prototype.pole=function(key,d,x,y,r,h){placed(this,key,'pole',d,x,y,r*2,h,r*2)}
Batch.prototype.face=function(key,d,x,y,w,h,yaw,c,rx){placed(this,key,'face',d,x,y,w,h,0,yaw,rx)}
Batch.prototype.coord=function(d,x,y){const p=origCoord.call(this,d,x,y);p.local={d,x,y};return p}
Batch.prototype.rod=function(key,a,b,r){
  if(!sink||!a.local||!b.local)return
  const p=a.local,q=b.local
  sink.push({tag,shape:'rod',key,d0:Math.min(p.d,q.d)-r,d1:Math.max(p.d,q.d)+r,x0:Math.min(p.x,q.x)-r,x1:Math.max(p.x,q.x)+r,y0:Math.min(p.y,q.y)-r,y1:Math.max(p.y,q.y)+r})
}
Batch.prototype.pipe=function(key,start,end,x,y,r){if(sink)sink.push({tag,shape:'rod',key,d0:start,d1:end,x0:x-r,x1:x+r,y0:y-r,y1:y+r})}
Batch.prototype.sweep=function(key,a,b,points){
  if(!sink||b<=a+.0001)return
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
  sink.push({tag,shape:'sweep',key,d0:a,d1:b,x0:Math.min(...xs),x1:Math.max(...xs),y0:Math.min(...ys),y1:Math.max(...ys)})
}
Batch.prototype.panel=function(key,d,thick,outer){
  if(!sink)return
  const xs=outer.map(p=>p[0]),ys=outer.map(p=>p[1])
  sink.push({tag,shape:'panel',key,d0:d-thick/2,d1:d+thick/2,x0:Math.min(...xs),x1:Math.max(...xs),y0:Math.min(...ys),y1:Math.max(...ys)})
}
Batch.prototype.add=function(){}
Batch.prototype.finish=function(){return {group:new T.Group()}}
for(const m of ['platform','platformDoors','furniture','canopy','ends','installVendors','kandaJR','stairs','bench','vending']){
  const f=Station.prototype[m];if(!f)continue
  Station.prototype[m]=function(...args){const was=tag;tag=m;try{return f.apply(this,args)}finally{tag=was}}
}
const kit=new Proxy({tile:1,has:()=>true,material(){return new T.MeshBasicMaterial()},ownSign(){},releaseSign(){}},{get(t,k){return k in t?t[k]:()=>{}}})

export const courses=Object.keys(tracks).flatMap(code=>[1,-1].map(dir=>new Course(network[code],dir,tracks)))

/** Build one platform face headless; returns its primitives and its layout in course-local metres. */
export function capture(c,st){
  const prims=[];sink=prims;tag='none'
  let s
  try{s=new Station(c,kit,st,network,new T.Scene())}finally{sink=null}
  const spec=stationStairSpec(c,st)
  return {c,st,prims,solids:s.placement.solids,spec,side:s.side,edge:s.edge,gap:s.gap,wall:s.wall,farWall:s.farWall,
    floor:s.floor,ceiling:s.y,a:s.a,z:s.z,stacked:s.stacked,elevated:s.elevated,shibuya:s.shibuya,kanda:!!s.kanda?.jr}
}

// ---- checks ----------------------------------------------------------------------------------
const overlap=(a0,a1,b0,b1)=>Math.min(a1,b1)-Math.max(a0,b0)
/** Plan overlap of two boxes: the smaller of the two penetration depths (0 when apart). */
function planOverlap(a,b){
  const dd=overlap(a.d0,a.d1,b.d0,b.d1),dx=overlap(a.x0,a.x1,b.x0,b.x1)
  return dd>0&&dx>0?Math.min(dd,dx):0
}
/** Decks (walkable platform slabs) and the edge strips along each track edge, across x. */
export function decks(m){
  const {side:s,edge:e,gap,wall,farWall,stacked}=m
  const out=[]
  if(m.kanda){
    const k=kandaFace(m.st.stop.code,m.c.dir),width=s<0?clamp(m.st.width||5.3,4.1,7.7):gap-2*e
    for(const d of jrDecks(k.n,k.west,e,width))out.push({own:d.first===k.n||d.first+1===k.n,x0:d.left,x1:d.right,edges:[d.left,d.right],walls:[]})
  }else if(s>0)out.push({own:true,x0:e,x1:gap-e,edges:[e,gap-e],walls:[]})
  else{
    out.push({own:true,x0:wall,x1:-e,edges:[-e],walls:[wall]})
    if(!stacked)out.push({own:false,x0:gap+e,x1:farWall,edges:[gap+e],walls:[farWall]})
  }
  return out
}
export function stairZones(m){
  const {spec}=m,hw=spec.width/2
  return {
    flight:{d0:spec.d,d1:spec.d+spec.run,x0:spec.x-hw-.11,x1:spec.x+hw+.11},
    landing:{d0:spec.d-LIMITS.landing,d1:spec.d,x0:spec.x-hw,x1:spec.x+hw}
  }
}
const label=m=>`${m.st.stop.name} ${m.st.stop.code} ${m.c.line.code}${m.c.dir>0?'+':'-'}`
const r2=v=>Math.round(v*100)/100

/** Furniture placement problems (category 1 and 2). */
export function furnitureFindings(m){
  const out=[],{solids,floor:f}=m,z=stairZones(m),dks=decks(m)
  const add=(category,object,blocks,o,at)=>out.push({station:label(m),category,object,blocks,overlap:r2(o),d:r2(at.d0-m.st.d),x:r2(at.x0)})
  for(const s of solids){
    if(s.kind!=='stop-marker'&&s.kind!=='end-post'){
      for(const [k,zone] of Object.entries(z)){const o=planOverlap(s,zone);if(o>LIMITS.eps)add('stair',s.kind,k==='flight'?'stair flight':'stair landing',o,s)}
    }
    // Which deck the solid stands on (by its centre); outside every deck = in a wall or over a track.
    const cx=(s.x0+s.x1)/2,dk=dks.find(k=>cx>=k.x0-.01&&cx<=k.x1+.01)
    if(!dk){add('wall',s.kind,'outside the platform deck',Math.min(s.x1-s.x0,s.d1-s.d0),s);continue}
    const o=Math.max(dk.x0-s.x0,s.x1-dk.x1)
    if(o>LIMITS.eps)add('wall',s.kind,dk.walls.length&&(dk.x0-s.x0>s.x1-dk.x1?dk.walls.includes(dk.x0):dk.walls.includes(dk.x1))?'wall':'platform edge',o,s)
    if(s.kind==='stop-marker'||s.kind==='end-post')continue
    for(const e of dk.edges){
      const zone=e<(dk.x0+dk.x1)/2?{x0:e,x1:e+LIMITS.edge}:{x0:e-LIMITS.edge,x1:e}
      const o=overlap(s.x0,s.x1,zone.x0,zone.x1);if(o>LIMITS.eps)add('edge',s.kind,'edge safety strip',o,s)
    }
    if(s.d0<m.a-LIMITS.eps||s.d1>m.z+LIMITS.eps)add('wall',s.kind,'platform end wall',Math.max(m.a-s.d0,s.d1-m.z),s)
  }
  for(let i=0;i<solids.length;i++)for(let j=i+1;j<solids.length;j++){
    const o=planOverlap(solids[i],solids[j]);if(o>LIMITS.eps)add('furniture',solids[i].kind,solids[j].kind,o,solids[i])
  }
  // Walkway: at every 0.25 m along the own deck, a free run of at least LIMITS.walkway across,
  // behind the tactile warning rows (and off the wall-mounted strip), clear of furniture and the stair flight.
  const own=dks.find(k=>k.own)
  if(own&&!m.kanda){
    const lo=own.walls.includes(own.x0)?own.x0+LIMITS.wallMount:own.x0+LIMITS.tactile,hi=own.x1-LIMITS.tactile
    const blocks=[...solids.filter(s=>s.kind!=='stop-marker'&&s.kind!=='end-post'),z.flight]
    let worst=Infinity,at=0
    for(let d=m.a+1.5;d<=m.z-1.5;d+=.25){
      const xs=blocks.filter(b=>d>b.d0&&d<b.d1).map(b=>[Math.max(lo,b.x0),Math.min(hi,b.x1)]).filter(([a,b])=>b>a).sort((p,q)=>p[0]-q[0])
      let cur=lo,best=0
      for(const [a,b] of xs){best=Math.max(best,a-cur);cur=Math.max(cur,b)}
      best=Math.max(best,hi-cur)
      if(best<worst){worst=best;at=d}
    }
    if(worst<LIMITS.walkway-LIMITS.eps)out.push({station:label(m),category:'walkway',object:'furniture',blocks:'walkway narrower than '+LIMITS.walkway+' m',overlap:r2(LIMITS.walkway-worst),d:r2(at-m.st.d),x:r2(lo)})
  }
  return out
}

/** Anything (structure, signs, lamps, undeclared furniture) standing or hanging in the stair's
 * clear volume: above each tread and over the landing, up to LIMITS.headroom. */
export function stairVolumeFindings(m){
  const out=[],{spec,floor:f}=m,hw=spec.width/2-.12
  const tread=d=>f+spec.rise*Math.max(0,Math.min(1,(d-spec.d)/spec.run))
  for(const p of m.prims){
    if(p.tag==='stairs'&&p.y0<f+1)continue // its own treads, risers, side walls and handrails
    if(p.y1<f+.12&&p.d1<spec.d)continue // floor markings on the landing
    if(p.x1<=spec.x-hw||p.x0>=spec.x+hw)continue
    if(p.d1<=spec.d-LIMITS.landing||p.d0>=spec.d+spec.run)continue
    let worst=0
    for(let d=Math.max(p.d0,spec.d-LIMITS.landing);d<=Math.min(p.d1,spec.d+spec.run)+1e-9;d+=.1){
      const t=tread(d),lo=t+.12,hi=t+LIMITS.headroom
      if(overlap(p.y0,p.y1,lo,hi)>LIMITS.eps)worst=Math.max(worst,Math.min(overlap(p.y0,p.y1,lo,hi),overlap(p.x0,p.x1,spec.x-hw,spec.x+hw)))
    }
    if(worst>LIMITS.eps)out.push({station:label(m),category:'stair-volume',object:`${p.tag}/${p.shape}:${p.key}`,blocks:p.d1<spec.d?'stair landing headroom':'stair headroom',overlap:r2(worst),d:r2(p.d0-m.st.d),x:r2(p.x0),y:r2(p.y0-f)})
  }
  return out
}

/** Objects in the walking volume over the deck that are not a declared solid, the stair or a
 * wall-mounted fitting: undeclared obstacles, or furniture whose declared footprint is too small. */
export function undeclaredFindings(m){
  const out=[],{floor:f,solids}=m,z=stairZones(m),grow=.03
  for(const dk of decks(m)){
    const lo=dk.walls.includes(dk.x0)?dk.x0+LIMITS.wallMount:dk.x0+LIMITS.edge
    const hi=dk.walls.includes(dk.x1)?dk.x1-LIMITS.wallMount:dk.x1-LIMITS.edge
    for(const p of m.prims){
      if(p.tag==='stairs')continue
      if(p.y1<f+.12||p.y0>f+LIMITS.headroom)continue
      if(p.x1<=lo||p.x0>=hi||p.d1<=m.a+.6||p.d0>=m.z-.6)continue
      const inside=b=>p.d0>=b.d0-grow&&p.d1<=b.d1+grow&&p.x0>=b.x0-grow&&p.x1<=b.x1+grow
      // The flight's own opening (railings round a descending well, the lined sides) belongs to the stair.
      const o=stairOpening(m.spec)
      if(solids.some(inside)||inside({...z.flight,d0:z.flight.d0-.6,d1:z.flight.d1+1.2})||inside({d0:o.a-.1,d1:o.z+.1,x0:o.left-.12,x1:o.right+.12}))continue
      out.push({station:label(m),category:'undeclared',object:`${p.tag}/${p.shape}:${p.key}`,blocks:'walking volume over the deck',overlap:r2(Math.min(p.x1,hi)-Math.max(p.x0,lo)),d:r2(p.d0-m.st.d),x:r2(p.x0),y:r2(p.y0-f)})
    }
  }
  return out
}

/** Station structure in a train's swept envelope (category 3); same envelope as envelope-audit.ts,
 * on the recorded primitive boxes instead of triangles. */
export function envelopeFindings(m){
  const {c,st}=m,train=c.line.train,out=[],seen=new Map()
  for(const p of m.prims){
    if(p.y1<=.45||p.y0>=train.height+.05)continue
    // Gap fillers reach toward the car sill by design; their own placement keeps 0.5 m off the body edge.
    if(p.batch==='Gap fillers')continue
    for(let d=p.d0;d<=p.d1+1e-9;d+=Math.max(LIMITS.step,(p.d1-p.d0)/2000)){
      const dm=p.d1-p.d0<LIMITS.step?(p.d0+p.d1)/2:d,inside=Math.abs(dm-st.d)<st.half
      const ridden={x:0,half:inside?st.edge-.066:train.width/2+.02}
      const opposite={x:gapAt(c,dm),half:train.width/2+.02}
      for(const [track,e] of [['ridden',ridden],['opposite',opposite]]){
        if(Math.abs(dm-st.d)>st.half+(track==='ridden'?60:13))continue
        if(track==='opposite'&&!opposingRoom(c,st,dm))continue
        const o=overlap(p.x0,p.x1,e.x-e.half,e.x+e.half)
        if(o<=LIMITS.eps)continue
        const k=p.tag+p.shape+p.key+track,f=seen.get(k)
        // One finding per primitive kind and track: overlap is the worst, d the range.
        if(f){f.overlap=Math.max(f.overlap,r2(o));f.d0=Math.min(f.d0,r2(dm-st.d));f.d1=Math.max(f.d1,r2(dm-st.d));f.count++}
        else{const n={station:label(m),category:'envelope',object:`${p.tag}/${p.shape}:${p.key}`,blocks:track+' train envelope',overlap:r2(o),d0:r2(dm-st.d),d1:r2(dm-st.d),count:1};seen.set(k,n);out.push(n)}
      }
      if(p.d1-p.d0<LIMITS.step)break
    }
  }
  return out
}

/** Underground station box (walls and ceiling, wall to far wall) above the terrain (DEM). */
export function terrainFindings(m){
  const {c,st}=m,out=[],dem=groundModule.terrain
  if(st.outside||!dem)return out
  const top=m.ceiling+.24
  let worst=0,at=0,n=0
  for(let d=m.a;d<=m.z;d+=2)for(const x of [m.wall,(m.wall+m.farWall)/2,m.farWall]){
    const f=c.frame(d),g=dem.at(f.x-f.dz*x,f.z+f.dx*x);if(g===null)continue
    const o=f.y+top-g;if(o>LIMITS.eps){n++;if(o>worst){worst=o;at=d}}
  }
  if(n)out.push({station:label(m),category:'terrain',object:'station box roof',blocks:'above the terrain (DEM)',overlap:r2(worst),d:r2(at-st.d),samples:n})
  return out
}

// ---- other courses' tracks through a platform -----------------------------------------------
let grid
function trackGrid(){
  if(grid)return grid
  grid=new Map()
  for(const c of courses)for(let d=0;d<=c.length;d+=1){
    const f=c.frame(d),k=Math.floor(f.x/16)+','+Math.floor(f.z/16)
    let list=grid.get(k);if(!list)grid.set(k,list=[]);list.push({c,d,x:f.x,y:f.y,z:f.z})
  }
  return grid
}
/** Another course's train envelope (rails to roof, 1.5 m each side) through the walking volume of
 * one of this station's decks: a track laid through the platform. The ridden and the opposite
 * track of this face are excluded (same physical rails). */
export function trackFindings(m){
  const {c,st}=m,out=[],g=trackGrid(),f=m.floor,dks=decks(m),seen=new Map()
  const p0=c.frame(st.d),reach=st.half+40
  const frames=[];for(let d=m.a;d<=m.z;d+=1)frames.push([d,c.frame(d)])
  for(let i=Math.floor((p0.x-reach)/16);i<=Math.floor((p0.x+reach)/16);i++)for(let j=Math.floor((p0.z-reach)/16);j<=Math.floor((p0.z+reach)/16);j++)for(const q of g.get(i+','+j)??[]){
    if(q.c===c)continue
    let best=Infinity,bd=0
    for(const [d,p] of frames){const a=Math.abs((q.x-p.x)*p.dx+(q.z-p.z)*p.dz);if(a<best){best=a;bd=d}}
    if(best>1)continue
    const p=c.frame(bd),x=(q.x-p.x)*-p.dz+(q.z-p.z)*p.dx,y=q.y-p.y
    if(Math.abs(y)<.6&&(Math.abs(x)<.6||Math.abs(x-gapAt(c,bd))<.6))continue
    const h=q.c.line.train.height
    for(const dk of dks){
      const ox=overlap(x-1.5,x+1.5,dk.x0,dk.x1),oy=overlap(y-.3,y+h,f-.2,f+2.2)
      if(ox<=LIMITS.eps||oy<=LIMITS.eps)continue
      const key=q.c.line.code+q.c.dir+(dk.own?'own':'far'),o=Math.min(ox,oy),n=seen.get(key)
      if(n){n.overlap=Math.max(n.overlap,r2(o));n.d0=Math.min(n.d0,r2(bd-st.d));n.d1=Math.max(n.d1,r2(bd-st.d))}
      else{const v={station:label(m),category:'track',object:`${q.c.line.code}${q.c.dir>0?'+':'-'} track`,blocks:(dk.own?'own':'opposite')+' platform deck',overlap:r2(o),d0:r2(bd-st.d),d1:r2(bd-st.d)};seen.set(key,v);out.push(v)}
    }
  }
  return out
}

/** Every platform face of every course, with all findings. */
export function auditPlatforms({filter,tracks}={}){
  const findings=[];let runs=0,solids=0
  for(const c of courses)for(const st of c.stations){
    if(filter&&!filter(c,st))continue
    const m=capture(c,st);runs++;solids+=m.solids.length
    findings.push(...furnitureFindings(m),...stairVolumeFindings(m),...undeclaredFindings(m),...envelopeFindings(m),...terrainFindings(m),...(tracks?trackFindings(m):[]))
  }
  return {runs,solids,findings}
}

// ---- guided walks (generic complexes and Shibuya) --------------------------------------------
const PROBE={radius:.2,heights:[.3,1,1.8],step:.25}
/** Solid boxes of a guided view: its instanced boxes and plaques, not the exit-top groups
 * (street, terrain, headhouse: those already skip any part standing in the walk). */
function viewBoxes(view){
  const out=[],m=new T.Matrix4(),pos=new T.Vector3(),q=new T.Quaternion(),sc=new T.Vector3()
  view.scene.updateMatrixWorld(true)
  for(const o of view.scene.children){
    if(o.isInstancedMesh){
      const color='#'+o.material.color.getHexString()
      for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);m.decompose(pos,q,sc);out.push({color,pos:pos.clone(),inv:q.clone().invert(),half:sc.clone().multiplyScalar(.5)})}
    }else if(o.isMesh&&o.userData.boxes){
      // Merged, textured corridor boxes (guided-view.ts keeps their unit-box matrices).
      const color='#'+new T.Color(o.userData.color).getHexString()
      for(const mm of o.userData.boxes){mm.decompose(pos,q,sc);out.push({color,pos:pos.clone(),inv:q.clone().invert(),half:sc.clone().multiplyScalar(.5)})}
    }else if(o.isMesh&&o.geometry?.type==='PlaneGeometry'){
      o.matrixWorld.decompose(pos,q,sc);const g=o.geometry.parameters,w=g.width*sc.x*.5,h=g.height*sc.y*.5
      // A plane laid flat (floor strip): its thickness is vertical, so the body radius is not added to it.
      if(Math.abs(new T.Vector3(0,0,1).applyQuaternion(q).y)>.9){const f=q.clone().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2));out.push({color:o.name||'floor strip',pos:pos.clone(),inv:f.invert(),half:new T.Vector3(w,.01,h)})}
      else out.push({color:o.name||'plaque',pos:pos.clone(),inv:q.clone().invert(),half:new T.Vector3(w,h,.01)})
    }
  }
  return out
}
/** Walk probes (body centre at three heights) inside a solid box: the walk passes through it. */
export function walkFindings(name,label,view){
  const boxes=viewBoxes(view),w=view.walk,out=[],grid=new Map(),C=2,v=new T.Vector3()
  for(let d=0;d<=w.length+1e-9;d+=PROBE.step){
    const p=w.sample(d),k=Math.floor(p.x/C)+','+Math.floor(p.z/C)
    let list=grid.get(k);if(!list)grid.set(k,list=[])
    for(const h of PROBE.heights)list.push({d,x:p.x,y:p.y+h,z:p.z})
  }
  for(const b of boxes){
    const reach=b.half.length()+PROBE.radius
    let hit
    for(let i=Math.floor((b.pos.x-reach)/C);i<=Math.floor((b.pos.x+reach)/C);i++)for(let j=Math.floor((b.pos.z-reach)/C);j<=Math.floor((b.pos.z+reach)/C);j++)for(const p of grid.get(i+','+j)??[]){
      v.set(p.x-b.pos.x,p.y-b.pos.y,p.z-b.pos.z).applyQuaternion(b.inv)
      const ox=b.half.x+PROBE.radius-Math.abs(v.x),oz=b.half.z+PROBE.radius-Math.abs(v.z),oy=b.half.y-Math.abs(v.y)
      if(ox<=LIMITS.eps||oz<=LIMITS.eps||oy<=0)continue
      const o=r2(Math.min(ox,oz))
      if(hit){hit.overlap=Math.max(hit.overlap,o);hit.d0=Math.min(hit.d0,r2(p.d));hit.d1=Math.max(hit.d1,r2(p.d))}
      else hit={station:name,category:'walk',object:'box '+b.color,blocks:label,overlap:o,d0:r2(p.d),d1:r2(p.d),y:r2(p.y)}
    }
    if(hit)out.push(hit)
  }
  return out
}
/** Let the event loop turn: work a view started without waiting (concourse-props.ts drawProps, its
 * models' fetch) settles and releases the disposed view, instead of every walk's scene being held by
 * pending promises until the whole audit loop returns (several GB). Checks nothing differently. */
const settle=()=>new Promise(r=>setImmediate(r))
export async function auditWalks({filter,limit=Infinity}={}){
  const {stationSurvey}=await import(new URL('src/station-access/atlas.ts',root).href)
  const {complexPlan,coursesAt,handBuilt}=await import(new URL('src/station-access/complex-plan.ts',root).href)
  const {Complex,staysBelow}=await import(new URL('src/station-access/complex.ts',root).href)
  const {ComplexTrip}=await import(new URL('src/station-access/complex-trip.ts',root).href)
  const {ShibuyaTrip}=await import(new URL('src/shibuya/trip.ts',root).href)
  const {shibuyaFaces,shibuyaTargets}=await import(new URL('src/shibuya/plan.ts',root).href)
  const dem=groundModule.terrain,ground=(x,z)=>dem.at(x,z)??0
  const atlas=JSON.parse(readPublic('/data/stations/passenger-atlas.json'))
  const byKey=new Map(courses.map(c=>[c.line.code+c.dir,c]))
  const sign={ja:'',en:'',accent:'#888'}
  const ctx={onCross(){},label:()=>sign,gate:()=>sign,exitLabel:e=>({title:e.label,sub:''}),ground,light:'day'}
  const findings=[];let walks=0,complexes=0
  const names=[...new Set(Object.values(network).flatMap(l=>l.stops.map(s=>s.name)))].filter(n=>!handBuilt.has(n))
  for(const name of names){
    if(filter&&!filter(name))continue
    const stop=Object.values(network).flatMap(l=>l.stops).find(s=>s.name===name),centre={x:stop.x,y:stop.y}
    const list=coursesAt(network,name,centre,(c,d)=>byKey.get(c+d));if(!list.length)continue
    const c=new Complex(complexPlan({name,centre,courses:list,origin:list[0],survey:stationSurvey({name,x:centre.x,y:centre.y},atlas),ground}))
    complexes++
    const legs=[]
    for(const f of c.plan.faces.filter((f,i,a)=>a.findIndex(g=>g.line===f.line)===i))
      for(const e of c.plan.exits)if(c.exitLine.get(e.key)===f.line)legs.push(['U:'+f.line,{kind:'exit',exit:e.key},`exit ${e.label}`])
    for(const a of c.plan.faces)for(const b of c.plan.faces)if(a.line<b.line)legs.push(['P:'+a.id,{kind:'face',face:b.id},`transfer ${a.id}→${b.id}`])
    for(const [from,to,what] of legs.slice(0,limit)){
      let trip;try{trip=new ComplexTrip(c,from,to,ctx)}catch{continue}
      walks++;findings.push(...walkFindings(name,what,trip.inside));trip.dispose();await settle()
    }
  }
  if(!filter||filter('渋谷'))for(const f of shibuyaFaces)for(const t of shibuyaTargets(f.id)){
    const trip=new ShibuyaTrip(f.id,t,{platforms:[],ground:(x,z)=>dem.at(x,z),onCross(){},label:()=>sign,exitLabel:()=>({ja:'',en:''}),light:'day'})
    walks++;findings.push(...walkFindings('渋谷',`${f.id}→${t.kind==='face'?t.face:t.exit}`,trip.inside));trip.dispose();await settle()
  }
  if(!filter||filter('神田')){
    const {KandaView}=await import(new URL('src/kanda/view.ts',root).href)
    const {faces}=await import(new URL('src/kanda/walk.ts',root).href)
    for(const a of faces)for(const b of faces)if(a.id!==b.id)for(const mode of ['stairs','lift','escalator']){
      let view;try{view=new KandaView(a.id,b.id,mode)}catch{continue}
      walks++;findings.push(...walkFindings('神田',`${a.id}→${b.id} ${mode}`,view));view.dispose?.();await settle()
    }
  }
  return {complexes,walks,findings}
}

// ---- in-station walker: concourse, gate line and exit stair (AccessScene) --------------------
/** The free walker's reachable volume (walker.ts clamps) against what AccessScene draws there.
 * Radius 0.1 m: the walker is a camera point and its own clamps are the collision (unchanged). */
export async function auditAccess({filter}={}){
  const {AccessScene}=await import(new URL('src/station-access/scene.ts',root).href)
  const {Walker,flight,endOfExit}=await import(new URL('src/station-access/walker.ts',root).href)
  const findings=[];let runs=0
  for(const c of courses)for(const st of c.stations){
    if(filter&&!filter(c,st))continue
    const s=stationStairSpec(c,st),w=new Walker(st.d,s.x,{minD:st.d-st.half,maxD:st.d+st.half,minX:-6,maxX:6},s)
    const prims=[];sink=prims;tag='access'
    let a;try{a=new AccessScene(c,kit,new T.Scene(),w,st.stop,'day',st)}finally{sink=null}
    a.dispose();runs++
    const m={c,st},seen=new Set()
    for(let u=.05;u<=endOfExit-.05;u+=.1){
      const gate=Math.abs(u-flight.gate)<.88,lim=gate?.47:.99
      for(let lat=-lim;lat<=lim+1e-9;lat+=lim/5){
        w.upper=true;w.d=w.top+u;w.x=s.x+lat
        const base=w.height,d=w.d,x=w.x,r=.1
        for(const h of [.3,1,1.8]){
          const y=base+h
          for(const p of prims){
            if(x+r<=p.x0||x-r>=p.x1||d+r<=p.d0||d-r>=p.d1||y<=p.y0||y>=p.y1)continue
            const k=p.key+p.shape+p.x0.toFixed(2)+p.d0.toFixed(2)
            if(seen.has(k))continue;seen.add(k)
            findings.push({station:label(m),category:'access',object:`${p.shape}:${p.key}`,blocks:gate?'gate lane':u>flight.exit?'exit stair':'concourse',overlap:r2(Math.min(x+r-p.x0,p.x1-x+r,d+r-p.d0,p.d1-d+r)),u:r2(u),lat:r2(lat),y:r2(h)})
          }
        }
      }
    }
  }
  return {runs,findings}
}

// ---- known exceptions ------------------------------------------------------------------------
/** Findings that cannot be fixed by placement code. Each is matched by category and station label
 * prefix; the reason is printed with it. docs/stations/clearance-audit.md lists them. */
export const KNOWN=[
  // Empty: the 16 stations whose box roof stood above the DEM (terrain category) were fixed in the
  // course profile by the tunnel cover repair (docs/infrastructure/tunnel-cover.md).
]
export const known=f=>KNOWN.find(k=>k.category===f.category&&k.stations.some(s=>f.station.startsWith(s+' ')||f.station===s))
