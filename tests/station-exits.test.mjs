import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {parseCsv,exitTable,transferTable,render,read,exitsCsv,transfersCsv,outFile,EXIT_HEADER,TRANSFER_HEADER} from '../scripts/stations/build-exits.mjs'
import {stationExits,transferRow,project,exitName,NEAR_NUMBERED} from '../src/station-access/exits.ts'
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

test('same-number physical exits at one station (e.g. 大手町 A5) are kept and disambiguated by compass side in ja/en/zh-Hant',()=>{
  const net=networkFrom(JSON.parse(readFileSync(new URL('../public/data/rail.json',import.meta.url))))
  const atlas=JSON.parse(readFileSync(new URL('../public/data/stations/passenger-atlas.json',import.meta.url)))
  const otemachi=Object.values(net).flatMap(l=>l.stops).find(s=>s.name==='大手町')
  const exits=stationExits('大手町',{x:otemachi.x,y:otemachi.y},stationSurvey({name:'大手町',x:otemachi.x,y:otemachi.y},atlas))
  const a5=exits.filter(e=>e.id==='A5')
  assert.equal(a5.length,2,'both physical A5 OSM nodes are retained')
  assert.ok(Math.hypot(a5[0].x-a5[1].x,a5[0].z-a5[1].z)>100,'the two A5 entrances are >100 m apart')
  assert.deepEqual(a5.map(e=>exitName(e,'ja')).sort(),['A5（北側）','A5（南側）'])
  assert.deepEqual(a5.map(e=>exitName(e,'en')).sort(),['A5 (N side)','A5 (S side)'])
  assert.deepEqual(a5.map(e=>exitName(e,'zh')).sort(),['A5（北側）','A5（南側）'])
  // Across all stations, no two numbered/named exits at the same station share an identical player-visible label.
  const dupes=[],seen=new Set()
  for(const l of Object.values(net))for(const s of l.stops){
    const k=s.name+'@'+Math.round(s.x/500)+','+Math.round(s.y/500);if(seen.has(k))continue;seen.add(k)
    const list=stationExits(s.name,{x:s.x,y:s.y},stationSurvey({name:s.name,x:s.x,y:s.y},atlas)).filter(e=>!e.id.startsWith('#'))
    const labels=new Set()
    for(const e of list){if(labels.has(e.label))dupes.push(s.name+': '+e.label);labels.add(e.label)}
  }
  assert.deepEqual(dupes,[])
})
