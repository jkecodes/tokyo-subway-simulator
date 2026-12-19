import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Ground } from '../src/infrastructure/ground.ts'
import { KAMATA_STREET as street, KAMATA_LIFT as lift } from '../src/surface/kamata-street.ts'
const data=new URL('../public/data/surface-transfer/kamata-context.json',import.meta.url)
const {buildings,roads}=JSON.parse(readFileSync(data))
const R=6378137*Math.cos(35.68*Math.PI/180)
const xy=([x,y])=>[R*(x-139.75)*Math.PI/180,R*(Math.asinh(Math.tan(35.68*Math.PI/180))-Math.asinh(Math.tan(y*Math.PI/180)))]
const meters=(a,b)=>Math.hypot(...xy(a).map((v,i)=>v-xy(b)[i]))
test('JR East ground threshold → Pōpurādo → Kamata 5-chome → Asuto → Keikyu west: connected pedestrian evidence, not two station centroids',()=>{
 assert.equal(street.nodeIds[0],6443380838);assert.equal(street.nodeIds.at(-1),6415181896)
 assert.deepEqual(street.points[0],[139.716654,35.5625887]);assert.deepEqual(street.points.at(-1),[139.7237182,35.5607939])
 assert.equal(street.points.length,street.segments.length+1)
 const m=street.points.slice(1).map((p,i)=>meters(p,street.points[i]))
 assert.ok(m.every(x=>x>.08&&x<90));assert.ok(Math.abs(street.lengthM-m.reduce((a,b)=>a+b))<.1)
 assert.ok(street.lengthM>meters(street.points[0],street.points.at(-1))*1.15);assert.equal(street.lengthM,787.8)
 const ways=street.segments.map(x=>x[1]).filter((v,i,a)=>i===0||v!==a[i-1])
 assert.deepEqual(ways,[630053551,1086373723,898467200,1092739629,1092739630,1092739628,1092739633,1092739634,1092739635,161916788,445132008,27509911,684672071,445136201,445136200,1086373701])
 assert.ok(street.nodeIds.includes(2398927369),'Asuto approach actually crosses on the zebra')
 assert.deepEqual(street.segments.filter(([,w])=>w===161916788).map(x=>x[0]),['crossing-kerb-estimate','sidewalk-kerb-estimate'])
})
test('grade samples match checked-in GSI terrain; only climb to approx deck at actual escalator, or use same-coordinate two-level lift',()=>{
 const bytes=gunzipSync(readFileSync(new URL('../public/data/infrastructure/ground.bin',import.meta.url))),dem=new Ground(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))
 for(const line of [street,lift])for(const [i,p] of line.points.entries())assert.ok(Math.abs(dem.at(...xy(p))-line.groundM[i])<.006)
 const up=street.segments.findIndex(([k])=>k==='escalator')
 assert.deepEqual(street.nodeIds.slice(up,up+2),[4426093438,4426093435])
 assert.equal(street.surfaceOffsetM[up],0);assert.ok(street.surfaceOffsetM[up+1]>4.9)
 assert.ok(street.surfaceY.slice(up+1).every(y=>y===street.surfaceY[up+1]))
 for(const i of [0,lift.nodeIds.length-1]){const ix=street.nodeIds.indexOf(lift.nodeIds[i]);assert.deepEqual(lift.points[i],street.points[ix]);assert.equal(lift.surfaceY[i],street.surfaceY[ix])}
 const li=lift.segments.findIndex(([k])=>k==='lift');assert.equal(lift.nodeIds[li],4426316767)
 assert.deepEqual(lift.points[li],lift.points[li+1]);assert.ok(lift.surfaceY[li+1]-lift.surfaceY[li]>4.5)
})
function inside(p,r){let v=false
 for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i],b=r[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])v=!v}
 return v
}
test('street, arcade and lift stay outside rendered ground-level solids; all footprints remain georeferenced on their own terrain',()=>{
 assert.equal(buildings.length,228);assert.equal(roads.length,65)
 const points=[];for(const line of [street,lift])for(let i=1;i<line.points.length;i++){
  const a=line.points[i-1],b=line.points[i],samples=Math.max(1,Math.ceil(meters(a,b)/.5))
  for(let j=0;j<samples;j++)points.push(a.map((x,k)=>x+(b[k]-x)*j/samples))
 }
 for(const b of buildings){
  assert.ok(b.groundM.length===b.ring.length&&b.ring.length>=3)
  if(!b.omitSolid)assert.ok(!points.some(p=>inside(p,b.ring)),'wall blocks pedestrian geometry: OSM way '+b.osm)
 }
 for(const r of roads)assert.ok(r.path.length>=2&&r.path.length===r.groundM.length)
 assert.ok(buildings.some(b=>b.osm===215445892&&b.omitSolid));assert.ok(buildings.some(b=>b.osm===432120160&&b.omitSolid))
})
