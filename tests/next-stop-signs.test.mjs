// Next-station audit (docs/next-stop-signs.md).
// 駅名標 name the physically adjacent platforms of the route; every per-train display names the
// train's actual next call, and the simulated train berths exactly at those calls.
import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {networkFrom,branches} from '../src/lines.ts'
import {Course} from '../src/course.ts'
import {Simulation} from '../src/simulation.ts'
import {departures,stationRun} from '../src/services.ts'
import {localSchedule} from '../server/timetable.mjs'
import {simulationToLcd} from '../src/lcd/simulationAdapter.ts'
import {announcementFor} from '../src/pa/journey.ts'
import {nameBoardNeighbours} from '../src/next-stop.ts'

const data=name=>JSON.parse(readFileSync(new URL('../public/data/'+name+'.json',import.meta.url)))
const rail=data('rail'),net=networkFrom(rail),tracks=data('courses')
const courses=new Map()
const course=(line,dir)=>{
  const key=line.code+dir
  if(!courses.has(key))courses.set(key,new Course(line,dir,tracks))
  return courses.get(key)
}

// Platforms of another route that this route's own tracks run past without a platform.
// Each was checked against the operator's layout (ja.wikipedia station pages); see the doc.
const passes={
  JA:'五反田 目黒 原宿 代々木 新大久保 高田馬場 目白',             // 山手貨物線 has no platforms there
  JS:'五反田 目黒 原宿 代々木 新大久保 高田馬場 目白 十条 板橋 蕨 西川口 鶴見 新子安 東神奈川', // 貨物線 / 品鶴線
  JC:'水道橋 市ケ谷 信濃町 千駄ケ谷 代々木 大久保 東中野',         // 急行線 between 御茶ノ水 and 中野
  JF:'両国 亀戸 平井 小岩 本八幡 下総中山 西船橋 幕張本郷 幕張 新検見川 西千葉 東船橋', // 総武快速線 (東船橋 is on the 緩行線 only)
  JJ:'有楽町 神田 秋葉原 御徒町 綾瀬 亀有 金町 新松戸 北松戸 馬橋 北小金 南柏 北柏', // 上野東京ライン, 常磐快速線 (the 緩行線 stations between 松戸 and 我孫子)
  JO:'有楽町 鶴見 新子安 東神奈川',
  JT:'有楽町 大井町 大森 蒲田 鶴見 新子安 東神奈川',
  JU:'神田 秋葉原 御徒町 鶯谷 日暮里 西日暮里 西川口 蕨 北浦和 与野',
  JP:'神田 秋葉原 鶯谷 日暮里 西日暮里 川口 西川口 蕨 北浦和 与野',
  IM:'二重橋前',                                                // 千代田線's station beside 日比谷通り
}
function project(path,x,y){
  let best={dist:Infinity,d:0}
  for(let i=0;i<path.length-1;i++){
    const [ax,ay,ad]=path[i],[bx,by,bd]=path[i+1],vx=bx-ax,vy=by-ay,l=vx*vx+vy*vy||1
    const t=Math.max(0,Math.min(1,((x-ax)*vx+(y-ay)*vy)/l)),dist=Math.hypot(x-(ax+vx*t),y-(ay+vy*t))
    if(dist<best.dist)best={dist,d:ad+(bd-ad)*t}
  }
  return best
}

test('駅名標: no platform of the same tracks is skipped between two adjacent stops of a route',()=>{
  const all=Object.entries(rail).flatMap(([code,l])=>l.stops.map(s=>({code,...s})))
  const missing=[],stale=[]
  for(const [code,line] of Object.entries(rail)){
    const names=new Set(line.stops.map(s=>s.name)),allowed=new Set((passes[code]??'').split(' ').filter(Boolean)),seen=new Set()
    for(const s of all){
      if(s.code===code||names.has(s.name)||seen.has(s.name))continue
      const p=project(line.path,s.x,s.y)
      if(p.dist>15)continue
      const k=line.stops.findIndex(st=>st.d>p.d)
      if(k<=0)continue
      // A differently named station of the same interchange (上野広小路/上野御徒町) is not between stops.
      if(Math.min(p.d-line.stops[k-1].d,line.stops[k].d-p.d)<300)continue
      seen.add(s.name)
      if(!allowed.has(s.name))missing.push(`${code} ${line.stops[k-1].name}–[${s.name} (${s.code})]–${line.stops[k].name}`)
    }
    for(const n of allowed)if(!seen.has(n))stale.push(code+' '+n)
  }
  assert.deepEqual(missing,[],'a route runs past a platform it should list')
  assert.deepEqual(stale,[],'pass list names a station the route no longer runs past')
})

