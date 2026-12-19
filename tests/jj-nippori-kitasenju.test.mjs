import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { transferEdges } from '../src/station-picker/transfer-evidence.ts'

const json = f => JSON.parse(readFileSync(new URL('../public/data/' + f + '.json', import.meta.url)))
const rail = json('rail'), courses = json('courses'), infra = json('infrastructure/routes')
const osmFile = n => JSON.parse(readFileSync(new URL('../docs/stations/' + n + '.json', import.meta.url))).points_lon_lat
const osm = osmFile('osm-jj-nippori-kitasenju')
const R = 6378137 * Math.cos(35.68 * Math.PI / 180), Y0 = Math.asinh(Math.tan(35.68 * Math.PI / 180))
const xy = ([lon, lat]) => [R * (lon - 139.75) * Math.PI / 180, R * (Y0 - Math.asinh(Math.tan(lat * Math.PI / 180)))]
const near = (path, [x, y]) => {
  let best = Infinity
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1], [bx, by] = path[i], vx = bx - ax, vy = by - ay
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1)))
    best = Math.min(best, Math.hypot(ax + vx * t - x, ay + vy * t - y))
  }
  return best
}
const jj = rail.JJ, stop = n => jj.stops.find(s => s.name === n)

test('JJ between 日暮里 and 北千住 follows the OSM 常磐線, not the old chord', () => {
  const pts = osm.map(xy), a = stop('日暮里'), b = stop('北千住')
  const inside = jj.path.filter(p => p[2] > a.d && p[2] < b.d)
  assert.ok(b.d - a.d > 5000 && b.d - a.d < 5600, 'real length is about 5.2 km, was a 3.8 km chord: ' + (b.d - a.d))
  // From 900 m after the first station to 900 m before the second the track IS the OSM line.
  for (const p of pts.filter((_, i) => i > 60 && i < 130)) assert.ok(near(jj.path, p) < 10, 'OSM point off the track')
  assert.ok(inside.length > 100)
})

test('三河島 JJ03 and 南千住 JJ04 stand between them on the OSM track, with the real numbers', () => {
  const names = jj.stops.map(s => s.code + ' ' + s.name)
  assert.deepEqual(names.slice(3, 8), ['JJ01 上野', 'JJ02 日暮里', 'JJ03 三河島', 'JJ04 南千住', 'JJ05 北千住'])
  for (const n of ['三河島', '南千住']) {
    const s = stop(n)
    assert.ok(near(jj.path, [s.x, s.y]) < 1)
    assert.ok(s.d > stop('日暮里').d && s.d < stop('北千住').d)
  }
  assert.equal(stop('三河島').id, 'Mikawashima')
  assert.equal(stop('南千住').id, 'Minamisenju')
})

test('both courses stay in step and no grade passes 5 % on the redrawn stretch', () => {
  for (const [dir, track] of courses.JJ.entries()) {
    assert.equal(track.stops.length, jj.stops.length)
    assert.equal(Math.round(track.path.at(-1)[2] * 100), Math.round(jj.path.at(-1)[2] * 100))
    for (const prof of [track.profile, infra.routes.JJ[dir].profile]) {
      for (let i = 1; i < prof.length; i++) {
        const [d0, z0, f0] = prof[i - 1], [d1, z1, f1] = prof[i], run = d1 - d0 - f0 - f1
        if (run > 0) assert.ok(Math.abs(z1 - z0) / run < .05, `dir ${dir} ${d0}-${d1}`)
      }
    }
  }
})

test('南千住 JR links to the 日比谷線 station across the street (separate buildings)', () => {
  assert.ok(transferEdges.some(e => e.a === 'H/南千住' && e.b === 'JJ/南千住' && e.kind === 'public-street'))
})

test('p21: 上野–日暮里 follows the OSM tracks and 日暮里 stands on its real place', () => {
  const ueno = osmFile('osm-jj-ueno-nippori').map(xy), a = stop('日暮里'), u = stop('上野')
  for (const p of ueno.filter((_, i) => i > 15 && i < ueno.length - 15)) assert.ok(near(jj.path, p) < 10, 'OSM point off the track')
  assert.ok(a.d - u.d > 1900 && a.d - u.d < 2400, 'was 1.76 km: ' + (a.d - u.d))
  assert.ok(near(jj.path, [a.x, a.y]) < 1)
  const real = xy([139.770874, 35.728312])
  assert.ok(Math.hypot(a.x - real[0], a.y - real[1]) < 5, '日暮里 is at the OSM station end (it was 176 m away)')
})
