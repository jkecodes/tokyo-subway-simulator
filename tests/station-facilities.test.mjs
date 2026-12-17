import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Walker,endOfExit,flight} from '../src/station-access/walker.ts'
import {entries,flights,levelAt,rejoin,VerticalSession} from '../src/station-facilities/model.ts'
const walker=()=>new Walker(-1.3,4,{minD:-70,maxD:70,minX:2,maxX:7},{d:0,x:4,width:2,run:8,rise:4,floor:1.2})
const tick=(v,dt)=>{for(let n=0;n<dt*60;n++)v.tick(1/60)}
test('separate paid/unpaid lift pairs, no fabricated A4 lift or paid-to-unpaid edge',()=>{
  const w=walker(),e=()=>entries('E11','蔵前',w)
  assert.deepEqual(e(),{'platform-lift':0});assert.deepEqual(entries('A17','蔵前',w),{})
  w.move(11.4,0);assert.deepEqual(e(),{'platform-lift':1})
  w.move(30,0);assert(w.paid);assert.deepEqual(e(),{});assert(w.tap());w.move(10-w.u,0)
  assert.deepEqual(e(),{'A5-lift':0,'A6-escalators':0})
  const a5=new VerticalSession('A5-lift',1,1);a5.move(-4,0)
  assert.equal(a5.endpoint,undefined);assert(!rejoin(w,a5));assert(!w.paid)
  const p=new VerticalSession('platform-lift',1);p.move(-4,0)
  assert(!rejoin(w,p),'paid facility cannot deliver into unpaid zone')
  w.move(50,0);assert.deepEqual(e(),{'A6-escalators':1});assert.equal(w.u,endOfExit)
  w.move(-40,0);assert(!w.paid);assert(w.notice==='tap')
})
test('call waits for empty car; passengers cannot enter a shaft, select from doorway, or disembark between floors',()=>{
  const v=new VerticalSession('platform-lift',0,1)
  v.move(5,0);assert(!v.aboard);v.use();assert.equal(v.phase,'moving')
  tick(v,2);v.move(6,0);assert(!v.aboard);assert.equal(v.level,0)
  tick(v,6);assert.equal(v.phase,'open');v.move(.40,0);assert(v.aboard);assert(!v.liftAction)
  v.move(.7,0);v.use();assert.equal(v.phase,'closing');tick(v,3);assert(v.car>0&&v.car<1)
  v.move(-20,0);assert(v.aboard);assert(!v.liftAction);tick(v,5)
  assert.equal(v.phase,'open');assert.equal(v.floor,1)
  v.move(-2,0);assert(!v.aboard);v.move(-2,0);assert.equal(v.endpoint,1)
  v.move(4,0);v.use();tick(v,8);assert.equal(v.floor,0)
})
test('two independently moving A6 flights with manual landing connection; adjacent stairs allow descent',()=>{
  const v=new VerticalSession('A6-escalators',0);v.move(1.65,0);const start=v.s
  tick(v,2);assert(v.s>start+1.2);assert(v.level>0)
  v.move(-3,0);assert(v.s>start);v.move(0,5);assert(v.x<0,'cannot cross the divider mid-flight')
  tick(v,9);assert(v.s>=flights[0].b);const middle=v.s;tick(v,6);assert.equal(v.s,middle)
  v.move(.65,0);v.move(0,2.6);v.move(2.6,0);tick(v,10);v.move(2.1,0);assert.equal(v.endpoint,1)
  assert.equal(v.level,3.4);v.move(0,-3);v.move(-7.1,0);v.move(0,3);v.move(-9,0);assert.equal(v.endpoint,0)
  assert.equal(levelAt(v.s),0)
})
