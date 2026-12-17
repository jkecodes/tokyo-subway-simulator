import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {networkFrom} from '../src/lines.ts'
import {throughRoutes} from '../src/through.ts'
import {stationGraph,groupsAt} from '../src/station-picker/stations.ts'
import {sharedAreas,transferEdges} from '../src/station-picker/transfer-evidence.ts'
const net=networkFrom(JSON.parse(readFileSync(new URL('../public/data/rail.json',import.meta.url))))
const graph=stationGraph(net)
const groups=(m,f)=>[...groupsAt(m,f)].map(([l,b])=>[l.code,[...new Set(b.map(o=>o.line.code))]])
test('Suitengu appears once and includes every local and through destination in both directions',()=>{
  const m=graph.at('Z','水天宮前')
  assert.deepEqual(groups(m),[['Z',['Z','ZD']]])
  assert.deepEqual(m.boardings.map(b=>[b.line.code,b.dir,b.line.stops[b.index+b.dir].name]),
    [['Z',1,'清澄白河'],['Z',-1,'三越前'],['ZD',1,'清澄白河'],['ZD',-1,'三越前']])
  assert.deepEqual(groups(m,net.ZD),[['Z',['ZD']]])
})
test('join route is assigned by outgoing track instead of first operator or retained station code',()=>{
  for(const [route,hostJunctions] of Object.entries({
    FT:[['渋谷','F','TQ']],ZD:[['渋谷','DT','Z']],NM:[['目黒','MG','N']],
    IM:[['目黒','MG','I']],TB:[['中野','JB','T'],['西船橋','T','JB']],CJ:[['綾瀬','C','JL']]
  }))for(const [name,left,right] of hostJunctions){
    const line=net[route],index=line.stops.findIndex(s=>s.name===name)
    for(const [dir,host] of [[-1,left],[1,right]]){
      const b=graph.of({line,index},dir).boardings.filter(b=>b.line===line&&b.index===index&&b.dir===dir)
      assert.equal(b.length,1);assert.equal(b[0].host.code,host)
    }
  }
})
test('all legal departures survive exactly once, including both occurrences of Tochomae and Tokyo',()=>{
  const all=graph.markers.flatMap(m=>m.boardings).map(b=>[b.line.code,b.index,b.dir].join(':'))
  const expected=Object.values(net).flatMap(l=>l.stops.flatMap((s,i)=>[1,-1].filter(d=>l.stops[i+d]).map(d=>[l.code,i,d].join(':'))))
  assert.deepEqual(all.sort(),expected.sort());assert.equal(new Set(all).size,all.length)
  assert.equal(graph.at('E','都庁前').boardings.filter(b=>b.host.code==='E').length,3)
})
test('paid common markers, out-of-gate same name, and non-fare public passages stay distinct',()=>{
  const shared=graph.at('G','表参道')
  assert.equal(shared,graph.at('C','表参道'));assert.equal(shared,graph.at('Z','表参道'))
  assert.deepEqual(groups(shared,net.C).map(x=>x[0]),['C'])
  assert.ok(new Set(shared.platforms.map(({line,index})=>line.stops[index].x)).size>1)
  const linked=(a,b,k)=>graph.linksAt(a).some(e=>(e.a===b||e.b===b)&&e.kind===k)
  assert.notEqual(graph.at('G','三越前'),graph.at('Z','三越前'))
  assert.ok(linked(graph.at('G','三越前'),graph.at('Z','三越前'),'exit-gates'))
  assert.ok(linked(graph.at('JE','東京'),graph.at('Y','有楽町'),'public-passage'))
  assert.ok(!linked(graph.at('Y','有楽町'),graph.at('JE','東京'),'exit-gates'))
  for(const key of [...sharedAreas.flatMap(s=>s.stops),...transferEdges.flatMap(e=>[e.a,e.b])]){
    assert.ok(graph.at(...key.split('/')),key)
  }
})
test('cloned branding, coordinates and station spelling cannot merge distinct unaudited companies',()=>{
  const make=(code,operator)=>({...net.G,code,operator,name:'Identical Line',stops:[{...net.G.stops[0],name:'Example',code:'A01'},net.G.stops[1]]})
  const a=make('X1','Company A'),b=make('X2','Company B'),g=stationGraph({X1:a,X2:b})
  assert.notEqual(g.at('X1','Example'),g.at('X2','Example'));assert.equal(g.links.length,0)
  assert.deepEqual(groups(g.at('X1','Example')),[['X1',['X1']]])
  assert.equal(Object.keys(throughRoutes).length,6)
})
test('map badge is the raw station identity, respecting direction at through seams',async()=>{
 const {stationBadges,markOf}=await import('../src/station-picker/badges.ts')
 const {displayCode}=await import('../src/identity.ts')
 const z=graph.at('F','雑司が谷')
 assert.deepEqual(stationBadges(z,net.F,1).map(markOf).map(b=>displayCode(b.raw)),['MJ10'])
 const loc=graph.at('G','表参道')
 assert.deepEqual(stationBadges(loc,net.ZD,1).map(markOf).map(b=>b.raw),['Z02','G02','C04'])
 const shibuya=graph.at('Z','渋谷')
 assert.equal(markOf(stationBadges(shibuya,net.ZD,-1)[0]).raw,'DT01')
 assert.equal(markOf(stationBadges(shibuya,net.ZD,1)[0]).raw,'Z01')
 assert.deepEqual(stationBadges(graph.at('M','中野坂上')).map(markOf).map(b=>b.raw),['M06'])
})
test('every through variant keeps the boarded physical line, ordered chain and real terminal',async()=>{
  const {titleLine,throughChain,realItinerary,boardingType}=await import('../src/station-picker/presentation.ts')
  for(const marker of graph.markers)for(const b of marker.boardings.filter(b=>throughRoutes[b.line.code])){
    assert.equal(titleLine(net,{line:b.line,start:b.index,dir:b.dir,hostCode:b.host.code}),b.host)
    assert.equal(throughChain(b.line.code,b.dir).split(' → ').length,throughRoutes[b.line.code].length)
    assert.ok(realItinerary(b.line.code).source.startsWith('https://'))
  }
  const tb=graph.at('T','九段下').boardings.find(b=>b.line.code==='TB'&&b.dir===1)
  assert.equal(titleLine(net,{line:tb.line,start:tb.index,dir:1}).code,'T');assert.equal(tb.line.stops.at(-1).name,'津田沼')
  assert.equal(realItinerary('TB').text,'中央本線 → 東西線 → 総武本線')
  assert.equal(realItinerary('TB',-1).text,'総武本線 → 東西線 → 中央本線')
  assert.equal(realItinerary('FT+IM'),undefined)
  assert.equal(boardingType('Ｆライナー'),'Fライナー')
})

