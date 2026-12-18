import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Course} from '../src/course.ts'
import {networkFrom,isThrough} from '../src/lines.ts'
import {displayLine} from '../src/identity.ts'
import {shibuyaFaceAt,shibuyaFaces} from '../src/shibuya/plan.ts'
import {boardHeads,codeLine,directionPlan,englishList,fitText,throughJunctions,throughTag} from '../src/scene/through-signs.ts'
import {latinName,operatorSignStyle} from '../src/scene/operator-sign-style.ts'

// QA item 4: the Wakoshi-bound board at 渋谷 F16 (明治神宮前・和光市方面) was checked in the game, the
// opposite, Yokohama-bound face (B5S, through route FT) could not be reached. Check that board here,
// built the way src/scene/signs.ts builds the "platform" board for the ridden course.
const json=f=>JSON.parse(readFileSync(new URL('../public/data/'+f+'.json',import.meta.url),'utf8'))
const net=networkFrom(json('rail')),tracks=json('courses'),junctions=throughJunctions(net)
// Approximate glyph widths, generous on purpose: CJK one em, Latin 0.62 em (0.7 em upper case).
const measure=(t,size)=>[...t].reduce((a,c)=>a+size*(c.codePointAt(0)>=0x2e80?1:c===' '?.3:/[A-Z]/.test(c)?.7:.62),0)

function board(code,dir){
  const c=new Course(net[code],dir,tracks),st=c.stations.find(s=>s.stop.name==='渋谷')
  assert.ok(st,`${code} ${dir} stops at 渋谷`)
  const next=c.stations[st.index+1]?.stop,last=c.stations.at(-1).stop
  const plan=directionPlan(net,junctions,code,c.stations.map(s=>s.stop),st.index)
  const stopLine=isThrough(code)&&net[codeLine(st.stop.code)]?codeLine(st.stop.code):code
  const sty=operatorSignStyle(stopLine)
  const heads=boardHeads(plan,next,last)
  return {st,plan,heads,sty,en:'For '+englishList(heads.map(s=>latinName(sty,s.en)))}
}

test('渋谷 B5S (toward 横浜): the through train FT shows 代官山・横浜方面 with the 直通 tag',()=>{
  const face=shibuyaFaces.find(f=>f.id==='B5S')
  assert.equal(face.towards,'横浜')
  assert.equal(shibuyaFaceAt('渋谷','FT',1),'B5S')
  const b=board('FT',1)
  assert.equal(b.st.stop.code,'F16')
  assert.deepEqual(b.heads.map(s=>s.name),['代官山','横浜'])
  assert.equal(b.heads.at(-1).name,face.towards,'board terminus matches the face it hangs on')
  assert.deepEqual(b.plan.via,['TQ'])
  assert.equal(b.en,'For Daikanyama & Yokohama')
})

test('every departure from both B5 faces names next stop and terminus, like the Wakoshi-bound board',()=>{
  const expected={B5S:['代官山','横浜'],B5N:['明治神宮前','和光市']}
  for(const face of shibuyaFaces.filter(f=>f.level==='B5'))for(const [code,dir] of face.departs){
    assert.equal(shibuyaFaceAt('渋谷',code,dir),face.id)
    assert.deepEqual(board(code,dir).heads.map(s=>s.name),expected[face.id],`${code} ${dir} on ${face.id}`)
  }
})

test('Yokohama-bound board text fits in ja / en / zh-Hant without shrinking past its minimum or overlapping',()=>{
  const b=board('FT',1),W=1280
  // Destination line: 842 px wide box from x=386, 62 px type with a 44 px floor (signs.ts paintPlatform).
  const ja=fitText(b.heads.map(s=>s.name),'・',' 方面',measure,842,62,44)
  assert.deepEqual(ja.lines,['代官山・横浜 方面']);assert.ok(ja.size>=44&&measure(ja.lines[0],ja.size)<=842)
  const en=fitText([b.en],'','',measure,842,36,20,1)
  assert.ok(en.size>=20&&measure(b.en,en.size)<=842)
  // 直通 tag, right aligned at W-25, partner marks to its left; the route name owns x 202..722.
  const lines=b.plan.via.map(v=>displayLine(v)),tag=throughTag(lines)
  for(const label of [tag.ja,tag.en,tag.zh]){
    assert.ok(!/東急|東横|Tokyu|Toyoko/.test(label),`fictional identity only: ${label}`)
    const room=520-14-b.plan.via.length*42,fit=fitText([label],'','',measure,room,27,16,1)
    assert.ok(fit.size>=16&&measure(label,fit.size)<=room,`${label} fits its tag box`)
    const left=W-25-Math.min(room,measure(label,fit.size))-14,marks=left-19-(b.plan.via.length-1)*42-19
    assert.ok(marks>202+520,`${label}: tag and marks clear the route name`)
  }
  assert.match(tag.ja,/直通$/);assert.match(tag.zh,/^直通 /);assert.match(tag.en,/^Through to /)
})

test('the Wakoshi-bound face keeps 明治神宮前・和光市方面 (the board QA saw)',()=>{
  for(const [code,dir] of [['F',-1],['FT',-1]])assert.deepEqual(board(code,dir).heads.map(s=>s.name),['明治神宮前','和光市'])
})
