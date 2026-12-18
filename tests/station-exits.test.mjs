import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {parseCsv,exitTable,transferTable,render,read,exitsCsv,transfersCsv,outFile,EXIT_HEADER,TRANSFER_HEADER} from '../scripts/stations/build-exits.mjs'
import {stationExits,transferRow,project} from '../src/station-access/exits.ts'
import {stationSurvey} from '../src/station-access/atlas.ts'

// A tiny survey in the exact format docs/stations/exits/*.csv uses (quoted fields included).
const exitsFixture=`${EXIT_HEADER}
表参道,G02 Z02 C04,A1,,35.6655,139.7123,2571357005,https://www.openstreetmap.org/node/2571357005,,,yes,"OSM tags: lift; ref=A1 (same number, other operator)",medium
表参道,G02 Z02 C04,B2,表参道ヒルズ方面,35.6662,139.7099,,https://example.invalid/b2,building,"表参道ヒルズ, B1",no,,low
表参道,G02 Z02 C04,X9,,,,,,,,unknown,no position yet,low
`
const transfersFixture=`${TRANSFER_HEADER}
表参道,G02,Z02,yes,"同一ホーム乗換 (same direction)",10,https://ja.wikipedia.org/wiki/表参道駅,high
九段下,Z06,T07,no,改札外,250,,low
`
test('the exit survey parser reads quoted fields and drops rows without a position',()=>{
  assert.deepEqual(parseCsv('a,"b,c","d""e"\n1,2,3\n'),[['a','b,c','d"e'],['1','2','3']])
  const rows=exitTable(exitsFixture)
  assert.equal(rows.length,2,'X9 has no position')
  assert.deepEqual(rows.map(r=>r.id),['A1','B2'])
  assert.equal(rows[0].osm,2571357005);assert.equal(rows[0].stepFree,true);assert.equal(rows[0].connects,'street')
  assert.equal(rows[1].connects,'building');assert.equal(rows[1].detail,'表参道ヒルズ, B1');assert.equal(rows[1].name,'表参道ヒルズ方面')
  assert.throws(()=>exitTable(EXIT_HEADER+'\n表参道,G02,A1,,35.6,139.7,,,teleporter,,,,low\n'),/connects_to/)
  assert.throws(()=>exitTable('station,lat\n'),/header/)
  const t=transferTable(transfersFixture)
  assert.deepEqual(t.map(r=>r.paid),[true,false]);assert.equal(t[0].walk,10);assert.equal(t[0].summary,'同一ホーム乗換 (same direction)')
  const text=render(exitsFixture,transfersFixture)
  assert.match(text,/"id":"B2"/);assert.match(text,/export const transferRows/)
  assert.match(render(null,null),/exits\.csv was absent/)
})
test('survey exits win over the atlas; the atlas fills stations the survey has not reached',()=>{
  const atlas=JSON.parse(readFileSync(new URL('../public/data/stations/passenger-atlas.json',import.meta.url)))
  const centre={x:-3398,y:1655},survey=stationSurvey({name:'表参道',x:centre.x,y:centre.y},atlas)
  const rows=exitTable(exitsFixture)
  const surveyed=stationExits('表参道',centre,survey,rows)
  assert.deepEqual(surveyed.map(e=>e.id),['A1','B2'])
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
  const rows=transferTable(transfersFixture)
  assert.equal(transferRow('表参道',{code:'Z02',line:'Z'},{code:'G02',line:'G'},rows)?.paid,true)
  assert.equal(transferRow('九段下',{code:'T07',line:'T'},{code:'Z06',line:'Z'},rows)?.paid,false)
  assert.equal(transferRow('九段下',{code:'S05',line:'S'},{code:'Z06',line:'Z'},rows),undefined)
})
test('the generated exit table matches the committed survey CSVs (node scripts/stations/build-exits.mjs)',t=>{
  // Only CSVs tracked by git are the source of truth; an untracked survey is still being written.
  const tracked=f=>{try{execFileSync('git',['ls-files','--error-unmatch',fileURLToPath(f)],{stdio:'ignore',cwd:fileURLToPath(new URL('..',import.meta.url))});return true}catch{return false}}
  const e=tracked(exitsCsv)?read(exitsCsv):null,tr=tracked(transfersCsv)?read(transfersCsv):null
  if(e===null&&tr===null&&read(exitsCsv)!==undefined)t.diagnostic('exits.csv present but untracked: not compared')
  assert.equal(readFileSync(outFile,'utf8'),render(e,tr))
})