import {formationOptions,formationLine,trainForRun} from '../src/station-picker/formation.ts'
test('formation is independent of physical line, destination, direction, live train and route identity',()=>{
 const line=net.ZD,start=line.stops.findIndex(s=>s.name==='水天宮前')
 assert.deepEqual(formationOptions('Z'),['Z','DT']);assert.deepEqual(formationOptions('ZD'),['DT','Z'])
 assert.deepEqual(formationOptions('DT'),['DT','Z']);assert.equal(formationOptions('G').length,1)
 for(const stockCode of formationOptions('ZD')){
   const plan={line,start,hostCode:'Z',dir:-1,stockCode},chosen=trainForRun(net,plan)
   assert.equal(chosen.train.series,stockCode==='DT'?'2020':'18000')
   assert.equal(chosen.train.count,10);assert.equal(chosen.code,'ZD');assert.equal(chosen.stops,line.stops)
   assert.equal(chosen.path,line.path);assert.equal(plan.line,net.ZD)
 }
 assert.deepEqual(formationOptions('NM'),['MG','N']);assert.deepEqual(formationOptions('IM'),['MG','I'])
 assert.deepEqual(formationOptions('C'),['C','JL']);assert.equal(trainForRun(net,{line:net.TB,start:0,dir:1}).train.series,'15000')
 assert.equal(formationLine(net,{line,start,dir:-1,stockCode:'E'}),line)
 assert.equal(formationLine(net,{line,start,dir:-1,stockCode:'Z',train:{id:'live'}}),line)
})

import {departures,stationRun} from '../src/services.ts'
test('rapid bypasses three real stops east of Toyocho while local calls; not a separate line or stock',()=>{
 const {T}=net,i=T.stops.findIndex(s=>s.name==='東陽町')
 const calls=s=>s.stopIndices.map(n=>T.stops[n].name)
 assert.deepEqual(calls(departures(T,i,1)[0]).slice(0,5),['東陽町','南砂町','西葛西','葛西','浦安'])
 const r=stationRun(T,i,1,'rapid')
 assert.deepEqual(calls(r.service).slice(0,2),['東陽町','浦安'])
 assert.equal(r.dir,1);assert.equal(r.line,T)
 assert.ok(!departures(T,i+1,1).some(s=>s.id==='rapid'))
 assert.ok(!departures(net.TB,net.TB.stops.findIndex(s=>s.name==='東陽町'),1).some(s=>s.id==='rapid'))
 assert.equal(formationOptions('C',{id:'limited',type:'特急',stopIndices:[17,10]}).length,1)
})
