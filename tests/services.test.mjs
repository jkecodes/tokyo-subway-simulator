import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {networkFrom,branches,destIndex} from '../src/lines.ts'
import {Course} from '../src/course.ts'
import {Simulation} from '../src/simulation.ts'
import {departures,stationRun} from '../src/services.ts'
import {localSchedule} from '../server/timetable.mjs'

const data=name=>JSON.parse(readFileSync(new URL('../public/data/'+name+'.json',import.meta.url)))
const net=networkFrom(data('rail')),tracks=data('courses')
const ids=(...args)=>departures(...args).map(p=>p.id)

test('station services depend on the stop and direction, including the airport boundary',()=>{
  assert.deepEqual(ids(net.T,13,1),['local','rapid'])
  assert.deepEqual(ids(net.T,14,1),['local'])
  assert.deepEqual(ids(net.T,22,-1),['local','rapid','commuter-rapid'])
  assert.deepEqual(ids(net.T,22,1),[])
  assert.deepEqual(ids(net.G,8,1),['local'])
  assert.deepEqual(ids(net.Mb,0,1),['local'])
  assert.equal(destIndex(stationRun(net.A,19,-1,'airport')),6)
  assert.equal(stationRun(net.T,14,1,'rapid').service,undefined)
  assert.deepEqual(stationRun(net.T,13,1,'rapid').service.stopIndices,[13,17,22])
  assert.deepEqual(stationRun(net.S,20,-1,'express').service.stopIndices,[20,16,14,10,8,5,3,0])
})

test('every free stopping pattern is supported by a service map or bundled schedules and excludes pass-through origins',()=>{
  const days=['Weekday','SaturdayHoliday'].map(localSchedule)
  const routes=new Set()
  for(const code of branches)for(const dir of [1,-1]){
    const line=net[code]
    for(const start of line.stops.keys()){
      const options=departures(line,start,dir)
      if(start+dir<0||start+dir>=line.stops.length){assert.equal(options.length,0);continue}
      assert.equal(options[0].id,'local')
      assert.equal(new Set(options.map(o=>o.id)).size,options.length)
      for(const {id,type,stopIndices} of options.slice(1)){
        routes.add(code)
        assert.equal(stopIndices[0],start)
        assert.ok(stopIndices.length>=2&&stopIndices.every((i,k)=>line.stops[i]&&(!k||(i-stopIndices[k-1])*dir>0)))
        if(code==='IN'){
          // Independent published express calls (Keio line map, not a timed departure).
          const names=['渋谷','下北沢','明大前','永福町','久我山','吉祥寺']
          if(dir===-1)names.reverse()
          assert.equal(type,'急行')
          assert.deepEqual(stopIndices.map(i=>line.stops[i].name),names.slice(names.indexOf(line.stops[start].name)))
        }else if(code==='AP'){
          // Two independently published timetable examples (616D and 825D), cited in docs.
          const names=['京急蒲田','糀谷','大鳥居','穴守稲荷','天空橋','羽田空港第3ターミナル','羽田空港第1・第2ターミナル']
          if(dir===-1)names.reverse()
          assert.equal(type,'急行')
          assert.deepEqual(stopIndices.map(i=>line.stops[i].name),names.slice(names.indexOf(line.stops[start].name)))
        }else if(code==='JS'){
          // 湘南新宿ライン 高崎線–東海道線系統 (ja.wikipedia 湘南新宿ライン, 西大井駅, 保土ケ谷駅): the 快速 passes
          // 西大井, 新川崎, 保土ケ谷 and 東戸塚; the 特別快速 also passes 恵比寿. Both call at 浦和 and 大崎. docs/next-stop-signs.md.
          const rapid=['大宮','浦和','赤羽','池袋','新宿','渋谷','恵比寿','大崎','武蔵小杉','横浜','戸塚','大船']
          const names=type==='快速'?rapid:rapid.filter(n=>n!=='恵比寿')
          assert.ok(['快速','特別快速'].includes(type))
          if(dir===-1)names.reverse()
          assert.deepEqual(stopIndices.map(i=>line.stops[i].name),names.slice(names.indexOf(line.stops[start].name)))
        }else assert.ok(days.some(day=>day[code].trips.some(t=>t.type===type&&
          t.indices.slice(-stopIndices.length).join()===stopIndices.join())),code+' '+id+' '+start+' '+dir)
        const plan=stationRun(line,start,dir,id)
        assert.equal(plan.train,undefined)
        assert.equal(destIndex(plan),stopIndices.at(-1))
      }
    }
  }
  assert.deepEqual([...routes].sort(),['A','AP','C','F','H','IN','JS','S','T','Y'])
})

