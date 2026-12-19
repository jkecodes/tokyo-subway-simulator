import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const json = f => JSON.parse(readFileSync(new URL('../public/data/' + f + '.json', import.meta.url)))
const rail = json('rail'), courses = json('courses'), infra = json('infrastructure/routes')
const R = 6378137 * Math.cos(35.68 * Math.PI / 180), Y0 = Math.asinh(Math.tan(35.68 * Math.PI / 180))
const xy = ([lon, lat]) => [R * (lon - 139.75) * Math.PI / 180, R * (Y0 - Math.asinh(Math.tan(lat * Math.PI / 180)))]
const osm = f => JSON.parse(readFileSync(new URL('../docs/stations/' + f + '.json', import.meta.url))).points_lon_lat.map(xy)
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const near = (path, p) => {
  let best = Infinity
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1], [bx, by] = path[i], vx = bx - ax, vy = by - ay
    const t = Math.max(0, Math.min(1, ((p[0] - ax) * vx + (p[1] - ay) * vy) / (vx * vx + vy * vy || 1)))
    best = Math.min(best, Math.hypot(ax + vx * t - p[0], ay + vy * t - p[1]))
  }
  return best
}
const at = (route, name) => { const s = rail[route].stops.find(s => s.name === name); return [s.x, s.y, s.d] }
// OSM railway=station nodes of 東日本旅客鉄道 (Overpass, 2026-12-19)
const station = { 鶯谷: [139.7779166, 35.7217035], 日暮里: [139.7706579, 35.7281495], 西日暮里: [139.7666684, 35.7322021] }

test('J (山手線) and JK (京浜東北線) between 上野 and 田端 follow their OSM tracks', () => {
  for (const [route, file] of [['J', 'osm-j-ueno-tabata'], ['JK', 'osm-jk-tabata-ueno']]) {
    const pts = osm(file)
    for (const p of pts.filter((_, i) => i > 20 && i < pts.length - 20)) assert.ok(near(rail[route].path, p) < 10, route)
  }
})

test('鶯谷, 日暮里 and 西日暮里 platforms stand at the OSM stations, JK beside J, JJ beside both', () => {
  for (const route of ['J', 'JK']) for (const [name, ll] of Object.entries(station)) {
    const s = at(route, name)
    assert.ok(dist(s, xy(ll)) < 70, `${route} ${name} ${dist(s, xy(ll)).toFixed(0)} m from the OSM station`)
    assert.ok(near(rail[route].path, s) < 1)
  }
  assert.ok(dist(at('J', '日暮里'), at('JK', '日暮里')) < 30)
  assert.ok(dist(at('J', '日暮里'), at('JJ', '日暮里')) < 80, 'JJ 日暮里 (p21) is next to the 山手 platforms')
  assert.ok(dist(at('J', '西日暮里'), at('JK', '西日暮里')) < 30)
  assert.ok(dist(at('C', '西日暮里'), at('J', '西日暮里')) < 100, '千代田線 ↔ JR 西日暮里')
  // order along each route
  for (const route of ['J', 'JK']) {
    const names = rail[route].stops.map(s => s.name), i = names.indexOf('上野'), j = names.indexOf('田端')
    assert.deepEqual(names.slice(Math.min(i, j), Math.max(i, j) + 1), i < j ? ['上野', '鶯谷', '日暮里', '西日暮里', '田端'] : ['田端', '西日暮里', '日暮里', '鶯谷', '上野'])
  }
})

test('courses stay in step with the route and grades stay under 5 %', () => {
  for (const route of ['J', 'JK']) for (const [dir, track] of courses[route].entries()) {
    assert.equal(track.stops.length, rail[route].stops.length)
    for (const prof of [track.profile, infra.routes[route][dir].profile]) for (let i = 1; i < prof.length; i++) {
      const [d0, z0, f0] = prof[i - 1], [d1, z1, f1] = prof[i], run = d1 - d0 - f0 - f1
      if (run > 0) assert.ok(Math.abs(z1 - z0) / run < .05, `${route} dir ${dir} ${d0}-${d1}`)
    }
  }
})
