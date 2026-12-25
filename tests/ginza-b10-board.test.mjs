import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

// p58 (p57 QA, 銀座: 「出口 B10 →」 was in none of five views from `?qa-spawn=ginza-free-h`, so QA could not confirm the
// board was still there and clear of the 日比谷線 gate sign it had stood across in p56). Headless, as tests/area-sign-boards
// builds the area: in the area built from each line's train (G09, M16, H09) the exit board naming B10 exists once, on the 日比谷線 unpaid concourse's way to exit B10, facing back toward that concourse, hung over its floor;
// and the board over the foot of the exit B10 stair is there too. Geometry only: how it looks in a browser is 未實測.
// What QA sees from where: docs/qa/dev-spawn.md, "銀座 「出口 B10 →」 board (p58)"; the spawn standing in front of it,
// ginza-b10-board, runs in tests/qa-spawn-run.test.mjs.
const L=await import('../scripts/stations/clearance-lib.mjs')
globalThis.fetch=async p=>{try{return new Response(readFileSync(new URL('../public'+p,import.meta.url)))}catch{return new Response('',{status:404})}}
const {ComplexControl}=await import('../src/station-access/complex-control.ts')
const {buildArea}=await import('../src/station-access/area/plan.ts')
const {AreaView,isPlaque,hungOf}=await import('../src/station-access/area/view.ts')
const net=L.network
async function area(code){
  const line=Object.values(net).find(l=>l.stops.some(s=>s.code===code))
  const course=L.courses.find(q=>q.line.code===line.code&&q.dir===1),st=course.stations.find(q=>q.stop.code===code)
  const ctl=new ComplexControl();await ctl.prepare(net,course,st)
  for(let i=0;i<1600&&!ctl.settled;i++)await new Promise(r=>setTimeout(r,25))
  assert.ok(ctl.settled,code+' settled')
  const c=ctl.complex,plan=buildArea(c,{passage:ctl.originFace.line})
  return {c,plan,view:new AreaView(plan,c,{...ComplexControl.areaSigns(net,c),code:()=>'G'})}
}
const numbers=m=>String(m.userData.sign?.ja??'').replace(/^出口 /,'').replace(/ →$/,'').split('・')
const seen=[]
for(const code of ['G09','M16','H09'])test(`銀座 (${code} build): the 「出口 B10 →」 board hangs on the 日比谷線 concourse's way to exit B10, facing back toward it`,{timeout:300000},async t=>{
  const {c,plan,view}=await area(code)
  try{
    const own=view.scene.children.filter(isPlaque),boards=own.filter(m=>m.name==='area-exit-board'&&numbers(m).includes('B10'))
    assert.equal(boards.length,1,'one exit board names B10');const m=boards[0],b=hungOf(m)
    assert.equal(m.userData.sign.ja,'出口 B10 →');assert.equal(m.userData.sign.en,'Exit B10 →')
    const e=c.plan.exits.find(x=>x.label==='B10');assert.ok(e,'exit B10')
    const r=plan.runs.find(q=>q.kind==='corridor'&&q.from==='U:H'&&q.role&&'exit' in q.role&&q.role.exit===e.key)
    assert.ok(r,'the exit B10 corridor leaves the 日比谷線 unpaid concourse')
    const U=plan.nodes['U:H'],ax=r.b.x-r.a.x,az=r.b.z-r.a.z,l=Math.hypot(ax,az),s=((b.x-U.x)*ax+(b.z-U.z)*az)/l,off=((b.x-U.x)*az-(b.z-U.z)*ax)/l
    assert.ok(s>3&&s<16&&Math.abs(off)<r.half,`along that corridor: ${s.toFixed(1)} m out, ${off.toFixed(2)} m off its axis`)
    assert.ok((U.x-b.x)*Math.sin(b.yaw)+(U.z-b.z)*Math.cos(b.yaw)>0,'its face looks back toward the concourse')
    const floor=view.sight.floor(b.x,b.z,b.y-2.6);assert.ok(floor!==undefined&&Math.abs(floor-U.y)<.05,'over the concourse floor')
    assert.ok(b.y-floor>2.4&&b.y-floor<2.7,'hung '+(b.y-floor).toFixed(2)+' m over the floor')
    assert.ok(own.some(q=>q.userData.sign?.ja==='出口 B10'),'the board over the exit B10 stair foot')
    seen.push(b)
    t.diagnostic(`(${b.x.toFixed(2)}, ${b.y.toFixed(2)}, ${b.z.toFixed(2)}) yaw ${(b.yaw*180/Math.PI).toFixed(0)}° ${b.w.toFixed(2)} × ${b.h} m, ${s.toFixed(1)} m out from U:H, ${off.toFixed(2)} m off the corridor axis, ${(b.y-floor).toFixed(2)} m over the floor`)
  }finally{view.dispose()}
})
// (p59: how far along it depends on the doorways and boards of the line arrived by, 7.8 or 11.3 m out.)
test('銀座: the B10 board hangs on the same stretch of that way, facing the same way, whichever line the area was built from',()=>{
  assert.equal(seen.length,3)
  for(const b of seen.slice(1))assert.ok(Math.hypot(b.x-seen[0].x,b.z-seen[0].z)<4&&Math.abs(b.y-seen[0].y)<.01&&Math.abs(b.yaw-seen[0].yaw)<1e-6)
})
