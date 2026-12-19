import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {coverZones,structureAt} from '../src/trackStructures.ts'
import {rail as shinkRail,highSpeedCodes} from '../src/shinkansen/catalog.ts'
import {highSpeedTrack} from '../src/shinkansen/course.ts'
import {branches,networkFrom} from '../src/lines.ts'
const data=n=>JSON.parse(readFileSync(new URL('../public/data/'+n,import.meta.url)))
const {routes}=data('track-structures.json'),courses=data('courses.json'),rail=data('rail.json')
const kinds=new Set(['surface','elevated','underground','tunnel','unknown','cutting','embankment','viaduct'])
test('all selectable paths have ordered, directional structure runs, including explicit unknown gaps',()=>{
  const net=networkFrom(rail)
  for(const c of highSpeedCodes){const pair=[highSpeedTrack(net[c],1),highSpeedTrack(net[c],-1)];routes[c]=pair.map(t=>t.structures);courses[c]=pair;assert.ok(shinkRail(c))}
  assert.deepEqual(Object.keys(routes).sort(),branches.slice().sort())
  let unknown=false
  for(const [code,pair] of Object.entries(routes)){
    assert.equal(pair.length,2)
    for(const [i,runs] of pair.entries()){
      assert.equal(runs[0][0],0)
      const end=courses[code][i].stops.at(-1).d
      runs.forEach(([d,k],j)=>{
        assert.ok(kinds.has(k)&&d>=0&&d<end)
        if(j)assert.ok(d>runs[j-1][0]&&k!==runs[j-1][1])
        if(k==='unknown')unknown=true
      })
    }
  }assert.ok(unknown)
})
test('including a portal never removes an existing speed boundary',()=>{
  const legacy=[[0,0,70],[42,0,55],[63,0,65],[150,1,65]]
  const runs=[[0,'tunnel'],[24,'surface'],[60,'unknown'],[84,'elevated'],[108,'unknown'],[252,'tunnel']]
  assert.deepEqual(coverZones(legacy,runs),[[0,1,70],[24,0,70],[42,0,55],[63,0,65],[150,1,65]])
  assert.equal(structureAt(runs,64),'unknown')
  assert.equal(structureAt(undefined,100),'unknown')
  assert.deepEqual(coverZones([[0,0,90]],[[0,'underground'],[60,'unknown'],[72,'tunnel'],[84,'surface']]),[[0,1,90],[84,0,90]])
})
test('direction-aware local match at representative underground and open platforms',()=>{
  // Check the raw matched surroundings as some simulator endpoints fall off
  // track. Never assert the sign of a below-grade railway from a code alone.
  const at=(code,name,kind)=>{
    for(let i=0;i<2;i++){
      const st=courses[code][i].stops.find(s=>rail[code].stops[s.i].name===name)
      assert.ok(st,name)
      const samples=[-60,-36,-12,0,12,36,60].map(delta=>structureAt(routes[code][i],st.d+delta))
      assert.ok(samples.some(k=>kind.includes(k)),code+':'+name+' '+samples.join(','))
    }
  }
  at('DT','池尻大橋',['underground','tunnel'])
  at('SH','新綱島',['underground','tunnel'])
  at('SG','西太子堂',['surface'])
})
test('stacked Yamanote/other JR lines at Okachimachi do not put its passenger platforms in a tunnel',()=>{
  for(const dr of [0,1]){
    const s=courses.J[dr].stops.find(s=>rail.J.stops[s.i].name==='御徒町')
    assert.ok(['elevated','viaduct'].includes(structureAt(routes.J[dr],s.d)))
  }
})
test('road crossings retain source topology; the signal-only Wakabayashi complex is not four gates',()=>{
  const db=data('road-rail-crossings.json'),byId=new Map(db.points.map(p=>[p.node,p]))
  assert.equal(db.license,'ODbL-1.0')
  assert.equal(db.points.length,byId.size)
  for(const p of db.points)assert.ok(p.railWays.length>0&&p.roadWays.length>0&&Number.isFinite(p.lat)&&Number.isFinite(p.lon))
  for(const [c,rows] of Object.entries(db.routes)){
    for(const [direction,d,n,offset] of rows)assert.ok(courses[c][direction]&&d>=0&&offset<=14&&byId.has(n))
  }
  const signals=db.points.filter(p=>p.equipment?.control==='traffic-signals')
  assert.equal(signals.length,4)
  for(const p of signals){
    assert.equal(p.equipment['crossing:barrier'],'no');assert.equal(p.equipment['crossing:bell'],'no')
    assert.ok(db.surveyOnly.SG.some(row=>row[2]===p.node&&row[3]>14))
    assert.ok(!db.routes.SG.some(row=>row[2]===p.node))
  }
})
