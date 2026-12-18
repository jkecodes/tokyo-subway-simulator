import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { networkFrom } from '../src/lines.ts'
import { throughRoutes } from '../src/through.ts'
import { codeLine, directionPlan, englishList, fitText, markRow, throughJunctions, throughMarks, throughPartners } from '../src/scene/through-signs.ts'
import { latinName, operatorSignStyle, signFamily } from '../src/scene/operator-sign-style.ts'
import { operatorSignStyle as systemStyle } from '../src/wayfinding/sign-system.ts'
import { displayCode } from '../src/identity.ts'

const net = networkFrom(JSON.parse(readFileSync(new URL('../public/data/rail.json', import.meta.url))))
const junctions = throughJunctions(net)
const travel = (code, dir) => dir > 0 ? [...net[code].stops] : [...net[code].stops].reverse()
const at = (code, name, dir = 1) => {
  const stops = travel(code, dir), index = stops.findIndex(s => s.name === name)
  assert.ok(index >= 0, `${name} on ${code}`)
  return { stops, index, stop: stops[index] }
}
const marksAt = (code, name) => throughMarks(junctions, code, at(code, name).stop).map(m => m.stop)
const plan = (code, name, dir) => {
  const { stops, index } = at(code, name, dir)
  const p = directionPlan(net, junctions, code, stops, index)
  return p && { names: p.names.map(s => s.name), via: p.via }
}

test('junctions come from the through routes in the data, not a hand list', () => {
  const found = junctions.map(j => `${j.route}:${j.name}:${j.a.stop}+${j.b.stop}`)
  for (const expected of ['FT:渋谷:F16+TQ01', 'ZD:渋谷:DT01+Z01', 'NM:目黒:MG01+N01', 'IM:目黒:MG01+I01', 'TB:中野:JB07+T01', 'CJ:綾瀬:C19+JL19'])
    assert.ok(found.includes(expected), expected)
  for (const j of junctions) {
    assert.ok(throughRoutes[j.route].includes(j.a.line) && throughRoutes[j.route].includes(j.b.line))
    assert.equal(codeLine(j.a.stop), j.a.line)
    assert.equal(codeLine(j.b.stop), j.b.line)
  }
  // No route in the data joins the Hibiya Line with Tokyu at 中目黒.
  assert.equal(junctions.some(j => j.name === '中目黒'), false)
})

test('Shibuya nameplates carry both through-service numbers, own line first', () => {
  assert.deepEqual(marksAt('F', '渋谷'), ['F16', 'TQ01'])
  assert.deepEqual(marksAt('TQ', '渋谷'), ['TQ01', 'F16'])
  assert.deepEqual(marksAt('FT', '渋谷'), ['F16', 'TQ01'])
  assert.deepEqual(marksAt('Z', '渋谷'), ['Z01', 'DT01'])
  assert.deepEqual(marksAt('DT', '渋谷'), ['DT01', 'Z01'])
  assert.deepEqual(marksAt('ZD', '渋谷'), ['DT01', 'Z01'])
  // The Ginza Line also stops at 渋谷 but has no through service: single mark.
  assert.deepEqual(marksAt('G', '渋谷'), [])
  // Rendered as the shipped fictional aliases, never the real route letters.
  assert.deepEqual(marksAt('F', '渋谷').map(displayCode), ['MJ16', 'YM01'])
  assert.deepEqual(marksAt('Z', '渋谷').map(displayCode), ['ST01', 'DN01'])
})

test('Meguro shows the Meguro Line with both partners; each partner with Meguro', () => {
  assert.deepEqual(marksAt('MG', '目黒'), ['MG01', 'N01', 'I01'])
  assert.deepEqual(marksAt('N', '目黒'), ['N01', 'MG01'])
  assert.deepEqual(marksAt('I', '目黒'), ['I01', 'MG01'])
  assert.deepEqual(marksAt('NM', '目黒'), ['MG01', 'N01'])
})

test('through partners are not offered as transfers', () => {
  assert.deepEqual(throughPartners(junctions, 'F', '渋谷').sort(), ['F', 'TQ'])
  assert.deepEqual(throughPartners(junctions, 'G', '渋谷'), [])
})

