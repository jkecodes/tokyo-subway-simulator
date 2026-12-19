import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { feedStops, checkFeed } from '../scripts/prepare-feed.mjs'
import { stops } from '../server/rail.mjs'

const file = path => readFileSync(new URL('../' + path, import.meta.url))
const rail = JSON.parse(file('public/data/rail.json'))
const timetable = JSON.parse(gunzipSync(file('server/data/toei.json.gz')))
const rerun = ' - rail.json changed, so server/data/stops.json is stale. Run: node scripts/prepare-feed.mjs (then commit server/data/stops.json)'

test('server/data/stops.json lists the feed routes of rail.json in the same station order', () => {
  const expected = feedStops(rail)
  assert.deepEqual(Object.keys(stops).sort(), Object.keys(expected).sort(), 'route list differs' + rerun)
  for (const [code, list] of Object.entries(expected)) {
    assert.deepEqual(stops[code], list, 'route ' + code + ' differs' + rerun)
  }
  assert.equal(JSON.stringify(stops) + '\n', file('server/data/stops.json').toString(), 'stops.json is not in the format prepare-feed writes' + rerun)
})

test('only routes with an ODPT feed reach the Worker: no JR, Tokyu, private or through-service route', () => {
  assert.deepEqual(Object.keys(stops).sort(), ['A', 'C', 'E', 'F', 'G', 'H', 'I', 'M', 'Mb', 'N', 'S', 'T', 'Y', 'Z'])
})

test('the feed checks name the route they are about', () => {
  const ok = feedStops(rail)
  checkFeed(ok, timetable)
  const broken = patch => ({ ...ok, ...patch })
  assert.throws(() => checkFeed(broken({ E: ok.E.slice(0, 28) }), timetable), /Oedo line \(E\)/)
  assert.throws(() => checkFeed(broken({ Mb: ok.Mb.slice(0, -1) }), timetable), /Mb/)
  assert.throws(() => checkFeed(broken({ A: ok.A.slice(0, 3) }), timetable), /Timetable incompatible .* A/)
  const { S, ...without } = ok
  assert.throws(() => checkFeed(without, timetable), /Route S is missing/)
})
