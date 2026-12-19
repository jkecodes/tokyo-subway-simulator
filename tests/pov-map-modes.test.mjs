import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'

// "You are here" inset in every walking mode (docs/pov-map.md): never only the grid, never a
// stale "Platform" once the player has left the platform. Headless: currentMap + layoutMap only.
globalThis.location??={search:'',href:'http://localhost/'}
globalThis.navigator??={languages:['ja'],language:'ja'}
const context=()=>new Proxy({},{get(t,k){if(k in t)return t[k];if(k==='measureText')return s=>({width:String(s).length*10});return ()=>{}},set(t,k,v){t[k]=v;return true}})
globalThis.document??={createElement:()=>({width:256,height:256,style:{},getContext:context}),documentElement:{lang:'ja'}}
const {PerspectiveCamera}=await import('three')
const {networkFrom}=await import('../src/lines.ts')
const {Course}=await import('../src/course.ts')
const {Ground}=await import('../src/infrastructure/ground.ts')
const {stationSurvey}=await import('../src/station-access/atlas.ts')
const {complexPlan,coursesAt}=await import('../src/station-access/complex-plan.ts')
const {Complex,staysBelow}=await import('../src/station-access/complex.ts')
const S=await import('../src/station-access/exit-street.ts')
const {ComplexTrip}=await import('../src/station-access/complex-trip.ts')
const {ShibuyaTrip}=await import('../src/shibuya/trip.ts')
const {unpackCells}=await import('../src/shibuya/footways.ts')
const {currentMap,project}=await import('../src/pov/location.ts')
const {layoutMap,overlaps}=await import('../src/pov/map-layout.ts')

const pub=p=>readFileSync(new URL('../public/data/'+p,import.meta.url))
const net=networkFrom(JSON.parse(pub('rail.json'))),tracks=JSON.parse(pub('courses.json'))
const dem=(()=>{const b=gunzipSync(pub('infrastructure/ground.bin'));return new Ground(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength))})()
const atlas=JSON.parse(pub('stations/passenger-atlas.json'))
const cityRaw=(()=>{const b=gunzipSync(pub('city13.bin'));return new Int16Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength))})()
const urbanIndex=JSON.parse(pub('urban/index.json')),packCache=new Map()
const pack=id=>{if(!packCache.has(id))packCache.set(id,JSON.parse(gunzipSync(pub('urban/'+id+'.bin'))));return packCache.get(id)}
const courses=Object.keys(tracks).flatMap(code=>[1,-1].map(dir=>new Course(net[code],dir,tracks)))
const byKey=new Map(courses.map(c=>[c.line.code+c.dir,c]))
const ground=S.groundOf((x,z)=>dem.at(x,z),0)
const tracksIndex=new S.TrackIndex(courses)

function complexAt(name){
  const stop=Object.values(net).flatMap(l=>l.stops).find(s=>s.name===name),centre={x:stop.x,y:stop.y}
  const list=coursesAt(net,name,centre,(c,d)=>byKey.get(c+d))
  const plan=complexPlan({name,centre,courses:list,origin:list[0],survey:stationSurvey({name,x:centre.x,y:centre.y},atlas),ground:(x,z)=>dem.at(x,z)})
  return {complex:new Complex(plan),course:list[0].course,st:list[0].st}
}
function streetFor(c,e){
  const keys=S.cellsNear(e.x,e.z,260),packs=new Set()
  for(const k of keys)for(const [id,list] of Object.entries(urbanIndex.packs))if(list.includes(k))packs.add(id)
  let ways=[],buildings=[],data='none'
  if(packs.size){const cells=Object.assign({},...[...packs].map(pack));({ways,buildings}=unpackCells(cells,keys));if(ways.length)data='urban'}
  if(!ways.length){ways=S.cityStreets(cityRaw,e.x,e.z,260);data=ways.length?'basemap':'none'}
  const rises=q=>!staysBelow(q)&&(c.net.nodes['F:'+q.key]?.[2]??0)<0
  return S.exitStreet({exit:e,others:c.plan.exits,ways,buildings,data,tracks:tracksIndex,ground,inward:q=>c.inward.get(q.key),rises})
}
const sign={ja:'',en:'',accent:'#888'}
const ctx={onCross(){},label:()=>sign,gate:()=>sign,exitLabel:e=>({title:e.label,sub:''}),ground}
const walkAll=w=>{for(let i=0;i<30&&!w.end;i++){w.move(99999);if(!w.end&&w.atReader!==undefined)w.tap()}}

