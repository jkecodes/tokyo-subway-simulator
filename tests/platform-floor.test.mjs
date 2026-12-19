import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'

// Platform floors (QA P2-2, 目黒): the floor keeps its texture, tactile row and edge line on every
// platform edge, at desktop and phone (390 × 844, DPR 3) settings. Built headless with the game's
// real material kit; image and HDR files are replaced by empty textures, no pixels are read.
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
globalThis.window??={matchMedia:()=>({matches:false,addEventListener(){}}),devicePixelRatio:1,innerWidth:1920,innerHeight:1080}
globalThis.localStorage??={getItem:()=>null,setItem(){}}
const read=s=>readFileSync(new URL('../public'+s,import.meta.url))
const realFetch=globalThis.fetch
globalThis.fetch=async p=>new Response(read(p))
const {networkFrom}=await import('../src/lines.ts')
const {Course,loadTracks}=await import('../src/course.ts')
const {Station}=await import('../src/scene/station.ts')
const {Surfaces}=await import('../src/scene/materials.ts')
const {gapAt}=await import('../src/scene/way.ts')
const {cameraFov,viewSettings}=await import('../src/scene/adaptive.ts')
const {stationStairSpec}=await import('../src/station-access/geometry.ts')
const network=networkFrom(JSON.parse(read('/data/rail.json'))),tracks=await loadTracks()
globalThis.fetch=realFetch

// The real Surfaces kit, with its JPEG and HDR files stubbed: every material and map is the game's own.
T.TextureLoader.prototype.loadAsync=async()=>new T.Texture()
HDRLoader.prototype.loadAsync=async()=>new T.DataTexture(new Uint16Array(4),1,1)
const kit=new Surfaces()
await kit.load(()=>{},true)

const settings={
  desktop:{innerWidth:1920,innerHeight:1080,devicePixelRatio:1},
  phone:{innerWidth:390,innerHeight:844,devicePixelRatio:3},
}
// 目黒 on every course that stops there (N/I/MG and the through routes NM/IM, where it lies 21–26 km
// along the course), plus an island, a side, a stacked and an elevated platform elsewhere.
const meguro=[['N',1],['N',-1],['I',1],['I',-1],['MG',1],['MG',-1],['NM',-1],['IM',1],['IM',-1]].map(([code,dir])=>({code,dir,name:'目黒'}))
const others=[{code:'G',dir:1,stop:'G09'},{code:'G',dir:-1,stop:'G05'},{code:'T',dir:1,stop:'T09'},{code:'H',dir:-1,stop:'H05'},{code:'JK',dir:1,stop:'JK15'}]
const sample=[...meguro,...others].map(s=>{
  const c=new Course(network[s.code],s.dir,tracks),st=c.stations.find(p=>s.name?p.stop.name===s.name:p.stop.code===s.stop)
  assert.ok(st,`${s.code}${s.dir} ${s.name??s.stop}`)
  return {c,st,label:`${s.code}${s.dir>0?'+':'-'} ${st.stop.name}`}
})
assert.ok(sample.some(s=>s.st.side<0&&s.st.layout!=='stacked'),'the sample has a side platform')
assert.ok(sample.some(s=>s.st.layout==='stacked'),'the sample has a stacked platform')

/** Platform edges facing a track, in the station's lateral metres, as Station.platform draws them. */
function edges(c,st){
  const e=st.edge,gap=gapAt(c,st.d)
  if(st.side>0)return [{x:e,s:-1},{x:gap-e,s:1}]
  return st.layout==='stacked'?[{x:-e,s:1}]:[{x:-e,s:1},{x:gap+e,s:-1}]
}
function meshes(scene,key){
  const out=[];scene.traverse(o=>{if(o.isMesh&&!o.isInstancedMesh&&o.material.name===key)out.push(o)});return out
}
/** Lateral offsets of a mesh's vertices within `reach` metres along the track of d. */
function lateralsNear(c,list,d,reach=1.7){
  const f=c.frame(d),out=[]
  for(const m of list){
    const p=m.geometry.attributes.position.array
    for(let i=0;i<p.length;i+=3){
      const rx=p[i]-f.x,rz=p[i+2]-f.z
      if(Math.abs(rx*f.dx+rz*f.dz)<reach)out.push(-rx*f.dz+rz*f.dx)
    }
  }
  return out
}
function build(c,st,setting){
  Object.assign(globalThis.window,setting)
  const scene=new T.Scene()
  new Station(c,kit,st,network,scene)
  return scene
}
const tiles={granite:2.12,bumps:.304,ribs:.29,'floor-line':1}