test('direction boards name the cross-line terminus', () => {
  // Toward Shibuya on the Fukutoshin Line: the train runs on to the Toyoko Line.
  assert.deepEqual(plan('F', '渋谷', 1), { names: ['横浜'], via: ['TQ'] })
  assert.deepEqual(plan('F', '和光市', 1), { names: ['渋谷', '横浜'], via: ['TQ'] })
  assert.deepEqual(plan('TQ', '渋谷', -1), { names: ['和光市'], via: ['F'] })
  assert.deepEqual(plan('Z', '渋谷', -1), { names: ['中央林間'], via: ['DT'] })
  assert.deepEqual(plan('Z', '押上', -1), { names: ['渋谷', '中央林間'], via: ['DT'] })
  assert.deepEqual(plan('DT', '渋谷', -1), { names: ['押上'], via: ['Z'] })
  assert.deepEqual(plan('MG', '目黒', -1), { names: ['赤羽岩淵', '西高島平'], via: ['N', 'I'] })
  assert.deepEqual(plan('N', '目黒', -1), { names: ['日吉'], via: ['MG'] })
  // On the through route itself: next junction plus the far terminus.
  assert.deepEqual(plan('FT', '和光市', 1), { names: ['渋谷', '横浜'], via: ['TQ'] })
  assert.deepEqual(plan('FT', '代官山', -1), { names: ['渋谷', '和光市'], via: ['F'] })
  assert.deepEqual(plan('ZD', '押上', -1), { names: ['渋谷', '中央林間'], via: ['DT'] })
  // At the hand-over station itself: the first stop on the partner line, then the terminus.
  assert.deepEqual(plan('FT', '渋谷', 1), { names: ['代官山', '横浜'], via: ['TQ'] })
  assert.deepEqual(plan('ZD', '渋谷', 1), { names: ['表参道', '押上'], via: ['Z'] })
  // Away from the junction, the ordinary board stays.
  assert.equal(plan('F', '渋谷', -1), undefined)
  assert.equal(plan('Z', '押上', 1), undefined)
  assert.equal(plan('G', '渋谷', 1), undefined)
  assert.equal(plan('H', '中目黒', 1), undefined)
})

const measure = (s, size) => [...s].length * size
test('fitText shrinks, then wraps at separators, and never drops text', () => {
  assert.deepEqual(fitText(['渋谷', '横浜'], '・', ' 方面', measure, 842, 62, 44), { size: 62, lines: ['渋谷・横浜 方面'] })
  const long = ['目黒', '赤羽岩淵', '西高島平', '中央林間', '元町・中華街']
  const fit = fitText(long, '・', ' 方面', measure, 842, 62, 44)
  assert.equal(fit.lines.join(''), long.join('・') + ' 方面')
  assert.ok(fit.lines.length <= 2)
  for (const line of fit.lines) assert.ok(measure(line, fit.size) <= 842 + 1e-6, line)
  const one = fitText(['Through to a very long line name indeed'], '', '', measure, 120, 27, 16, 1)
  assert.equal(one.lines.length, 1)
  assert.ok(measure(one.lines[0], one.size) <= 120 + 1e-6)
})

test('markRow keeps every mark inside its box', () => {
  for (const n of [1, 2, 3, 4]) {
    const { r, xs } = markRow(n, 22, 392, 64, 12)
    assert.equal(xs.length, n)
    assert.ok(xs[0] - r >= 22 - 1e-9 && xs.at(-1) + r <= 392 + 1e-9)
    for (let i = 1; i < n; i++) assert.ok(xs[i] - xs[i - 1] >= 2 * r)
  }
  assert.equal(englishList(['Shibuya', 'Yokohama']), 'Shibuya & Yokohama')
  assert.equal(englishList(['A', 'B', 'C']), 'A, B & C')
})

test('each operator family has its own sign palette and typography', () => {
  assert.equal(signFamily('F16'), 'metro')
  assert.equal(signFamily('TQ01'), 'tokyu')
  assert.equal(signFamily('I01'), 'toei')
  assert.equal(signFamily('JB07'), 'jr')
  assert.equal(signFamily('FT'), 'metro')
  assert.equal(signFamily('IN'), 'private')
  const styles = ['F', 'I', 'JB', 'TQ', 'IN'].map(operatorSignStyle)
  assert.equal(new Set(styles.map(s => s.ground + s.band + s.jaWeight + s.latinFont + s.stripe)).size, styles.length)
  for (const s of styles) {
    assert.match(s.jaFont + s.latinFont, /Noto Sans JP Variable|Inter Variable|Barlow Condensed/)
    assert.doesNotMatch(s.jaFont + s.latinFont, /url\(|https?:/)
  }
  // The Metro family keeps the previous colours, so other stations look unchanged.
  // Colours are shared with the in-station sign system so every sign of one operator matches.
  assert.equal(operatorSignStyle('F').band, systemStyle('F').palette.bg)
  assert.equal(operatorSignStyle('F').ground, systemStyle('F').palette.plate)
  assert.equal(latinName(operatorSignStyle('JB'), 'Nakano'), 'NAKANO')
  assert.equal(latinName(operatorSignStyle('TQ'), 'Shibuya'), 'Shibuya')
})
