import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'

// Tunnel portals: where open track meets a tunnel, no ground and no portal or
// cutting structure may stand inside a running train's envelope. Built headless:
// the terrain is the drawn mesh's own height function and the track batches are
// the meshes the game adds to the scene; no canvas pixels are read.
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
const read=s=>readFileSync(new URL('../public'+s,import.meta.url))
const realFetch=globalThis.fetch
globalThis.fetch=async p=>new Response(read(p))
const {networkFrom}=await import('../src/lines.ts')
const {Course,loadTracks}=await import('../src/course.ts')
const {CorridorLandscape}=await import('../src/infrastructure/landscape.ts')
const {trackSection,gapAt,isTube}=await import('../src/scene/way.ts')
const network=networkFrom(JSON.parse(read('/data/rail.json'))),tracks=await loadTracks()
globalThis.fetch=realFetch

/** Open-side reach checked from each portal (metres of track). */
const REACH=150
/** Every change of cover between open track and tunnel, read from the course
 * zones directly (not from the scenery code under test). */
function portalsOf(c){
  const z=c.track.zones,out=[]
  for(let i=1;i<z.length;i++)if(z[i-1][1]!==z[i][1]&&z[i][0]>=0&&z[i][0]<=c.length)out.push({d:z[i][0],open:z[i][1]?-1:1})
  return out
}
const courses=[]
for(const code of Object.keys(tracks))for(const dir of [1,-1]){
  if(!network[code])continue
  const c=new Course(network[code],dir,tracks)
  if(portalsOf(c).length)courses.push(c)
}
const station=c=>c.nearest.bind(c)
function kit(){
  const made=new Map()
  return new Proxy({tile:1,material(key){let m=made.get(key);if(!m){m=new T.MeshBasicMaterial();m.name=key;made.set(key,m)}return m},ownSign(){},releaseSign(){},dropSign(){}},
    {get(t,k){return k in t?t[k]:()=>{}}})
}

test('every course with a portal is checked',()=>{
  assert.ok(courses.length>=80,`${courses.length} directional courses with portals`)
  assert.ok(courses.reduce((n,c)=>n+portalsOf(c).length,0)>=600)
})

test('no ground rises into a running envelope on the open approach to any tunnel portal',()=>{
  const bad=[]
  for(const c of courses){
    const land=new CorridorLandscape(c,null,null),w=c.line.train.width/2,near=station(c)
    for(const p of portalsOf(c)){
      for(let k=0;k<=REACH;k++){
        const d=p.d+p.open*k
        if(d<0||d>c.length||c.tunnel(d))continue
        const f=c.frame(d),gap=gapAt(c,d)
        for(const x of [-w,-w/2,0,w/2,w,gap-w,gap,gap+w]){
          const g=land.surface(f.x-f.dz*x,f.z+f.dx*x)
          // Ground at the rail head already buries rails and wheels; the
          // envelope runs from there to the roof.
          if(g!==null&&g>f.y+.001)bad.push(`${c.line.code}${c.dir>0?'↑':'↓'} portal ${p.d.toFixed(0)} (${near(p.d).stop.code}) d=${d.toFixed(0)} x=${x.toFixed(1)}: ground ${(g-f.y).toFixed(2)} m over the rail${g>f.y+c.line.train.height?' and over the roof':''}`)
        }
      }
    }
    land.dispose()
  }
  assert.deepEqual(bad.slice(0,12),[],`${bad.length} samples of ground inside an envelope`)
})

/** Track-local coordinates (d along, x right, y above the rail head): the
 * nearest of a sparse set of frames, refined by projection on the track. */
function localizer(c,a,z){
  const frames=[];for(let d=a;d<=z;d+=4)frames.push([d,c.frame(d)])
  return v=>{
    let best=Infinity,bd=a
    for(const [d,p] of frames){const r=(v.x-p.x)**2+(v.z-p.z)**2;if(r<best){best=r;bd=d}}
    for(let k=0;k<3;k++){const p=c.frame(bd);bd+=(v.x-p.x)*p.dx+(v.z-p.z)*p.dz}
    const p=c.frame(bd)
    return {d:bd,x:(v.x-p.x)*-p.dz+(v.z-p.z)*p.dx,y:v.y-p.y}
  }
}
/** Triangle against axis-aligned box, separating axes (Akenine-Möller). */
function triangleMeetsBox(tri,lo,hi){
  const c=[0,1,2].map(k=>(lo[k]+hi[k])/2),h=[0,1,2].map(k=>(hi[k]-lo[k])/2)
  const v=tri.map(p=>p.map((x,k)=>x-c[k]))
  const sub=(p,q)=>p.map((x,k)=>x-q[k]),cross=(p,q)=>[p[1]*q[2]-p[2]*q[1],p[2]*q[0]-p[0]*q[2],p[0]*q[1]-p[1]*q[0]]
  const dot=(p,q)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2]
  const e=[sub(v[1],v[0]),sub(v[2],v[1]),sub(v[0],v[2])]
  const axes=[[1,0,0],[0,1,0],[0,0,1],cross(e[0],e[1])]
  for(const f of e)for(const u of [[1,0,0],[0,1,0],[0,0,1]])axes.push(cross(u,f))
  for(const ax of axes){
    if(Math.abs(ax[0])+Math.abs(ax[1])+Math.abs(ax[2])<1e-12)continue
    const p=v.map(q=>dot(q,ax)),r=h[0]*Math.abs(ax[0])+h[1]*Math.abs(ax[1])+h[2]*Math.abs(ax[2])
    if(Math.min(...p)>r-1e-9||Math.max(...p)<-r+1e-9)return false
  }
  return true
}
/** Parts of `root` inside a running envelope within [a,z]: the ridden track,
 * and the opposite track wherever it is drawn (not inside a single-bore tube,
 * where only the ridden bore is modelled). Parts lower than 0.45 m
 * (fastenings, sleepers) are ignored, as in the station envelope audit. */
