import test from 'node:test'
import assert from 'node:assert/strict'

// p67 (JKE's choice after the p66 QA, P2-2): a gate lane is 1.07 m clear between pedestals (−1.5 / 0 / 1.5, 0.43 m wide)
// and the body 0.5 m across, so walking straight at the gate 0.3 m or more off a lane's centre met a pedestal's end
// square on and stopped there (Muse measured +0.34 / +0.45 m off drifting to +0.72–0.78 m, stuck 1.03 m before the line).
// AreaWalker.guide now leans the step toward the nearest lane's centre over the last metre before the pedestals. The
// pedestals, the body and the gate line are unchanged: without a tap the line still stops the walker, and the fare the
// ledger charges is the same (京成上野 → 成田空港 ¥330 here; 銀座 G09 → G08 ¥178 stays in the practice wallet's tests).
const H=await import('./qa-world.mjs')
const {qaSpawns,run,AREA,net,fareStop}=H
const {AREA_WALK,AreaWalker}=await import('../src/station-access/area/walker.ts')
const {FareLedger}=await import('../src/fares/ledger.ts')

const {ok,world,state}=await run(qaSpawns.find(s=>s.id==='keisei-ueno-machine'))
const area=world.area,g=area?.plan.gates.find(q=>q.line==='KS')

/** A walker on the unpaid side `start` m from the gate line, `off` m across from a lane's centre (`lane`, ±0.75), walking
 * straight at the line (−u) for `walk` m; `tap` taps when at a reader. Its own copy: the world's walker is not moved. */
function attempt(lane,off,{start=3,walk=4,tap=false,guide=true}={}){
  const lat=lane+off,x=g.x+g.ux*start-g.uz*lat,z=g.z+g.uz*start+g.ux*lat
  const w=new AreaWalker(area.index,{x,y:g.y,z},false)
  if(!guide)w.guide=(dx,dz)=>[dx,dz]
  for(let t=0;t<walk;t+=.05){if(tap&&!w.paid&&w.atReader)w.tap();w.move(-g.ux*.05,-g.uz*.05)}
  const along=(w.x-g.x)*g.ux+(w.z-g.z)*g.uz,across=(w.x-g.x)*-g.uz+(w.z-g.z)*g.ux
  return {w,along,across}
}

test('京成上野 KS gate: the walker area and its gate are there',()=>{assert.ok(ok,'spawn: '+state);assert.ok(area&&g,'KS gate')})

test('0.5 m off a lane centre, walking straight at the gate with a tap: through (the guide); without the guide it stops at a pedestal end',()=>{
  // Toward the middle pedestal (lateral 0), whose end is square across the way: the case the QA met. (Out toward the
  // corridor wall, 京成上野's ticket machines stand beside the lanes' approaches.)
  for(const [lane,off] of [[.75,-.5],[.75,-.45],[.75,-.34],[-.75,.5],[-.75,.34]]){
    const r=attempt(lane,off,{tap:true})
    assert.ok(r.w.paid,`lane ${lane} off ${off}: crossed into the paid side (along ${r.along.toFixed(2)})`)
    assert.ok(Math.abs(r.across-lane)<AREA_WALK.readerLane,`lane ${lane} off ${off}: in the lane (${r.across.toFixed(2)})`)
  }
  const old=attempt(.75,-.5,{tap:true,guide:false})
  assert.ok(!old.w.paid&&old.along>AREA.pedestalDepth/2,'unguided, 0.5 m off: stopped before the pedestals ('+old.along.toFixed(2)+')')
})

test('the guide does not open the gate: no tap, no crossing, the walker stops at the line',()=>{
  for(const [lane,off] of [[.75,0],[.75,-.5],[-.75,.5]]){
    const r=attempt(lane,off)
    assert.ok(!r.w.paid,`lane ${lane} off ${off}: still unpaid`)
    assert.ok(r.along>=-1e-6,`lane ${lane} off ${off}: not past the line (${r.along.toFixed(2)})`)
    assert.equal(r.w.notice,'tap')
  }
})

test('far off the lanes, or walking along the gate line, the step is not changed',()=>{
  const lat=.75-.5,x=g.x+g.ux*(AREA.pedestalDepth/2+.25+AREA_WALK.guideReach+.5)-g.uz*lat,z=g.z+g.uz*(AREA.pedestalDepth/2+.25+AREA_WALK.guideReach+.5)+g.ux*lat
  const w=new AreaWalker(area.index,{x,y:g.y,z},false)
  assert.deepEqual(w.guide(-g.ux*.1,-g.uz*.1),[-g.ux*.1,-g.uz*.1],'beyond the reach')
  const near=attempt(.75,-.5,{start:1.6,walk:0})
  assert.deepEqual(near.w.guide(-g.uz*.1,g.ux*.1),[-g.uz*.1,g.ux*.1],'sideways along the line')
})

test('the fare is unchanged: 京成上野 → 成田空港 by IC is ¥330',()=>{
  const ks=net.KS,L=new FareLedger(5000,0)
  assert.ok(L.topUp(1000).ok)
  assert.ok(L.cross(true,fareStop(ks,ks.stops[0])).ok)
  assert.ok(L.cross(false,fareStop(ks,ks.stops.at(-1))).ok)
  assert.equal(L.receipt.cost,330);assert.equal(L.ic,670)
})
