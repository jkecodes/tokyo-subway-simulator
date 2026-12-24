import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'

// Exit tops and headhouses (docs/stations/exits-system.md, "Exit tops and headhouses").
// Built headless from the game's own data; no canvas pixels are read and nothing here is a
// claim about how a frame looks: the checks are geometric (rays, plan outlines, heights).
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
const {networkFrom}=await import('../src/lines.ts')
const {Course}=await import('../src/course.ts')
const {Ground}=await import('../src/infrastructure/ground.ts')
const {stationSurvey}=await import('../src/station-access/atlas.ts')
const {complexPlan,coursesAt,handBuilt}=await import('../src/station-access/complex-plan.ts')
const {Complex,staysBelow}=await import('../src/station-access/complex.ts')
const S=await import('../src/station-access/exit-street.ts')
const {ExitStreetView}=await import('../src/station-access/exit-street-view.ts')
const {ComplexTrip}=await import('../src/station-access/complex-trip.ts')
const {exitStyle,chooseArchetype,archetypes,patternKey}=await import('../src/station-access/headhouse-style.ts')
const {headhouseGeometry,partCorners}=await import('../src/station-access/headhouse-parts.ts')
const {wellParts}=await import('../src/station-access/exit-scene.ts')
const {proportions}=await import('../src/scene/way.ts')
const {unpackCells}=await import('../src/shibuya/footways.ts')
const {ShibuyaTrip}=await import('../src/shibuya/trip.ts')
const {shibuyaNet}=await import('../src/shibuya/plan.ts')

const pub=p=>readFileSync(new URL('../public/data/'+p,import.meta.url))
const net=networkFrom(JSON.parse(pub('rail.json'))),tracks=JSON.parse(pub('courses.json'))
const dem=(()=>{const b=gunzipSync(pub('infrastructure/ground.bin'));return new Ground(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength))})()
const atlas=JSON.parse(pub('stations/passenger-atlas.json'))
const cityRaw=(()=>{const b=gunzipSync(pub('city13.bin'));return new Int16Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength))})()
const urbanIndex=JSON.parse(pub('urban/index.json')),packCache=new Map()
const pack=id=>{if(!packCache.has(id))packCache.set(id,JSON.parse(gunzipSync(pub('urban/'+id+'.bin'))));return packCache.get(id)}
// p58 (QA: under `npm test` beside a browser the whole file was killed, no assertion named; alone it passed): each exit's
// street data was unpacked afresh from its urban cells (new point arrays for every way and building within 260 m) and
// kept for the file's whole run, about 2,000 copies of overlapping cells: a peak of about 5.4 GB. Each cell is now
// unpacked once and shared (nothing here or in the code under test writes to these arrays), and a pack's raw cells are
// dropped once all of its cells are unpacked.
const packOf=new Map(Object.entries(urbanIndex.packs).flatMap(([id,list])=>list.map(k=>[k,id])))
const cellCache=new Map(),packLeft=new Map(Object.entries(urbanIndex.packs).map(([id,list])=>[id,list.length]))
function cellData(k){
  let v=cellCache.get(k);if(v)return v
  const id=packOf.get(k);v=unpackCells(pack(id),[k]);cellCache.set(k,v)
  const left=packLeft.get(id)-1;packLeft.set(id,left);if(!left)packCache.delete(id)
  return v
}
const courses=Object.keys(tracks).flatMap(code=>[1,-1].map(dir=>new Course(net[code],dir,tracks)))
const byKey=new Map(courses.map(c=>[c.line.code+c.dir,c]))
const ground=S.groundOf((x,z)=>dem.at(x,z),0)
const tracksIndex=new S.TrackIndex(courses)
const names=[...new Set(Object.values(net).flatMap(l=>l.stops.map(s=>s.name)))].filter(n=>!handBuilt.has(n))

