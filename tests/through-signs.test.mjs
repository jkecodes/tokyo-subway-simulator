import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { networkFrom } from '../src/lines.ts'
import { throughRoutes } from '../src/through.ts'
import { acrossLabel, acrossLines, alightHeading, alightOnly, bandTagRoom, codeLine, directionPlan, englishList, fitText, markRow, sharedTrack, sharedTransferStations, signHost, throughJunctions, throughMarks, throughPartners, transferLines } from '../src/scene/through-signs.ts'
import { latinName, operatorSignStyle, signFamily } from '../src/scene/operator-sign-style.ts'
import { operatorSignStyle as systemStyle } from '../src/wayfinding/sign-system.ts'
import { displayCode, displayLine } from '../src/identity.ts'
import { estimateWidth } from '../src/wayfinding/fit.ts'
import { wikiLayouts } from '../src/station-access/wiki-layouts.generated.ts'
import { pairs } from '../src/station-access/platform-layouts.ts'
import { sharedAreas } from '../src/station-picker/transfer-evidence.ts'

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

// 中目黒: 日比谷線↔東横線の直通は2013-03-16に終了 (docs/stations/through-signs.md). Shared
// platforms, transfer only: no through data, no cross-line direction boards.
const nextAt = (code, dir) => { const { stops, index } = at(code, '中目黒', dir); return stops[index + 1] }
test('中目黒 is a shared transfer-only station, not a through junction', () => {
  const nm = sharedTransferStations.find(s => s.name === '中目黒')
  assert.ok(nm)
  assert.deepEqual([...nm.lines], ['H', 'TQ'])
  assert.equal(nm.throughEnded, '2013-03-16')
  for (const src of nm.sources) assert.match(src, /^https:\/\//)
  // No hand-listed shared station may also be a through junction in the data.
  for (const s of sharedTransferStations) assert.equal(junctions.some(j => j.name === s.name), false, s.name)
  // The survey data agree: both lines share the platforms, Hibiya inner, Toyoko outer.
  assert.deepEqual(wikiLayouts['H:H01:中目黒'].shared, ['TQ'])
  assert.deepEqual(wikiLayouts['TQ:TQ03:中目黒'].shared, ['H'])
  assert.equal(pairs['H:H01'], 'inner')
  assert.equal(pairs['TQ:TQ03'], 'outer')
  assert.ok(sharedAreas.some(a => a.stops.includes('H/中目黒') && a.stops.includes('TQ/中目黒')))
})

test('中目黒 nameplates show each line its own number; the other line is a transfer', () => {
  // Each platform's board carries only its own station number, as the real boards do.
  for (const code of ['H', 'TQ', 'FT']) assert.deepEqual(marksAt(code, '中目黒'), [], code)
  assert.equal(at('H', '中目黒').stop.code, 'H01')
  assert.equal(at('TQ', '中目黒').stop.code, 'TQ03')
  assert.equal(displayCode('H01'), 'EB01')
  assert.equal(displayCode('TQ03'), 'YM03')
  assert.deepEqual(transferLines(net, junctions, 'H', '中目黒').map(l => l.code), ['TQ'])
  assert.deepEqual(transferLines(net, junctions, 'TQ', '中目黒').map(l => l.code), ['H'])
  assert.deepEqual(transferLines(net, junctions, 'FT', '中目黒').map(l => l.code), ['H'])
  assert.deepEqual(throughPartners(junctions, 'H', '中目黒'), [])
  // Through partners elsewhere stay off the transfer list.
  assert.ok(!transferLines(net, junctions, 'F', '渋谷').some(l => ['F', 'TQ', 'FT'].includes(l.code)))
  assert.ok(transferLines(net, junctions, 'F', '渋谷').some(l => l.code === 'G'))
  // Across the island: each line has the other line's track on the same platform.
  assert.deepEqual(acrossLines('H', '中目黒'), ['TQ'])
  assert.deepEqual(acrossLines('TQ', '中目黒'), ['H'])
  assert.deepEqual(acrossLines('H', '恵比寿'), [])
  assert.deepEqual(acrossLines('F', '渋谷'), [])
})

test('中目黒 direction boards name the line\'s own direction and real track numbers', () => {
  // Hibiya platforms: Hibiya direction only, no cross-line terminus, no 直通 tag.
  assert.equal(plan('H', '中目黒', 1), undefined)
  assert.equal(plan('H', '中目黒', -1), undefined)
  assert.equal(plan('TQ', '中目黒', 1), undefined)
  assert.deepEqual(at('H', '中目黒', 1).stops.at(-1).name, '北千住')
  // Track numbers: 1 東横線 横浜方面, 2 日比谷線 降車専用, 3 日比谷線 恵比寿・北千住方面, 4 東横線 渋谷方面.
  assert.equal(nextAt('H', 1).name, '恵比寿')
  assert.equal(sharedTrack('H', '中目黒', nextAt('H', 1)), '3')
  assert.equal(sharedTrack('H', '中目黒', nextAt('H', -1)), '2')
  assert.equal(sharedTrack('TQ', '中目黒', nextAt('TQ', 1)), '1')
  assert.equal(sharedTrack('TQ', '中目黒', nextAt('TQ', -1)), '4')
  assert.equal(sharedTrack(codeLine(at('FT', '中目黒').stop.code), '中目黒', nextAt('FT', 1)), '1')
  assert.equal(sharedTrack(codeLine(at('FT', '中目黒').stop.code), '中目黒', nextAt('FT', -1)), '4')
  assert.equal(sharedTrack('H', '恵比寿', nextAt('H', 1)), undefined)
  // The Hibiya arrival track is for alighting only; it must not read "中目黒 方面".
  assert.equal(alightOnly('H', '中目黒', nextAt('H', -1)), true)
  assert.equal(alightOnly('H', '中目黒', nextAt('H', 1)), false)
  assert.equal(alightOnly('TQ', '中目黒', undefined), false)
  // Tokyu manages the station: Hibiya platforms there take Tokyu-family boards, elsewhere Metro.
  assert.equal(signHost('H', '中目黒'), 'TQ')
  assert.equal(signFamily(signHost('H', '中目黒')), 'tokyu')
  assert.equal(signFamily(signHost('H', '恵比寿')), 'metro')
  assert.equal(signHost('TQ', '中目黒'), 'TQ')
})

test('中目黒 band tag and headings fit in ja / en / zh-Hant without overlap or cutting', () => {
  const style = operatorSignStyle(signHost('H', '中目黒'))
  const width = (latin, weight) => (s, size) => estimateWidth(s, size, { condensed: /Barlow/.test(latin ? style.latinFont : style.jaFont) })
  for (const own of ['H', 'TQ']) {
    const across = acrossLines(own, '中目黒'), room = bandTagRoom(across.length)
    const label = acrossLabel(across.map(v => displayLine(v)))
    for (const [lang, text] of Object.entries(label)) {
      const measure = width(lang === 'en'), fit = fitText([text], '', '', measure, room, 27, 16, 1)
      assert.equal(fit.lines.join(''), text, `${own} ${lang} keeps every character`)
      assert.ok(fit.size >= 16, `${own} ${lang} at ${fit.size}px`)
      const w = measure(text, fit.size)
      assert.ok(w <= room + 1e-6, `${own} ${lang} inside its room`)
      // Marks sit left of the text; the leftmost must clear the 520 px route name at x=202.
      const leftmost = 1280 - 25 - w - 14 - 19 - (across.length - 1) * 42 - 19
      assert.ok(leftmost >= 202 + 520, `${own} ${lang} clear of the route name (${leftmost})`)
    }
    assert.match(label.ja, own === 'H' ? /横浜本線/ : /恵比寿線/)
    assert.doesNotMatch(label.ja + label.en + label.zh, /日比谷|東横|Hibiya|Toyoko/)
  }
  const ja = fitText([alightHeading.ja], '', '', width(false), 842, 62, 44, 1)
  assert.equal(ja.size, 62)
  const en = fitText([alightHeading.en], '', '', width(true), 842, 36, 20, 1)
  assert.ok(en.size >= 20 && en.lines[0] === alightHeading.en)
  const heads = fitText(['恵比寿', '北千住'], '・', ' 方面', width(false), 842, 62, 44)
  assert.deepEqual(heads, { size: 62, lines: ['恵比寿・北千住 方面'] })
})