function intrusions(c,root,a,z){
  const local=localizer(c,a-30,z+30),train=c.line.train,w=train.width/2+.02,hits=[]
  // Tunnel cover is stored every 2 m: treat a part within 2 m of a tube as in it.
  const tube=d=>[-2,0,2].some(e=>c.tunnel(d+e)&&isTube(c,d+e))
  const check=(l,label,exact)=>{
    let d0=Infinity,d1=-Infinity,x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity
    for(const q of l){d0=Math.min(d0,q.d);d1=Math.max(d1,q.d);x0=Math.min(x0,q.x);x1=Math.max(x1,q.x);y0=Math.min(y0,q.y);y1=Math.max(y1,q.y)}
    if(d1<a||d0>z||y1<=.45||y0>=train.height+.05)return
    const dm=(Math.max(d0,a)+Math.min(d1,z))/2,tracks=[0]
    if(!tube(d0)&&!tube(d1)&&!tube(dm))tracks.push(gapAt(c,dm))
    for(const t of tracks){
      if(x1<=t-w||x0>=t+w)continue
      // Large flat parts (a portal face) are tested exactly, not by their bounds.
      if(exact&&!triangleMeetsBox(l.map(q=>[q.d,q.x,q.y]),[a,t-w,.45],[z,t+w,train.height+.05]))continue
      hits.push(`${label} d${d0.toFixed(1)}..${d1.toFixed(1)} x${x0.toFixed(2)}..${x1.toFixed(2)} y${y0.toFixed(2)}..${y1.toFixed(2)} (${t?'opposite':'ridden'})`)
    }
  }
  const m=new T.Matrix4(),v=new T.Vector3()
  root.updateMatrixWorld(true)
  root.traverse(o=>{
    if(!o.isMesh)return
    const g=o.geometry,name=o.material.name
    if(o.isInstancedMesh){
      g.computeBoundingBox();const b=g.boundingBox
      for(let i=0;i<o.count;i++){
        o.getMatrixAt(i,m);m.premultiply(o.matrixWorld)
        const pts=[];for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const zz of [b.min.z,b.max.z])pts.push(local(v.set(x,y,zz).applyMatrix4(m)))
        check(pts,name)
      }
      return
    }
    // Localise each vertex once; triangles share them.
    const pos=g.attributes.position,idx=g.index,n=(idx?idx.count:pos.count)/3,cache=new Array(pos.count)
    const at=k=>cache[k]??=local(v.fromBufferAttribute(pos,k).applyMatrix4(o.matrixWorld))
    for(let i=0;i<n;i++)check([0,1,2].map(j=>at(idx?idx.getX(i*3+j):i*3+j)),name,true)
  })
  return hits
}

test('the structure audit reports a wall standing across the approach',()=>{
  const c=courses.find(c=>c.line.code==='H'&&c.dir===1),p=portalsOf(c)[0],scene=new T.Scene()
  const d=p.d+p.open*20,q=c.place(d,0),box=new T.Mesh(new T.BoxGeometry(8,3,.5),new T.MeshBasicMaterial())
  box.position.set(q.x,q.y+1.5,q.z);box.rotation.y=q.yaw;scene.add(box)
  assert.ok(intrusions(c,scene,p.d-40,p.d+40).length>0)
})

test('no portal, approach cutting or tunnel-mouth part stands in a running envelope',()=>{
  const bad=[]
  for(const c of courses){
    if(!c.track.profile.some(p=>p[1]!==0))continue
    for(const p of portalsOf(c)){
      const a=p.d-40,z=p.d+40,scene=new T.Scene(),batches=[]
      for(let s=a;s<z;s+=40){const b=trackSection(c,kit(),s,s+30);batches.push(b);scene.add(b.group)}
      for(const h of intrusions(c,scene,Math.max(0,a),Math.min(c.length,z)))bad.push(`${c.line.code}${c.dir>0?'↑':'↓'} portal ${p.d.toFixed(0)}: ${h}`)
      batches.forEach(b=>b.dispose())
    }
  }
  assert.deepEqual(bad.slice(0,12),[],`${bad.length} parts inside an envelope`)
})