/** Street data around a point, as ComplexControl loads it (urban packs, else the basemap). */
function dataFor(x,z,r){
  const keys=S.cellsNear(x,z,r).filter(k=>packOf.has(k))
  let ways=[],buildings=[],data='none'
  if(keys.length){for(const k of keys){const c=cellData(k);ways.push(...c.ways);buildings.push(...c.buildings)};if(ways.length)data='urban'}
  if(!ways.length){ways=S.cityStreets(cityRaw,x,z,r);buildings=[];data=ways.length?'basemap':'none'}
  return {ways,buildings,data}
}
const rises=(c,e)=>!staysBelow(e)&&(c.net.nodes['F:'+e.key]?.[2]??0)<0
const codeOf=(c,e)=>c.plan.faces.find(f=>f.line===c.exitLine.get(e.key)).code
/** The complex as ComplexControl builds it once the exits are oriented from the street data. */
function station(name){
  const stop=Object.values(net).flatMap(l=>l.stops).find(s=>s.name===name),centre={x:stop.x,y:stop.y}
  const list=coursesAt(net,name,centre,(c,d)=>byKey.get(c+d));if(!list.length)return
  const make=()=>complexPlan({name,centre,courses:list,origin:list[0],survey:stationSurvey({name,x:centre.x,y:centre.y},atlas),ground:(x,z)=>dem.at(x,z)})
  const raw=new Complex(make()),orient={},houses=new Map()
  for(const e of raw.plan.exits){
    if(staysBelow(e))continue
    const d=dataFor(e.x,e.z,260),h=S.placeHeadhouse(e,raw.inward.get(e.key),rises(raw,e),d.buildings,tracksIndex,ground,S.carriageways(d.ways))
    houses.set(e.key,{h,d})
    if(h.kind!=='none'||h.osm!==undefined||h.doorway)orient[e.key]=[h.ux,h.uz]
  }
  const plan=make();plan.inward=orient
  return {c:new Complex(plan),raw,houses}
}
// Built on first use inside a test (not at import), so a failure while building is reported under that test's name.
let built
const stations=()=>built??=names.map(station).filter(Boolean)
// Generous per-test bounds (p58): alone the slowest test takes about 75 s; a run that stops makes this file fail on a
// named test rather than hang.
const LONG={timeout:900000}

test('archetype rules follow the data: building, at grade, narrow street, operator',()=>{
  const e={key:'k',id:'A1',connects:'street'}
  assert.equal(chooseArchetype({exit:{...e,connects:'building'},code:'G09',rises:true}),'facade-portal')
  assert.equal(chooseArchetype({exit:e,code:'G09',rises:true,house:{kind:'none',osm:5}}),'facade-portal','entrance node in a larger mapped building')
  assert.equal(chooseArchetype({exit:e,code:'JY01',rises:false}),'station-gate')
  assert.equal(chooseArchetype({exit:e,code:'G09',rises:true,street:3.2}),'open-stair')
  assert.equal(chooseArchetype({exit:e,code:'G09',rises:true,street:3.2,house:{kind:'osm'}}),'glazed-canopy','a mapped structure is roofed')
  assert.equal(chooseArchetype({exit:e,code:'G09',rises:true,street:14}),'glazed-canopy')
  assert.equal(chooseArchetype({exit:e,code:'A11',rises:true,street:14}),'concrete-box')
  // Operator materials: the same archetype never shares one material set across operators.
  const set=s=>Object.values(s.materials).map(patternKey).join(' ')
  assert.notEqual(set(exitStyle({exit:e,code:'G09',rises:true,street:14})),set(exitStyle({exit:e,code:'TQ01',rises:true,street:14})))
  assert.notEqual(set(exitStyle({exit:e,code:'A11',rises:true,street:14})),set(exitStyle({exit:e,code:'JY01',rises:true,street:14})))
  assert.notEqual(set(exitStyle({exit:e,code:'JY01',rises:false})),set(exitStyle({exit:e,code:'G09',rises:false})))
  // Different archetypes: different materials and different parts.
  const house=S.provisionalHouse({x:0,z:0},[1,0],true),flat=()=>0
  const sigs=new Set()
  for(const a of archetypes){
    const input=a==='facade-portal'?{exit:{...e,connects:'building'},code:'G09',rises:true}:a==='station-gate'?{exit:e,code:'G09',rises:false}:a==='open-stair'?{exit:e,code:'G09',rises:true,street:3}:a==='concrete-box'?{exit:e,code:'A11',rises:true,street:14}:{exit:e,code:'G09',rises:true,street:14}
    const st=exitStyle(input);assert.equal(st.archetype,a)
    const h=a==='station-gate'?S.provisionalHouse({x:0,z:0},[1,0],false):a==='facade-portal'?{...house,kind:'none',ring:[],length:0,width:0,osm:1}:house
    const g=headhouseGeometry({x:0,z:0},h,st,flat)
    assert.ok(g.parts.length>=6,`${a}: ${g.parts.length} parts`)
    sigs.add(set(st)+'|'+[...new Set(g.parts.map(p=>p.slot))].sort().join(',')+'|'+g.roofs.length+'|'+g.parts.length)
  }
  assert.equal(sigs.size,archetypes.length,'every archetype is its own structure')
})

