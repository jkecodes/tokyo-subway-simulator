import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
globalThis.location??={search:'',href:'http://localhost/'}
globalThis.fetch=async p=>{try{return new Response(readFileSync(new URL('../public'+p,import.meta.url)))}catch{return new Response(null,{status:404})}}
const {networkFrom}=await import('../src/lines.ts')
const {Course,loadTracks}=await import('../src/course.ts')
const {stationStairSpec,stairOpening}=await import('../src/station-access/geometry.ts')
const {gateProfile}=await import('../src/station-access/profiles.ts')
const {Walker}=await import('../src/station-access/walker.ts')
const {ComplexControl}=await import('../src/station-access/complex-control.ts')
const tracks=await loadTracks(),net=networkFrom(JSON.parse(readFileSync(new URL('../public/data/rail.json',import.meta.url))))
const courses=Object.keys(tracks).filter(k=>net[k]).flatMap(k=>[1,-1].map(dir=>new Course(net[k],dir,tracks)))
const selected=(route,code,dir=1)=>{const c=courses.find(q=>q.line.code===route&&q.dir===dir),st=c.stations.find(q=>q.stop.code===code);return {c,st,a:stationStairSpec(c,st)}}
const walker=(a,st)=>new Walker(a.d-2,a.x,{minD:st.d-st.half,maxD:st.d+st.half,minX:a.x-1,maxX:a.x+1},a)

test('only explicit station/stop profiles create a staircase, gate, or reserved platform opening',()=>{
 const totals={modeled:0,platformOnly:0,previewNames:new Set()}
 for(const c of courses)for(const st of c.stations){
  const spec=stationStairSpec(c,st),profile=gateProfile(st.stop),hole=stairOpening(spec)
  assert.equal(spec.enabled,!!profile)
  if(profile){
   totals.modeled++;totals.previewNames.add(st.stop.name)
   if(profile.gate!==null)assert.equal(Math.sign(spec.rise),Math.sign(profile.gate-profile.platform))
   else assert.ok(profile.modelRise&&spec.rise>0)
   assert.match(profile.source,/^https:\/\//)
   if(!spec.rise)assert.equal(hole.a,Infinity)
   continue
  }
  totals.platformOnly++
  assert.equal(spec.rise,0);assert.equal(hole.a,Infinity)
  const w=walker(spec,st),before=w.height
  w.move(9,0);assert.equal(w.positionName,'platform');assert.ok(Math.abs(w.d-(spec.d+7))<1e-6)
  assert.equal(w.atReader,false);assert.equal(w.tap(),false);assert.equal(w.paid,true)
  assert.equal(w.height,before)
 }
 assert.ok(totals.platformOnly>=2190&&totals.modeled<35)
 assert.equal(gateProfile({name:'東京',code:'JC01'}).gate,0)
 assert.equal(gateProfile({name:'別の駅',code:'JC01'}),undefined)
})

test('named gate approaches authorize one existing reader, not an invented outdoor continuation',()=>{
 const {st,a}=selected('G','G09'),w=walker(a,st)
 let crossings=0;w.onCross=()=>{crossings++;return true}
 w.move(100,0);assert.equal(w.atReader,true);assert.equal(w.paid,true);assert.equal(crossings,0)
 assert.ok(w.tap());w.move(100,0)
 assert.equal(w.paid,false);assert.equal(w.positionName,'unpaid-concourse');assert.equal(crossings,1)
 assert.equal(w.exitLandingEnabled,false);assert.equal(w.u,w.upperLimit)
 const {a:kuramae}=selected('A','A17',1)
 assert.equal(kuramae.rise,0);assert.equal(kuramae.exitLanding,true)
 assert.equal(selected('A','A17',-1).a.exitLanding,false)
})

test('atlas-only stations cannot open a simulated generic exit or transfer',async()=>{
 const ctl=new ComplexControl(),{c,st,a}=selected('G','G06'),w=walker(a,st)
 await ctl.prepare(net,c,st)
 assert.equal(ctl.canExit(w),false);assert.equal(ctl.canTransfer(w),false)
 assert.equal(ctl.begin({kind:'exit',exit:'from-atlas'},w,{}),false)
 assert.deepEqual(ctl.exits(),[]);assert.deepEqual(ctl.transfers(),[])
 const kosugi=selected('JS','JS15');await ctl.prepare(net,kosugi.c,kosugi.st)
 assert.deepEqual(ctl.exits().map(e=>e.osm),[9903823696])
})
