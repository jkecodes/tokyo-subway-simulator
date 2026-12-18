import test from 'node:test'
import assert from 'node:assert/strict'
import {FareWallet} from '../src/station-access/fares.ts'

test('only a supported direction issues one ordinary ticket and consumes it once',()=>{
  const f=new FareWallet()
  assert(!f.buy('G08',-1))
  assert(!f.buy('JT02',1))
  assert(f.buy('G08',1))
  assert(!f.buy('G08',1))
  assert.equal(f.cash,1820)
  f.cross('G08',1,true)
  assert.equal(f.ticket,undefined)
  assert.equal(f.riding.to,'G09')
  f.cross('G09',1,false)
  assert.equal(f.riding,undefined)
})
test('IC charge uses practice cash and debits only once at the documented exit',()=>{
  const f=new FareWallet()
  assert(f.topUp());assert(f.topUp());assert(!f.topUp())
  assert(!f.buy('G09',-1))
  f.cross('G09',-1,true)
  assert.equal(f.ic,2000)
  f.cross('G08',-1,false);f.cross('G08',-1,false)
  assert.equal(f.ic,1822)
  f.cross('G09',-1,true);f.cross('G07',-1,false)
  assert.equal(f.ic,1822)
})
