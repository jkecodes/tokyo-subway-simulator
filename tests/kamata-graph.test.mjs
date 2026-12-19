import test from 'node:test'
import assert from 'node:assert/strict'
import {KamataWalk, services, faceAt} from '../src/kamata/walk.ts'
test('Kamata three distinct transfer patterns; all connected platforms both directions',()=>{
 for(const from of Object.keys(services))for(const to of Object.keys(services)){if(from===to)continue
 const w=new KamataWalk(from,to);assert.equal(faceAt(services[from].station,from),from)
 const same=['IK','TM'].includes(from)&&['IK','TM'].includes(to)
 assert.equal(w.readers.length,same?0:2)
 assert.equal(w.pts.filter(p=>p.out).length,[from,to].includes('AP')?59:0)
 for(const g of w.readers){w.move(1e5);assert(Math.abs(w.distance-g+.035)<1e-7);assert(w.tap());w.move(.3)}
 w.move(1e5);assert(w.end&&w.paid);for(const g of w.readers.toReversed()){w.move(-1e5);assert(Math.abs(w.distance-g-.035)<1e-7);assert(w.tap());w.move(-.3)}
 w.move(-1e5);assert.equal(w.distance,0);assert(w.paid)
 }
})
test('Keikyu west lift: cannot skip vertical travel, runs in both directions; no JR→Tokyu street loop',()=>{
 for(const [a,b] of [['AP','JK'],['JK','AP']]){const w=new KamataWalk(a,b,true);w.move(1e4);assert(w.tap());w.move(.3);w.move(1e4);assert(w.liftReady);const d=w.distance;w.move(100);assert.equal(w.distance,d);w.tap();w.tick(3);assert(w.lifting&&w.distance>d);w.tick(3);assert(!w.lifting);w.move(10000);assert.notEqual(w.atReader,undefined);w.tap();w.move(1e4);assert(w.end)}
})
