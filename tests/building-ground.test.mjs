import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {relief,footings,groundedPlot,inGroundWindow,point} from '../src/scene/building-ground.ts'
import {CorridorLandscape} from '../src/infrastructure/landscape.ts'
import {Clearance} from '../src/scene/clearance.ts'
import {networkFrom} from '../src/lines.ts'
import {Course,loadTracks} from '../src/course.ts'
import {landmarks} from '../src/scene/landmarks/catalog.ts'
import {drawLandmark} from '../src/scene/landmarks/models.ts'
import {Batch} from '../src/scene/geometry.ts'
import {MeshStandardMaterial} from 'three'
const plot={x:0,z:0,w:95,l:70,yaw:Math.PI/5}
test('rotated footprint covers interior triangle-grid peaks and edge dips on a negative tile seam',()=>{
 const p={...plot,x:-64,z:64}
 const r=relief(p,(x,z)=>20-Math.abs(x+64)*.3-Math.abs(z-64)*.2)
 assert.equal(r.high,20)
 for(let i=0;i<=20;i++)for(let j=0;j<=20;j++){
  const [x,z]=point(p,(i/20-.5)*p.w,(j/20-.5)*p.l),h=20-Math.abs(x+64)*.3-Math.abs(z-64)*.2
  assert.ok(h>=r.low-.00001&&h<=r.high+.00001)
 }
 assert.equal(relief(p,(x,z)=>x===-64&&z===64?null:0),null)
 assert.ok(inGroundWindow(p,0,0))
 assert.equal(inGroundWindow({...p,x:3063},0,0),false)
})
test('foundation segments meet the local slope and no support fills the running envelope',()=>{
 const floor=(x,z,w,l,az)=>Math.abs(x)<5+(Math.abs(Math.cos(az))*w+Math.abs(Math.sin(az))*l)/2?8:-Infinity
 const sample=(x,z)=>x*.02+z*.01,parts=[]
 footings(plot,9,sample,floor,(p,lo,hi)=>parts.push({p,lo,hi}))
 assert.ok(parts.length>=2)
 for(const {p,lo,hi} of parts){
  assert.ok(lo<relief(p,sample).low);assert.ok(hi>=9);assert.equal(floor(p.x,p.z,p.w,p.l,-p.yaw),-Infinity)
 }
 const none=[];footings(plot,9,()=>null,floor,(...a)=>none.push(a));assert.deepEqual(none,[])
})
test('packaged JC Nakano and J Shibuya proxies previously rendered above even the highest ground point',async()=>{
 const read=s=>readFileSync(new URL('../public'+s,import.meta.url))
 const realFetch=globalThis.fetch
 globalThis.fetch=async p=>new Response(read(p))
 try{
  const network=networkFrom(JSON.parse(read('/data/rail.json'))),tracks=await loadTracks()
  const assets=JSON.parse(gunzipSync(read('/data/buildings.bin')))
  const {terrain}=await import('../src/infrastructure/ground.ts')
  for(const [code,x,z,minimum] of [['JC',-7542,-2856,11.25],['J',-4291,2565,6.90]]){
   const c=new Course(network[code],1,tracks),envelope=new Clearance(c),land=new CorridorLandscape(c,null,null)
   const [,,w,l,angle,h]=assets.find(p=>p[0]===x&&p[1]===z);const yaw=-angle*.001
   const r=relief({x,z,w,l,yaw},(x,z)=>land.surface(x,z))
   const oldBottom=envelope.floor(x,z,w+.2,l+.23,-yaw),oldTop=terrain.at(x,z)-.4+h
   assert.ok(oldTop>oldBottom+.2,'old branch actually drew this box')
   assert.ok(oldBottom-r.high>minimum,code+' old visible air gap')
   assert.equal(groundedPlot({x,z,w,l,yaw},(x,z)=>land.surface(x,z),envelope.floor.bind(envelope),.2,.23),null,code+' cannot found this unsurveyed rectangle safely')
   if(code==='J'){
    const lm=landmarks.find(l=>l.name==='Shibuya Scramble Square')
    const p={x:lm.x,z:lm.z,w:lm.width,l:lm.depth,yaw:lm.yaw},sample=(x,z)=>land.surface(x,z),roof=envelope.floor.bind(envelope),ground=relief(p,sample)
    const base=roof(p.x,p.z,p.w,p.l,-p.yaw);assert.ok(base>ground.high)
    const m=new MeshStandardMaterial(),batch=new Batch(null,{material:()=>m}),supports=[]
    drawLandmark(batch,lm,ground.high,base,(p,h)=>footings(p,h,sample,roof,(p,b,t)=>supports.push({p,b,t})))
    assert.ok(supports.length>0,'over-track summit stays at its location, carried outside track')
    supports.forEach(({p,b,t})=>{assert.ok(b<=relief(p,sample).low);assert.ok(t>=base);assert.ok(roof(p.x,p.z,p.w,p.l,-p.yaw)<=b)})
    batch.finish().dispose();m.dispose()
   }
   land.dispose()
  }
 }finally{globalThis.fetch=realFetch}
})
