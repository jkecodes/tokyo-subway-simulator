import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

// p59: a station's area plan (stairs, corridors, doorways) used to depend on how fast its data loaded: the exits were
// turned to their street while the other lines' courses were still coming in (complex-control.ts). Loaded fast or
// slowly, it is now the same plan.
const L=await import('../scripts/stations/clearance-lib.mjs')
let delay=()=>0
globalThis.fetch=async p=>{const ms=delay(p);if(ms)await new Promise(r=>setTimeout(r,ms));try{return new Response(readFileSync(new URL('../public'+p,import.meta.url)))}catch{return new Response('',{status:404})}}
const {ComplexControl}=await import('../src/station-access/complex-control.ts')
const {buildArea}=await import('../src/station-access/area/plan.ts')
const net=L.network
async function plan(code,wait){
  delay=wait
  const line=Object.values(net).find(l=>l.stops.some(s=>s.code===code))
  const course=L.courses.find(q=>q.line.code===line.code&&q.dir===1),st=course.stations.find(q=>q.stop.code===code)
  const ctl=new ComplexControl();await ctl.prepare(net,course,st)
  for(let i=0;i<1600&&!ctl.settled;i++)await new Promise(r=>setTimeout(r,25))
  assert.ok(ctl.settled,code+' settled')
  const p=buildArea(ctl.complex,{passage:ctl.originFace.line})
  return {nodes:p.nodes,portals:p.portals,runs:p.runs.map(r=>[r.from,r.to])}
}
for(const [code,name] of [['H09','銀座'],['G09','銀座'],['M08','新宿']])test(`${name} (${code}): the same area plan however fast its data loads`,{timeout:120000},async()=>{
  const fast=await plan(code,()=>0),slow=await plan(code,()=>400)
  assert.deepEqual(slow,fast)
})