// Canvas sizes and text metrics as in pov-map-layout.test.mjs.
const sizes=[[177,80],[114,49],[142,64],[210,96]]
const cjk=c=>c.codePointAt(0)>=0x2e80
const measure=t=>[...t].reduce((a,c)=>a+(cjk(c)?10.6:c===' '?3.5:6.6),0)
/** The station platform walker left behind when a trip begins (what used to leak into the inset). */
const staleWalker=st=>({d:st.d,x:1,upper:false,paid:true,positionName:'platform',stair:{d:st.d+4,x:0}})
const PLATFORM=/ホーム|Platform|月台/

/** A real picture: a path or outline, marks in view, labels laid out without overlap. */
function picture(m,where,onPath=true){
  assert.ok(m.path.length>=2||m.layers.some(l=>l.closed&&l.pts.length>=3),`${where}: only the grid`)
  for(const [w,h] of sizes){
    const k=w/m.span,p=q=>project(q,m.center,k,w,h),L=layoutMap(m,w,h,k,measure,p)
    const shown=m.path.map(p).filter(q=>q.x>=0&&q.x<=w&&q.y>=0&&q.y<=h)
    if(!onPath)assert.ok(shown.length+L.dots.length>=1,`${where} ${w}×${h}: nothing of the walk in view`)
    const boxes=[...(L.north?[L.north]:[]),L.scale,...L.labels]
    for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++)assert.ok(!overlaps(boxes[i],boxes[j]),`${where} ${w}×${h}: overlap`)
    for(const l of L.labels)for(const a of L.arrows)assert.ok(!overlaps(l,a),`${where}: label ${l.name} on the arrow`)
  }
  // The centre is where the walk is: the path passes within a metre of it, so it is in view.
  if(!onPath)return
  const d=Math.min(...m.path.slice(1).map((b,i)=>S.edgeDistance([m.center.x,m.center.z],[m.path[i].x,m.path[i].z],[b.x,b.z])))
  assert.ok(d<1,`${where}: centre ${d.toFixed(2)} m off the path`)
}
const camera=()=>new PerspectiveCamera()

test('train ride and platform keep their pictures and captions',()=>{
  const course=new Course(net.G,1,tracks),st=course.stations[5],cam=camera(),q=course.place(st.d+300,0,1.6);cam.position.set(q.x,q.y,q.z)
  const ride=currentMap({course,viewDistance:st.d+300,mode:'passenger',camera:cam})
  assert.ok(ride.path.length>10&&ride.caption.includes('→')&&!PLATFORM.test(ride.caption))
  const at=course.place(st.d,1,1.6);cam.position.set(at.x,at.y,at.z)
  const plat=currentMap({course,viewDistance:st.d,mode:'platform',camera:cam,footStation:st,walker:staleWalker(st)})
  assert.ok(PLATFORM.test(plat.caption),plat.caption);picture(plat,'platform',false)
})

