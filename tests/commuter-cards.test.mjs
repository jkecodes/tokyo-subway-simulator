import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {jrCodes,tokyuCodes} from '../src/identity.ts'
import {getTrainSpec} from '../src/train/fleet.ts'
import {commuterCard,commuterRenders} from '../src/train/commuter-card.ts'

test('each commuter card matches a playable series, count and valid 900×500 WebP',()=>{
  assert.deepEqual(Object.keys(commuterRenders).sort(),[...jrCodes,...tokyuCodes].sort())
  const renders=new Set()
  for(const c of [...jrCodes,...tokyuCodes]){
    const {series,count}=getTrainSpec(c)
    assert.deepEqual(commuterRenders[c],[series,count])
    const file=commuterCard(c,series,count)
    const data=fs.readFileSync(new URL('../public'+file,import.meta.url))
    assert.equal(data.toString('ascii',0,4),'RIFF');assert.equal(data.toString('ascii',8,12),'WEBP');const extended=data.toString('ascii',12,16)==='VP8X'
    assert.equal(data.readUInt32LE(4),data.length-8);assert.equal(extended?data.readUIntLE(24,3)+1:data.readUInt16LE(26)&16383,900);assert.equal(extended?data.readUIntLE(27,3)+1:data.readUInt16LE(28)&16383,500)
    assert.ok(data.length>7500);renders.add(createHash('sha256').update(data).digest('hex'))
  }
  assert.ok(renders.size>=30,'do not substitute one illustration for the whole fleet')
})
test('card routes do not override the actual physical model or silently match another train',()=>{
  assert.equal(commuterCard('DT','2020',10),'/art/train-cards/DT.webp')
  assert.equal(commuterCard('ZD','2020',10),'/art/train-cards/DT.webp')
  assert.equal(commuterCard('Z','18000',10),'')
  assert.equal(commuterCard('DT','18000',10),'')
  assert.equal(commuterCard('DT','2020',8),'')
  assert.equal(commuterCard('JY','E131-80'),'')
  assert.equal(commuterCard('JF','E217'),'')
})