test('an express holds its speed through nearby bends until the whole train clears them',()=>{
  const line=net.S,c=new Course(line,1,tracks)
  const s=new Simulation(c,stationRun(line,0,1,'express'),'ride')
  const station=c.stations[1]
  let samples=0
  while(s.position<station.d+station.half+c.halfTrain&&s.elapsed<180){
    s.step(.05)
    if(s.passing!==station)continue
    samples++
    const rear=s.position-c.halfTrain,front=s.position+c.halfTrain
    for(let at=rear;at<=front;at+=2)assert.ok(s.reference<=c.suggested(at)+.001,'curve still under train')
    assert.ok(s.velocity>30,'must not stop at the skipped platform')
    assert.ok(s.notch<=0,'no burst of power between closely spaced bends')
  }
  assert.ok(samples>100)
  assert.ok(s.position>=station.d+station.half+c.halfTrain)
})

test('automated and assisted fast runs pass platforms with doors closed, score only calls and respect the chosen destination',t=>{
  const runs=new Set()
  let passed=0
  for(const code of branches)for(const dir of [1,-1]){
    const line=net[code]
    const starts=[...line.stops.keys()]
    if(dir<0)starts.reverse()
    for(const start of starts)for(const service of departures(line,start,dir).slice(1)){
      const key=code+' '+dir+' '+service.id
      if(runs.has(key))continue
      runs.add(key)
      const c=new Course(line,dir,tracks),calls=service.stopIndices
      for(const mode of ['ride','drive']){
        const s=new Simulation(c,stationRun(line,start,dir,service.id),mode)
        s.driverAssist=mode==='drive'
        assert.deepEqual(s.calls.map(st=>st.i),calls)
        const seen=new Set(),arrivals=[],opening=[]
        s.events=ev=>{
          if(ev==='arrival')arrivals.push(s.current.i)
          if(ev==='unlock')opening.push(s.current.i)
        }
        while(s.elapsed<7000&&s.phase!=='end'){
          if(mode==='drive'){
            if(s.phase==='open'||s.phase==='stopped')s.useDoor()
            if(s.phase==='closed')s.setNotch(5)
          }
          s.step(.2)
          const pass=s.passing
          if(pass){
            assert.equal(s.doors,0)
            assert.equal(s.phase,'driving')
            assert.ok(!calls.includes(pass.i)&&pass.index<s.target.index)
            if(Math.abs(pass.d-s.position)<5){
              assert.ok(s.speed>1,key+' stalled at '+pass.stop.name)
              seen.add(pass.i)
            }
          }
        }
        assert.equal(s.phase,'end',key+' '+mode+' '+s.phase)
        assert.deepEqual(arrivals,calls.slice(1),key)
        assert.deepEqual(opening,arrivals)
        assert.equal(seen.size,Math.abs(calls.at(-1)-start)+1-calls.length)
        passed+=seen.size
        assert.equal(s.results.length,arrivals.length)
        assert.ok(s.results.every(r=>!r.corrected&&Math.abs(r.error)<.25))
      }
    }
  }
  t.diagnostic(runs.size+' fast patterns, '+passed+' platform passes')
})
