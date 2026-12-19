import test from 'node:test'
import assert from 'node:assert/strict'
import {KamataWalk,services} from '../src/kamata/walk.ts'
import {TransferWalk,endpoints} from '../src/toranomon/walk.ts'
import {FareLedger} from '../src/fares/ledger.ts'
const stop=(s,line,operator)=>({station:s,line,operator,metres:10})
const kama=f=>stop(services[f].station,f,({AP:'Keikyu',JK:'JR',TM:'Tokyu',IK:'Tokyu'})[f])
const tora=f=>stop(endpoints[f].name,endpoints[f].line,'Metro')
for(const [name,make,origin,dest,lookup,finish] of [
 ['Toranomon G→H',()=>new TransferWalk('G07'),'G07','H06',tora,w=>w.platform==='H06'],
 ['Toranomon H→G',()=>new TransferWalk('H06'),'H06','G07',tora,w=>w.platform==='G07'],
 ['Kamata JR→Keikyu',()=>new KamataWalk('JK','AP'),'JK','AP',kama,w=>w.end],
 ['Kamata Keikyu→JR',()=>new KamataWalk('AP','JK'),'AP','JK',kama,w=>w.end],
]){
 test(name+' bills the physical reader exactly once, stays blocked if wallet refuses, and reverses',()=>{
  const w=make(),ledger=new FareLedger(1000,0),events=[]
  ledger.scenarioRide()
  w.onCross=(enter,face)=>{events.push([enter,face]);return ledger.cross(enter,lookup(face)).ok}
  w.move(1e4);assert(w.paid);assert.deepEqual(events,[])
  assert(w.tap());assert.deepEqual(events,[]);w.move(1);assert(!w.paid)
  w.move(1e4);assert(w.tap());w.move(1);assert(!w.paid);assert(!finish(w));assert.equal(ledger.ic,0)
  w.move(1);assert.equal(events.length,2);assert(ledger.topUp(500).ok)
  assert(w.tap());w.move(1e4);assert(finish(w));assert.equal(ledger.ic,500)
  w.move(-1e4);assert(w.tap());w.move(-1e4);assert(!w.paid)
  assert(w.tap());w.move(-1e4);assert(w.paid);assert.equal(ledger.ic,500)
  assert.deepEqual(events,[[false,origin],[true,dest],[true,dest],[false,dest],[true,origin]])
 })
}
test('walking between Tokyu terminal platforms does not consult a fare gate in either direction',()=>{
 for(const [a,b] of [['IK','TM'],['TM','IK']]){const w=new KamataWalk(a,b);w.onCross=()=>assert.fail('same paid area has no fare reader');w.move(w.length);assert(w.paid&&w.end);w.move(-w.length);assert(w.paid&&w.distance===0)}
})
