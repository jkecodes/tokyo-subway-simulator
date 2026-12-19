import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mapCommand} from '../src/map-keys.ts'

test('focused map navigation keys are distinct and leave Escape and typed shortcuts to their context',()=>{
  const expected={
    ArrowLeft:{type:'pan',x:-1,y:0},ArrowRight:{type:'pan',x:1,y:0},
    ArrowUp:{type:'pan',x:0,y:-1},ArrowDown:{type:'pan',x:0,y:1},
    '=':{type:'zoom',inward:true},'+':{type:'zoom',inward:true},'-':{type:'zoom',inward:false},
    Home:{type:'fit'},Enter:{type:'pick'},Delete:{type:'clear'},
    '[':{type:'cycle',step:-1},']':{type:'cycle',step:1}
  }
  for(const [key,command] of Object.entries(expected)){
    assert.deepEqual(mapCommand({key}),command)
    for(const modifier of ['altKey','ctrlKey','metaKey','isComposing'])assert.equal(mapCommand({key,[modifier]:true}),undefined)
  }
  for(const key of ['Tab','Escape','?','F1','b','x','t','u'])assert.equal(mapCommand({key}),undefined)
})
