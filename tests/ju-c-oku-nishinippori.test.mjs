import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const json = f => JSON.parse(readFileSync(new URL('../public/data/' + f + '.json', import.meta.url)))
const rail = json('rail'), courses = json('courses'), infra = json('infrastructure/routes')
const R = 6378137 * Math.cos(35.68 * Math.PI / 180), Y0 = Math.asinh(Math.tan(35.68 * Math.PI / 180))
const xy = ([lon, lat]) => [R * (lon - 139.75) * Math.PI / 180, R * (Y0 - Math.asinh(Math.tan(lat * Math.PI / 180)))]
const osm = f => JSON.parse(readFileSync(new URL('../docs/stations/' + f + '.json', import.meta.url))).points_lon_lat.map(xy)
const near = (path, p) => {
  let best = Infinity
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1], [bx, by] = path[i], vx = bx - ax, vy = by - ay
    const t = Math.max(0, Math.min(1, ((p[0] - ax) * vx + (p[1] - ay) * vy) / (vx * vx + vy * vy || 1)))
    best = Math.min(best, Math.hypot(ax + vx * t - p[0], ay + vy * t - p[1]))
  }
  return best
}
const stop = (route, name) => rail[route].stops.find(s => s.name === name)

test('JU and JP between 上野 and 尾久 follow the OSM 東北本線 track; 尾久 stands at the OSM station', () => {
  const pts = osm('osm-ju-ueno-oku')
  for (const route of ['JU', 'JP']) {
    for (const p of pts.filter((_, i) => i > 20 && i < pts.length - 10)) assert.ok(near(rail[route].path, p) < 10, route)
    const s = stop(route, '尾久'), o = xy([139.7536603, 35.7469091])
    assert.ok(Math.hypot(s.x - o[0], s.y - o[1]) < 15, route + ' 尾久')
    assert.ok(near(rail[route].path, [s.x, s.y]) < 1)
    const names = rail[route].stops.map(s => s.name)
    assert.deepEqual(names.slice(names.indexOf('上野'), names.indexOf('尾久') + 1), ['上野', '尾久'])
  }
})

test('千代田線 西日暮里: the route stop and the course platform both stand at the OSM station, 千駄木–町屋 follows OSM', () => {
  const o = xy([139.7672174, 35.7325849]), s = stop('C', '西日暮里')
  assert.ok(Math.hypot(s.x - o[0], s.y - o[1]) < 15)
  assert.ok(near(rail.C.path, [s.x, s.y]) < 1)
  const pts = osm('osm-c-sendagi-machiya')
  for (const p of pts.filter((_, i) => i > 5 && i < pts.length - 5)) assert.ok(near(rail.C.path, p) < 25)
  // the course platform (the track the train stops at) is where the route says
  const track = courses.C[0], platform = track.stops.find(t => t.d > 15000 && t.d < 15400)
  let i = 1; while (track.path[i][2] < platform.d) i++
  const [a, b] = [track.path[i - 1], track.path[i]], t = (platform.d - a[2]) / (b[2] - a[2])
  assert.ok(Math.hypot(a[0] + t * (b[0] - a[0]) - o[0], a[1] + t * (b[1] - a[1]) - o[1]) < 15)
})

test('JU/JP courses stay in step with the route, grades under 5 %, 千代田線 stays underground and untouched', () => {
  for (const route of ['JU', 'JP']) for (const [dir, track] of courses[route].entries()) {
    assert.equal(track.stops.length, rail[route].stops.length)
    for (const prof of [track.profile, infra.routes[route][dir].profile].filter(Boolean)) for (let i = 1; i < prof.length; i++) {
      const [d0, z0, f0] = prof[i - 1], [d1, z1, f1] = prof[i], run = d1 - d0 - f0 - f1
      if (run > 0) assert.ok(Math.abs(z1 - z0) / run < .05, `${route} dir ${dir} ${d0}-${d1}`)
    }
  }
  assert.equal(courses.C[0].path.length, 474)
})
