// The announcement voice (docs/pa/announcement-voice.md): kana for every name, and always
// Japanese then English whatever the UI language.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {displayLine} from '../src/identity.ts'
import {throughRoutes} from '../src/through.ts'
import {announcementText} from '../src/announce.ts'
import {stationKana} from '../src/pa/readings.generated.ts'
import {lineKana,readingOf,spokenJa} from '../src/pa/readings.ts'
import {spokenLines} from '../src/pa/passenger-pa.ts'
const rail=JSON.parse(readFileSync(new URL('../public/data/rail.json',import.meta.url)))
const kanji=/[\u4e00-\u9fff々ヶ]/

test('every station name in the network has a kana reading, and the generated table is current',()=>{
  const names=new Set(Object.values(rail).flatMap(l=>l.stops.map(s=>s.name)))
  for(const n of names)assert.ok(stationKana[n],`no reading for ${n}`)
  for(const k of Object.values(stationKana))assert.match(k,/^[ぁ-んァ-ヶー・ ]+$/u,k)
  execFileSync(process.execPath,['scripts/pa/build-readings.mjs','--check'],{cwd:new URL('..',import.meta.url)})
})

test('readings that browser voices typically get wrong',()=>{
  for(const [n,k] of [['三田','みた'],['大門','だいもん'],['蓮根','はすね'],['志茂','しも'],['原木中山','ばらきなかやま'],['馬喰横山','ばくろよこやま'],
    ['三軒茶屋','さんげんぢゃや'],['御成門','おなりもん'],['西ケ原','にしがはら'],['雑司が谷','ぞうしがや'],['神保町','じんぼうちょう'],['高田馬場','たかだのばば']])
    assert.equal(readingOf(n),k,n)
})

test('every displayed line name has a reading',()=>{
  for(const c of [...Object.keys(rail),...Object.keys(throughRoutes)]){
    const n=displayLine(c).name
    if(kanji.test(n))assert.ok(lineKana[n],`no reading for line ${c} ${n}`)
  }
})

const info={lineJa:displayLine('I').name,lineEn:displayLine('I').en,nextJa:'三田',nextEn:'Mita',destJa:'西高島平',destEn:'Nishi-takashimadaira',
  side:1,last:false,service:{ja:'各駅停車',en:'Local'},transfers:[{ja:displayLine('A').name,en:displayLine('A').en}]}
test('the voice reads kana names; the shown text keeps the kanji',()=>{
  for(const kind of ['depart','approach','terminus','boundary']){
    const [ja]=announcementText(kind,info)
    assert.match(ja.text,/三田/)
    assert.ok(ja.say,'spoken form')
    assert.doesNotMatch(ja.say,/三田|西高島平|白山線|日本橋線/,ja.say)
    assert.match(ja.say,/みた/)
  }
  assert.match(announcementText('depart',info)[0].say,/にしたかしまだいらゆきです/)
  // Longest name first: 新宿三丁目 is not read as 新宿 + 三丁目.
  assert.equal(spokenJa('次は、新宿三丁目です。',['新宿','新宿三丁目']),'次は、しんじゅくさんちょうめです。')
})

test('the voice is Japanese then English, whatever the UI language',()=>{
  const lines=announcementText('approach',info)
  for(const lang of ['ja','en','zh-Hant']){
    globalThis.document={documentElement:{lang}}
    assert.deepEqual(spokenLines(lines).map(l=>l.lang),['ja-JP','en-US'],lang)
  }
  delete globalThis.document
})
