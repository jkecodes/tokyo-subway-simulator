import test from 'node:test'
import assert from 'node:assert/strict'
import {bindings,bindingsFor,resolveBinding,shortcutConflicts} from '../src/controls/bindings.ts'

test('all scopes are disjoint in both cab-control orientations',()=>{
  for(const orientation of ['up','down'])
    assert.deepEqual(shortcutConflicts(bindingsFor(orientation)),[])
})
test('conflict scanner rejects duplicate keys in an intersecting context',()=>{
  assert.match(shortcutConflicts([...bindings,{id:'broken',keys:['KeyB'],contexts:['seated']}]).join(),/seated:KeyB/)
})
test('B is passenger seat/stand, E backup aboard only, and B always has driver emergency priority',()=>{
  for(const context of ['ride','seated']){
    assert.equal(resolveBinding(context,'KeyB'),'seat')
    assert.equal(resolveBinding(context,'KeyE'),'seat')
  }
  for(const context of ['drive','mascon']){
    assert.equal(resolveBinding(context,'KeyB'),'emergency')
    assert.equal(resolveBinding(context,'KeyE'),undefined)
  }
  assert.equal(resolveBinding('platform','KeyB'),undefined)
  assert.equal(resolveBinding('platform','KeyE'),undefined)
  assert.equal(resolveBinding('platform','KeyX'),'access-tap')
})
test('kiosk, speed, map, gate, and station menu stay independently addressable',()=>{
  for(const [code,id] of Object.entries({KeyY:'ticket-machine',KeyT:'speed',KeyX:'access-tap',
    Semicolon:'game-map',KeyG:'access-door',KeyU:'access-options'}))
    assert.equal(resolveBinding('platform',code),id)
  assert.equal(resolveBinding('ride','KeyU'),'sound')
  assert.equal(resolveBinding('drive','KeyG'),'chart')
  assert.equal(resolveBinding('drive','KeyW','up'),'power')
  assert.equal(resolveBinding('drive','KeyW','down'),'brake')
})
