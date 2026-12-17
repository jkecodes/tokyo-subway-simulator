import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {stationSurvey} from '../src/station-access/atlas.ts'
import {mappedWidth,reviewedStop} from '../src/station-access/topology.ts'
import {stationStairSpec} from '../src/station-access/geometry.ts'
import {networkFrom} from '../src/lines.ts'
import {Course} from '../src/course.ts'
const read=x=>JSON.parse(readFileSync(new URL('../public/data/'+x,import.meta.url)))
const db=read('stations/passenger-atlas.json'),r=read('rail.json'),tracks=read('courses.json')
test('every shipped feature resolves to a real OSM object and finite geometry; no stale names',()=>{
  const names=new Set(Object.values(r).flatMap(l=>l.stops.map(s=>s.name)))
  for(const [name,group] of Object.entries(db.stations)){
    assert(names.has(name));assert(group.exits.length||group.platforms.length)
    for(const id of group.exits){const e=db.exits[id];assert.equal(e.node,id);assert(e.lon>138&&e.lon<142&&e.lat>34&&e.lat<38);assert(e.xy.every(Number.isFinite))}
    for(const id of group.platforms){const p=db.platforms[id];assert.equal(p.way,id);assert(p.ring.length>=3&&p.ring.every(x=>x.length===2&&x.every(Number.isFinite)))}
  }
  const ginza=r.G.stops.find(s=>s.name==='銀座')
  assert(stationSurvey(ginza,db).exits.length>2)
  assert.equal(stationSurvey({...ginza,x:0,y:90000},db),undefined)
})
test('operator overrides correct a model default but never overwrite sourced courses',()=>{
  const f=()=>({x:0,y:0,z:0,dx:0,dz:1,yaw:0,pitch:0})
  const s={side:-1,src:0,d:10,i:0}
  assert.equal(reviewedStop(s,'J20',undefined,f).side,1)
  assert.equal(reviewedStop({...s,side:1},'J19',undefined,f).side,-1)
  const known={...s,src:2};assert.equal(reviewedStop(known,'J20',undefined,f),known)
  assert.equal(reviewedStop(s,'X',undefined,f),s)
})
test('cross sections reject ambiguous, non-adjacent and different-storey footprints',()=>{
  const fs=[-8,0,8].map(z=>({x:0,y:0,z,dx:0,dz:1,yaw:0,pitch:0}))
  const p={way:1,level:'-1',ring:[[-1.6,-20],[-7.9,-20],[-7.9,20],[-1.6,20]]}
  const map=(...platforms)=>({exits:[],platforms})
  assert.equal(mappedWidth(map(p),fs,1,'-1'),6.3)
  assert.equal(mappedWidth(map(p),fs,-1),undefined)
  assert.equal(mappedWidth(map(p,p),fs,1),undefined)
  assert.equal(mappedWidth(map(p),fs,1,'-2'),undefined)
})
test('same mesh/walk dimensions on both directions, and explicit measured-data gaps on all route rows',()=>{
  const net=networkFrom(r)
  for(const dir of [-1,1]){
    const course=new Course(net.G,dir,tracks),st=course.stations[3],a=stationStairSpec(course,st)
    assert.equal(a.d,st.d-9.5);assert.equal(a.floor,course.line.train.floor-.026)
    assert.equal(a.count*a.stepRise,a.rise);assert.equal(a.count*a.stepRun,a.run)
    assert(a.width>1.5&&a.run<st.half)
  }
  const rows=readFileSync(new URL('../docs/stations/coverage.csv',import.meta.url),'utf8').trimEnd().split('\n').slice(1)
  assert.equal(rows.length,Object.values(r).reduce((t,line)=>t+line.stops.length,0))
  assert.equal(new Set(rows.map(row=>row.split(',').slice(0,2).join())).size,rows.length)
})
test('public connections are segment-specific; no implicit cross-station or paid-area shortcut',async()=>{
  const {passages,passageSources,passageNodes:nodes}=await import('../src/station-access/passages.ts')
  for(const [a,b,source] of passages){assert(nodes[a]&&nodes[b]);assert.notEqual(a,b);assert.match(passageSources[source],/^https:/)}
  assert(passages.some(([a,b])=>a==='forum-b1'&&b==='yurakucho-d5'))
  assert(!Object.values(nodes).some(n=>['日本橋','京橋'].includes(n.station)))
  assert(!passages.some(([a,b])=>nodes[a].station==='東京'&&nodes[b].station==='東京'))
})
test('station roofs leave a continuous, full-width walkable stair aperture without removing the whole canopy',async()=>{
  const {coveredRoof}=await import('../src/station-access/canopy.ts')
  const {stairOpening}=await import('../src/station-access/geometry.ts')
  const o=stairOpening({d:2,x:1,width:2,run:6}),r=coveredRoof(-50,50,[[-8,5,1],[0,7,.8],[8,6,.9]],o)
  assert(r.some(([a,z])=>a===-50&&z===o.a));assert(r.some(([a,z])=>a===o.z&&z===50))
  const mid=r.filter(([a,z])=>a===o.a&&z===o.z);assert.equal(mid.length,2)
  assert(mid[0][2].every(([x])=>x<=o.left));assert(mid[1][2].every(([x])=>x>=o.right))
  assert.equal(coveredRoof(-50,50,[[0,6],[.1,6.1]],o).length,2)
})