test('駅名標 sides are the course neighbours, and every course lists every route stop in travel order',()=>{
  let boards=0
  for(const code of branches)for(const dir of [1,-1]){
    const line=net[code],c=course(line,dir),order=line.stops.map((_,i)=>i)
    if(dir<0)order.reverse()
    assert.deepEqual(c.stations.map(s=>s.i),order,code+' '+dir)
    for(const st of c.stations){
      const {next,prev}=nameBoardNeighbours(c.stations,st.index)
      assert.equal(next?.stop.name,line.stops[st.i+dir]?.name)
      assert.equal(prev?.stop.name,line.stops[st.i-dir]?.name)
      boards++
    }
  }
  assert.equal(boards,2*branches.reduce((n,code)=>n+net[code].stops.length,0))
})

test('the 大崎 湘南新宿ライン board names 西大井; the 快速 calls next at 武蔵小杉, the local at 西大井',()=>{
  const line=net.JS,c=course(line,1),osaki=c.stations.find(s=>s.stop.name==='大崎')
  assert.equal(nameBoardNeighbours(c.stations,osaki.index).next.stop.name,'西大井')
  assert.equal(nameBoardNeighbours(c.stations,osaki.index).prev.stop.name,'恵比寿')
  const next=id=>new Simulation(c,stationRun(line,osaki.i,1,id),'ride').target.stop.name
  assert.equal(next('local'),'西大井')
  assert.equal(next('rapid'),'武蔵小杉')
  assert.equal(next('special-rapid'),'武蔵小杉')
  const south=course(line,-1),kosugi=south.stations.find(s=>s.stop.name==='武蔵小杉')
  assert.equal(nameBoardNeighbours(south.stations,kosugi.index).next.stop.name,'西大井')
  assert.equal(new Simulation(south,stationRun(line,kosugi.i,-1,'rapid'),'ride').target.stop.name,'大崎')
})

test('横浜 湘南新宿ライン board names 保土ケ谷 (横須賀線 tracks); the 快速 calls next at 戸塚. JC 四ツ谷 board names 新宿',()=>{
  const line=net.JS,c=course(line,1),yokohama=c.stations.find(s=>s.stop.name==='横浜')
  assert.equal(nameBoardNeighbours(c.stations,yokohama.index).next.stop.name,'保土ケ谷')
  const next=id=>new Simulation(c,stationRun(line,yokohama.i,1,id),'ride').target.stop.name
  assert.equal(next('local'),'保土ケ谷')
  assert.equal(next('rapid'),'戸塚')
  assert.equal(next('special-rapid'),'戸塚')
  const north=course(line,-1),totsuka=north.stations.find(s=>s.stop.name==='戸塚')
  assert.equal(nameBoardNeighbours(north.stations,totsuka.index).next.stop.name,'東戸塚')
  assert.equal(new Simulation(north,stationRun(line,totsuka.i,-1,'rapid'),'ride').target.stop.name,'横浜')
  const jc=net.JC,east=course(jc,1),yotsuya=east.stations.find(s=>s.stop.name==='四ツ谷')
  assert.equal(nameBoardNeighbours(east.stations,yotsuya.index).next.stop.name,'新宿')
  assert.ok(!jc.stops.some(s=>['信濃町','代々木'].includes(s.name)))
  assert.equal(new Set(jc.stops.map(s=>s.code)).size,jc.stops.length,'JC stop codes are unique')
})

