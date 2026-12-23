import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {parseCsv,exitTable,transferTable,render,read,exitsCsv,transfersCsv,outFile,EXIT_HEADER,TRANSFER_HEADER} from '../scripts/stations/build-exits.mjs'
import {stationExits,transferRow,project,exitName,NEAR_NUMBERED,DUPLICATE_RADIUS} from '../src/station-access/exits.ts'
import {networkFrom} from '../src/lines.ts'
import {setLanguage} from '../src/i18n.ts'
import {stationSurvey} from '../src/station-access/atlas.ts'

// A tiny survey in the exact format docs/stations/exits/*.csv uses (quoted fields included).
const exitsFixture=`${EXIT_HEADER}
表参道,G02 Z02 C04,A1,,35.6655,139.7123,2571357005,https://www.openstreetmap.org/node/2571357005,,,yes,"OSM tags: lift; ref=A1 (same number, other operator)",medium
表参道,G02 Z02 C04,B2,表参道ヒルズ方面,35.6662,139.7099,,https://example.invalid/b2,building,"表参道ヒルズ, B1",no,,low
表参道,G02 Z02 C04,X9,,,,,,,,unknown,no position yet,low
表参道,G02 Z02 C04,,,35.6658,139.7110,1234567,https://www.openstreetmap.org/node/1234567,,,unknown,,low
表参道,G02 Z02 C04,,,35.6659,139.7111,,,,,unknown,neither a name nor a node,low
`
const transfersFixture=`${TRANSFER_HEADER}
表参道,G02,Z02,yes,"同一ホーム乗換 (same direction)",10,https://ja.wikipedia.org/wiki/表参道駅,high
九段下,Z06,T07,no,改札外,250,,low
有楽町,Y18,日比谷 日比谷線/千代田線/三田線 (H08 C09 I08),no,leave the gates,,,high
東京,J01 JK26,大手町 東西線 T09,no,underground passage,,,medium
天空橋,AP15,東京モノレール 天空橋,yes,shared concourse,,,medium
`
test('the exit survey parser reads quoted fields and drops rows without a position',()=>{
  assert.deepEqual(parseCsv('a,"b,c","d""e"\n1,2,3\n'),[['a','b,c','d"e'],['1','2','3']])
  const rows=exitTable(exitsFixture)
  assert.equal(rows.length,3,'X9 has no position; a row with neither exit_id nor OSM node cannot be told apart')
  assert.deepEqual(rows.map(r=>r.id),['','A1','B2'],'an OSM node without a ref is kept with an empty id')
  rows.shift()
  assert.equal(rows[0].osm,2571357005);assert.equal(rows[0].stepFree,true);assert.equal(rows[0].connects,'street')
  assert.equal(rows[1].connects,'building');assert.equal(rows[1].detail,'表参道ヒルズ, B1');assert.equal(rows[1].name,'表参道ヒルズ方面')
  assert.throws(()=>exitTable(EXIT_HEADER+'\n表参道,G02,A1,,35.6,139.7,,,teleporter,,,,low\n'),/connects_to/)
  assert.throws(()=>exitTable('station,lat\n'),/header/)
  const {rows:t,street,dropped}=transferTable(transfersFixture)
  assert.deepEqual(t.map(r=>r.paid),[true,false]);assert.equal(t[0].walk,10);assert.equal(t[0].summary,'同一ホーム乗換 (same direction)')
  // Rows that leave the complex: to a differently named game station (via the street), or to a line not in the game.
  assert.deepEqual(street.map(r=>[r.station,r.toStation,r.to.join(' ')]),[['有楽町','日比谷','H08 C09 I08'],['東京','大手町','T09']])
  assert.deepEqual(dropped.map(r=>r.station),['天空橋'])
  assert.throws(()=>transferTable(TRANSFER_HEADER+'\n表参道,X99,G02,yes,,,,low\n'),/not a stop of 表参道/)
  const text=render(exitsFixture,transfersFixture)
  assert.match(text,/"id":"B2"/);assert.match(text,/export const transferRows/)
  assert.match(render(null,null),/exits\.csv was absent/)
})
test('survey exits win over the atlas; the atlas fills stations the survey has not reached',()=>{
  const atlas=JSON.parse(readFileSync(new URL('../public/data/stations/passenger-atlas.json',import.meta.url)))
  const centre={x:-3398,y:1655},survey=stationSurvey({name:'表参道',x:centre.x,y:centre.y},atlas)
  const rows=exitTable(exitsFixture).filter(r=>r.id)
  const surveyed=stationExits('表参道',centre,survey,rows)
  assert.deepEqual(surveyed.map(e=>e.id),['A1','B2'])
  // A ref-less OSM node in the survey gets a plain label (never its node id), and one node is one exit.
  const all=stationExits('表参道',centre,survey,exitTable(exitsFixture))
  assert.deepEqual(all.map(e=>e.label).sort(),['A1','B2 表参道ヒルズ方面','北西側（番号なし）'])
  assert.ok(all.some(e=>e.id==='#1234567'&&e.osm===1234567&&e.confidence==='low'))
  assert.equal(stationExits('表参道',centre,survey,[...rows,{...rows[0],id:'A1x'}]).length,2,'a second row on the same OSM node is dropped')
  assert.ok(surveyed.every(e=>e.source==='survey'))
  const [x,z]=project(35.6655,139.7123);assert.ok(Math.abs(surveyed[0].x-x)<1e-6&&Math.abs(surveyed[0].z-z)<1e-6)
  // The atlas importer's own projection: the same node lands on the same metre.
  const node=atlas.exits[String(2571357005)];const [ax,az]=project(node.lat,node.lon)
  assert.ok(Math.hypot(ax-node.xy[0],az-node.xy[1])<.2)
  const fallback=stationExits('表参道',centre,survey,[])
  assert.equal(fallback.length,survey.exits.length);assert.ok(fallback.every(e=>e.source==='atlas'&&e.confidence==='low'))
  assert.equal(stationExits('表参道',{x:centre.x+5000,y:centre.y},survey,rows).length,0,'a far-away namesake gets nothing')
})
test('a surveyed transfer is found in either direction, by stop code or line',()=>{
  const {rows}=transferTable(transfersFixture)
  assert.equal(transferRow('表参道',{code:'Z02',line:'Z'},{code:'G02',line:'G'},rows)?.paid,true)
  assert.equal(transferRow('九段下',{code:'T07',line:'T'},{code:'Z06',line:'Z'},rows)?.paid,false)
  assert.equal(transferRow('九段下',{code:'S05',line:'S'},{code:'Z06',line:'Z'},rows),undefined)
  assert.equal(transferRow('有楽町',{code:'Y18',line:'Y'},{code:'H08',line:'H'},rows),undefined,'out-of-station rows are not complex transfers')
})
test('the generated exit table matches the committed survey CSVs (node scripts/stations/build-exits.mjs)',t=>{
  // Only CSVs tracked by git are the source of truth; an untracked survey is still being written.
  const tracked=f=>{try{execFileSync('git',['ls-files','--error-unmatch',fileURLToPath(f)],{stdio:'ignore',cwd:fileURLToPath(new URL('..',import.meta.url))});return true}catch{return false}}
  const e=tracked(exitsCsv)?read(exitsCsv):null,tr=tracked(transfersCsv)?read(transfersCsv):null
  if(e===null&&tr===null&&read(exitsCsv)!==undefined)t.diagnostic('exits.csv present but untracked: not compared')
  assert.equal(readFileSync(outFile,'utf8'),render(e,tr))
})