test('concourse walker (upper): gate line, exit stair and the stair down, no "Platform" caption',()=>{
  const course=new Course(net.G,1,tracks)
  for(const st of course.stations.slice(0,8))for(const [name,paid,u] of [['paid-concourse',true,2],['unpaid-concourse',false,8],['exit-top',false,17]]){
    const stair={d:st.d+3,x:-.4,run:6,rise:4},w={d:stair.d+stair.run+u,x:stair.x,upper:true,paid,positionName:name,stair}
    const cam=camera(),q=course.place(w.d,w.x,1.6);cam.position.set(q.x,q.y,q.z)
    const m=currentMap({course,viewDistance:st.d,mode:'platform',camera:cam,footStation:st,walker:w})
    assert.ok(!PLATFORM.test(m.caption),`${st.stop.code} ${name}: ${m.caption}`)
    assert.ok(m.marks.some(k=>k.name==='改札')&&m.marks.some(k=>k.name==='出口')&&m.marks.some(k=>k.name==='ホームへ'))
    assert.ok(!m.marks.some(k=>k.name==='ホーム階段'),'no stale platform-stairs mark')
    picture(m,`${st.stop.code} ${name}`)
  }
})

function exitTrip(name,pick=()=>true){
  const {complex:c,course,st}=complexAt(name),f=c.plan.faces[0]
  for(const e of c.plan.exits.filter(e=>e.connects==='street'&&pick(e))){
    const trip=new ComplexTrip(c,'U:'+f.line,{kind:'exit',exit:e.key},ctx);trip.model=streetFor(c,e)
    return {trip,course,st,e}
  }
  throw Error('no street exit at '+name)
}
for(const name of ['表参道','銀座'])test(`generic exit walk at ${name}: station plan inside, streets outside`,()=>{
  const {trip,course,st,e}=exitTrip(name),src={course,viewDistance:st.d,mode:'platform',camera:camera(),footStation:st,walker:staleWalker(st),complexTrip:trip}
  let m=currentMap(src)
  assert.equal(m.key,'構内図');assert.ok(!PLATFORM.test(m.caption)&&m.caption.includes('改札外'),m.caption)
  assert.ok(m.marks.some(k=>k.name==='出口 '+e.label),'the exit being walked to is marked')
  assert.ok(!m.marks.some(k=>k.name==='ホーム階段'),'no stale platform-stairs mark')
  assert.ok(m.layers.some(l=>l.kind==='corridor')&&m.layers.some(l=>l.kind==='platform'))
  picture(m,name+' start')
  trip.move(trip.inside.walk.length/2);m=currentMap(src)
  const s=trip.inside.walk.sample();assert.ok(Math.hypot(m.center.x-s.x,m.center.z-s.z)<1e-9);picture(m,name+' half')
  walkAll(trip.inside.walk);m=currentMap(src);assert.ok(m.caption.includes(trip.inside.walk.floor));picture(m,name+' top')
  assert.equal(trip.toStreet(),true);m=currentMap(src)
  assert.ok(m.caption.startsWith('出口 '+e.label)&&m.caption.includes('地上'),m.caption);assert.ok(!PLATFORM.test(m.caption))
  assert.ok(m.layers.some(l=>l.kind==='road'||l.kind==='footway'),'streets drawn')
  if(trip.model.data==='urban')assert.ok(m.layers.some(l=>l.kind==='building'),'buildings drawn')
  picture(m,name+' street');trip.move(15);picture(currentMap(src),name+' street +15 m')
  trip.dispose()
})

test('generic transfer at 九段下: walk path, gates and the destination platform label',()=>{
  const {complex:c,course,st}=complexAt('九段下'),a=c.plan.faces[0],b=c.plan.faces.find(f=>f.line!==a.line)
  const trip=new ComplexTrip(c,'P:'+a.id,{kind:'face',face:b.id},ctx)
  const src={course,viewDistance:st.d,mode:'platform',camera:camera(),footStation:st,walker:staleWalker(st),complexTrip:trip}
  let m=currentMap(src)
  assert.ok(m.caption.includes('改札内')&&!PLATFORM.test(m.caption),m.caption)
  assert.ok(m.marks[0].name.includes(b.towards),'destination first: '+m.marks[0].name)
  assert.equal(m.marks.filter(k=>k.name.endsWith('改札')).length,trip.inside.walk.readers.length)
  picture(m,'九段下 start');walkAll(trip.inside.walk);picture(currentMap(src),'九段下 end')
  trip.dispose()
})

