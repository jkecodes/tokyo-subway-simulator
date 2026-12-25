import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

// p61 (QA p60, 上野 exit 6): half the stair's mouth was walled off. A stair whose landing has no room in line is reached
// by a side passage; that passage's long edge lies exactly along the mouth, and got a wall. Headless: the wall segments
// the area scene draws, every stair of the stations below; no pixels.
const L=await import('../scripts/stations/clearance-lib.mjs')
globalThis.fetch=async p=>{try{return new Response(readFileSync(new URL('../public'+p,import.meta.url)))}catch{return new Response('',{status:404})}}
const {ComplexControl}=await import('../src/station-access/complex-control.ts')
const {buildArea}=await import('../src/station-access/area/plan.ts')
const {drawnWall}=await import('../src/station-access/area/vestibule.ts')
const net=L.network

/** Walls drawn across a stair's mouth (within 0.3 m of its level end, over 0.1 m of its middle 2.2 m). */
export function across(plan){
  const out=[]
  for(const r of plan.runs)if(r.kind==='stair')for(const [m,o] of [[r.a,r.b],[r.b,r.a]]){
    const l=Math.hypot(o.x-m.x,o.z-m.z),ux=(o.x-m.x)/l,uz=(o.z-m.z)/l
    for(const w of plan.walls){
      if(w.kind==='shaft'||Math.abs(w.y-m.y)>.1||plan.shapes[w.shape].kind==='slope')continue
      const d=drawnWall(plan.portals,w);if(!d)continue
      const [a,b]=[d.a,d.b].map(([x,z])=>[(x-m.x)*ux+(z-m.z)*uz,(x-m.x)*-uz+(z-m.z)*ux])
      if(Math.max(Math.abs(a[0]),Math.abs(b[0]))>.3)continue
      const over=Math.min(1.1,Math.max(a[1],b[1]))-Math.max(-1.1,Math.min(a[1],b[1]))
      if(over>.1)out.push(`${JSON.stringify(r.role)} at ${m.x.toFixed(1)}, ${m.z.toFixed(1)}: ${over.toFixed(2)} m`)
    }
  }
  return out
}
const codes=(process.env.CODES??'G16,H09,E27,J01,G08,M13').split(',')
for(const code of codes)test(`${code}: no wall across a stair's mouth`,async()=>{
  const line=Object.values(net).find(l=>l.stops.some(s=>s.code===code))
  const course=L.courses.find(q=>q.line.code===line.code&&q.dir===1),st=course.stations.find(q=>q.stop.code===code)
  const ctl=new ComplexControl();await ctl.prepare(net,course,st)
  for(let i=0;i<1600&&!ctl.settled;i++)await new Promise(r=>setTimeout(r,25))
  assert.ok(ctl.settled,code+' settled')
  const plan=buildArea(ctl.complex,{passage:ctl.originFace.line})
  if(code==='G16')assert.ok(plan.runs.some(r=>r.from.startsWith('M:F:')||r.to.startsWith('M:F:')),'上野 has a stair with a side passage (else this checks little)')
  assert.deepEqual(across(plan),[])
})
