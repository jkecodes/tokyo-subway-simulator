import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { networkFrom } from '../src/lines.ts'
import { displayCode, displayText, hasStationNumber, markSvg, drawMark } from '../src/identity.ts'
import { badge } from '../src/ui.ts'
import { stationRows } from '../src/dialogs.ts'
import { simulationToLcd } from '../src/lcd/simulationAdapter.ts'

globalThis.Path2D ??= class {}
const net = networkFrom(JSON.parse(readFileSync(new URL('../public/data/rail.json', import.meta.url))))
// Routes without official numbering (宇都宮線・高崎線 大宮以北, 総武本線 佐倉以東, 外房線, 内房線, 八高線, 京葉線 蘇我).
const unnumbered = (route, n) => ({JX: 1, JZ: 1, JY: 1, JU: 8, JP: 8, JW: 7}[route] <= n) || (route === 'JE' && n === 18)
// What a reader sees: aria-labels and text nodes, never attribute geometry.
const visible = html => [...html.matchAll(/aria-label="([^"]*)"/g)].map(m => m[1]).join(' ') + html.replace(/<[^>]*>/g, ' ')
const hidden = [], shown = []
for (const [route, line] of Object.entries(net)) for (const stop of line.stops) {
  const n = +stop.code.slice(-2)
  if (/^J[A-Z]\d\d$/.test(stop.code) && unnumbered(stop.code.slice(0, 2), n)) hidden.push([line, stop])
  else shown.push([line, stop])
}

test('the unnumbered set is what the brief lists', () => {
  const names = new Set(hidden.map(([, s]) => s.name))
  for (const n of ['勝浦', '毛呂', '土呂', '宮原', '八街', '蘇我', '保田']) assert.ok(names.has(n), n)
  for (const n of ['大宮', '佐倉', '千葉みなと', '三鷹']) assert.ok(![...hidden].some(([l, s]) => s.name === n && /^(JU|JP|JW|JE)/.test(s.code) && unnumbered(s.code.slice(0, 2), +s.code.slice(-2))), n)
  assert.ok(hidden.length > 80)
})

test('unnumbered stops show no digit in any display', () => {
  for (const [line, stop] of hidden) {
    assert.equal(hasStationNumber(stop.code), false, stop.code)
    assert.doesNotMatch(displayCode(stop.code), /\d/, stop.code)
    assert.doesNotMatch(displayText(stop.code), /\d/, stop.code)
    assert.doesNotMatch(visible(markSvg(stop.code, line.color)), /\d/, stop.code)
    assert.doesNotMatch(visible(badge(line, stop.code)), /\d/, stop.code)
    const drawn = []
    const c = new Proxy({}, { get: (_, k) => k === 'fillText' ? (t) => drawn.push(t) : () => {}, set: () => true })
    drawMark(c, stop.code, 50, 50, 20, line.color)
    assert.ok(drawn.length > 0 && drawn.every(t => !/\d/.test(t)), stop.code + ' ' + drawn)
  }
})

test('lists and search rows carry no number for them, and keep it elsewhere', () => {
  for (const code of ['JX', 'JZ', 'JY']) {
    const html = stationRows(net, code, net[code].stops.map((_, i) => i))
    assert.doesNotMatch(html.replace(/data-[a-z-]+="[^"]*"/g, ''), /\b[A-Z]{2}-?\d{2}\b/, code)
  }
  const jb = stationRows(net, 'JB', [0, 1])
  assert.match(jb.replace(/data-[a-z-]+="[^"]*"/g, ''), /\d{2}/)
  for (const [line, stop] of shown.filter(([l]) => ['JB', 'JL', 'JE', 'JM'].includes(l.code) && l.stops[0] && /^J[A-Z]\d\d$/.test(l.stops[0].code))) {
    if (stop.code === 'JE18') continue
    assert.match(displayCode(stop.code), /\d{2}$/, stop.code)
  }
})

test('internal ids keep their digits', () => {
  const kat = net.JX.stops.find(s => s.name === '勝浦')
  assert.match(kat.code, /^JX\d\d$/)
  assert.ok(kat.id)
})

test('the car LCD feed carries no code for them', () => {
  for (const code of ['JX', 'JB']) {
    const stations = net[code].stops.slice(0, 3).map((stop, index) => ({ index, stop, side: 1 }))
    const sim = { phase: 'driving', elapsed: 0, speed: 20, remaining: 500, current: stations[0], target: stations[1], final: stations[2],
      passing: undefined, calls: stations, course: { line: { code, color: '#00b261' }, stations } }
    const stops = simulationToLcd(sim).stops
    for (const s of stops) assert.equal(s.code, code === 'JX' ? '' : s.code)
    if (code === 'JB') assert.ok(stops.every(s => /\d{2}$/.test(s.code)))
  }
})