test('every surfacing exit gets a headhouse; several archetypes, none a single template for all',LONG,()=>{
  const all=stations()
  const counts={},byGroup={}
  for(const {c,houses} of all)for(const e of c.plan.exits){
    const q=houses.get(e.key);if(!q)continue
    const st=S.styleFor(e,q.h,rises(c,e),codeOf(c,e),q.d.ways)
    counts[st.archetype]=(counts[st.archetype]??0)+1
    const k=st.group+':'+st.archetype;byGroup[k]=(byGroup[k]??0)+1
  }
  const n=Object.values(counts).reduce((a,b)=>a+b,0)
  assert.ok(n>1900,`${n} exits`)
  for(const a of archetypes)assert.ok((counts[a]??0)>=5,`${a}: ${counts[a]??0} (${JSON.stringify(counts)})`)
  for(const a of archetypes)assert.ok((counts[a]??0)<n*.5,`${a} is ${counts[a]} of ${n}: one template dominates`)
  assert.ok((byGroup['metro:glazed-canopy']??0)>100&&(byGroup['toei:concrete-box']??0)>100,JSON.stringify(byGroup))
  assert.equal(byGroup['toei:glazed-canopy']??0,0);assert.equal(byGroup['metro:concrete-box']??0,0)
})

test('headhouses stay off avenue carriageways and out of other buildings, and stand on the terrain',LONG,()=>{
  const all=stations()
  let n=0,conflicts=0,mapped=0
  const bad=[]
  for(const {c,houses} of all)for(const e of c.plan.exits){
    const q=houses.get(e.key);if(!q)continue
    const {h,d}=q,st=S.styleFor(e,h,rises(c,e),codeOf(c,e),d.ways),g=headhouseGeometry(e,h,st,ground)
    const roads=S.carriageways(d.ways);n++
    if(h.roadConflict){conflicts++;continue}
    const outside=g.parts.filter(p=>p.where!=='inside')
    for(const p of outside){
      const ring=partCorners(p),label=`${c.plan.station} ${e.label} ${st.archetype} ${p.slot}`
      // A mapped structure stands where the map has it; estimated road widths do not move it.
      // So does a doorway portal on a mapped building's wall (kind 'none', doorway).
      if(h.kind!=='osm'&&!h.doorway&&S.onCarriageway(ring,roads)){bad.push(label+' on a carriageway');break}
      const other=d.buildings.find(b=>b.ring.length>=3&&b.osm!==h.osm&&b.ring!==h.ring&&b.ring!==h.replaces&&S.ringsOverlap(ring,b.ring))
      if(other&&p.y+p.h/2>ground(p.x,p.z)+.3){bad.push(label+' in building '+other.osm);break}
      // Founded: a part standing on the floor reaches below the ground at each of its corners.
      if(p.y-p.h/2<=g.floor+.05&&partCorners(p).some(([x,z])=>p.y-p.h/2>ground(x,z)+1e-6)){bad.push(label+' floats');break}
    }
    if(d.buildings.length)mapped++
    // The floor never sinks under the ground anywhere under the structure.
    for(const [x,z] of g.footprint)if(st.archetype!=='facade-portal'&&g.floor<ground(x,z))bad.push(`${c.plan.station} ${e.label} floor under ground`)
  }
  assert.deepEqual(bad.slice(0,8),[],`${bad.length} problems`)
  assert.ok(n>1900);assert.ok(conflicts<n*.05,`${conflicts} exits whose surveyed point lies in an estimated carriageway`)
  assert.ok(mapped>=100,`${mapped} exits checked against mapped buildings`)
})

