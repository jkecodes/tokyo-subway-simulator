import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const {networkFrom}=await import('../src/lines.ts')
const {Course}=await import('../src/course.ts')
const {tripTracks,platformTrackLabel}=await import('../src/hud-tracks.ts')
const net=networkFrom(JSON.parse(readFileSync(new URL('../public/data/rail.json',import.meta.url))))
const courses=JSON.parse(readFileSync(new URL('../public/data/courses.json',import.meta.url)))
const built=new Map()
const course=(code,dir)=>{const k=code+dir;if(!built.has(k))built.set(k,new Course(net[code],dir,courses));return built.get(k)}
// A riding Simulation's trip box state: its calls are the course's stations in travel order (Platform.index).
function trip(code,dir,name,stopped){
 const c=course(code,dir),calls=[...c.stations].sort((a,b)=>a.index-b.index)
 // A loop course passes its first station again at the end: take the call that has the neighbour we need.
 const k=calls.findIndex((s,j)=>s.stop.name===name&&(stopped?j+1<calls.length:j>0));assert.ok(k>=0,name+' on '+code)
 const current=stopped?calls[k]:calls[k-1],target=stopped?calls[k+1]:calls[k]
 return {sim:{course:c,current,target,final:calls.at(-1),stopped},here:calls[k],ahead:calls[k+1]}
}
// Which way the course runs at this stop, named by its next stop in line.stops (independent of numbering).
const toward=(code,dir,name)=>{
 const st=net[code].stops,loop=st[0].name===st.at(-1).name,n=loop?st.length-1:st.length,i=st.findIndex(s=>s.name===name)
 return st[loop?(i+dir+n)%n:i+dir]?.name
}

const cases=[
 // [route, station, next stop, 番線 that way]; 内回り runs 東京→神田→上野→池袋→新宿→渋谷 (complex-panel.ts).
 ['J','新宿','代々木','14'],['J','新宿','新大久保','15'],
 ['J','東京','神田','4'],['J','東京','有楽町','5'],
 ['J','上野','鶯谷','2'],['J','上野','御徒町','3'],
 ['J','渋谷','原宿','1'],['J','渋谷','恵比寿','2'],
 ['FT','渋谷','代官山','3・4'],['FT','渋谷','明治神宮前','5・6']
]

test('the trip box shows the 番線 of the station the train is stopped at, both directions, in each language',()=>{
 for(const [code,name,next,number] of cases){
  const dir=[1,-1].find(d=>toward(code,d,name)===next);assert.ok(dir,code+' '+name+' → '+next)
  const {sim,here}=trip(code,dir,name,true)
  assert.equal(here.stop.name,name)
  const m=`${code} ${name} → ${next} (dir ${dir})`
  assert.equal(tripTracks(sim,'ja').shown,number+'番線',m)
  assert.equal(tripTracks(sim,'en').shown,'Track '+number.split('・').join(' / '),m)
  assert.equal(tripTracks(sim,'zh').shown,number+' 號月台',m)
 }
})
test('while running, the trip box shows the 番線 the train will arrive on at the next stop',()=>{
 for(const [code,name,next,number] of cases){
  const dir=[1,-1].find(d=>toward(code,d,name)===next)
  const {sim}=trip(code,dir,name,false)
  assert.equal(sim.target.stop.name,name)
  assert.equal(tripTracks(sim,'ja').shown,number+'番線',`${code} arriving ${name} toward ${next}`)
  assert.equal(tripTracks(sim,'ja').next,'','no second track while running')
 }
})
test('while stopped, the "next" line carries the next stop\'s 番線 on arrival in the same direction',()=>{
 // Stopped at 代々木 (unsurveyed) on 外回り: next is 新宿, arriving on 15番線 (it goes on to 新大久保).
 // Stopped at 新大久保 on 内回り: next is 新宿, arriving on 14番線 (it goes on to 代々木).
 for(const [prev,number] of [['代々木','15'],['新大久保','14']]){
  const dir=[1,-1].find(d=>toward('J',d,prev)==='新宿')
  const {sim,ahead}=trip('J',dir,prev,true)
  assert.equal(ahead.stop.name,'新宿')
  const t=tripTracks(sim,'ja');assert.equal(t.shown,'',prev+' has no surveyed track');assert.equal(t.next,number+'番線')
 }
})
test('an unsurveyed station shows no 番線; the last stop shows no next track',()=>{
 for(const dir of [1,-1]){
  // 目白 and its neighbours 高田馬場 / 池袋: 目白 has no survey; the next stop's own track still shows.
  const {sim,ahead}=trip('J',dir,'目白',true)
  assert.equal(tripTracks(sim,'ja').shown,'','目白 dir '+dir)
  assert.equal(tripTracks(sim,'ja').next,platformTrackLabel(sim.course.line,dir,ahead,'ja'))
  const {sim:run}=trip('J',dir,'目白',false)
  assert.deepEqual(tripTracks(run,'ja'),{shown:'',next:''},'arriving 目白 dir '+dir)
 }
 const c=course('J',1),calls=[...c.stations].sort((a,b)=>a.index-b.index),last=calls.at(-1)
 assert.equal(tripTracks({course:c,current:last,target:last,final:last,stopped:true},'ja').next,'')
 assert.equal(platformTrackLabel(c.line,1,undefined,'ja'),'')
})
test('issue #9 guard: the HUD reads Platform.i, and a reversed course would differ by Platform.index',()=>{
 const c=course('J',-1),st=c.stations.find(s=>s.stop.name==='新宿')
 assert.notEqual(st.index,st.i)
 const src=readFileSync(new URL('../src/hud-tracks.ts',import.meta.url),'utf8')
 for(const m of src.matchAll(/tracksFor\([^,]+,([^,]+),/g))assert.match(m[1],/\.i$/,m[1])
 const hud=readFileSync(new URL('../src/hud.ts',import.meta.url),'utf8')
 assert.match(hud,/id="next-track"/);assert.match(hud,/tripTracks\(sim,/)
})
