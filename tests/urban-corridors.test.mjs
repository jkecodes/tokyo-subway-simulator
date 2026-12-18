import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {UrbanPacks} from '../src/streets/urban.ts'
const json=path=>JSON.parse(readFileSync(new URL('../public/data/'+path,import.meta.url)))
const idx=()=>json('urban/index.json')
test('all advertised additive packs decode, remain bounded, and match the attributed inventory',()=>{
 const index=idx()
 assert.equal(index.license,'ODbL-1.0');assert.match(index.attribution,/OpenStreetMap/)
 assert.ok(Object.values(index.sourceTiles).every(h=>/^[0-9a-f]{64}$/.test(h)))
 let buildings=0,roads=0,heights=0,cells=0
 const seen=new Set()
 for(const [name,keys] of Object.entries(index.packs)){
  assert.match(name,/^-?\d+_-?\d+$/)
  const bytes=readFileSync(new URL('../public/data/urban/'+name+'.bin',import.meta.url))
  assert.ok(bytes.length<2_500_000)
  const data=JSON.parse(gunzipSync(bytes))
  assert.deepEqual(Object.keys(data).sort(),[...keys].sort())
  assert.ok(keys.length<=64)
  const [a,b]=name.split('_').map(Number)
  for(const [id,t] of Object.entries(data)){
   cells++;assert.ok(!seen.has(id));seen.add(id)
   const [i,j]=id.split(',').map(Number)
   assert.deepEqual([Math.floor(i/8),Math.floor(j/8)],[a,b])
   for(const [h,...rings] of t.b){
    buildings++;if(h>0)heights++
    assert.ok(h>=0&&h<=600&&rings.length>0)
    for(const ring of rings)assert.ok(ring.length>=8&&ring.length%2===0&&ring.every(Number.isInteger)&&ring[0]===ring.at(-2)&&ring[1]===ring.at(-1))
   }
   for(const [w,path] of t.r){roads++;assert.ok(w>0&&w<30&&path.length>=4&&path.length%2===0&&path.every(Number.isInteger))}
  }
 }
 assert.ok(buildings>10000&&cells>200&&roads>1000)
 assert.equal(buildings,index.counts.buildings);assert.equal(roads,index.counts.roads);assert.equal(heights,index.counts.renderHeight)
})
test('the assessment includes every playable route and does not count tunnel sections as completed streets',()=>{
 const {routes}=json('urban/coverage.json'),courses=json('courses.json')
 assert.deepEqual(Object.keys(routes).sort(),Object.keys(courses).sort())
 for(const row of Object.values(routes)){
  assert.ok(row.priorFootprintWithin200mM<=row.footprintWithin200mM&&row.footprintWithin200mM<=row.outdoorM)
 }
 for(const code of ['SG','IK','TM']){const r=routes[code];assert.ok(r.footprintWithin200mM/r.outdoorM>.9,code)}
 assert.equal(routes.E.outdoorM,0)
})
test('pack sharing fetches once for two neighbouring cells; decimetres become metres only on demand',async()=>{
 const mock={version:1,packSize:8,cellSize:256,unitMeters:.1,packs:{'0_0':['0,0','1,0']}}
 const {gzipSync}=await import('node:zlib')
 const packs=new UrbanPacks(mock),ctrl=new AbortController(),previous=globalThis.fetch
 let calls=0;globalThis.fetch=async()=>{calls++;return new Response(gzipSync(JSON.stringify({'0,0':{b:[[11,[0,0,12,7,0,0]]],r:[]},'1,0':{b:[],r:[[3,[20,40,60,80]]]}})))}
 try{
  const [a,b]=await Promise.all([packs.read('0,0',ctrl.signal),packs.read('1,0',ctrl.signal)])
  assert.equal(calls,1);assert.equal(a.b[0][0],11);assert.ok(Math.abs(a.b[0][1][2]-1.2)<1e-8)
  assert.deepEqual(b.r,[[3,[2,4,6,8]]]);await packs.read('0,0',ctrl.signal);assert.equal(calls,1)
  assert.deepEqual(await packs.read('missing',ctrl.signal),{b:[],r:[]})
 }finally{packs.dispose();globalThis.fetch=previous}
})
test('foundation skirts reach actual terrain along an entire footprint, through a downhill seam and courtyard',async()=>{
 const {footprintLevels}=await import('../src/streets/geometry.ts')
 const pts=a=>a.map(([x,y])=>({x,y}))
 const outer=pts([[-40,4],[48,4],[48,36],[-40,36]]),hole=pts([[2,10],[3,10],[2,12]])
 const surface=(x,z)=>Math.abs(x)*.5+z*.1
 const {bottom,base}=footprintLevels([outer,hole],surface)
 assert.ok(bottom<surface(0,4)&&bottom>surface(0,4)-.36)
 assert.ok(base>20,'roof datum should remain the original mean outer ground, not the foot of skirt')
 for(let x=-40;x<48;x+=.3)assert.ok(bottom<surface(x,4))
 const step=(x,z)=>Math.abs(x+z-64)*.5
 const diag=footprintLevels([pts([[10,30],[50,30],[48,36]])],step)
 assert.equal(diag.bottom,-.35,'interior triangle diagonal, not just data tile boundary')
 assert.equal(footprintLevels([outer],(x,z)=>x===0?null:surface(x,z)),null,'missing data at seam must not create floating supports')
})
