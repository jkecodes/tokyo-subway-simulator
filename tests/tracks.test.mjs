import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const {networkFrom}=await import('../src/lines.ts')
const {tracksFor,trackLabel}=await import('../src/station-access/tracks.ts')
const {platformTracks}=await import('../src/station-access/tracks.generated.ts')
const {platformSign}=await import('../src/wayfinding/station-signs.ts')
const net=networkFrom(JSON.parse(readFileSync(new URL('../public/data/rail.json',import.meta.url))))
const at=(name,code,dir)=>{const l=net[code],i=l.stops.findIndex(s=>s.name===name);return tracksFor(l,i,dir)}
const next=(name,code,dir)=>{const l=net[code],i=l.stops.findIndex(s=>s.name===name);return l.stops[i+dir].name}

test('新宿: each JR route stops on its real tracks in each direction (docs/stations/tracks/新宿.json)',()=>{
 // The game's direction is checked by the next stop, so this does not depend on how a route is numbered.
 const cases=[['J','代々木',['14'],['15']],['JB','代々木',['13'],['16']],['JA','池袋',['4'],['1']],['JC','中野',['11','12'],['7','8']]]
 for(const [code,toward,ahead,back] of cases){
  const d=next('新宿',code,1)===toward?1:-1
  assert.deepEqual(at('新宿',code,d),ahead,code+' toward '+toward);assert.deepEqual(at('新宿',code,-d),back,code+' back')
 }
 assert.deepEqual(at('新宿','M',next('新宿','M',1)==='新宿三丁目'?1:-1),['2'],'丸ノ内線 池袋方面 2番線')
})
test('through routes read the route whose stop it is; destinations beyond the game route resolve by the other side',()=>{
 const d=next('渋谷','FT',1)==='代官山'?1:-1
 assert.deepEqual(at('渋谷','FT',d),['3','4']);assert.deepEqual(at('渋谷','FT',-d),['5','6'])
 const k=next('上野','JK',1)==='御徒町'?1:-1
 assert.deepEqual(at('上野','JK',k),['4']);assert.deepEqual(at('上野','JK',-k),['1'],'大宮方面 is past the game route end')
})
test('most surveyed stops have a track number; express-only and alighting-only tracks are never offered',()=>{
 let have=0,all=0
 for(const name of Object.keys(platformTracks))for(const l of Object.values(net)){const i=l.stops.findIndex(s=>s.name===name);if(i<0)continue
  for(const d of [1,-1]){if((d>0&&i===l.stops.length-1)||(d<0&&i===0))continue;all++;if(tracksFor(l,i,d).length)have++}}
 assert.ok(have/all>.9,`${have}/${all}`)
 assert.deepEqual(at('新宿','JC',1).filter(n=>['9','10'].includes(n)),[],'9・10番線 are 特急専用')
})
test('labels and the platform sign carry the number in each language',()=>{
 assert.equal(trackLabel(['7','8'],'ja'),'7・8番線');assert.equal(trackLabel(['14'],'en'),'Track 14');assert.equal(trackLabel(['14'],'zh'),'14 號月台');assert.equal(trackLabel([],'ja'),'')
 const s=platformSign('J17',['14']);assert.match(s.text.ja,/^14番線/);assert.equal(s.text.en,'Track 14')
 assert.notEqual(platformSign('J17').text.ja.slice(0,2),'14')
})
test('issue #9: a reversed course reads each platform by its line stop, so 新宿 山手線内回り is 15番線, not 高田馬場 2番線',async()=>{
 const {Course}=await import('../src/course.ts')
 const courses=JSON.parse(readFileSync(new URL('../public/data/courses.json',import.meta.url)))
 for(const dir of [1,-1]){
  const c=new Course(net.J,dir,courses),st=c.stations.find(s=>s.stop.name==='新宿')
  const ahead=net.J.stops[st.i+dir].name
  assert.deepEqual(tracksFor(c.line,st.i,dir),ahead==='代々木'?['14']:['15'],'dir '+dir+' toward '+ahead)
  if(dir<0)assert.notEqual(st.index,st.i,'a reversed course numbers its stations the other way')
 }
 // Every caller passes Platform.i.
 for(const f of ['panel.ts','scene.ts']){const s=readFileSync(new URL('../src/station-access/'+f,import.meta.url),'utf8')
  for(const m of s.matchAll(/tracksFor\([^,]+,([^,]+),/g))assert.match(m[1],/\.i$/,f+': '+m[1])}
})
