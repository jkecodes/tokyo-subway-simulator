import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

// p59 (found in the p58 audit, 銀座): walking down the middle of the way to exit B10, the walker was taken through the
// doorway of exit B2 beside it: the door stood across half of the corridor. The ways to exits B8, C1, C2 and C6 had the
// same, and 上野 and 東京 some. A doorway is now not put across the middle of a corridor, and a corridor laid later goes round it (area/plan.ts).
// Headless: the plan and the walker, no browser.
const L=await import('../scripts/stations/clearance-lib.mjs')
globalThis.fetch=async p=>{try{return new Response(readFileSync(new URL('../public'+p,import.meta.url)))}catch{return new Response('',{status:404})}}
const {ComplexControl}=await import('../src/station-access/complex-control.ts')
const {buildArea}=await import('../src/station-access/area/plan.ts')
const {AreaIndex,AreaWalker}=await import('../src/station-access/area/walker.ts')
const net=L.network
async function area(code){
  const line=Object.values(net).find(l=>l.stops.some(s=>s.code===code))
  const course=L.courses.find(q=>q.line.code===line.code&&q.dir===1),st=course.stations.find(q=>q.stop.code===code)
  const ctl=new ComplexControl();await ctl.prepare(net,course,st)
  for(let i=0;i<1600&&!ctl.settled;i++)await new Promise(r=>setTimeout(r,25))
  assert.ok(ctl.settled,code+' settled')
  return {c:ctl.complex,plan:buildArea(ctl.complex,{passage:ctl.originFace.line})}
}
/** Unpaid corridors whose middle, walked either way, goes through a doorway. */
function taken({c,plan}){
  const index=new AreaIndex(plan),out=[]
  for(const r of plan.runs){
    if(r.kind!=='corridor'||r.zone!=='unpaid'||r.role&&'portal' in r.role||r.from.startsWith('G:')||r.to.startsWith('G:'))continue
    for(const [a,b] of [[r.a,r.b],[r.b,r.a]]){
      const l=Math.hypot(b.x-a.x,b.z-a.z);if(l<1)continue
      const ux=(b.x-a.x)/l,uz=(b.z-a.z)/l
      let w;try{w=new AreaWalker(index,{x:a.x+ux*.05,z:a.z+uz*.05,y:a.y},false)}catch{continue}
      for(let s=.05;s<l-.1;s+=.1){
        w.move(ux*.1,uz*.1);const ev=w.event
        if(ev?.kind==='portal'){out.push(`${r.role&&'exit' in r.role?c.exit(r.role.exit)?.label:'link'} ${r.from}>${r.to}: door ${ev.portal.id} → ${ev.portal.toLine} at ${s.toFixed(1)} m`);break}
      }
    }
  }
  return out
}
for(const code of ['H09','G09','M16'])test(`銀座 (${code} build): no way outside the gates runs through a doorway beside it`,async()=>{
  const a=await area(code);assert.ok(a.plan.portals.length>8,'銀座 has its doorways')
  assert.deepEqual(taken(a),[])
})
for(const [code,name] of [['E27','新宿'],['T09','大手町'],['G16','上野'],['G05','赤坂見附'],['J01','東京'],['G08','新橋']])test(`${name} (${code}): no way outside the gates runs through a doorway beside it`,async()=>{
  assert.deepEqual(taken(await area(code)),[])
})