// Gemini browser QA (p52): the 移動先 list and the hanging signs at 銀座, 池袋, 大手町, 品川 and 東京 read
// 「出口 OSM 2900870463 →」. An exit with no number and no name in the data now gets a plain label built from the data.
test('an unnumbered exit is named after the nearest numbered exit, else its side of the station; never its OSM id',()=>{
  const row=(id,lat,lon,osm)=>({station:'X',codes:['X01'],id,lat,lon,connects:'street',osm,confidence:'low'})
  const [cx,cz]=project(35.68,139.75),centre={x:cx,y:cz}
  const [ax,az]=project(35.6805,139.7505)
  const rows=[row('A1',35.6805,139.7505,1),row('',35.68052,139.75052,2900870463),row('',35.6780,139.7500,2900870464),row('',35.6800,139.7480,2900870465),row('',35.68,139.7481,2900870466)]
  const ex=stationExits('X',centre,undefined,rows),by=Object.fromEntries(ex.map(e=>[e.osm,e]))
  assert.ok(Math.hypot(by[2900870463].x-ax,by[2900870463].z-az)<NEAR_NUMBERED)
  assert.deepEqual(by[2900870463].names,{ja:'A1付近（番号なし）',en:'near A1 (unnumbered)',zh:'A1附近（無編號）'})
  assert.equal(by[2900870463].label,'A1付近（番号なし）')
  assert.equal(by[2900870464].label,'南側（番号なし）')
  // Two on the same side add their distance from the centre (10 m steps) to stay apart.
  assert.match(by[2900870465].label,/^西側 約\d+m（番号なし）$/);assert.match(by[2900870466].label,/^西側 約\d+m（番号なし）$/)
  assert.notEqual(by[2900870465].label,by[2900870466].label)
  assert.equal(by[1].label,'A1');assert.equal(by[1].names,undefined,'a numbered exit keeps its number')
  assert.equal(by[2900870463].id,'#2900870463','the internal id is kept')
  assert.equal(exitName(by[2900870463],'en'),'near A1 (unnumbered)');assert.equal(exitName(by[1],'en'),'A1')
})
test('no player-visible exit label at any station shows an OSM id or a long number, in ja, en or zh-Hant',()=>{
  const net=networkFrom(JSON.parse(readFileSync(new URL('../public/data/rail.json',import.meta.url))))
  const atlas=JSON.parse(readFileSync(new URL('../public/data/stations/passenger-atlas.json',import.meta.url)))
  const bad=[],seen=new Set();let exits=0,plain=0
  for(const l of Object.values(net))for(const s of l.stops){
    const k=s.name+'@'+Math.round(s.x/500)+','+Math.round(s.y/500);if(seen.has(k))continue;seen.add(k)
    for(const e of stationExits(s.name,{x:s.x,y:s.y},stationSurvey({name:s.name,x:s.x,y:s.y},atlas))){
      exits++;if(e.names)plain++
      const texts=[e.label,...(e.names?[e.names.ja,e.names.en,e.names.zh]:[])]
      for(const t of texts)if(!t||/OSM|#|\d{5,}/.test(t))bad.push(s.name+' '+JSON.stringify(t))
    }
  }
  assert.deepEqual(bad,[]);assert.ok(exits>2000&&plain>500,exits+' exits, '+plain+' with a plain label')
  try{
    for(const lang of ['en','zh-Hant']){setLanguage(lang)
      const s=Object.values(net).flatMap(l=>l.stops).find(s=>s.name==='銀座')
      const e=stationExits('銀座',{x:s.x,y:s.y},stationSurvey({name:'銀座',x:s.x,y:s.y},atlas)).find(e=>e.osm===2900870463)
      assert.equal(e.label,lang==='en'?e.names.en:e.names.zh);assert.doesNotMatch(e.label,/OSM|\d{5,}/)
    }
  }finally{setLanguage('ja')}
})
test('signs, panels and the station map name an exit by its label, never by a raw OSM id',()=>{
  const src=f=>readFileSync(new URL('../src/'+f,import.meta.url),'utf8')
  for(const f of ['station-access/exits.ts','station-access/complex-panel.ts','station-access/complex-control.ts','station-access/area/panel.ts','station-access/area/control.ts','station-map/ui.ts','station-map/render2d.ts'])
    assert.doesNotMatch(src(f),/'OSM '|'（OSM）'/,f)
  assert.match(src('station-access/complex-control.ts'),/exitName\(e,'ja'\)/)
  assert.match(src('station-map/ui.ts'),/e\.names\?tr\(/);assert.match(src('station-map/render2d.ts'),/e\.names\?tr\(/)
})

// Muse/まどか browser QA (p53): the 大手町 移動先 list read 「出口 A5」 twice. Those are two OSM entrance nodes tagged
// ref=A5 (2484571305 and 6548679599), 155 m apart, neither step-free nor a lift in the data: separate exits sharing a
// number, so each says on which side of the other it lies. One exit mapped twice (two nodes a few metres apart, nothing
// else different) is merged instead.
const allStations=()=>{
  const net=networkFrom(JSON.parse(readFileSync(new URL('../public/data/rail.json',import.meta.url))))
  const atlas=JSON.parse(readFileSync(new URL('../public/data/stations/passenger-atlas.json',import.meta.url)))
  const seen=new Set(),out=[]
  for(const l of Object.values(net))for(const s of l.stops){
    const k=s.name+'@'+Math.round(s.x/500)+','+Math.round(s.y/500);if(seen.has(k))continue;seen.add(k)
    out.push({name:s.name,exits:stationExits(s.name,{x:s.x,y:s.y},stationSurvey({name:s.name,x:s.x,y:s.y},atlas))})
  }
  return out
}
test('大手町: the two OSM entrances tagged A5 are told apart in the exit menu, in ja, en and zh-Hant; the number stays A5',()=>{
  const st=allStations().find(s=>s.name==='大手町'),a5=st.exits.filter(e=>e.id==='A5')
  assert.deepEqual(a5.map(e=>e.osm).sort(),[2484571305,6548679599])
  assert.ok(a5.every(e=>e.source==='survey'&&e.stepFree===undefined))
  const by=Object.fromEntries(a5.map(e=>[e.osm,e]))
  assert.ok(Math.hypot(by[2484571305].x-by[6548679599].x,by[2484571305].z-by[6548679599].z)>150)
  assert.deepEqual(by[2484571305].names,{ja:'A5（南寄り）',en:'A5 (south)',zh:'A5（偏南）'})
  assert.deepEqual(by[6548679599].names,{ja:'A5（北寄り）',en:'A5 (north)',zh:'A5（偏北）'})
  try{for(const lang of ['ja','en','zh-Hant']){setLanguage(lang);assert.notEqual(a5[0].label,a5[1].label,lang)}}finally{setLanguage('ja')}
})
test('no station\'s exit menu (label · detail) lists the same text twice, in ja, en or zh-Hant',()=>{
  const stations=allStations(),bad=[];let qualified=0
  try{
    for(const lang of ['ja','en','zh-Hant']){setLanguage(lang)
      for(const s of stations){
        const seen=new Set()
        for(const e of s.exits){const t=e.label+(e.detail?' · '+e.detail:'');if(seen.has(t))bad.push(lang+' '+s.name+' '+t);seen.add(t)}
      }
    }
    setLanguage('ja')
    for(const s of stations)for(const e of s.exits)if(/寄り）$|段差なし）$|寄り（番号なし）$/.test(e.label))qualified++
  }finally{setLanguage('ja')}
  assert.deepEqual(bad,[],'no irreducible exceptions are expected')
  assert.ok(qualified>=100,qualified+' exits carry a same-number qualifier')
})
test('same-number exits: a near twin is merged (better source kept), the step-free one is named so, ties fall back to the station side',()=>{
  const row=(id,lat,lon,osm,extra={})=>({station:'X',codes:['X01'],id,lat,lon,connects:'street',osm,confidence:'medium',...extra})
  const [cx,cz]=project(35.68,139.75),centre={x:cx,y:cz}
  // B1 twice, ~3 m apart, nothing else different: one exit; the high-confidence record wins.
  const twin=stationExits('X',centre,undefined,[row('B1',35.6805,139.7505,11),row('B1',35.68052,139.75051,12,{confidence:'high'})])
  assert.equal(twin.length,1);assert.equal(twin[0].osm,12);assert.equal(twin[0].label,'B1');assert.equal(twin[0].names,undefined)
  assert.ok(DUPLICATE_RADIUS>=3&&DUPLICATE_RADIUS<=6)
  // Same number, 3 m apart but one is step-free: two exits.
  const lift=stationExits('X',centre,undefined,[row('C1',35.6805,139.7505,21),row('C1',35.68052,139.75051,22,{stepFree:true})])
  assert.deepEqual(lift.map(e=>e.label).sort(),['C1','C1（段差なし）'])
  assert.equal(lift.find(e=>e.stepFree).names.en,'C1 (step-free)');assert.equal(lift.find(e=>e.stepFree).names.zh,'C1（無障礙）')
  // Three A1s: one far south-east, two north-west of the group's centre: those two say their side of the station instead.
  const three=stationExits('X',centre,undefined,[row('A1',35.684,139.746,31),row('A1',35.6835,139.7465,32),row('A1',35.676,139.754,33)])
  const by=Object.fromEntries(three.map(e=>[e.osm,e.label]))
  assert.equal(by[33],'A1（南東寄り）');assert.match(by[31],/^A1（北西側 約\d+m）$/);assert.match(by[32],/^A1（北西側 約\d+m）$/);assert.notEqual(by[31],by[32])
  assert.ok(three.every(e=>e.id==='A1'),'the real number stays the id')
  // Two unnumbered entrances 7 m apart, due north at the same distance, read the same: each keeps 「（番号なし）」 at the end of the qualified label.
  const blank=stationExits('X',centre,undefined,[row('',35.6820,139.74996,41),row('',35.6820,139.75004,42)])
  for(const e of blank){assert.match(e.names.ja,/^北側 約\d+m・(東|西)寄り（番号なし）$/);assert.match(e.names.en,/, (east|west) \(unnumbered\)$/);assert.match(e.names.zh,/・偏(東|西)（無編號）$/)}
  assert.notEqual(blank[0].label,blank[1].label)
})
