import test from 'node:test'
import assert from 'node:assert/strict'
import {coachNumber,isGreen,layout,deckFloor,stairChoice} from '../src/train/green-layout.ts'
import {getTrainSpec} from '../src/train/fleet.ts'
import {jrCodes,tokyuCodes} from '../src/identity.ts'
const eligible=['JC','JJ','JO','JF','JS','JT','JU','JP']
test('only the eight represented compatible base sets contain double deck 4/5 in either direction',()=>{
  for(const code of [...jrCodes,...tokyuCodes,'G','M','H','E']){
    const f=getTrainSpec(code)
    for(const dir of [1,-1]){
      const all=Array.from({length:f.count},(_,i)=>i)
      const cars=all.filter(i=>isGreen(f,i,dir)).map(i=>coachNumber(f,i,dir)).sort()
      assert.deepEqual(cars,eligible.includes(code)?[4,5]:[],code)
      assert.equal(new Set(all.map(i=>coachNumber(f,i,dir))).size,f.count)
    }
  }
  assert.equal(coachNumber(getTrainSpec('JC'),0,1),12)
  assert.equal(coachNumber(getTrainSpec('JC'),0,-1),1)
  assert.equal(coachNumber(getTrainSpec('JT'),0,1),1)
  assert.equal(coachNumber(getTrainSpec('JJ'),0,1),10)
  for(const i of [3,4])assert.equal(isGreen({...getTrainSpec('JJ'),series:'E231-0'},i,1),false)
  for(const i of [3,4])assert.equal(isGreen({...getTrainSpec('JC'),count:6},i,-1),false)
})
test('split-level walkway remains continuous/symmetric; changes floor only from vestibules',()=>{
  const flat=1.13
  for(const d of ['lower','upper']){
    assert.equal(deckFloor(layout.door,d,flat),flat)
    assert.ok(Math.abs(deckFloor(0,d,flat)-layout[d])<1e-9)
    for(let z=0;z<9;z+=.05){
      assert.equal(deckFloor(z,d,flat),deckFloor(-z,d,flat))
      assert.ok(Math.abs(deckFloor(z+.05,d,flat)-deckFloor(z,d,flat))<.04)
    }
  }
  assert.equal(stairChoice('lower',7,.45),'upper')
  assert.equal(stairChoice('upper',-7,-.45),'lower')
  assert.equal(stairChoice('upper',3,-.5),'upper')
})