test('the stair the player climbs is the stair the headhouse covers (orientation from the street data)',LONG,()=>{
  const all=stations()
  let n=0,same=0,turned=0
  for(const {c,raw,houses} of all)for(const e of c.plan.exits){
    const q=houses.get(e.key);if(!q||!rises(c,e)||q.h.kind==='none')continue
    const [ix,iz]=c.inward.get(e.key),[rx,rz]=raw.inward.get(e.key)
    if(rx*q.h.ux+rz*q.h.uz<.999)turned++
    // The street walk places its headhouse from the full street data (260 m) and every course:
    const d=dataFor(e.x,e.z,260),h=S.placeHeadhouse(e,[ix,iz],true,d.buildings,tracksIndex,ground,S.carriageways(d.ways))
    n++;if(h.ux*ix+h.uz*iz>.999)same++
  }
  assert.ok(n>1000,`${n}`);assert.ok(turned>100,`${turned} stairs turned to fit the street`)
  assert.ok(same>=n*.97,`${same}/${n} stairs run along their headhouse`)
})

/** Rays from the stair toward the opening, in the view's own scene. */
function opening(view,climb){
  const rc=new T.Raycaster(),objects=[];view.scene.traverse(o=>{if(o.isMesh)objects.push(o)})
  const out=[]
  for(const back of [3,1.5,0]){
    const u=Math.min(back,Math.hypot(climb.a.x-climb.b.x,climb.a.z-climb.b.z)-.2)
    const f=u/Math.hypot(climb.a.x-climb.b.x,climb.a.z-climb.b.z)
    const eye=new T.Vector3(climb.b.x+(climb.a.x-climb.b.x)*f,climb.b.y+(climb.a.y-climb.b.y)*f+1.64,climb.b.z+(climb.a.z-climb.b.z)*f)
    // Aim through the doorway (1.6 m above the exit) and 5 m beyond it, out onto the street.
    const aim=new T.Vector3(climb.b.x-climb.ux*5,1.6,climb.b.z-climb.uz*5),dir=aim.clone().sub(eye).normalize()
    rc.set(eye,dir);rc.near=.05;rc.far=400
    const hit=rc.intersectObjects(objects,false).find(h=>!(h.object.material?.transparent))
    const toDoor=Math.hypot(eye.x-climb.b.x,eye.z-climb.b.z)
    out.push({hit,toDoor,sky:hit?.object.material?.side===T.BackSide})
  }
  return out
}
const sample=['表参道','赤坂見附','九段下','蔵前','銀座','大手町','新宿','池袋','上野','押上','中野','二子玉川','日本橋','三越前']
const sign={ja:'',en:'',accent:'#888'}
const ctxFor=(light='day')=>({onCross(){},label:()=>sign,gate:()=>sign,exitLabel:e=>({title:e.label,sub:''}),ground,light})
function streetFor(c,e){
  const d=dataFor(e.x,e.z,260)
  return S.exitStreet({exit:e,others:c.plan.exits,ways:d.ways,buildings:d.buildings,data:d.data,tracks:tracksIndex,ground,inward:q=>c.inward.get(q.key),rises:q=>rises(c,q),code:q=>codeOf(c,q)})
}
test('from the stair, every sampled exit top opens onto the street: no wall or slab in the way, light coming down',LONG,()=>{
  const all=stations()
  let n=0
  const kinds={}
  for(const name of sample){
    const s=all.find(x=>x.c.plan.station===name);if(!s)continue
    const {c}=s,f=c.plan.faces[0]
    for(const e of c.plan.exits.filter(e=>e.connects==='street'&&rises(c,e)).slice(0,6)){
      const trip=new ComplexTrip(c,'U:'+f.line,{kind:'exit',exit:e.key},ctxFor(n%3?'day':'night'))
      // Before the street data: the provisional top already opens to the sky.
      const climb=trip.inside.climbs.find(q=>Math.hypot(q.b.x-e.x,q.b.z-e.z)<.05)
      assert.ok(climb,`${name} ${e.label}: the walk climbs to the exit`)
      for(const r of opening(trip.inside,climb))assert.ok(!r.hit||r.sky||r.hit.distance>r.toDoor+1,`${name} ${e.label} (provisional): blocked at ${r.hit?.distance.toFixed(2)} m`)
      trip.model=streetFor(c,e)
      kinds[trip.model.style.archetype]=(kinds[trip.model.style.archetype]??0)+1
      // Same structure inside and out: the headhouse is placed along the stair the player climbs.
      assert.ok(trip.model.house.ux*climb.ux+trip.model.house.uz*climb.uz>.999||trip.model.house.kind==='none',`${name} ${e.label}: headhouse along the stair`)
      for(const r of opening(trip.inside,climb))assert.ok(!r.hit||r.sky||r.hit.distance>r.toDoor+1,`${name} ${e.label} ${trip.model.style.archetype}: blocked ${r.hit?.distance.toFixed(2)} m from the eye, door at ${r.toDoor.toFixed(2)} m`)
      const spots=[];trip.inside.scene.traverse(o=>{if(o.isSpotLight)spots.push(o)})
      assert.ok(spots.length>=1&&spots.every(l=>l.intensity>0&&l.target.position.y<l.position.y),'light falls down the stair')
      // The street scene draws the same headhouse geometry (absolute heights) as the stair view (relative).
      const view=new ExitStreetView(trip.model,ground,q=>({title:q.label,sub:''}))
      const g0=ground(e.x,e.z),inside=headhouseGeometry(e,trip.model.house,trip.model.style,(x,z)=>ground(x,z)-g0)
      assert.equal(view.houses[0].parts.length,inside.parts.length)
      view.houses[0].parts.forEach((p,i)=>{const q=inside.parts[i];assert.ok(Math.abs(p.x-q.x)<1e-9&&Math.abs(p.z-q.z)<1e-9&&Math.abs(p.y-q.y-g0)<1e-6)})
      // No box of the stair well shows above the terrain beside it.
      for(const w of wellParts({exit:e,house:trip.model.house},ground).walls)for(const [x,z] of partCorners(w))assert.ok(w.y+w.h/2<=ground(x,z)+.01,`${name} ${e.label}: well wall above ground`)
      view.dispose();trip.dispose();n++
    }
  }
  assert.ok(n>=40,`${n} exit tops`)
  assert.ok(Object.keys(kinds).length>=3,JSON.stringify(kinds))
})

