import test from 'node:test'
import assert from 'node:assert/strict'

// p55 (Muse QA, deterministic-frame fixture under SwiftShader): ?qa-spawn=ginza-gate-props reached ready only 2 of 4
// runs; the other two STOPPED "no concourse-aed in the area". Two waits of the runner were short: the complex settling
// before the area is built (40 s: the exits' street data comes in one exit after another, slow where the main thread
// is), and the prop models drawing (20 s, the models load asynchronously after the scene). Now the AED is found from
// the area's own placement (AreaView.propPlaces) and the waits are wall-time bounded and long (QA_AREA). Here the
// same spawn is run four times against the headless world of qa-spawn-run (tests/qa-world.mjs) with odd frame
// pacing and slow I/O, and must reach ready each time, at the same AED. Headless: no claim about the browser
// (未實測 there).
const H=await import('./qa-world.mjs')
const {qaSpawns,run,setPace,setIoDelay}=H
const {QA_AREA}=await import('../src/dev/qa-runner.ts')
const spawn=qaSpawns.find(s=>s.id==='ginza-gate-props')

const later=(f,ms)=>setTimeout(f,ms)
/** Frame pacings: very slow (one frame every 250 ms), slow, bursty (bursts of frames at once, then long gaps). */
const paces={
  'very slow':f=>later(f,250),
  slow:f=>later(f,60),
  bursty:(()=>{let n=0;return f=>later(f,(++n%15)?0:900)})(),
  'bursty, uneven':(()=>{let n=0;return f=>{n++;later(f,n%7===0?1500:n%3===0?120:0)}})(),
}
const asset=p=>p.startsWith('/models/')

test('ginza-gate-props reaches ready on every run, at the same AED, under very slow, slow and bursty frames and slow I/O',{timeout:900000},async t=>{
  assert.ok(spawn)
  assert.ok(QA_AREA.settle>=200&&QA_AREA.props>=60,'long wall-time bounds')
  const stops=[]
  let k=0
  try{
    for(const [name,pace] of Object.entries(paces)){
      setPace(pace)
      // Every response held back; the prop models on the first run 12 s, past their first two fetch timeouts (4.5 s, 9 s:
      // before p55 the cabinet was then left out) and the old 20 s wait. (Loaded models are kept, so later runs draw at once.)
      const first=k++===0
      setIoDelay(p=>asset(p)?(first?12000:3000):(first?400:150))
      const t0=performance.now(),{ok,world,state}=await run(spawn)
      t.diagnostic(`${name}: ${state} · ${world.frames} frames · ${((performance.now()-t0)/1000).toFixed(1)} s`)
      assert.ok(ok,name+': '+state);assert.match(state,/^ready/,name)
      assert.doesNotMatch(state,/still loading|did not load/,name+': the AED model drawn at ready')
      const a=world.area,aw=a.walker,aeds=a.view.propPlaces.filter(p=>p.name==='concourse-aed')
      assert.ok(aeds.length>0,name+': an AED placed')
      const near=aeds.sort((p,q)=>Math.hypot(p.x-aw.x,p.z-aw.z)-Math.hypot(q.x-aw.x,q.z-aw.z))[0]
      assert.ok(Math.hypot(near.x-aw.x,near.z-aw.z)<4,name+': in front of it')
      stops.push({x:+aw.x.toFixed(2),z:+aw.z.toFixed(2),aed:[+near.x.toFixed(2),+near.z.toFixed(2)]})
      assert.equal(world.fares.ic,0);assert.equal(world.fares.cash,2000)
    }
  }finally{setPace();setIoDelay(()=>0)}
  // The same build every time: the same AED, the same stop.
  for(const s of stops.slice(1))assert.deepEqual(s,stops[0])
})
