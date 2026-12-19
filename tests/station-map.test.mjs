import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Complex} from '../src/station-access/complex.ts'
import {endpoint,floorLabel,fromComplex,mergeShibuya,positionOf} from '../src/station-map/model.ts'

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
test('the entry point stays out of the files that are being merged elsewhere',()=>{
  const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8')
  assert.match(read('index.html'),/stationmap/)
  // The map reads game data; it must not import the game, main or the world scene.
  for(const f of ['build','entry','model','render','ui'].map(n=>`src/station-map/${n}.ts`))
    assert.doesNotMatch(read(f),/from ['"]\.\.\/(game|main|scene\/world)\.ts['"]|station-access\/(panel|walker)\.ts/,f)
})