test('銀座 A-exits and 渋谷 from the Fukutoshin (B5) platform: the exit tops open onto the street',LONG,()=>{
  const all=stations()
  const g=all.find(x=>x.c.plan.station==='銀座').c,f=g.plan.faces[0]
  const a=g.plan.exits.filter(e=>/^A\d/.test(e.id)&&e.connects==='street'&&rises(g,e))
  assert.ok(a.some(e=>e.id==='A9'),'Ginza A9 is a mapped street exit')
  for(const e of a){
    const trip=new ComplexTrip(g,'U:'+f.line,{kind:'exit',exit:e.key},ctxFor());trip.model=streetFor(g,e)
    const climb=trip.inside.climbs[0]
    for(const r of opening(trip.inside,climb))assert.ok(!r.hit||r.sky||r.hit.distance>r.toDoor+1,`銀座 ${e.label} ${trip.model.style.archetype} ${trip.model.house.kind}: blocked at ${r.hit?.distance.toFixed(2)} (door ${r.toDoor.toFixed(2)}) by ${r.hit?.object.geometry.type} ${r.hit?.object.material.color?.getHexString()} y=${r.hit?.point.y.toFixed(2)}`)
    trip.dispose()
  }
  // Shibuya: the street cells are loaded; the exit top shows the mapped headhouse and the street.
  const cells={};const idx=urbanIndex.packs
  for(const [id,list] of Object.entries(idx))if(['-19,8','-19,9','-18,8','-18,9','-17,8','-17,9'].some(k=>list.includes(k)))Object.assign(cells,pack(id))
  for(const exit of ['A8','A6b']){
    const trip=new ShibuyaTrip('B5N',{kind:'exit',exit},{platforms:[],cells,ground:(x,z)=>dem.at(x,z),onCross(){},label:()=>sign,exitLabel:()=>({ja:'',en:''}),light:'day'})
    const [x,z]=shibuyaNet.nodes[shibuyaNet.exits[exit]],climb=trip.inside.climbs.find(q=>Math.hypot(q.b.x-x,q.b.z-z)<.05)
    assert.ok(climb,`Shibuya ${exit}: climb to the exit`)
    let houses=0;trip.inside.scene.traverse(o=>{if(o.isMesh&&o.geometry?.type==='ExtrudeGeometry')houses++})
    assert.ok(houses>=1,`Shibuya ${exit}: headhouse roof and buildings drawn at the top`)
    for(const r of opening(trip.inside,climb))assert.ok(!r.hit||r.sky||r.hit.distance>r.toDoor+1,`Shibuya ${exit}: blocked at ${r.hit?.distance.toFixed(2)}`)
    trip.dispose()
  }
})

