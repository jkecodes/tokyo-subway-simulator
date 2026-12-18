import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {roadEdges,roadPatches,drape,sampleTriangle} from '../src/streets/geometry.ts'
const read=n=>JSON.parse(readFileSync(new URL('../public/data/streets/'+n,import.meta.url)))
test('road widths and local to world conversion remain metric; duplicate vertices cannot produce NaN',()=>{
 const e=roadEdges([0,0,0,0,20,0,20,20],4,-512,1024)
 assert.equal(e.length,3);assert.deepEqual(e[0],[[-512,1026],[-512,1022]])
 assert.ok(e.flat(2).every(Number.isFinite));assert.deepEqual(roadEdges([0,0],4,0,0),[])
 assert.deepEqual(roadEdges([0,0,4,4],-1,0,0),[])
 const p=roadPatches(roadEdges([-40,0,40,0],3,0,0),(x)=>Math.abs(x)<20)
 assert.ok(p.length>1&&p.every(q=>q.every(x=>Math.abs(x[0])>=16)))
})
test('surveyed asphalt follows the actual triangle plane across ridges without filling missing DEM',()=>{
 // In the upper cell triangle the fourth corner is high. Bilinear sampling
 // would lift the road even along the terrain's flat diagonal.
 const sample=(x,z)=>sampleTriangle(x/64,z/64,0,0,0,40)
 assert.equal(sample(32,32),0);assert.equal(sample(48,48),20)
 const v=drape([[8,5],[58,9],[59,58],[12,56]],sample)
 assert.ok(v.length>18)
 for(let i=0;i<v.length;i+=9){
  const x=(v[i]+v[i+3]+v[i+6])/3,y=(v[i+1]+v[i+4]+v[i+7])/3,z=(v[i+2]+v[i+5]+v[i+8])/3
  assert.ok(Math.abs(y-sample(x,z)-.065)<.0001)
 }
 assert.equal(drape([[8,0],[18,0],[8,8]],()=>null).length,0)
})
test('mapped tile index resolves to finite source features in all three declared corridors',()=>{
 const index=read('index.json');assert.equal(index.version,1);assert.equal(index.tileSize,256)
 assert.ok(index.tiles.length>5);assert.equal(index.tiles.length,new Set(index.tiles).size)
 assert.match(index.source.license,/ODbL/);assert.ok(index.source.tilesSha256)
 let roads=0,blocks=0
 for(const k of index.tiles){
  assert.match(k,/^-?\d+,-?\d+$/);const t=read(k.replace(',','_')+'.json')
  for(const [width,line] of t.r){roads++;assert.ok(width>0&&width<65&&line.length>=4&&line.length%2===0&&line.every(Number.isFinite))}
  for(const [height,...rings] of t.b){blocks++;assert.ok(height>=0&&rings.length&&rings.every(r=>r.length>=6&&r.length%2===0&&r.every(Number.isFinite)))}
 }
 assert.ok(roads>50&&blocks>50);for(const id of ['DT','JV','SG'])assert.ok(index.coverage[id],id)
})
