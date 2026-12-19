import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {networkFrom} from '../src/lines.ts'
import {Course} from '../src/course.ts'
import {Simulation} from '../src/simulation.ts'
import {stationRun} from '../src/services.ts'
import {simulationToLcd} from '../src/lcd/simulationAdapter.ts'

const data = name => JSON.parse(readFileSync(new URL('../public/data/' + name + '.json', import.meta.url)))
const network = networkFrom(data('rail'))
const tracks = data('courses')
const side = platform => platform.side === 1 ? 'right' : 'left'

for (const dir of [1, -1]) test('Ginza LCD follows the actual simulation in direction ' + dir, () => {
  const course = new Course(network.G, dir, tracks)
  const sim = new Simulation(course, {line: network.G, start: course.stations[7].i, dir}, 'ride')
  const seen = new Set()
  while (sim.elapsed < 2500) {
    const lcd = simulationToLcd(sim)
    seen.add(lcd.phase)
    assert.equal(lcd.stops[lcd.currentStopIndex]?.nameJa, sim.current.stop.name)
    assert.equal(lcd.stops[lcd.nextStopIndex]?.nameJa, sim.target.stop.name)
    if (lcd.phase === 'APPROACHING') assert.equal(lcd.activeDoorSide, side(sim.target))
    if (lcd.phase === 'BOARDING') assert.equal(lcd.activeDoorSide, side(sim.current))
    if (sim.phase === 'end') break
    sim.step(.1)
  }
  assert.deepEqual([...seen].sort(), [
    'APPROACHING', 'BOARDING', 'DOORS_CLOSING', 'RUNNING', 'STOPPED', 'TERMINUS',
  ])
})

test('Shinjuku express pass-through keeps the following call and hides door cues', () => {
  const line = network.S
  const course = new Course(line, 1, tracks)
  const sim = new Simulation(course, stationRun(line, course.stations[0].i, 1, 'express'), 'ride')
  while (!sim.passing && sim.elapsed < 180) sim.step(.05)
  assert.ok(sim.passing)
  const lcd = simulationToLcd(sim)
  assert.equal(lcd.phase, 'PASSING')
  assert.equal(lcd.activeDoorSide, null)
  assert.equal(lcd.stops[lcd.currentStopIndex].nameJa, sim.passing.stop.name)
  assert.equal(lcd.stops[lcd.currentStopIndex].skipped, true)
  assert.equal(lcd.stops[lcd.nextStopIndex].nameJa, sim.target.stop.name)
  assert.equal(lcd.stops[lcd.nextStopIndex].skipped, false)
})

test('boarding one stop before the terminus still shows the stations already run through', () => {
  const course = new Course(network.G, 1, tracks)
  const n = course.stations.length
  const sim = new Simulation(course, {line: network.G, start: course.stations[n - 2].i, dir: 1}, 'ride')
  const lcd = simulationToLcd(sim)
  assert.ok(lcd.stops.length >= 8, 'more than the boarding stop and the terminus')
  assert.equal(lcd.stops[0].nameJa, course.stations[0].stop.name, 'the route starts at the line origin')
  assert.equal(lcd.stops.at(-1).nameJa, sim.final.stop.name)
  assert.equal(lcd.stops[lcd.currentStopIndex].nameJa, sim.current.stop.name)
  assert.equal(lcd.stops[lcd.nextStopIndex].nameJa, sim.target.stop.name)
  assert.ok(lcd.stops.slice(0, lcd.currentStopIndex).every(s => !s.skipped), 'stops already made are calls, not passes')
})
