import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {chooseSkin,polygonArea,gable} from '../src/streets/skin-profile.ts'
const q=(x,y)=>({x,y})
test('different housing, commercial, shed and tower motifs are deterministic, height aware and not random each frame',()=>{
 const styles=new Set()
 for(let x=0;x<200;x++)for(const [h,a] of [[5,60],[8,400],[17,320],[56,1300],[6,2500]]){
  const s=chooseSkin(x*13,-8432,h,a)
  assert.deepEqual(s,chooseSkin(x*13,-8432,h,a));styles.add(s.style)
  assert.ok(s.variant>=0&&s.variant<4)
  if(h>35)assert.ok(s.style===2||s.style===4)
 }
 assert.equal(styles.size,6)
})
test('a known area guides representative motifs; missing area falls back to height/plan',()=>{
 for(let i=0;i<40;i++){
  assert.equal(chooseSkin(i,3,19,250,1).style,2)
  assert.equal(chooseSkin(i,3,19,250,2).style,4)
  assert.equal(chooseSkin(i,3,8,400,3).style,3)
  assert.equal(chooseSkin(i,3,8,400,4).style,5)
 }
})
test('gable candidates exclude courtyards, concave/irregular and large or tall buildings',()=>{
 const p=[q(0,0),q(0,12),q(8,12),q(8,0)]
 assert.equal(polygonArea(p),96);assert.equal(polygonArea([...p].reverse()),96)
 const g=gable(p,false,6,0);assert.equal(g.first,1);assert.ok(g.rise<1.5&&g.rise>0)
 for(const b of [gable(p,true,6,0),gable(p,false,25,0),gable(p,false,6,4),gable([p[0],q(3,4),...p.slice(1)],false,6,0),gable([p[0],q(6,15),...p.slice(2)],false,5,0)])assert.equal(b,null)
})
test('every sparse mapped colour refers to a shipped building footprint in the matching cell',()=>{
 const dir=(s)=>new URL('../public/data/'+s,import.meta.url)
 const read=s=>JSON.parse(readFileSync(dir(s)))
 const dat=read('urban/facade-colours.json'),base=new Set(read('streets/index.json').tiles),idx=read('urban/index.json')
 assert.equal(dat.version,1);assert.equal(dat.license,'ODbL-1.0')
 const counts={}
 for(const [p,cells] of Object.entries(idx.packs)){
  if(!cells.some(k=>dat.cells[k]||dat.zones[k]))continue
  const pack=JSON.parse(gunzipSync(readFileSync(dir('urban/'+p+'.bin'))))
  for(const k of cells)counts[k]=pack[k].b.length
 }
 let n=0,zon=0
 for(const [k,entries] of Object.entries({...dat.zones,...dat.cells})){
  const length=(base.has(k)?read('streets/'+k.replace(',','_')+'.json').b.length:0)+(counts[k]||0)
  for(const [i,zone] of Object.entries(dat.zones[k]||{})){assert.ok(+i>=0&&+i<length&&[1,2,3,4].includes(zone));zon++}
  for(const [index,rgb] of Object.entries(dat.cells[k]||{})){
   assert.ok(Number.isInteger(+index)&&+index>=0&&+index<length&&Number.isInteger(rgb)&&rgb>=0&&rgb<=0xffffff);n++
  }
 }
 assert.equal(zon,dat.withinMappedZone);assert.ok(zon>0);assert.equal(n,dat.matched);assert.ok(n>1000)
})
