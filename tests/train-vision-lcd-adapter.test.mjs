import test from 'node:test'
import assert from 'node:assert/strict'
import { automaticLcdLanguage, simulationToLcd } from '../src/lcd/simulationAdapter.ts'

const platform = (index, side, name, en) => ({
  index, side, stop: {code: 'T' + index, name, en},
})
const p0 = platform(7, -1, '門前仲町', 'Monzen-nakacho')
const p1 = platform(8, 1, '木場', 'Kiba')
const p2 = platform(9, 1, '東陽町', 'Toyocho')
const base = {
  phase: 'driving', elapsed: 0, speed: 15, remaining: 300,
  current: p0, passing: undefined, target: p2, final: p2, calls: [p0, p2],
  course: {line: {code: 'T', color: '#009bbf'}, stations: [p0, p1, p2]},
}

test('preserves travel order and distinguishes passed platforms from actual calls', () => {
  const run = simulationToLcd(base)
  assert.equal(run.phase, 'RUNNING')
  assert.deepEqual(run.stops.map(s => s.skipped), [false, true, false])
  assert.deepEqual(run.stops.map(s => s.nameJa), ['門前仲町', '木場', '東陽町'])
  assert.equal(run.currentStopIndex, 0)
  assert.equal(run.nextStopIndex, 2)
  assert.equal(run.activeDoorSide, null)
  const pass = simulationToLcd({...base, passing:p1})
  assert.equal(pass.phase, 'PASSING')
  assert.equal(pass.currentStopIndex, 1)
  assert.equal(pass.nextStopIndex, 2)
  assert.equal(pass.activeDoorSide, null)
})

test('uses expected approach door, actual parked door, and disallows missed-stop cues', () => {
  const approach = simulationToLcd({...base, remaining: 80})
  assert.equal(approach.phase, 'APPROACHING')
  assert.equal(approach.activeDoorSide, 'right')
  for (const [simPhase,lcdPhase] of [
    ['open','BOARDING'], ['closing','DOORS_CLOSING'], ['stopped','STOPPED'],
    ['opening','STOPPED'], ['closed','STOPPED'], ['end','TERMINUS'],
  ]) {
    const at = simulationToLcd({...base,phase:simPhase}, {displaySide:'right'})
    assert.equal(at.phase, lcdPhase)
    assert.equal(at.activeDoorSide, 'left')
    assert.equal(at.displaySide, 'right')
  }
  const missed = simulationToLcd({...base, phase:'missed', remaining:-2})
  assert.equal(missed.phase, 'RUNNING')
  assert.equal(missed.activeDoorSide, null)
  assert.equal(simulationToLcd({...base, remaining:-2}).phase, 'RUNNING')
})

test('terminal can identify the same current and target stop', () => {
  const end = simulationToLcd({...base, phase:'end', current:p2, target:p2})
  assert.equal(end.phase, 'TERMINUS')
  assert.equal(end.currentStopIndex, 2)
  assert.equal(end.nextStopIndex, 2)
})

test('cycles four language slots at 3.5 s and allows an explicit locale', () => {
  assert.deepEqual([-1, 0, 3.49, 3.5, 7, 10.5, 14, Infinity].map(automaticLcdLanguage),
    [0, 0, 0, 1, 2, 3, 0, 0])
  assert.equal(simulationToLcd({...base, elapsed:8}).languageIndex, 2)
  assert.equal(simulationToLcd({...base, elapsed:70}, {languageElapsedSeconds:3.5}).languageIndex, 1)
  assert.equal(simulationToLcd(base, {languageElapsedSeconds:7}).languageIndex, 2)
  assert.equal(simulationToLcd(base,{language:'en'}).languageIndex, 2)
  assert.equal(simulationToLcd(base,{language:'en',languageIndex:1}).languageIndex, 1)
})

test('uses explicit supplemental metadata without inventing translations or ETAs', () => {
  const states = simulationToLcd(base,{
    translatedNames:{T7:{kana:'もんぜんなかちょう',zh:'門前仲町'}},
    remainingSeconds:{T8:Number.NaN,T9:42},
  }).stops
  assert.equal(states[0].nameKana, 'もんぜんなかちょう')
  assert.equal(states[0].nameZh, '門前仲町')
  assert.equal(states[1].nameKana, undefined)
  assert.equal(states[1].remainingSeconds, undefined)
  assert.equal(states[2].remainingSeconds, 42)
})
