import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {StreetWalk,portalAt,streetPortals} from '../src/surface-transfer/corridor.ts'
const data=JSON.parse(readFileSync(new URL('../public/data/surface-transfer/kuramae.json',import.meta.url)))
test('only evidenced lines, platforms and unpaid portals get this specific surface link',()=>{
  assert.equal(portalAt('A17',1),'A4');assert.equal(portalAt('A17',-1),undefined)
  assert.equal(portalAt('E11',-1),'A6');assert.equal(portalAt('E11',1),'A6')
  for(const other of ['A16','G09','T09','C10'])assert.equal(portalAt(other,1),undefined)
  assert.equal(streetPortals.A4.stepFree,false);assert.equal(streetPortals.A6.zone,'public-unpaid')
})
test('one connected surface itinerary exactly between entrance nodes, not an exit chord',()=>{
  assert.equal(data.nodes[0].osm,1041337251);assert.equal(data.nodes.at(-1).osm,5754017600)
  assert.equal(data.edges.length,data.nodes.length-1);assert.equal(data.nodes.filter(n=>n.crossing).length,3)
  for(const n of data.nodes.filter(n=>n.crossing))assert(data.roads.some(r=>r.path.some(p=>p[0]===n.xy[0]&&p[1]===n.xy[1])),'each crossing must share the actual carriageway node')
  assert(data.edges.every(e=>['sidewalk','crossing','entrance'].includes(e.kind)))
  const w=new StreetWalk(data,'A4');assert(w.length>255&&w.length<265)
  assert(Math.hypot(...data.nodes.at(-1).xy)<.82*w.length)
  for(const [i,at] of w.stations.entries()){const p=w.sample(at);assert.deepEqual([p.x,p.z].map(Math.round),w.pts[i].map(Math.round))}
  w.move(999);assert(w.atEnd);w.move(50);assert.equal(w.distance,w.length);w.move(-9999);w.move(NaN);assert(w.atStart)
})
test('the reverse course retraces every same sidewalk and crosswalk',()=>{
  const a=new StreetWalk(data,'A4'),b=new StreetWalk(data,'A6')
  for(let i=0;i<260;i++){const p=a.sample(i),q=b.sample(b.length-i);assert(Math.hypot(p.x-q.x,p.z-q.z)<.03)}
  assert.throws(()=>new StreetWalk({...data,edges:[]},'A4'));assert(data.buildings.length>15)
})
