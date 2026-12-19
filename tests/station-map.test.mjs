import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Complex} from '../src/station-access/complex.ts'
import {endpoint,floorLabel,fromComplex,mergeShibuya,positionOf,routeToExit} from '../src/station-map/model.ts'

const exit=(id,x,z,connects='street')=>({key:'s:'+id,id,label:id,x,z,lat:35.66,lon:139.7,connects,source:'survey',confidence:'medium'})
const face=(id,line,floor,concourse,x,z)=>({id,line,code:line,dir:1,heading:1,towards:'X',x,z,side:1,ax:1,az:0,floor,concourse})
// Two lines on different floors, one exit, one surveyed transfer: the smallest complex that has stairs, a gate and a link.
const plan={station:'試験',faces:[face('G+','G',-2,-1,0,0),face('Z+','Z',-4,-1,0,30)],exits:[exit('A1',40,10),exit('B2',-40,10)],
  links:[{a:'G+',b:'Z+',paid:true,kind:'stairs',summary:'stairs',source:'test',confidence:'low',schematic:false}]}

test('floor labels: street is 1F, basements are B n',()=>{
  assert.deepEqual([-5,-1,0,1].map(floorLabel),['B5','B1','1F','2F'])
})
test('a complex becomes a map with its platforms, gates, stairs, exits and transfers',()=>{
  const m=fromComplex(new Complex(plan),{half:new Map([['G+',55]]),colour:c=>c==='G'?'#f90':'#09f'})
  assert.equal(m.station,'試験')
  assert.deepEqual(m.platforms.map(p=>[p.id,p.floor,p.half,p.measured,p.color]),[['G+',-2,55,true,'#f90'],['Z+',-4,70,false,'#09f']])
  assert.ok(m.nodes.some(n=>n.kind==='gate'),'one fare gate per line')
  assert.ok(m.edges.some(e=>e.kind==='stairs'),'floors are joined by stairs')
  assert.deepEqual(m.exits.map(e=>[e.id,e.linked]),[['A1',true],['B2',true]])
  assert.equal(m.transfers.length,1);assert.equal(m.transfers[0].unverified,true,'low confidence reads as unverified')
  assert.deepEqual(m.floors,[...m.floors].sort((a,b)=>a-b));assert.ok(m.floors.includes(-4)&&m.floors.includes(0))
  assert.deepEqual(m.lines.sort(),['G','Z'])
})
test('every edge of a map joins two things the map contains',()=>{
  const m=fromComplex(new Complex(plan))
  for(const e of m.edges){assert.ok(endpoint(m,e.a),'unknown endpoint '+e.a);assert.ok(endpoint(m,e.b),'unknown endpoint '+e.b)}
  assert.deepEqual(positionOf(m,'G+'),{x:0,z:0,floor:-2})
  assert.equal(positionOf(m,'nowhere'),undefined)
})
test("Shibuya keeps its hand-built plan and overlays the rest unlinked",()=>{
  const generic=fromComplex(new Complex({station:'渋谷',faces:[face('G+','G',3,0,0,0),face('Z+','Z',-3,-1,10,0),face('TQ+','TQ',-5,-1,20,0)],
    exits:[exit('A8',0,0),exit('Q1',100,100)],links:[
      {a:'G+',b:'Z+',paid:false,kind:'concourse',summary:'out of gate',source:'t',confidence:'medium',schematic:false},
      {a:'Z+',b:'TQ+',paid:true,kind:'concourse',summary:'both hand-built',source:'t',confidence:'medium',schematic:false}]}))
  const m=mergeShibuya(generic)
  assert.equal(m.handBuilt,true)
  assert.deepEqual(m.platforms.filter(p=>p.handBuilt).map(p=>p.id).sort(),['H:B3E','H:B3W','H:B5N','H:B5S'])
  assert.deepEqual(m.platforms.filter(p=>!p.handBuilt).map(p=>p.id),['G+'],'a hand-built face replaces the generic face of its line')
  for(const e of m.edges){assert.ok(endpoint(m,e.a),e.a);assert.ok(endpoint(m,e.b),e.b)}
  assert.ok(m.edges.some(e=>e.kind==='escalator'),'the sourced escalators survive')
  assert.ok(m.nodes.some(n=>n.kind==='gate'&&n.label==='Hachiko')&&m.nodes.some(n=>n.kind==='gate'&&n.label==='Dogenzaka'))
  assert.deepEqual(m.exits.filter(e=>e.linked).map(e=>e.id).sort(),['A6b','A8'])
  assert.ok(m.exits.some(e=>e.id==='Q1'&&!e.linked),'a surveyed exit without a mapped route is kept, unlinked')
  // A transfer between a replaced face and a kept one is re-pointed; one between two replaced faces is the hand-built B3↔B5 row.
  for(const t of m.transfers){assert.ok(m.platforms.some(p=>p.id===t.a)&&m.platforms.some(p=>p.id===t.b),`${t.a} ↔ ${t.b}`)}
  assert.ok(m.transfers.some(t=>t.a==='G+'||t.b==='G+'))
})
test("Shibuya's hand-built platforms stand where the game's course platforms are, and their nodes follow",()=>{
  const generic=fromComplex(new Complex({station:'渋谷',faces:[face('Z+','Z',-3,-1,500,300),face('TQ+','TQ',-5,-1,-900,700)],exits:[],links:[]}))
  const m=mergeShibuya(generic)
  const at=id=>m.platforms.find(p=>p.id===id)
  assert.deepEqual([at('H:B3E').x,at('H:B3E').z],[500,300],'B3E is the Z course platform')
  assert.deepEqual([at('H:B5S').x,at('H:B5S').z],[-900,700],'B5S is the TQ course platform')
  assert.equal(at('H:B3E').half,generic.platforms.find(p=>p.id==='Z+').half)
  // A hand-built face without a course platform (DT, F here) keeps its own position, and a node on its floor stays put.
  assert.equal(at('H:B3W').measured,false)
  const near=m.nodes.filter(n=>n.floor<=-4&&Math.hypot(n.x-(-900),n.z-700)<300)
  assert.ok(near.length>0,'the B4 passage nodes moved with the platforms (they were ~3.4 km away before)')
})
test('the entry point stays out of the files that are being merged elsewhere',()=>{
  const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8')
  assert.match(read('index.html'),/stationmap/)
  // The map reads game data; it must not import the game, main or the world scene.
  for(const f of ['build','entry','model','render','render2d','surround','ui'].map(n=>`src/station-map/${n}.ts`))
    assert.doesNotMatch(read(f),/from ['"]\.\.\/(game|main|scene\/world)\.ts['"]|station-access\/(panel|walker)\.ts/,f)
})

test('the route to an exit runs from the nearest fare gate, floor by floor, and ends at the exit',()=>{
  const m=fromComplex(new Complex(plan))
  const r=routeToExit(m,'s:A1')
  assert.ok(r&&r.gate?.kind==='gate','starts at a fare gate')
  assert.equal(r.path.at(-1).replace(/^E:/,''),'s:A1');assert.equal(r.path[0],r.gate.id)
  assert.ok(r.steps.some(s=>s.kind==='stairs'),'the platform floors are below the street, so there are stairs')
  assert.ok(r.metres>0)
  assert.equal(r.steps[0].from,r.gate.floor,'steps are in walking order: the first leaves the gate floor');assert.equal(r.steps.at(-1).to,m.exits.find(e=>e.key==='s:A1').floor,'the last arrives at the exit floor')
  for(const id of r.path)assert.ok(endpoint(m,id),id)
  assert.equal(routeToExit(m,'nobody'),null)
  const lone=routeToExit({...m,edges:m.edges.filter(e=>!e.a.includes('A1')&&!e.b.includes('A1'))},'s:A1')
  assert.equal(lone,null,'a surveyed exit without a mapped walk has no route')
})
test("Shibuya's hand-built exits are reached through the Hachiko or Dogenzaka gate",()=>{
  const m=mergeShibuya(fromComplex(new Complex({station:'渋谷',faces:[face('G+','G',3,0,0,0)],exits:[exit('Q1',100,100)],links:[]})))
  for(const id of ['A8','A6b']){
    const r=routeToExit(m,'HE:'+id)
    assert.ok(r,id);assert.ok(['Hachiko','Dogenzaka'].includes(r.gate?.label),id+' gate '+r.gate?.label)
  }
})
// The surroundings, read from the real data files with fetch pointed at public/.
const root=new URL('../public',import.meta.url)
globalThis.fetch=async url=>{
  try{const body=readFileSync(new URL('.'+String(url).split('?')[0],root+'/'));return new Response(body,{status:200})}catch{return new Response('',{status:404})}
}
test('the surroundings of 渋谷 come from the urban packs; of 大手町 from the basemap, with the street transfer to 東京',async()=>{
  const {loadSurround,SURROUND_RADIUS}=await import('../src/station-map/surround.ts')
  const {loadNetwork}=await import('../src/lines.ts')
  const net=await loadNetwork(),stop=n=>Object.values(net).flatMap(l=>l.stops).find(s=>s.name===n)
  const at=n=>({station:n,centre:{x:stop(n).x,z:stop(n).y}})
  const shibuya=await loadSurround(at('渋谷'))
  assert.equal(shibuya.data,'urban');assert.ok(shibuya.buildings.length>200&&shibuya.ways.length>50)
  assert.ok(shibuya.landmarks.some(l=>/Scramble/.test(l.name)),'Shibuya Scramble Square is a catalogued landmark 78 m away')
  assert.ok(shibuya.landmarks.every(l=>l.distance<=shibuya.loaded))
  const otemachi=await loadSurround(at('大手町'))
  assert.ok(otemachi.ways.length>50);assert.ok(['basemap','urban'].includes(otemachi.data))
  if(otemachi.data==='basemap')assert.equal(otemachi.buildings.length,0,'the basemap never supplies buildings')
  const t=otemachi.transfers.find(t=>[t.from,t.to].includes('東京'))
  assert.ok(t,'東京↔大手町 is one of the nine different-name street transfers');assert.equal(t.paid,false)
  assert.ok(otemachi.loaded>=SURROUND_RADIUS)
  assert.ok(otemachi.stations.some(s=>s.name==='東京'))
  const nowhere=await loadSurround({station:'x',centre:{x:90000,z:90000}})
  assert.equal(nowhere.data,'none');assert.equal(nowhere.ways.length+nowhere.buildings.length,0,'no data is reported as none, never invented')
})

test('the nearest floor of the map to a fractional height',async()=>{
  const {nearestFloor}=await import('../src/station-map/model.ts')
  assert.equal(nearestFloor([-5,-3,0,3],-3.4),-3);assert.equal(nearestFloor([-5,-3,0,3],-4.2),-5);assert.equal(nearestFloor([-5,-3,0,3],1.4),0);assert.equal(nearestFloor([],2),0)
})
test('the station map has its own key in the controls registry, apart from M (HUD)',async()=>{
  const {resolveBinding}=await import('../src/controls/bindings.ts')
  assert.equal(resolveBinding('platform','Quote','down'),'station-map')
  assert.equal(resolveBinding('platform','KeyM','down'),'hide')
  assert.notEqual(resolveBinding('ride','Quote','down'),'station-map','only while walking')
})
