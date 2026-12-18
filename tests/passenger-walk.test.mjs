import test from 'node:test'
import assert from 'node:assert/strict'
import {Walker,openAt,doorAt,endOfExit,flight,passageStart,passageLength} from '../src/station-access/walker.ts'
const w=origin=>new Walker(-1,4,{minD:-70,maxD:70,minX:2,maxX:7},{d:0,x:4,width:2,run:8,rise:4,floor:1.2},origin)
test('only a fully open platform-side doorway on a stationary train admits a walking passenger',()=>{
  for(const side of [-1,1]){
    assert(openAt('open',0,1,side,side));assert(openAt('end',0,1,side,side))
    assert(!openAt('open',0,1,side,-side));assert(!openAt('open',.4,1,side,side))
    for(const phase of ['driving','closing','opening','closed','stopped'])assert(!openAt(phase,0,1,side,side))
    assert(!openAt('open',0,.75,side,side))
  }
  assert.equal(doorAt(4.72,[0,4.72],1.3),4.72);assert.equal(doorAt(4.2,[0,4.72],1.3),undefined)
})
test('platform boundaries, no sideways entry into a stair, climb and descend without teleporting',()=>{
  const p=w();p.x=2.3;p.d=3;p.move(0,4);assert(!p.upper);assert(p.x<3)
  p.move(-500,-90);assert.equal(p.d,-70);assert.equal(p.x,2)
  p.move(69,0);p.move(0,2);p.move(5,0);assert.equal(p.positionName,'platform-stairs');assert(Math.abs(p.height-3.2)<1e-6)
  p.move(-6,0);assert.equal(p.positionName,'platform');assert.equal(p.height,1.2)
})
test('each fare crossing requires its own local IC tap, in each direction; walking away cancels the permit',()=>{
  const p=w();assert(!p.tap());p.move(99,0);assert.equal(p.notice,'tap');assert(p.paid)
  p.tap();p.move(-2,0);assert.equal(p.permit,0);p.move(8,0);assert(p.paid)
  assert(p.tap());p.move(.8,0);assert(!p.paid);assert.equal(p.permit,0)
  p.move(-3,0);assert(!p.paid);assert.equal(p.notice,'tap')
  p.tap();p.move(-3,0);assert(p.paid);assert.equal(p.permit,0)
})
test('exit flight stops at its upper landing; both flights are retraceable',()=>{
  const p=w();p.move(40,0);p.tap();p.move(300,0);assert.equal(p.positionName,'exit-top');assert.equal(p.u,endOfExit)
  assert.equal(p.height,1.2+4+.36+flight.steps*flight.riser)
  p.move(-100,0);assert(!p.paid);p.tap();p.move(-100,0);assert(p.paid);assert.equal(p.positionName,'platform')
})
test('underground route must be walked from an unpaid, named concourse; choices do not teleport or change payment',()=>{
  const p=w('ginza-unpaid');p.move(50,0);assert(p.paid);p.tap();p.move(flight.branch-p.u,0);p.move(0,1.19)
  assert(p.nearJunction);const prev=p.destination,where=p.x;assert(p.choose());assert.notEqual(prev,p.destination);assert.equal(p.x,where)
  const dest=p.destination;p.move(0,passageLength+.16);assert.equal(p.hub,dest);assert.equal(p.positionName,'public-passage');assert(!p.paid)
  p.move(80,0);assert(p.u<flight.branch+.8);p.move(0,-35);assert.equal(p.hub,'ginza-unpaid');assert(!p.paid)
})
test('no fabricated interchanges at unrelated gates or unverified continuous underground connections',()=>{
  assert.equal(passageStart('日本橋','G'),undefined);assert.equal(passageStart('京橋','G'),undefined)
  assert.equal(passageStart('有楽町','J'),undefined);assert.equal(passageStart('大手町','C'),undefined)
  assert.equal(passageStart('東京','M'),'tokyo-marunouchi-metro');assert.equal(passageStart('東京','JE'),'tokyo-keiyo')
})

test('Ginza public arcade turns into the existing gaze, keeps a level floor and permits retracing but no gate shortcut',()=>{
 const p=w('ginza-unpaid');p.move(50,0);p.tap();p.move(flight.branch-p.u,0)
 p.move(0,8);assert(p.inPassage);const h=p.height,start=p.d
 p.move(12,0);assert(Math.abs(p.d-start-12)<.001);assert.equal(p.height,h)
 p.move(0,-60);assert(p.lateral>1.46);assert(!p.tap())
 p.move(8,0);assert.equal(p.hub,'hibiya-arcade');assert(!p.paid)
 p.move(-60,0);p.move(0,-12);assert.equal(p.hub,'ginza-unpaid');assert(!p.inPassage)
 p.move(-60,0);assert(!p.paid);assert.equal(p.notice,'tap')
 assert(p.tap());p.move(-60,0);assert(p.paid);assert.equal(p.positionName,'platform')
})
