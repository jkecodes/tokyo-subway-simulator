import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {privateRail,privateCodes,privateCard,cardPending} from '../src/private-rail/catalog.ts'
import {privateCoverZones} from '../src/private-rail/cover.ts'
import {displayLine,operatorSvg} from '../src/identity.ts'
import {networkFrom} from '../src/lines.ts'
import {getTrainSpec} from '../src/train/fleet.ts'
import {throughCodes} from '../src/through.ts'
const read=p=>readFileSync(new URL(p,import.meta.url))
const rail=JSON.parse(read('../public/data/rail.json')),courses=JSON.parse(read('../public/data/courses.json'))
const spec=JSON.parse(read('../scripts/private-rail/routes.json')),net=networkFrom(rail)
test('six separate operators, real MLIT stop order, and distinct source-model card assets',()=>{
 const models=new Set(),art=new Set()
 for(const code of privateCodes){
   const p=privateRail[code],r=rail[code],stops=spec[code].stops
   assert.ok(!throughCodes.includes(code))
   assert.equal(net[code].train.count,p.stock[2]);assert.equal(net[code].train.series,p.stock[0])
   assert.deepEqual(r.stops.map(s=>[s.name,s.en,s.sourceCode]),stops)
   assert.equal(new Set(r.stops.map(s=>s.sourceStationId)).size,stops.length)
   assert.ok(r.stops.every(s=>s.sourceStationId))
   assert.ok(r.path.length>=10*r.stops.length,'actual shape must not be station-to-station chords')
   assert.deepEqual(courses[code][0].path,r.path)
   assert.deepEqual(r.path.map(s=>s.slice(0,2)),courses[code][1].path.map(s=>s.slice(0,2)).reverse())
   assert.ok(r.stops.every(s=>r.path.some(p=>p[0]===s.x&&p[1]===s.y&&p[2]===s.d)))
   assert.match(operatorSvg(code),new RegExp(p.emblem))
   assert.equal(displayLine(code).operator,p.brand[0])
   // p61 main lines share their branch line's company; their card is not rendered yet (needs a browser), so none is shown.
   if(cardPending.has(code)){assert.equal(privateCard(code),'');models.add(p.brand[0]);continue}
   const img=read('../public'+privateCard(code));assert.equal(img.toString('ascii',8,12),'WEBP')
   assert.ok(img.length>7500);art.add(createHash('sha256').update(img).digest('hex'));models.add(p.brand[0])
 }
 assert.equal(models.size,6);assert.equal(art.size,privateCodes.length-cardPending.size);assert.deepEqual([...cardPending],['OH','KO','KS']);assert.equal(privateCard('G'),'')
})
test('Airport 1500-series alternative is independent of route and default 1000-series',()=>{
 const f=getTrainSpec('APV'),d=getTrainSpec('AP');assert.equal(f.series,'1500');assert.equal(f.count,6)
 assert.equal(net.APV,undefined);assert.ok(!privateCodes.includes('APV'))
 assert.equal(displayLine('APV'),displayLine('AP'));assert.equal(f.gauge,d.gauge);assert.equal(f.doors.length,3)
 assert.notEqual(f.body,d.body);assert.notDeepEqual(read('../public'+privateCard('APV')),read('../public'+privateCard('AP')))
})
test('Haneda airport tunnel is covered in both directions; Otorii tunnel does not make Anamori-inari underground',()=>{
 const l=net.AP, f=privateCoverZones('AP',l.length,1,[[0,0,80]]),r=privateCoverZones('AP',l.length,-1,[[0,0,80]])
 const zone=(p,d)=>p.findLast(s=>s[0]<=d)[1]
 for(const [name,t] of [['糀谷',0],['大鳥居',1],['穴守稲荷',0],['天空橋',1],['羽田空港第3ターミナル',1],['羽田空港第1・第2ターミナル',1]]){
   const s=l.stops.find(s=>s.name===name);assert.equal(zone(f,s.d),t,name);assert.equal(zone(r,l.length-s.d),t,name)
 }
})