// Every stopping pattern a player can board: free patterns at every stop, and every bundled
// timetable/pattern trip from each of its calls (as the platform dispatcher hands them over).
function plans(){
  const out=[]
  for(const code of branches)for(const dir of [1,-1]){
    const line=net[code]
    for(const start of line.stops.keys())for(const s of departures(line,start,dir))
      out.push({line,dir,source:'free',type:s.type,stops:s.stopIndices,plan:stationRun(line,start,dir,s.id)})
  }
  for(const day of ['Weekday','SaturdayHoliday'])for(const [code,schedule] of Object.entries(localSchedule(day))){
    const line=net[code],seen=new Set()
    for(const trip of schedule.trips){
      const key=trip.type+':'+trip.indices.join()
      if(seen.has(key))continue
      seen.add(key)
      const dir=Math.sign(trip.indices.at(-1)-trip.indices[0])
      for(let k=0;k<trip.indices.length-1;k++){
        const stops=trip.indices.slice(k)
        out.push({line,dir,source:day,type:trip.type,stops,
          plan:{line,start:stops[0],dir,service:{id:'trip',type:trip.type,stopIndices:stops}}})
      }
    }
  }
  return out
}

test('every per-train next-stop display agrees with the calls the simulated train makes',()=>{
  const mismatches=[],counts={patterns:0,nonLocal:0}
  for(const {line,dir,source,type,stops,plan} of plans()){
    counts.patterns++
    if(stops.length<Math.abs(stops.at(-1)-stops[0])+1)counts.nonLocal++
    const c=course(line,dir),sim=new Simulation(c,plan,'ride'),where=`${line.code} ${source} ${type} from ${line.stops[stops[0]].name} dir ${dir}`
    const say=(what,shown,actual)=>{if(shown!==actual)mismatches.push(`${where}: ${what} shows ${shown}, train calls ${actual}`)}
    const next=line.stops[stops[1]].name,calls=sim.calls.map(s=>s.i)
    say('calls',calls.join(),stops.join())
    say('HUD next (Simulation.target)',sim.target.stop.name,next)
    say('destination',sim.final.stop.name,line.stops[stops.at(-1)].name)
    // Station picker and direction dialog read stopIndices[1] for "次は".
    say('boarding dialog',line.stops[(plan.service?.stopIndices??stops)[1]].name,next)
    const lcd=simulationToLcd(sim)
    say('in-car LCD',lcd.stops[lcd.nextStopIndex]?.nameJa,next)
    const skipped=lcd.stops.filter(s=>s.skipped).map(s=>s.nameJa).join()
    const expected=c.stations.filter(s=>s.index>sim.calls[0].index&&s.index<sim.final.index&&!stops.includes(s.i)).map(s=>s.stop.name).join()
    say('LCD skipped stations',skipped,expected)
    const pa=announcementFor(net,sim,'depart')
    say('departure announcement',pa?.info.nextJa,next)
    say('announced skipped count',pa?.info.skipped,Math.abs(stops[1]-stops[0])-1)
  }
  assert.deepEqual(mismatches,[])
  assert.ok(counts.patterns>4000&&counts.nonLocal>300,JSON.stringify(counts))
})

test('a train that skips stops berths at exactly its calls and runs through every other platform',()=>{
  const runs=new Map()
  for(const p of plans()){
    const {line,dir,stops}=p
    if(stops.length===Math.abs(stops.at(-1)-stops[0])+1)continue
    const key=line.code+':'+stops.join()
    if(!runs.has(key)&&![...runs.keys()].some(k=>k.startsWith(line.code+':')&&k.endsWith(','+stops.join())))runs.set(key,p)
  }
  assert.ok(runs.size>=40,String(runs.size))
  for(const {line,dir,type,stops,plan} of runs.values()){
    const sim=new Simulation(course(line,dir),plan,'ride'),berths=[sim.current.i]
    let last=sim.phase
    while(sim.phase!=='end'&&sim.elapsed<30000){
      sim.step(1)
      if(sim.phase!==last&&(sim.phase==='opening'||sim.phase==='stopped'))if(berths.at(-1)!==sim.current.i)berths.push(sim.current.i)
      last=sim.phase
    }
    assert.equal(sim.phase,'end',`${line.code} ${type} did not finish`)
    assert.deepEqual(berths.map(i=>line.stops[i].name),stops.map(i=>line.stops[i].name),`${line.code} ${type}`)
  }
})