for(const [name,setting] of Object.entries(settings))for(const {c,st,label} of sample){
  test(`${label} (${name}): textured floor, tactile row and edge line along every platform edge`,()=>{
    const scene=build(c,st,setting)
    const floor=meshes(scene,'granite')
    assert.ok(floor.length,'a granite platform floor')
    for(const m of floor){
      assert.ok(m.material.map instanceof T.Texture,'floor colour map')
      assert.ok(m.material.normalMap instanceof T.Texture&&m.material.roughnessMap instanceof T.Texture,'floor normal and roughness maps')
    }
    for(const key of ['bumps','ribs']){
      const list=meshes(scene,key)
      assert.ok(list.length&&list.every(m=>m.material.map instanceof T.Texture),`${key} tactile texture`)
      assert.ok(list.every(m=>m.material.polygonOffset),`${key} stays in front of the floor in depth`)
    }
    assert.ok(meshes(scene,'floor-line').every(m=>m.material.polygonOffset),'edge line stays in front of the floor in depth')
    // Texture coordinates stay small however far along the course the station is (目黒 IM-: d≈26 km).
    const length=2*st.half
    for(const [key,tile] of Object.entries(tiles))for(const m of meshes(scene,key)){
      const uv=m.geometry.attributes.uv.array
      let v=0;for(let i=1;i<uv.length;i+=2)v=Math.max(v,Math.abs(uv[i]))
      assert.ok(v<=length/tile+2,`${key} v up to ${v.toFixed(0)} (d ${st.d.toFixed(0)})`)
    }
    const lists={bumps:meshes(scene,'bumps'),ribs:meshes(scene,'ribs'),edge:meshes(scene,'floor-line')}
    for(const d of [st.d-st.half+3,st.d,st.d+st.half-3]){
      for(const {x,s} of edges(c,st)){
        for(const [key,offset,width] of [['bumps',.64,.152],['ribs',.87,.068],['edge',.042,.034]]){
          const want=x-s*offset,got=lateralsNear(c,lists[key],d)
          assert.ok(got.some(l=>Math.abs(l-want)<=width+.01),`${key} at lateral ${want.toFixed(2)} near d ${(d-st.d).toFixed(0)}`)
        }
      }
    }
  })
}

// FOV and cropping: from the standing position on the platform, the tactile rows of both edges are
// in view on a phone held upright as on a desktop screen.
for(const [name,{innerWidth:w,innerHeight:h}] of Object.entries(settings))for(const {c,st,label} of sample){
  test(`${label} (${name}): the tactile rows are inside the platform camera's view`,()=>{
    const aspect=w/h,camera=new T.PerspectiveCamera(cameraFov(viewSettings.platform,aspect),aspect,.035,2410)
    const e=st.edge,near=st.side*(e+.21),far=st.side<0?-e-Math.min(7.7,Math.max(4.1,st.width||5.3))+.21:gapAt(c,st.d)-e-.21
    const lateral=near+(far-near)*.55,floor=c.line.train.floor-.026,eye=stationStairSpec(c,st).floor+1.55
    for(const d0 of [st.d-st.half*.5,st.d+st.half*.5])for(const turn of [0,Math.PI]){
      const p=c.place(d0,lateral,eye),fr=c.frame(d0)
      camera.position.set(p.x,p.y,p.z);camera.rotation.set(0,fr.yaw+turn,0,'YXZ')
      camera.updateMatrixWorld();camera.updateProjectionMatrix()
      const ahead=new T.Vector3(0,0,-1).applyQuaternion(camera.quaternion)
      for(const {x,s} of edges(c,st)){
        let seen=0,ahead5=0
        for(let d=st.d-st.half+1;d<st.d+st.half-1;d+=1){
          const q=c.place(d,x-s*.64,floor+.014),v=new T.Vector3(q.x,q.y,q.z)
          if(v.clone().sub(camera.position).dot(ahead)<3)continue
          ahead5++
          v.project(camera)
          if(Math.abs(v.x)<=1&&Math.abs(v.y)<=1&&v.z<1)seen++
        }
        if(ahead5>=8)assert.ok(seen>=Math.min(8,ahead5*.5),`edge ${x.toFixed(2)}: ${seen}/${ahead5} tactile points ahead are on screen (fov ${camera.fov.toFixed(1)})`)
      }
    }
  })
}

