import test from 'node:test'
import assert from 'node:assert/strict'
import {
  simulationToDualPanel, dualPanelCells, dualDoorRelation, splitStationName,
  DUAL_PANEL_WIDTH, DUAL_PANEL_HEIGHT,
} from '../src/lcd/dualPanel.ts'

const names = ['Shibuya', 'Omotesando', 'Gaiemmae', 'Aoyamaitchome', 'Akasakamitsuke', 'Tameikesanno', 'Toranomon',
  'Shimbashi', 'Ginza', 'Kyobashi', 'Nihombashi', 'Mitsukoshimae', 'Kanda', 'Suehirocho', 'Uenohirokoji', 'Ueno',
  'Inaricho', 'Tawaramachi', 'Asakusa']
// Travel direction towards Asakusa, 800 m between stations.
const stations = names.map((en, i) => ({
  index: i, side: i % 2 ? 1 : -1, d: i * 800,
  stop: { id: 'S' + i, code: 'G' + String(i + 1).padStart(2, '0'), name: en + '駅', en },
}))
function sim(over = {}) {
  const calls = over.calls ?? stations
  return {
    phase: 'driving', speed: 12, remaining: 500, current: stations[8], target: stations[9], final: stations[18],
    passing: undefined, calls,
    course: { line: { code: 'G', color: '#f39700', max: 65 }, stations },
    ...over,
  }
}

test('canvas keeps the real display proportions (about 3.7:1)', () => {
  assert.ok(Math.abs(DUAL_PANEL_WIDTH / DUAL_PANEL_HEIGHT - 3.7) < .05)
})

test('moving: focus is the next stop, earlier stops are passed, ETAs only ahead', () => {
  const input = simulationToDualPanel(sim())
  assert.equal(input.focus, 9)
  assert.equal(input.passedBefore, 9)
  assert.equal(input.atStation, false)
  assert.equal(input.stations[9].minutes, 1)
  assert.ok(input.stations[10].minutes >= input.stations[9].minutes)
  assert.equal(input.stations[8].minutes, undefined)
  assert.equal(input.stations[0].minutes, undefined)
  assert.equal(input.destEn, 'Asakusa')
})

test('ETAs rise along the line and skip non-calls', () => {
  const calls = stations.filter(s => s.index !== 11)
  const input = simulationToDualPanel(sim({ calls }))
  assert.equal(input.stations[11].called, false)
  assert.equal(input.stations[11].minutes, undefined)
  const shown = input.stations.map(s => s.minutes).filter(m => m !== undefined)
  assert.deepEqual(shown, [...shown].sort((a, b) => a - b))
})

test('stopped: arrow stays on the current station and it is not yet passed', () => {
  const input = simulationToDualPanel(sim({ phase: 'stopped', speed: 0, remaining: 800 }))
  assert.equal(input.atStation, true)
  assert.equal(input.focus, 8)
  assert.equal(input.passedBefore, 8)
  // 800 m at roughly 36 km/h average is 80 s, shown as 2 min.
  assert.equal(input.stations[9].minutes, 2)
})

test('door side relation follows the platform side', () => {
  const stopped = simulationToDualPanel(sim({ phase: 'stopped', current: stations[9] }), { displaySide: 'right' })
  assert.equal(stopped.doorSide, 'right')
  assert.equal(dualDoorRelation(stopped), 'same')
  assert.equal(dualDoorRelation({ ...stopped, displaySide: 'left' }), 'opposite')
  assert.equal(dualDoorRelation(simulationToDualPanel(sim())), 'unknown')
})

test('a full line fills 19 cells split across both panels, farthest-ahead first', () => {
  const cells = dualPanelCells(simulationToDualPanel(sim()))
  assert.equal(cells.length, 19)
  assert.equal(cells.filter(c => c.left).length, 9)
  assert.equal(cells[0].index, 18)
  assert.equal(cells.at(-1).index, 0)
  assert.ok(cells.slice(0, 9).every(c => c.left))
})

test('a short route draws only the stations it has', () => {
  const few = stations.slice(5, 11).map((s, i) => ({ ...s, index: i }))
  const input = simulationToDualPanel(sim({
    current: few[1], target: few[2], final: few[5], calls: few,
    course: { line: { code: 'G', color: '#f39700' }, stations: few },
  }))
  assert.equal(dualPanelCells(input).length, 6)
})

test('long English names split into two readable lines', () => {
  assert.deepEqual(splitStationName('Ginza'), ['Ginza'])
  assert.deepEqual(splitStationName('Tawaramachi'), ['Tawara', 'machi'])
  assert.deepEqual(splitStationName('Ueno-hirokoji'), ['Ueno', 'hirokoji'])
  for (const name of names) assert.equal(splitStationName(name).join(''), name.replace(/[ -]/g, ''))
})

import { dualAnimation, LANG_SECONDS, SLIDE_SECONDS, STATIC_ANIMATION } from '../src/lcd/dualPanel.ts'

test('animation: the panels swap language every LANG_SECONDS and cross-fade at the start', () => {
  assert.equal(dualAnimation(0, 99).langStep, 0)
  assert.equal(dualAnimation(LANG_SECONDS - .01, 99).langStep, 0)
  assert.equal(dualAnimation(LANG_SECONDS, 99).langStep, 1)
  assert.ok(dualAnimation(LANG_SECONDS + .1, 99).langFade < 1)
  assert.equal(dualAnimation(LANG_SECONDS + 1, 99).langFade, 1)
})

test('animation: header slide runs for SLIDE_SECONDS after a change then rests', () => {
  assert.equal(dualAnimation(10, 0).slide, 0)
  const mid = dualAnimation(10, SLIDE_SECONDS / 2).slide
  assert.ok(mid > 0 && mid < 1)
  assert.equal(dualAnimation(10, SLIDE_SECONDS).slide, 1)
  assert.equal(dualAnimation(10, Infinity).slide, 1)
})

test('animation: opposite-door notice is on 1.0 s and off 0.5 s', () => {
  assert.equal(dualAnimation(.5, 99).notice, true)
  assert.equal(dualAnimation(1.2, 99).notice, false)
  assert.equal(dualAnimation(1.6, 99).notice, true)
  assert.equal(STATIC_ANIMATION.notice, true)
})
