import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {loadTracks} from '../src/course.ts'
import {stationSurvey} from '../src/station-access/atlas.ts'

// An integrated ride needs BOTH the directional cover table and the exit atlas.
// The production loader should coalesce concurrent calls and await the optional
// station data before a Station can construct its first board.
test('first ride receives structure zones and station map, without duplicate network requests', async t => {
  const forward = {zones:[[0,0,75]]}, reverse = {zones:[[0,0,80]]}
  const files = {
    '/data/infrastructure/ground.bin':readFileSync(new URL('../public/data/infrastructure/ground.bin',import.meta.url)),
    '/data/infrastructure/routes.json':{routes:{J:[{scene:'sample-forward'},{scene:'sample-reverse'}]}},
    '/data/courses.json': {J:[forward, reverse]},
    '/data/track-structures.json': {routes:{J:[[[0,'tunnel']],[[0,'surface']]]}},
    '/data/stations/passenger-atlas.json': {stations:{sample:{exits:[1],platforms:[]}}, exits:{1:{node:1,xy:[7,9]}},platforms:{}}
  }
  const calls = []
  t.mock.method(globalThis,'fetch',async path => {
    calls.push(path)
    return new Response(path in files ? (Buffer.isBuffer(files[path])?files[path]:JSON.stringify(files[path])) : '',{status:path in files?200:404})
  })
  const [a,b]=await Promise.all([loadTracks(), loadTracks()])
  assert.strictEqual(a,b)
  assert.equal(a.J[0].infra.scene,'sample-forward')
  assert.equal(a.J[1].infra.scene,'sample-reverse')
  for(const path of Object.keys(files))assert.equal(calls.filter(p=>p===path).length,1)
  assert.deepEqual(a.J[0].zones,[[0,1,75]])
  assert.deepEqual(a.J[1].zones,[[0,0,80]])
  assert.deepEqual(a.J[1].structures,[[0,'surface']])
  assert.equal(stationSurvey({name:'sample',x:7,y:9}).exits[0].node,1)
})
