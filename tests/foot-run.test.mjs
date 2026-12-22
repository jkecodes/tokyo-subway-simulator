import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {footStep,footSpeed} from '../src/controls/foot-step.ts'
import {resolveBinding} from '../src/controls/bindings.ts'

const keys=(...k)=>new Set(k)
test('either Shift key runs on foot and aboard, and stays free elsewhere',()=>{
  for(const k of ['ShiftLeft','ShiftRight']){
    assert.equal(resolveBinding('platform',k),'run')
    assert.equal(resolveBinding('ride',k),'run')
    for(const c of ['seated','drive','mascon','paused','map'])assert.equal(resolveBinding(c,k),undefined)
  }
  assert.equal(resolveBinding('platform','Shift+ArrowLeft'),'look-left')
})
test('Shift alone does not move; with WASD it lengthens the step and nothing else',()=>{
  assert.equal(footStep(keys('ShiftLeft'),.016,true),undefined)
  assert.equal(footStep(keys(),.016,true),undefined)
  const walk=footStep(keys('KeyW','KeyD'),.1,true)
  assert.deepEqual(walk,{forward:.1*footSpeed.platform,across:.1*footSpeed.platform,run:1})
  for(const k of ['ShiftLeft','ShiftRight'])assert.deepEqual(footStep(keys('KeyW','KeyD',k),.1,true),{...walk,run:footSpeed.run})
  assert.equal(footStep(keys('KeyS','ShiftLeft','ShiftRight'),.1,false).run,footSpeed.runAboard)
  assert.ok(footStep(keys('KeyS'),.1,true).forward<0)
})
test('running never speeds up the turn on fixed routes, and a release or lost focus ends it',()=>{
  const world=readFileSync(new URL('../src/scene/world.ts',import.meta.url),'utf8')
  const walk=world.slice(world.indexOf('  walkPlatform('),world.indexOf('  walkPlatformAxis('))
  assert.equal((walk.match(/look-=turn\*\.48/g)??[]).length,6)
  assert.doesNotMatch(walk,/look-=across/)
  const game=readFileSync(new URL('../src/game.ts',import.meta.url),'utf8')
  assert.match(game,/!e\.shiftKey&&e\.code\.startsWith\('Shift'\)\)for\(const k of runKeys\)this\.keys\.delete\(k\)/)
  assert.match(game,/addEventListener\('blur',\(\)=>this\.clearInput\(\)/)
})