test('tunnel boxes near exits stay under the terrain',LONG,()=>{
  const all=stations()
  const exits=all.flatMap(({c})=>c.plan.exits.map(e=>({name:c.plan.station,e})))
  const grid=new Map();for(const q of exits){const k=Math.floor(q.e.x/64)+','+Math.floor(q.e.z/64);(grid.get(k)??grid.set(k,[]).get(k)).push(q)}
  const over=new Set();let checked=0
  for(const c of courses){
    const roof=proportions(c).roof
    for(let d=0;d<=c.length;d+=2){
      if(!c.tunnel(d))continue
      const f=c.frame(d)
      for(let i=Math.floor(f.x/64)-1;i<=Math.floor(f.x/64)+1;i++)for(let j=Math.floor(f.z/64)-1;j<=Math.floor(f.z/64)+1;j++)for(const q of grid.get(i+','+j)??[]){
        if(Math.hypot(f.x-q.e.x,f.z-q.e.z)>25)continue
        const y=dem.at(f.x,f.z);if(y===null)continue;checked++
        if(f.y+roof+.3>y)over.add(q.name)
      }
    }
  }
  assert.ok(checked>20000,`${checked} tunnel samples near exits`)
  // 四ツ谷, 赤坂見附 and 目黒 used to be listed here: the cover repair (docs/infrastructure/tunnel-cover.md)
  // moved the portals and lowered the profile there. No exception is left.
  assert.deepEqual([...over].sort(),[],[...over].join(' '))
})

