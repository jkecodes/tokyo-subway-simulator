import test from 'node:test'
import assert from 'node:assert/strict'
import {reflectedLight as light} from '../src/scene/reflected-light.ts'
test('exterior reflects the sky even at night, distinct from a tunnel and a station',()=>{
  assert.equal(light(0,0,'day').sky,false)
  for(const time of ['day','dusk','night'])assert.equal(light(1,0,time).sky,true)
  assert.ok(light(1,0,'day').power>light(1,0,'dusk').power)
  assert.ok(light(1,0,'dusk').power>light(1,0,'night').power)
  assert.equal(light(1,0,'day').fittings,0)
  assert.equal(light(1,1,'day').fittings,1)
  assert.ok(light(1,0,'day').cabinReturn<light(0,0,'day').cabinReturn)
  assert.ok(light(1,0,'night').cabinReturn>.9)
})
test('portal swaps source at zero panorama energy, without a hard visible jump',()=>{
  assert.equal(light(.35,0,'day').power,0)
  for(const station of [0,1])for(const time of ['day','dusk','night']){
    let last=light(0,station,time)
    for(let i=1;i<=1000;i++){const state=light(i/1000,station,time);assert.ok(Math.abs(state.power-last.power)<.002);last=state}
  }
})