test('Shibuya A8: interchange plan inside, Hachiko street outside',()=>{
  const course=new Course(net.G,1,tracks),st=course.stations.find(s=>s.stop.name==='渋谷')
  const platforms=atlas.stations['渋谷'].platforms.map(w=>atlas.platforms[w])
  const trip=new ShibuyaTrip('B3W',{kind:'exit',exit:'A8'},{platforms,cells:undefined,ground:(x,z)=>dem.at(x,z),onCross(){},label:()=>sign,exitLabel:()=>({ja:'x',en:'x'})})
  const src={course,viewDistance:st.d,mode:'platform',camera:camera(),footStation:st,walker:staleWalker(st),shibuya:trip}
  let m=currentMap(src)
  assert.equal(m.key,'構内図');assert.ok(m.caption.includes('B3')&&m.caption.includes('改札内')&&!PLATFORM.test(m.caption),m.caption)
  assert.ok(m.marks.some(k=>k.name==='出口 A8')&&m.marks.some(k=>k.name==='ハチ公改札'))
  assert.ok(m.layers.some(l=>l.kind==='platform'),'mapped platform outlines');picture(m,'Shibuya B3')
  for(let i=0;i<10&&!trip.inside.walk.end;i++){trip.move(9999);trip.tap()}
  m=currentMap(src);assert.ok(m.caption.includes('改札外'));picture(m,'Shibuya A8 top')
  trip.cells=JSON.parse(gunzipSync(pub('urban/-3_1.bin')));assert.equal(trip.toStreet(),true)
  m=currentMap(src);assert.ok(m.caption.startsWith('出口 A8')&&m.caption.includes('地上'),m.caption)
  assert.ok(m.layers.some(l=>l.kind==='building')&&m.layers.some(l=>l.kind==='house'),'buildings and the A8 headhouse')
  picture(m,'Shibuya street');trip.move(30);picture(currentMap(src),'Shibuya street +30 m')
  trip.dispose()
})

test('Musashi-Kosugi New South Gate: plan, then street, never the old platform stairs',()=>{
  const {trip,course,st,e}=exitTrip('武蔵小杉',e=>e.osm===9903823696)
  const src={course,viewDistance:st.d,mode:'platform',camera:camera(),footStation:st,walker:staleWalker(st),complexTrip:trip}
  picture(currentMap(src),'Kosugi start');walkAll(trip.inside.walk)
  assert.equal(trip.toStreet(),true)
  const m=currentMap(src);assert.ok(m.caption.startsWith('出口 '+e.label)&&!m.marks.some(k=>PLATFORM.test(k.name)),m.caption)
  picture(m,'Kosugi street');trip.dispose()
})

test('hand-built walks keep their own schematics (Azabudai, Toranomon, Kamata/Kanda)',()=>{
  const course=new Course(net.H,1,tracks),st=course.stations[3],cam=camera()
  const base={course,viewDistance:st.d,mode:'platform',camera:cam,footStation:st}
  const az=currentMap({...base,azabudai:{camera:cam,walk:{along:10,distance:10}}})
  assert.equal(az.key,'公共通路模式図');assert.equal(az.geographic,false);assert.equal(az.layers.length,0);assert.ok(az.path.length>2)
  const tora=currentMap({...base,toranomon:{camera:cam,walk:{d:20}}})
  assert.equal(tora.key,'地下乗換模式図');assert.equal(tora.layers.length,0)
  const walk={sample:d=>({x:d,z:0}),metres:[0,10,20],distance:5,length:20,from:'A',to:'B'}
  const kamata=currentMap({...base,kamata:{camera:cam,walk}})
  assert.equal(kamata.key,'蒲田乗換');assert.equal(kamata.caption,'A → B · 5 / 20 m')
  assert.equal(currentMap({...base,kanda:{camera:cam,walk}}).key,'神田乗換')
})