test('in-station walker: the exit landing looks up a stair that reaches street level under a headhouse, with the sky beyond',LONG,async()=>{
  const {AccessScene}=await import('../src/station-access/scene.ts')
  const {Walker,endOfExit}=await import('../src/station-access/walker.ts')
  const {stationStairSpec}=await import('../src/station-access/geometry.ts')
  const made=new Map()
  const kit=new Proxy({tile:1,has:()=>false,sign(){},material(key){let m=made.get(key);if(!m){m=new T.MeshBasicMaterial();m.name=key;made.set(key,m)}return m},ownSign(){},releaseSign(){},dropSign(){}},{get(t,k){return k in t?t[k]:()=>{}}})
  const seen={}
  for(const [code,name] of [['G','銀座'],['A','浅草'],['M','銀座'],['Z','九段下'],['JY','上野']]){
    const c=byKey.get(code+1),st=c?.stations.find(s=>s.stop.name===name);if(!st)continue
    const s=stationStairSpec(c,st),w=new Walker(st.d,s.x,{minD:st.d-st.half,maxD:st.d+st.half,minX:-6,maxX:6},s)
    const scene=new T.Scene(),a=new AccessScene(c,kit,scene,w,st.stop,'day',st)
    const top=scene.children.find(o=>o.isGroup&&o.children.some(q=>q.isSpotLight)),landingY=c.place(w.top+endOfExit,s.x,0).y
    const street=st.ground??c.surfaceLevel(w.top+endOfExit)
    if(street<landingY+s.floor+s.rise-2){assert.equal(top,undefined,`${name} ${code}: elevated landing keeps its boundary`);a.dispose();continue}
    assert.ok(top,`${name} ${code}: exit top drawn`)
    const spot=top.children.find(q=>q.isSpotLight);assert.ok(spot.intensity>0&&spot.target.position.y<spot.position.y,'light falls down the stair')
    let dome;top.traverse(o=>{if(o.isMesh&&o.material.side===T.BackSide)dome=o})
    if(!dome){seen[name+code+' (at grade)']='sky';a.dispose();continue}
    // The opening is at street level: the station's ground, or at most 16 m above the landing.
    const landing=w.top+endOfExit,ground=st.ground??c.surfaceLevel(landing)
    w.upper=true;w.paid=false;w.d=landing;w.x=s.x
    const p=c.place(landing,s.x,w.height+1.55),from=new T.Vector3(p.x,p.y,p.z),opening=dome.position.y+.5
    assert.ok(opening<=ground+.6&&(opening>=ground-.6||opening>=from.y+12),`${name} ${code}: opening at ${opening.toFixed(1)}, street ${ground.toFixed(1)}`)
    // From the landing, the ray up the stair reaches the sky (no wall, slab or headhouse part in the way).
    const objects=[];scene.traverse(o=>{if(o.isMesh)objects.push(o)})
    // Aim at the middle of the doorway, 1.6 m above the street: the ray goes on into the sky.
    const to=new T.Vector3(dome.position.x,opening+1.6,dome.position.z),rc=new T.Raycaster(from,to.clone().sub(from).normalize(),.3,300)
    const hit=rc.intersectObjects(objects,false).find(h=>!h.object.material.transparent&&h.object.name!=='glass')
    seen[name+code]=!hit||hit.object.material.side===T.BackSide?'sky':(hit.object.material.name||hit.object.geometry.type)+' y='+hit.point.y.toFixed(1)+' eye '+from.y.toFixed(1)+' at '+hit.distance.toFixed(1)+' of '+from.distanceTo(to).toFixed(1)
    a.dispose();assert.equal(scene.children.includes(top),false,'disposed with the scene')
  }
  for(const [k,v] of Object.entries(seen))assert.equal(v,'sky',`${k}: the view up the stair is blocked by ${v}`)
  assert.ok(Object.keys(seen).filter(k=>!k.includes('at grade')).length>=3,Object.keys(seen).join(' '))
})
