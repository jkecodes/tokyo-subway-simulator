import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {networkFrom} from '../src/lines.ts'
import {stationGraph,groupsAt} from '../src/station-picker/stations.ts'
import {stationBadges,markOf} from '../src/station-picker/badges.ts'
const net=networkFrom(JSON.parse(readFileSync(new URL('../public/data/rail.json',import.meta.url))))
const graph=stationGraph(net),routes=m=>Object.fromEntries([...groupsAt(m)].map(([h,b])=>[h.code,[...new Set(b.map(b=>b.line.code))].sort()]))
test('one Wakoshi boarding area still has two real hosts, all local and FT departures and both station badges',()=>{
 const m=graph.at('Y','和光市');assert.equal(m,graph.at('F','和光市'))
 assert.deepEqual(routes(m),{Y:['Y'],F:['F','FT']})
 assert.deepEqual(stationBadges(m).map(markOf).map(v=>v.raw).sort(),['F01','Y01'])
 assert.notEqual(graph.at('F','池袋'),graph.at('Y','池袋'))
})
test('one Tamagawa map hit has three host platforms and full TQ, MG and TM journey choices',()=>{
 const m=graph.at('TM','多摩川');assert.equal(m,graph.at('TQ','多摩川'));assert.equal(m,graph.at('MG','多摩川'))
 assert.deepEqual(routes(m),{TQ:['FT','TQ'],MG:['IM','MG','NM'],TM:['TM']})
 assert.deepEqual(stationBadges(m).map(markOf).map(v=>v.raw).sort(),['MG09','TM01','TQ09'])
 for(const l of ['TQ','MG','TM','FT','NM','IM']){
   const line=net[l],index=line.stops.findIndex(s=>s.name==='多摩川')
   for(const dir of [1,-1])if(line.stops[index+dir])assert.equal(graph.of({line,index},dir),m)
 }
})
test('gate diagrams permit shared stations without accidentally joining external companies',()=>{
 const same=(c,n,d)=>assert.equal(graph.at(c,n),graph.at(d,n))
 for(const n of ['地下鉄赤塚','氷川台','要町'])same('Y',n,'F')
 for(const n of ['田園調布','新丸子','武蔵小杉','元住吉','日吉'])same('TQ',n,'MG')
 same('SH','日吉','MG');same('TM','蒲田','IK');same('JO','武蔵小杉','JN')
 for(const [a,n,b] of [['TQ','武蔵小杉','JN'],['TM','蒲田','JK'],['Y','池袋','F']]){
   const x=graph.at(a,n),y=graph.at(b,n)
   assert.notEqual(x,y);assert(graph.linksAt(x).some(e=>(e.a===y||e.b===y)&&e.kind==='exit-gates'))
 }
 assert.notEqual(graph.at('H','入谷'),graph.at('JG','入谷'))
})
test('representative JR conventional services share a pin; neighboring operators and fare products do not',()=>{
  for(const [name,codes] of [['大宮','JK JA JS JU JD JP'],['上野','J JK JJ JU JP'],['品川','J JK JJ JO JT']]){
    const ids=codes.split(' ');for(const id of ids)assert.equal(graph.at(id,name),graph.at(ids[0],name))
  }
  assert.notEqual(graph.at('J','渋谷'),graph.at('F','渋谷'))
  assert.notEqual(graph.at('J','上野'),graph.at('G','上野'))
  assert.notEqual(graph.at('JK','横浜'),graph.at('TQ','横浜'))
})