// The guided walk view at a generic complex (目黒 is one): its schematic platform is a textured floor
// with a dotted tactile row and an edge line along every track edge.
const {Ground}=await import('../src/infrastructure/ground.ts')
const {stationSurvey}=await import('../src/station-access/atlas.ts')
const {complexPlan,coursesAt}=await import('../src/station-access/complex-plan.ts')
const {Complex}=await import('../src/station-access/complex.ts')
const S=await import('../src/station-access/exit-street.ts')
const {ComplexTrip}=await import('../src/station-access/complex-trip.ts')
const {slabMarkings,distinctSlabs}=await import('../src/station-access/guided-view.ts')
const pub=p=>readFileSync(new URL('../public/data/'+p,import.meta.url))
const raw=JSON.parse(pub('courses.json'))
const dem=(()=>{const b=gunzipSync(pub('infrastructure/ground.bin'));return new Ground(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength))})()
const atlas=JSON.parse(pub('stations/passenger-atlas.json'))
const byKey=new Map(Object.keys(raw).flatMap(code=>[1,-1].map(dir=>[code+dir,new Course(network[code],dir,raw)])))
function complexAt(name){
  const stop=Object.values(network).flatMap(l=>l.stops).find(s=>s.name===name),centre={x:stop.x,y:stop.y}
  const list=coursesAt(network,name,centre,(c,d)=>byKey.get(c+d))
  return new Complex(complexPlan({name,centre,courses:list,origin:list[0],survey:stationSurvey({name,x:centre.x,y:centre.y},atlas),ground:(x,z)=>dem.at(x,z)}))
}
const sign={ja:'',en:'',accent:'#888'}
const ctx={onCross(){},label:()=>sign,gate:()=>sign,exitLabel:e=>({title:e.label,sub:''}),ground:S.groundOf((x,z)=>dem.at(x,z),0)}
const named=(scene,name)=>{const out=[];scene.traverse(o=>{if(o.isMesh&&o.name===name)out.push(o)});return out}

