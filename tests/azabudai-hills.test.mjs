import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {networkFrom} from '../src/lines.ts'
import {stationGraph} from '../src/station-picker/stations.ts'
import {atEntrance,ends,evidence,length,PublicWalk,publicEnd,sample} from '../src/azabudai/walk.ts'
const net=networkFrom(JSON.parse(readFileSync(new URL('../public/data/rail.json',import.meta.url))))
test('both stations remain distinct, with an official public commercial passage and no shared fare/rail transfer',()=>{
 const g=stationGraph(net),h=g.at('H','神谷町'),n=g.at('N','六本木一丁目')
 assert.notEqual(h,n);assert.equal(ends.H05.exit,'5');assert.equal(ends.N05.exit,'4')
 assert.deepEqual(g.linksAt(h).filter(e=>e.a===n||e.b===n).map(e=>[e.kind,e.source]),[['public-passage',evidence.access]])
 assert.equal(publicEnd('H04'),undefined);assert.equal(publicEnd('N05'),'N05')
})
test('continuous, reversible metre-scale public walk; no endpoint jump, paid shortcut or excursion into private interiors',()=>{
 for(const [a,b] of [['H05','N05'],['N05','H05']]){
  const w=new PublicWalk(a);assert.equal(w.target,b);assert(w.atStart&&!w.atEnd)
  const first=w.eye;let previous=w.eye
  for(let m=1;m<=length;m++){w.move(1);const e=w.eye;assert(Math.hypot(e.x-previous.x,e.z-previous.z)<=1.001);previous=e;assert.equal(w.atEnd,m===length)}
  w.move(10);assert.equal(w.distance,length);w.move(-length,999);assert(w.atStart);assert.equal(w.lateral,1.68);w.move(0,-1.68);assert.deepEqual(w.eye,first)
 }
 assert.notDeepEqual(sample(0),sample(length));assert.equal(atEntrance({positionName:'paid-concourse',paid:true,u:8.2,lateral:0}),false)
 assert.equal(atEntrance({positionName:'unpaid-concourse',paid:false,u:4.6,lateral:0}),false)
 assert.equal(atEntrance({positionName:'unpaid-concourse',paid:false,u:8.2,lateral:0}),true)
})
