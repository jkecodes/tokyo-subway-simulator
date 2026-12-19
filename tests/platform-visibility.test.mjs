import test from 'node:test'
import assert from 'node:assert/strict'

// Trains seen from a platform (docs/platform-fixes.md). Headless: the service stage and the
// opposite-traffic plan that RailWorld and Traffic draw from, frame by frame at 30 fps. A consist
// may only come into or go out of sight by crossing the sight limit (sight.ts); none may jump.
// No renderer: "in sight" is the geometric distance limit, nothing here claims a look.
const E=await import('./trackside-env.mjs')
const {ServiceStage,approachFor}=await import('../src/platform-service/stage.ts')
const {SIGHT,COURSE_REACH,inSight,gapTo,sightLimit}=await import('../src/platform-service/sight.ts')
const {OpposingRuns,carShown,POOL}=await import('../src/scene/traffic-plan.ts')
const {Dispatch}=await import('../src/platform-service/dispatch.ts')
const {Simulation}=await import('../src/simulation.ts')
const {stationRun}=await import('../src/services.ts')
const db=await Dispatch.load()
const FPS=30,dt=1/FPS
const at=s=>Date.parse('2026-12-18T'+s+'+09:00')/1000
const place=(code,stop,dir=1)=>{
  const c=new E.Course(E.network[code],dir,E.tracks),st=c.stations.find(s=>s.stop.code===stop)
  assert(st,code+' '+stop);return {c,st}
}
/** Run one platform's own-direction service and check every frame. `entry`: 'alight' (the player
 * got off a train that is still berthed) or 'stairs' (came down with no train in the platform). */
function watchOwn({code,stop,dir=1,clock='10:17:00',minutes=12,entry='alight',view:where='rear'}){
  const {c,st}=place(code,stop,dir),stage=new ServiceStage()
  stage.course=c;stage.dispatch=db;stage.clockStart=stage.clockNow=at(clock)
  stage.sim=new Simulation(c,stationRun(c.line,st.i,dir),'ride')
  stage.footStation=st
  if(entry==='stairs'){stage.absent=true;stage.floorTime=stage.clockNow}else stage.floorTime=stage.clockNow+10
  // The viewer at either platform end (the worst place to see a train come or go) or the middle.
  const view=where==='rear'?st.d-st.half+.4:where==='front'?st.d+st.half-.4:st.d
  stage.view=view
  const limit=sightLimit(c,view),half=c.halfTrain,slack=40*dt+1
  const seen=new Map(),problems=[],served=new Set()
  if(!stage.absent)seen.set(stage.sim,stage.sim.position)
  for(let f=0;f<minutes*60*FPS;f++){
    stage.stepService(dt)
    const now=new Map()
    if(!stage.absent)now.set(stage.sim,stage.sim.position)
    for(const g of stage.leaving)now.set(g,g.position)
    for(const [k,p] of now){
      const was=seen.get(k)
      if(was===undefined){if(inSight(c,view,p,half)&&gapTo(view,p,half)<limit-slack)problems.push(`frame ${f}: a consist appeared ${gapTo(view,p,half).toFixed(1)} m away`)}
      else if(Math.abs(p-was)>slack)problems.push(`frame ${f}: a consist jumped ${(p-was).toFixed(1)} m`)
      if(Math.abs(p-st.d)<1.3&&k.doors>.99)served.add(k)
    }
    for(const [k,p] of seen)if(!now.has(k)&&inSight(c,view,p,half)&&gapTo(view,p,half)<limit-slack)problems.push(`frame ${f}: a consist vanished ${gapTo(view,p,half).toFixed(1)} m away`)
    seen.clear();for(const [k,p] of now)seen.set(k,p)
    if(problems.length>5)break
  }
  return {problems,served:served.size,stage,c,st}
}

const platforms=[
  {name:'underground metro, Ginza 銀座 G09',code:'G',stop:'G09'},
  {name:'underground metro in twin tubes, Oedo 六本木 E23',code:'E',stop:'E23'},
  {name:'at-grade JR, Yamanote 秋葉原 J03',code:'J',stop:'J03'},
  {name:'terminal (origin, open air), Ginza 渋谷 G01',code:'G',stop:'G01'},
  {name:'terminal (origin, open air), Tozai 中野 T01',code:'T',stop:'T01'}
]
for(const p of platforms)for(const entry of ['alight','stairs'])for(const view of ['rear','front']){
  test(`own trains only drive into and out of sight: ${p.name}, ${entry}, viewer at the ${view} end`,()=>{
    const r=watchOwn({...p,entry,view})
    assert.deepEqual(r.problems,[])
    assert(r.served>=2,`${r.served} trains berthed in 12 minutes`)
  })
}

test('the first appearance of a run is beyond sight of the whole platform, from behind or (origin terminus) from ahead',()=>{
  for(const p of platforms){
    const {c,st}=place(p.code,p.stop),a=approachFor(c,st)
    const far=a.distance-c.halfTrain-st.half
    assert(far>=Math.max(sightLimit(c,st.d-st.half),sightLimit(c,st.d+st.half)),`${p.name}: placed only ${far.toFixed(0)} m from the platform`)
    assert(a.from===-1||st.index===0,`${p.name} comes from ahead`)
  }
  // Shibuya G01 is open air with 442 m of track behind it: its trains come in from the line.
  const {c,st}=place('G','G01');assert.equal(approachFor(c,st).from,1)
})

