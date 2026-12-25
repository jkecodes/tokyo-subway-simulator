import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

// p58 (QA, 銀座 outside the 日比谷線 gate, `?qa-spawn=ginza-h-platform`): a "pillar" stood in the doorway 「出口 B2
// 方面・地下連絡通路」 and across its sign. It was the end of the wall of a corridor running on behind the doorway, drawn
// 7 cm out through the door wall. Every such wall now stops inside the door wall (area/vestibule.ts drawnWall).
// Headless: the segments the area scene draws; no pixels.
const L=await import('../scripts/stations/clearance-lib.mjs')
globalThis.fetch=async p=>{try{return new Response(readFileSync(new URL('../public'+p,import.meta.url)))}catch{return new Response('',{status:404})}}
const {ComplexControl}=await import('../src/station-access/complex-control.ts')
const {buildArea,AREA}=await import('../src/station-access/area/plan.ts')
const {drawnWall}=await import('../src/station-access/area/vestibule.ts')
const net=L.network

async function area(code){
  const line=Object.values(net).find(l=>l.stops.some(s=>s.code===code))
  const course=L.courses.find(q=>q.line.code===line.code&&q.dir===1),st=course.stations.find(q=>q.stop.code===code)
  const ctl=new ComplexControl();await ctl.prepare(net,course,st)
  for(let i=0;i<1600&&!ctl.settled;i++)await new Promise(r=>setTimeout(r,25))
  assert.ok(ctl.settled,code+' settled')
  return buildArea(ctl.complex,{passage:ctl.originFace.line})
}
/** In a doorway's frame: [beyond its door line, across it]. */
const into=(p,[x,z])=>[(x-p.x)*p.ux+(z-p.z)*p.uz,(x-p.x)*-p.uz+(z-p.z)*p.ux]
/** Drawn walls from behind a doorway that come out through its door wall within its opening. */
function through(plan,segment){
  const out=[]
  for(const w of plan.walls){
    if(w.kind!=='wall'||plan.shapes[w.shape].kind==='slope')continue
    const d=segment(w);if(!d)continue
    for(const p of plan.portals){
      if(Math.abs(p.y-w.y)>.5)continue
      const e=[into(p,d.a),into(p,d.b)].sort((a,b)=>a[0]-b[0]),l=Math.hypot(e[1][0]-e[0][0],e[1][1]-e[0][1])
      const front=e[0][0]-AREA.wallThick/2*Math.abs(e[1][1]-e[0][1])/l
      // p60: or a stub under 0.5 m wholly at the door line (銀座, a post across 「赤坂線 のりば」).
      const stub=l<.5+2*.07&&e[0][0]>-.2&&e.every(q=>Math.abs(q[1])<1.4)
      if(e[0][0]>-.5&&front<.125&&(e[1][0]>.13||stub)&&Math.abs(e[0][1])<1.4)out.push(`door ${p.id} → ${p.toLine}: ${e.map(q=>q.map(v=>v.toFixed(2)))}`)
    }
  }
  return out
}
/** The segment as drawn until p57: whole, overhanging both ends. */
const whole=w=>drawnWall([],w)

for(const [code,name] of [['H09','銀座'],['E27','新宿'],['E26','代々木'],['J01','東京']])test(`${name} ${code}: no wall behind a doorway comes out through its door or sign`,async()=>{
  const plan=await area(code)
  assert.ok(through(plan,whole).length,'the station has walls ending at a doorway (else this checks nothing)')
  assert.deepEqual(through(plan,w=>drawnWall(plan.portals,w)),[])
  // Only wall ends at a doorway change: what is cut off lies within the door wall's reach.
  for(const w of plan.walls){
    const a=whole(w),b=drawnWall(plan.portals,w);if(!a)continue
    for(const q of b?[[a.a,b.a],[a.b,b.b]]:[[a.a,a.b]]){
      if(Math.hypot(q[0][0]-q[1][0],q[0][1]-q[1][1])<1e-9)continue
      const p=plan.portals.find(p=>Math.abs(p.y-w.y)<.5&&q.every(x=>{const [u,v]=into(p,x);return u>-.21&&u<.21&&Math.abs(v)<p.half+.25}))
      assert.ok(p,`${name}: a wall cut away from any doorway at ${q[0].map(v=>v.toFixed(1))}`)
    }
  }
})
