import test from 'node:test'
import assert from 'node:assert/strict'
import {FareLedger,gameFare} from '../src/fares/ledger.ts'
import {icFare,paperFare} from '../src/station-access/fares.ts'
import {KandaWalk} from '../src/kanda/walk.ts'
const stop=(station,metres)=>({station,metres,line:'G',operator:'東京地下鉄'})
const g08=stop('新橋',5000),g09=stop('銀座',6000),g10=stop('京橋',6900)
for(const [a,b] of [[g08,g09],[g09,g08]]){
  test('commerce IC also honors p8 '+a.station+' → '+b.station+' exactly once, not the paper tariff',()=>{
    const w=new FareLedger()
    assert.equal(w.ic,1000);assert.equal(gameFare(a,b),paperFare)
    assert(w.cross(true,a,'ic').ok);assert.equal(w.ic,1000)
    assert(w.cross(false,b).ok);assert.equal(w.ic,1000-icFare);assert.equal(w.ic,822)
    assert(!w.cross(false,b).ok);assert.equal(w.ic,822)
  })
}
test('normal commerce IC does not extend the p8 short-sector tariff to Kyobashi',()=>{
  const w=new FareLedger();assert(w.cross(true,g09,'ic').ok);assert(w.cross(false,g10).ok);assert.equal(w.ic,820)
})
test('Kanda shared guided walker does not pass an operator reader on wallet rejection',()=>{
  const w=new KandaWalk('M1','R1');const events=[];w.onCross=(enter,i)=>{events.push([enter,i]);return i===0}
  w.move(1e4);assert(w.paid);assert(w.tap());w.move(1e4);assert(!w.paid);assert(w.tap())
  w.move(10);assert(!w.paid);assert(!w.end);assert.deepEqual(events,[[false,0],[true,1]])
  w.move(10);assert.equal(events.length,2)
})