let crossChecked=0
for(const name of ['目黒','表参道'])test(`${name} guided view: textured platform floor, tactile row and edge line on every track edge`,()=>{
  const c=complexAt(name)
  assert.ok(c.plan.faces.length>=2,`${name} has ${c.plan.faces.length} faces`)
  for(const f of c.plan.faces){
    const targets=[...c.plan.faces.filter(g=>g.id!==f.id).map(g=>({kind:'face',face:g.id})),...c.plan.exits.slice(0,1).map(e=>({kind:'exit',exit:e.key}))]
    for(const target of targets){
      const trip=new ComplexTrip(c,'P:'+f.id,target,ctx),scene=trip.inside['scene']
      const slabs=distinctSlabs([f,...(target.kind==='face'?[c.face(target.face)]:[])].map(g=>({x:g.x,z:g.z,floor:g.floor,ax:g.ax,az:g.az,length:60,width:7,track:g.side,island:g.side>0})))
      const floors=named(scene,'guided-platform-floor'),dots=named(scene,'guided-tactile'),lines=named(scene,'guided-edge-line')
      // Each platform keeps its floor; a stair the walk takes down through it leaves a well (walk-clearance.ts).
      const along=(m,s)=>(m.position.x-s.x)*s.ax+(m.position.z-s.z)*s.az
      for(const s of slabs){
        const runs=floors.filter(m=>Math.abs(along(m,s))<=s.length/2&&Math.abs(m.position.y-s.floor*4)<.05&&Math.abs((m.position.x-s.x)*s.az-(m.position.z-s.z)*s.ax)<.01)
        const covered=runs.reduce((n,m)=>n+m.geometry.parameters.height,0)
        assert.ok(runs.length>=1&&covered>=s.length-6.01,`${f.id}→${target.face??target.exit}: platform floor ${covered.toFixed(1)} of ${s.length} m`)
      }
      assert.ok(floors.length>=slabs.length,`${f.id}→${target.face??target.exit}: a floor on every platform`)
      assert.ok(floors.every(m=>m.material.map instanceof T.Texture&&m.material.roughnessMap instanceof T.Texture),'floor texture')
      assert.ok(dots.every(m=>m.material.map instanceof T.Texture&&m.material.polygonOffset),'tactile texture')
      // A strip `at` metres across slab s, along it within its length, on its floor.
      const on=(m,s,at)=>Math.abs((m.position.x-s.x)*s.ax+(m.position.z-s.z)*s.az)<=s.length/2&&Math.abs(m.position.y-s.floor*4)<.05&&
        Math.abs((m.position.x-s.x)*s.az-(m.position.z-s.z)*s.ax-at)<.01
      for(const s of slabs)for(const e of slabMarkings(s).edges){
        assert.ok(dots.some(m=>on(m,s,e.tactile)),`${f.id}→${target.face??target.exit}: tactile row on edge ${e.side}`)
        assert.ok(lines.some(m=>on(m,s,e.line)),`${f.id}→${target.face??target.exit}: edge line on edge ${e.side}`)
      }
      // A sourced across-the-platform transfer is not boxed into a corridor on that platform.
      const cross=target.kind==='face'&&c.plan.links.some(l=>l.kind==='cross'&&[l.a,l.b].includes(f.id)&&[l.a,l.b].includes(target.face))
      if(cross&&c.face(target.face).floor===f.floor){
        const wall=[...trip.inside['mats']].find(([col])=>col===0xd5d1c5)
        assert.equal(wall,undefined,`${f.id}→${target.face}: no corridor walls on the shared platform`);crossChecked++
      }
      trip.dispose()
    }
  }
})
test('the across-the-platform check ran (表参道 G/Z)',()=>assert.ok(crossChecked>=2,`${crossChecked} cross transfers checked`))
test('rebased sweep texture coordinates keep the seam between neighbouring batches',async()=>{
  const {Batch}=await import('../src/scene/geometry.ts')
  const c=sample.find(s=>s.label.startsWith('IM-')).c,frac=v=>v-Math.floor(v)
  for(const tile of [.304,2.12,1]){
    const vAt=(a,b,d)=>{
      const batch=new Batch(c,kit,'seam');batch.sweep('granite',a,b,[[0,0],[1,0]],0xffffff,tile,1)
      const m=batch.finish().group.children[0],p=m.geometry.attributes.position.array,uv=m.geometry.attributes.uv.array,f=c.frame(d)
      for(let i=0;i<p.length/3;i++)if(Math.hypot(p[i*3]-f.x,p[i*3+2]-f.z)<1e-3)return uv[i*2+1]
      throw Error('no vertex at '+d)
    }
    const m=26401.37,left=vAt(26350,m,m),right=vAt(m,26452,m)
    assert.ok(Math.abs(frac(left)-frac(right))<1e-3||Math.abs(Math.abs(frac(left)-frac(right))-1)<1e-3,`tile ${tile}: ${left} vs ${right}`)
    assert.ok(Math.abs(left)<400&&Math.abs(right)<400)
  }
})
