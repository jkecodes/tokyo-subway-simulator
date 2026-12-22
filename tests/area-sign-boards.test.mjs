import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

// p55 (QA, 新橋 B1 改札外): two long hanging boards met at a corner, each through the other's text (「出口 北西側（番号
// なし）・7 →」 and 「出口 5 →」): the exit boards round an unpaid concourse node stood 4.2 m out along ways 30° apart,
// 2.2 m from each other, and are 2.6 m wide. Now each board goes where it clashes with no board hung before it
// (area/view.ts), and doorways keep off each other's spot (area/plan.ts, which also put two doorways' signs through
// each other on 新橋 2F). Headless: the area scene the game builds (AreaView, no render), geometry only (未實測 in a
// browser).
const L=await import('../scripts/stations/clearance-lib.mjs')
// The exits' street data (their stairs' turn) and the prop models load through fetch: served from public/.
globalThis.fetch=async p=>{try{return new Response(readFileSync(new URL('../public'+p,import.meta.url)))}catch{return new Response('',{status:404})}}
const {ComplexControl}=await import('../src/station-access/complex-control.ts')
const {buildArea}=await import('../src/station-access/area/plan.ts')
const {AreaView,isPlaque,hungOf,boardsClash,boardEnds}=await import('../src/station-access/area/view.ts')
const net=L.network

async function area(code,dir=1){
  const line=Object.values(net).find(l=>l.stops.some(s=>s.code===code))
  const course=L.courses.find(q=>q.line.code===line.code&&q.dir===dir),st=course.stations.find(q=>q.stop.code===code)
  const ctl=new ComplexControl();await ctl.prepare(net,course,st)
  for(let i=0;i<1600&&!ctl.settled;i++)await new Promise(r=>setTimeout(r,25))
  assert.ok(ctl.settled,code+' settled')
  const c=ctl.complex,plan=buildArea(c,{passage:ctl.originFace.line})
  return {c,plan,view:new AreaView(plan,c,{...ComplexControl.areaSigns(net,c),code:()=>'G'})}
}
const boards=view=>{const out=[];view.scene.traverse(o=>{if(isPlaque(o))out.push({...hungOf(o),name:o.name})});return out}
const near=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)<.05&&Math.abs(a.y-b.y)<.05&&Math.abs(Math.sin(a.yaw-b.yaw))<.01

test('boardsClash: crossing, touching and stacked boards clash; apart, above or end to end with a gap do not',()=>{
  const b=(x,z,yaw,y=2.5)=>({x,y,z,yaw,w:2.6,h:.52})
  assert.ok(boardsClash(b(0,0,0),b(0,0,Math.PI/2)),'crossing')
  assert.ok(boardsClash(b(0,0,0),b(1.3,.5,Math.PI/2)),'one end at the other\'s face (a corner)')
  assert.ok(boardsClash(b(0,0,0),b(0,0,0)),'one on the other')
  assert.ok(!boardsClash(b(0,0,0),b(0,0,0,3.2)),'one above the other')
  assert.ok(!boardsClash(b(0,0,0),b(2.9,0,0)),'end to end, 0.3 m apart')
  assert.ok(!boardsClash(b(0,0,0),b(0,1,0)),'parallel, 1 m apart')
  const [p,q]=boardEnds(b(0,0,0));assert.ok(Math.abs(p[0]+1.3)<1e-9&&Math.abs(q[0]-1.3)<1e-9,'a board facing +z runs along x')
})

for(const [code,station] of [['G08','新橋'],['A10','新橋'],['G09','銀座'],['M16','銀座'],['H09','銀座']]){
  test(`${station} (${code}): no two hanging sign boards of the station area clash`,{timeout:300000},async()=>{
    const {plan,view}=await area(code)
    try{
      assert.equal(plan.station,station)
      const all=boards(view),clash=[]
      assert.ok(all.length>40,all.length+' boards')
      assert.ok(all.some(b=>b.name==='area-exit-board'),'exit boards at the unpaid concourses')
      assert.deepEqual(view.boardsLeftOut,[],'every exit board has a place')
      // Known, not fixed (pre-existing, schematic): 銀座 from a 日比谷線 train, the passage doorway off the 日比谷線
      // unpaid concourse lies on the exit B2 doorway pair's door (every way out of that concourse ends on a doorway or
      // crosses paid floor), so the two doors' boards hang in one place.
      const door=plan.portals.find(p=>p.toLine==='passage'),known=code==='H09'?plan.portals.filter(p=>p!==door&&p.zone==='unpaid'&&Math.hypot(p.x-door.x,p.z-door.z)<.05):[]
      if(code==='H09')assert.equal(known.length,1,'the known passage / exit doorway on one spot')
      const sign=p=>({x:p.x-p.ux*.02,y:p.y+2.75,z:p.z-p.uz*.02,yaw:Math.atan2(p.ux,p.uz)+Math.PI})
      for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){
        if(!boardsClash(all[i],all[j]))continue
        if(known.length&&[all[i],all[j]].every(b=>near(b,sign(door))))continue
        clash.push([all[i],all[j]].map(b=>`${b.name||'sign'} (${b.x.toFixed(1)}, ${b.y.toFixed(1)}, ${b.z.toFixed(1)}) ${Math.round(b.yaw*180/Math.PI)}°`).join(' × '))
      }
      assert.deepEqual(clash,[])
    }finally{view.dispose()}
  })
}
