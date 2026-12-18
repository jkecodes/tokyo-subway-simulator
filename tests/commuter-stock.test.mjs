import test from 'node:test'
import assert from 'node:assert/strict'
import {getTrainSpec} from '../src/train/fleet.ts'
import {jrCodes,tokyuCodes} from '../src/identity.ts'
import {stockBody,stockStripes,stockLivery,seatPitch,tramSeatCenters} from '../src/train/commuter-stock.ts'

test('every JR and Tokyu run resolves a body; shared chassis are intentional',()=>{
  const body=code=>{const f=getTrainSpec(code);return stockBody(f.code,f.series)}
  for(const code of [...jrCodes,...tokyuCodes]){
    const f=getTrainSpec(code),model=body(code)
    assert.ok(model,code)
    assert.ok(model.width>0&&model.width<=1,code)
    assert.ok(model.seams[0]<model.seams[1],code)
    assert.ok(f.doors.every(z=>Math.abs(z)+f.doorWidth/2<f.length/2),code)
    const stripes=stockStripes(model,...stockLivery(code,f.band,f.accent))
    assert.ok(stripes.every(([a,b,c])=>a<b&&Number.isInteger(c)),code)
  }
  assert.equal(body('DT'),body('OM'));assert.equal(body('MG'),body('SH'))
  assert.notEqual(body('JK'),body('JL'));assert.notEqual(body('JB'),body('JM'))
  assert.notEqual(body('J'),body('JO'));assert.notEqual(body('TQ'),body('DT'))
  assert.equal(body('G'),undefined); assert.ok(body('IK'))
  assert.equal(body('ZD'),body('DT'));assert.equal(body('TB'),body('JB'))
})
test('Yamanote colour sits on doors; Yokosuka has a belt; interlining preserves stock paint',()=>{
  assert.deepEqual(stockStripes(stockBody('J','E235'),1,2),[])
  assert.ok(stockStripes(stockBody('JO','E235-1000'),1,2).length)
  assert.deepEqual(stockLivery('MG',1,2),stockLivery('SH',8,9))
})
test('verified short / long formations and usable seat positions',()=>{
  const tsurumi=getTrainSpec('JQ'),sg=getTrainSpec('SG'),kd=getTrainSpec('KD')
  assert.deepEqual([tsurumi.series,tsurumi.count,tsurumi.width,seatPitch(tsurumi.series)],['E131-1000',3,2.778,.46])
  assert.deepEqual([sg.count,sg.length,sg.width,sg.doors.length,sg.gauge],[2,11.99,2.5,2,1.372])
  assert.deepEqual([kd.count,kd.length,kd.doors.length],[2,20,3])
  assert.equal(getTrainSpec('TQ').count,10)
  const seats=tramSeatCenters(-2.3,2.3)
  assert.ok(seats.every((v,i)=>v> -2.3&&v<2.3&&(!i||v-seats[i-1]>.70)))
})
