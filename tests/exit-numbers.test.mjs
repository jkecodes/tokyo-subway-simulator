import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const {exitRange,platformExitNumbers}=await import('../src/wayfinding/exit-numbers.ts')
const {networkFrom}=await import('../src/lines.ts');const {Course}=await import('../src/course.ts')
const pub=p=>readFileSync(new URL('../public/data/'+p,import.meta.url))
const net=networkFrom(JSON.parse(pub('rail.json'))),tracks=JSON.parse(pub('courses.json'))
const at=(code,name)=>{const c=new Course(net[code],1,tracks),st=c.stations.find(s=>s.stop.name===name),f=c.frame(st.d);return platformExitNumbers(name,f.x,f.z)}

test('exit ids group by letter; three or more in a row become a range',()=>{
 assert.equal(exitRange(['A9','A7','A8','A10','C2','C1']),'A7〜A10・C1・C2')
 assert.equal(exitRange(['3','1','2','5']),'1〜3・5')
 assert.equal(exitRange(['A6b','A6a','A5','中央改札']),'A5・A6a・A6b')
 assert.equal(exitRange([]),'')
})
test('platform exit boards name the nearest real exits (JKE 2026-12-21: 月台只寫「出口」)',()=>{
 const ginza=at('G','銀座')
 assert.match(ginza,/^[ABC]\d/,'銀座 G: '+ginza)
 const ids=ginza.split(/[・〜]/);assert.ok(ids.length>=2&&ids.every(id=>/^[ABC]\d+[a-z]?$/.test(id)),ginza)
 assert.notEqual(at('M','銀座'),'')
 assert.notEqual(at('G','新橋'),'')
})
test('stations with no numbered exit keep the plain 出口 board',()=>{
 assert.equal(platformExitNumbers('存在しない駅',0,0),'')
 const src=readFileSync(new URL('../src/scene/signs.ts',import.meta.url),'utf8')
 assert.match(src,/if\(exitNos\)/);assert.match(src,/text\(p,'出口',199,86,100/)
})
