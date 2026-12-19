import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {kandaFace,jrDecks} from '../src/station-realism/kanda.ts'
import {reviewedLevels} from '../src/station-realism/levels.ts'
import {StationFurniture,readingBay,vendingBody,intersects,boxAt} from '../src/station-realism/furniture.ts'
import {Course} from '../src/course.ts'
import {networkFrom} from '../src/lines.ts'
const data=n=>JSON.parse(readFileSync(new URL('../public/data/'+n,import.meta.url)))
test('Kanda JR renders three islands / six unique faces, mirrored correctly in both directions',()=>{
 const net=networkFrom(data('rail.json')),courses=data('courses.json')
 for(const [line,code,platforms,sides] of [['J','J02',[3,2],[-1,-1]],['JK','JK27',[1,4],[1,1]],['JC','JC02',[5,6],[-1,-1]],['G','G13',[2,1],[1,1]]]){
  for(const [i,dir] of [1,-1].entries()){
   const k=kandaFace(code,dir),course=new Course(net[line],dir,courses),st=course.stations.find(x=>x.stop.code===code)
   assert.equal(st.platform,String(platforms[i]));assert.equal(st.side,sides[i]);assert.equal(st.layout,'island');assert.equal(st.level,line==='G'?'-2':'1')
   if(!k.jr)continue
   const ds=jrDecks(k.n,k.west,1.7,6.3);assert.equal(ds.length,3)
   assert.equal(new Set(ds.flatMap(d=>[d.x,d.y])).size,6)
   const deck=ds.find(d=>d.x===0||d.y===0);assert.equal(Math.sign(deck.mid),st.side)
   ds.forEach(d=>assert(Math.abs(d.right-d.left-6.3)<1e-8))
  }
 }
})
test('side and oblique reading bays protect the full label, even at its end',()=>{
 for(const sign of [-1,1]){
  const x=8*sign,b=readingBay(9.4,x,3.83,-sign*Math.PI/2)
  assert(intersects(vendingBody(8.26,x-sign*.44),b));assert(!intersects(vendingBody(14,x-sign*.44),b))
  assert(!intersects(vendingBody(9.4,x+sign*1.1),b))
 }
})
test('seats, boards, stair landing and walking strip outrank optional vending',()=>{
 const p=new StationFurniture();p.sign('name',0,0,3.83,Math.PI/2);p.reserve('stair',boxAt(4,.5,1,.9))
 p.requests.push({d:0,x:.5,s:1},{d:25,x:0,s:1});const v=p.fit(-15,16)
 assert.equal(v.length,1);assert(v[0].d!==0)
 for(const b of p.reserved.filter(q=>q.kind!=='vendor'))assert(!intersects(vendingBody(v[0].d,v[0].x),b))
 assert.equal(p.site(0,.4,2,1,-2,2),undefined)
})
test('floor identities are station-specific, not a depth guess; shared names keep separate levels',()=>{
 for(const [code,l] of [['G13','B2F'],['J02','2F'],['JK27','2F'],['JC02','2F'],['M19','B1F'],['C12','B2F'],['S07','B4F']]){
  const profile=reviewedLevels(code);assert.equal(profile.platform,l)
  assert(profile.rows.find(row=>row.level===l));assert(profile.rows.every(row=>row.ja&&row.en&&row.zh))
 }
 assert.equal(reviewedLevels('G12'),undefined)
})
test('JR Kanda traveller actually descends from 2F to the gate, not up to a rooftop and another flight',async()=>{
 const {Walker,flight,endOfExit}=await import('../src/station-access/walker.ts')
 const {stationStairSpec}=await import('../src/station-access/geometry.ts')
 const n=networkFrom(data('rail.json')),c=new Course(n.J,1,data('courses.json')),st=c.stations.find(v=>v.stop.code==='J02'),s=stationStairSpec(c,st)
 assert(s.rise<-3&&s.stepRise<0);const w=new Walker(s.d-.01,s.x,{minX:s.x-3,maxX:s.x+3,minD:s.d-1,maxD:s.d+s.run+50},s)
 const start=w.height;w.move(s.run*.5,0);assert(w.height<start-1)
 w.move(s.run+2,0);const gate=w.height;assert.equal(w.notice,'tap');assert.equal(w.paid,true);assert(Math.abs(gate-s.floor-s.rise)<.00001)
 assert(w.tap());w.move(endOfExit,0);assert.equal(w.paid,false);assert.equal(w.height,gate);assert(Math.abs(w.u-flight.exit)<1e-6);assert.equal(w.positionName,'unpaid-concourse')
})
test('map reserves both its standing approach and the space directly beneath/behind its frame',()=>{
 for(const yaw of [-Math.PI/2,Math.PI/2]){
  const p=new StationFurniture();p.sign('map',10,2,3.2,yaw)
  for(const x of [2,2+.32*Math.sign(yaw),2-.35*Math.sign(yaw)]){
   const original=boxAt(10,x,1.35,.55)
   assert(p.reserved.some(z=>intersects(z,original)))
   const moved=p.site(10,x,1.35,.55,0,20)
   assert(moved!==undefined);assert(!p.reserved.some(z=>intersects(z,boxAt(moved,x,1.35,.55))))
  }
 }
})
