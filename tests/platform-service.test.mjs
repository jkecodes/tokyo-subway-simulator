import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Dispatch,plateTime,runPose,approachSeconds,departSeconds} from '../src/platform-service/dispatch.ts'
import {networkFrom} from '../src/lines.ts'
import {localSchedule,serviceClock} from '../server/timetable.mjs'
const net=networkFrom(JSON.parse(readFileSync(new URL('../public/data/rail.json',import.meta.url))))
const time=s=>Date.parse('2026-12-18T'+s+'+09:00')/1000
const db=await Dispatch.load()
test('exact Toei departure times, calls, platform and direction match bundled calendar; not live predictions',()=>{
  const t=time('10:17:00')
  for(const dir of [-1,1]){
    const i=11,s=serviceClock(t*1000),runs=db.next(net.E,i,dir,t)
    assert.equal(runs.length,3)
    for(const r of runs){
      assert.equal(r.basis,'timetable')
      const ss=localSchedule(s.day).E.trips.find(x=>x.number===r.number&&Math.abs(t-s.seconds+x.times[x.indices.indexOf(i)*2+1]-r.dep)<.01)
      assert(ss);assert.equal(r.dep,Math.round(t-s.seconds)+ss.times[ss.indices.indexOf(i)*2+1])
      assert.equal(r.dir,dir);assert.equal(r.calls[0],i);assert.equal(r.calls.at(-1),r.dest);assert(r.calls.every((v,k)=>!k||(v-r.calls[k-1])*dir>0))
    }
    assert.equal(new Set(runs.map(r=>r.id)).size,3);assert.equal(plateTime(runs[0].dep),new Date((runs[0].dep+32400)*1000).toISOString().slice(11,16))
  }
})
test('Metro service patterns and uncovered/overnight simulation never masquerade as official trains',()=>{
  const t=time('10:17:00');assert.equal(db.next(net.G,8,1,t)[0].basis,'pattern')
  const runs=db.next(net.J,2,-1,t)
  assert(runs.every(r=>r.basis==='free'&&r.calls[0]===2&&r.dest===0))
  assert.equal(db.next(net.G,8,1,time('03:00:00'))[0].basis,'free')
  assert.equal(db.next(net.G,8,1,time('09:00:00'))[0].basis,'pattern')
  assert.deepEqual(db.next(net.G,0,-1,t),[]);assert.deepEqual(db.next(net.G,4,1,NaN),[])
})
test('only physically berthed, open phase is boardable; open run has a stable id across queries',()=>{
  const t=time('10:17:00'),r=db.next(net.G,8,1,t)[0]
  assert.equal(db.next(net.G,8,1,t+.05)[0].id,r.id)
  assert.equal(runPose(r.arr-approachSeconds-1,r),undefined)
  for(const seconds of [r.arr-30,r.arr-.1]){const p=runPose(seconds,r);assert(p.offset<0&&p.speed>0&&p.doors===0)}
  const start=runPose(r.arr+1,r);assert.equal(start.phase,'opening');assert.equal(start.offset,0);assert(start.doors>0&&start.doors<1)
  assert.deepEqual(runPose(r.arr+2,r),{phase:'open',offset:0,speed:0,doors:1})
  assert.equal(runPose(r.dep-3,r).phase,'closing');assert.equal(runPose(r.dep+3,r).phase,'depart')
  assert.equal(runPose(r.dep+departSeconds,r),undefined)
})