test('a run whose entry time passed while the platform was occupied is delayed, not placed at the platform',()=>{
  // Board a stationary train at the platform until well after the next run should have started.
  const {c,st}=place('G','G09'),stage=new ServiceStage()
  stage.course=c;stage.dispatch=db;stage.clockStart=stage.clockNow=at('10:17:00')
  stage.sim=new Simulation(c,stationRun(c.line,st.i,1),'ride');stage.footStation=st;stage.view=st.d
  stage.sim.dwell=400;stage.floorTime=stage.clockNow
  for(let f=0;f<200*FPS;f++)stage.stepService(dt)
  assert.equal(stage.timedRun,undefined,'no run while the platform is held')
  stage.sim.dwell=0
  let first
  for(let f=0;f<120*FPS&&!first;f++){stage.stepService(dt);if(stage.timedRun)first=stage.sim.position}
  assert(first!==undefined)
  assert(st.d-first>=approachFor(c,st).distance-1,`started ${(st.d-first).toFixed(0)} m out`)
})

test('the own train at the end of the line stays at its platform; a short working leaves only out of sight',()=>{
  const {c,st}=place('G','G19')
  assert.equal(st.index,c.stations.length-1)
  const stage=new ServiceStage();stage.course=c;stage.dispatch=db;stage.clockStart=stage.clockNow=at('10:17:00')
  stage.sim=new Simulation(c,stationRun(c.line,st.index-1,1),'ride');stage.footStation=st;stage.view=st.d
  for(let f=0;f<300*FPS;f++)stage.stepService(dt)
  assert.equal(stage.sim.phase,'end');assert(!stage.absent);assert(Math.abs(stage.sim.position-st.d)<1.5)
})

/** Opposite traffic seen from one platform: every car shown/hidden change happens at the sight
 * limit or beyond the station box (its end walls; a tube line's own bore), never on the platform. */
function watchTraffic({code,stop,dir=1,minutes=15,view:where='middle'}){
  const {c,st}=place(code,stop,dir),plan=new OpposingRuns(c,st.d,[],0)
  const view=where==='rear'?st.d-st.half+.4:where==='front'?st.d+st.half-.4:st.d
  const L=plan.car.length,limit=sightLimit(c,view),slack=40*dt+1,problems=[]
  let shown=new Map(),pos=new Map(),berthed=0,max=0,endOfTrack=0
  const end=-COURSE_REACH+L*plan.car.count/2
  for(let f=0;f<minutes*60*FPS;f++){
    plan.update(view,f*dt)
    const next=new Map(),where=new Map()
    for(const run of plan.trains){
      where.set(run.id,run.at)
      const was=pos.get(run.id)
      if(was!==undefined&&Math.abs(run.at-was)>slack)problems.push(`frame ${f}: ${run.id} jumped`)
      if(Math.abs(run.at-st.d)<1&&run.dwell>0)berthed++
      const slot=plan.slots.get(run.id)
      plan.carCentres(run).forEach((centre,i)=>{
        const on=slot!==undefined&&carShown(c,view,centre,L)
        const key=run.id+'/'+i,before=shown.get(key)??false
        next.set(key,on)
        // A change of a car in sight must happen outside the station box the viewer stands in.
        const inBox=Math.abs(centre-st.d)-L/2<st.half-slack
        if(f&&on!==before&&gapTo(view,centre,L/2)<limit-slack&&inBox)problems.push(`frame ${f}: car ${key} ${on?'appeared':'vanished'} on the platform`)
        if(!on&&slot===undefined&&carShown(c,view,centre,L))problems.push(`frame ${f}: ${run.id} in sight without a model`)
      })
    }
    for(const [k,on] of shown)if(on&&!next.has(k)){
      // Known limit: a terminated train drawn out past an open-air terminus leaves at the end of
      // the modelled track, which can be in sight (docs/platform-fixes.md).
      if(pos.get(k.split('/')[0])<=end+slack)endOfTrack++
      else problems.push(`frame ${f}: ${k} removed while shown`)
    }
    max=Math.max(max,plan.slots.size)
    shown=next;pos=where
    if(problems.length>5)break
  }
  return {problems,berthed,max,endOfTrack}
}
for(const p of [...platforms,{name:'stacked levels, Shibuya Fukutoshin F16',code:'F',stop:'F16'}])for(const view of ['middle','rear']){
  test(`opposite trains keep their model and only change at the sight limit or beyond the platform: ${p.name}, ${view}`,()=>{
    const r=watchTraffic({...p,view})
    assert.deepEqual(r.problems,[])
    assert(r.max<=POOL)
  })
}

test('an opposite train terminating at the course origin stands there while in sight',()=>{
  const {c,st}=place('G','G01'),plan=new OpposingRuns(c,st.d,[],0)
  assert.equal(st.index,0)
  // One free run, placed on its last approach.
  plan.trains=[{at:st.d+400,v:10,target:0,dwell:0,calls:[],id:'last',elapsed:0}]
  for(let f=0;f<20*60*FPS;f++)plan.update(st.d,f*dt)
  assert.equal(plan.trains.length,1);assert(Math.abs(plan.trains[0].at-st.d)<.6);assert(plan.slots.has('last'))
  // Once the viewer is far away it may go.
  plan.update(st.d+SIGHT.open+600,20*60+1)
  assert.equal(plan.trains.length,0)
})

test('opposite traffic follows the service clock, not a simulation clock that stops',()=>{
  const {c,st}=place('G','G09'),plan=new OpposingRuns(c,st.d,[],0)
  const a=plan.trains.map(t=>t.at);plan.update(st.d,0);plan.update(st.d,1)
  const b=plan.trains.map(t=>t.at)
  assert(b.some((v,i)=>v!==a[i]),'moves with time')
  plan.update(st.d,1);assert.deepEqual(plan.trains.map(t=>t.at),b,'stands when time stands')
})
