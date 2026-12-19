import test from 'node:test'
import assert from 'node:assert/strict'
import {sheets,sheetAt} from '../src/shinkansen-stations/profiles.ts'
import {StationWalk,pathFor} from '../src/shinkansen-stations/walk.ts'
test('six independent railway areas at five stations; only sourced gate/track combinations',()=>{
 assert.equal(new Set(sheets.map(x=>x.station)).size,5);assert.equal(sheets.length,6)
 assert.deepEqual(sheetAt('J','東京').map(x=>x.code),['BX','NX']);assert.equal(sheetAt('M','東京').length,0)
 const u=sheetAt('NX','上野')[0];assert.deepEqual(u.tracks,[19,20,21,22]);assert(!u.publicGate)
 assert.throws(()=>pathFor(u,'public','stairs',19));assert.throws(()=>pathFor(u,'transfer','stairs',17))
 const es=pathFor(u,'transfer','escalator',19);assert(es.some(n=>n.floor===-1));assert(es.some(n=>n.floor===-3));assert(!es.some(n=>n.floor===0))
})
test('both sides of every gate: no tap, no travel; validation takes effect only when body crosses',()=>{
 for(const s of sheets)for(const access of s.publicGate?['public','transfer']:['transfer'])for(const inbound of [true,false]){
   const calls=[];let permit=false
   const w=new StationWalk(s,access,'stairs',s.tracks[0],inbound,r=>{calls.push(r);return {ok:permit}})
   const sign=inbound?1:-1,origin=w.zone;w.move(1000*sign);assert(w.atReader);assert.equal(w.zone,origin);assert.equal(calls.length,0)
   assert(w.interact());assert.equal(calls.length,0);w.move(sign);assert.equal(w.zone,origin);assert.equal(w.denied,'wrong-gate');assert.equal(calls.length,1)
   w.move(sign);assert.equal(calls.length,1);permit=true;w.interact();w.move(1000*sign);assert(w.reached);assert.notEqual(w.zone,origin);assert.equal(calls.length,2);assert.equal(calls[1].enter,inbound)
   w.move(-1000*sign);assert(w.atReader);assert.equal(calls.length,2);w.interact();w.move(-1000*sign);assert(w.returned);assert.equal(w.zone,origin)
 }
})
test('lift waits for player, animates through all required levels and never jumps a gate',()=>{
 const s=sheetAt('NX','上野')[0];const w=new StationWalk(s,'transfer','lift',20,true,()=>({ok:true}));let rides=0
 for(let i=0;i<1400&&!w.reached;i++){
   w.move(.8);if(w.atReader)w.interact()
   if(w.needsLift){const prev=w.position;w.tick(.5);assert.equal(w.position,prev);assert(w.interact());w.tick(.3);assert.equal(w.position,prev);rides++;for(let k=0;k<250&&w.cabin;k++){const p=w.position;w.tick(.1);assert(Math.abs(w.position-p)<.2)}}
 }assert(w.reached);assert.equal(rides,4)
})
