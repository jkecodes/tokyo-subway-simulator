// Fast geometry audit: real loaded courses, Station placement jobs + current document/database;
// discard only vertex buffers, canvases and the unrelated canopy/track door jobs. No screenshots.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {networkFrom} from '../../src/lines.ts'
import {Course,loadTracks} from '../../src/course.ts'
import {stationSurvey} from '../../src/station-access/atlas.ts'
import {Station} from '../../src/scene/station.ts'
import {Batch} from '../../src/scene/geometry.ts'
import {intersects,vendingBody} from '../../src/station-realism/furniture.ts'
globalThis.fetch=async path=>new Response(readFileSync(new URL('../../public'+path,import.meta.url)))
const tracks=await loadTracks(),net=networkFrom(await (await fetch('/data/rail.json')).json())
for(const method of ['box','pole','sweep','face','rod','add'])Batch.prototype[method]=()=>{}
for(const method of ['platformDoors','canopy','ends','vending'])Station.prototype[method]=()=>{}
const kit={tile:{},has:()=>true,remove:()=>{},set:()=>{}},rows=[]
for(const [code,line] of Object.entries(net)){
 const stats={line:code,runs:0,areas:0,requests:0,originalUnsafe:0,placed:0,moved:0,omitted:0,conflicts:0,benches:0,benchMapConflicts:0,profiles:0}
 for(const dir of [1,-1]){
  const course=new Course(line,dir,tracks)
  for(const st of course.stations){
   const model=new Station(course,kit,st,net,new Scene()),p=model.placement
   const read=p.reserved.filter(v=>v.kind!=='vendor')
   const collides=m=>read.some(r=>intersects(r,vendingBody(m.d,m.x)))
   stats.runs++;if(stationSurvey(st.stop))stats.areas++
   if(['G13','J02','JK27','JC02'].includes(st.stop.code))stats.profiles++
   stats.requests+=p.requests.length;stats.originalUnsafe+=p.requests.filter(collides).length;stats.placed+=p.placed.length
   const seats=read.filter(r=>r.kind==='bench'),mapZones=read.filter(r=>r.kind==='map')
   stats.benches+=seats.length;stats.benchMapConflicts+=seats.filter(b=>mapZones.some(m=>intersects(b,m))).length
   stats.moved+=p.placed.filter(v=>!p.requests.some(a=>Math.abs(a.d-v.d)<.001)).length
   stats.omitted+=p.requests.length-p.placed.length;stats.conflicts+=p.placed.filter(collides).length;model.dispose()
  }
 }
 assert.equal(stats.conflicts,0,'vending intersects a marked sign or access at '+code)
 assert.equal(stats.benchMapConflicts,0,'bench occupies a map reading bay on '+code)
 rows.push(stats)
}
console.log(JSON.stringify({kind:'directional platform render / game clearance audit, not field survey',routes:rows.length,totals:Object.fromEntries(Object.keys(rows[0]).slice(1).map(k=>[k,rows.reduce((n,r)=>n+r[k],0)])),rows},null,2))
