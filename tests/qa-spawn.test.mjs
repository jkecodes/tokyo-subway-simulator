import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

// DEV-ONLY QA spawn (docs/qa/dev-spawn.md): the parser, the entries it starts from, the commerce
// routes it takes, and the step drivers, which must never grant a paid state or pass a closed gate.
globalThis.location??={search:'',href:'http://localhost/'}
globalThis.navigator??={languages:['ja'],language:'ja'}
const {QA_SPAWN_PARAM,qaSpawns,parseQaSpawn,qaStart,linkEnds,lookToward}=await import('../src/dev/qa-spawn.ts')
const {drive,WAIT,platformTo,climbTo,tapOut,guidedTo,alongTo,laneTo,backTo,lookOffset,nodeDistance,nearestAlong}=await import('../src/dev/qa-walk.ts')
const {entrance,sites}=await import('../src/commerce/registry.ts')
const {canStand,CommerceWalk}=await import('../src/commerce/walk.ts')
const {publicChoices}=await import('../src/commerce/public-links.ts')
const {publicLinks}=await import('../src/commerce/links.ts')
const {Walker,flight}=await import('../src/station-access/walker.ts')
const {GuidedWalk,walkGraph}=await import('../src/station-access/guided-walk.ts')
const {networkFrom}=await import('../src/lines.ts')
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
const net=networkFrom(JSON.parse(readFileSync(new URL('../public/data/rail.json',import.meta.url))))

test('the parser maps every id to its spawn on the dev server only',()=>{
  assert.equal(QA_SPAWN_PARAM,'qa-spawn')
  assert.equal(new Set(qaSpawns.map(s=>s.id)).size,qaSpawns.length,'ids are unique')
  for(const s of qaSpawns){
    assert.match(s.id,/^[a-z0-9-]+$/)
    assert.equal(parseQaSpawn('?qa-spawn='+s.id,true),s)
    assert.equal(parseQaSpawn('?lang=en&qa-spawn='+encodeURIComponent(s.id),true),s)
    // Disabled when not DEV, whatever the query says.
    assert.equal(parseQaSpawn('?qa-spawn='+s.id,false),undefined)
    assert.equal(parseQaSpawn('?qa-spawn='+s.id,undefined),undefined)
    assert.equal(parseQaSpawn('?qa-spawn='+s.id,'true'),undefined)
  }
  for(const q of ['','?','?qa-spawn=','?qa-spawn=nope','?qa-spawn=BUSTA-3F','?qa-spawn=busta-3f%20','?spawn=busta-3f','?qa-spawn=__proto__','?qa-spawn=constructor'])
    assert.equal(parseQaSpawn(q,true),undefined,q)
  for(const want of ['shinjuku-west-detour','busta-2f','busta-3f','busta-4f','keio-mall-exit3','isetan-b3','commerce-minimap',
    'tokyo-north-marunouchi','tokyo-north-yaesu','shinagawa-takanawa','shinagawa-konan','shinjuku-yamanote-noriba-14',
    'shinjuku-yamanote-noriba-15','ikebukuro-exit-14','ikebukuro-exit-37','ueno-exit-8','ueno-exit-5b','shibuya-exit-a6b','ginza-a9-corridor',
    // p46
    'ginza-a10-street','shinjuku-west-temporary-sign','shinjuku-west-works-sign','shinjuku-west-closed-edge','tokyo-north-mid','shinagawa-mid',
    'ginza-c4','ginza-c4-top','otemachi-d3','otemachi-d3-top','ginza-gate-props','speed-board','ginza-fare-g09-g08',
    // p48
    'shinagawa-takanawa-street','shinagawa-konan-deck','shinagawa-konan-street',
    // p52: the four vertical moves
    'shinagawa-takanawa-stair-top','shinagawa-takanawa-lift','shinagawa-konan-stair-top','shinagawa-konan-escalator',
    // p50: the free-walk station area
    'ginza-free-concourse','ginza-free-paid','otemachi-free-concourse',
    // p52
    'ginza-board-door',
    // p53: 丸ノ内線 / 日比谷線 at 銀座 into the free-walk area
    'ginza-free-m','ginza-free-h','ginza-free-h-mezzanine',
    // p56: the 日比谷線 platforms at 銀座, at the stair foot (the whole walk up to the gate)
    'ginza-h-platform','ginza-h-platform-nakameguro',
    // p57: lift D's 2F door front up close
    'busta-2f-lift-d',
    // p58: 銀座's 「出口 B10 →」 board up close
    'ginza-b10-board',
    // p60: 上野 outside the 銀座線 gate
    'ueno-free-concourse',
    // p62: 上野 exits 6 and 7, at their stair foot in the free-walk area
    'ueno-exit-6','ueno-exit-7',
    // p61: the whole way to exit B10
    'ginza-exit-b10'])
    assert.ok(parseQaSpawn('?qa-spawn='+want,true),want)
})

test('every spawn starts from an ordinary entry: a commerce landing (unpaid) or a map ride',()=>{
  for(const s of qaSpawns){
    const start=qaStart(net,s,1000),e=s.entry
    assert.ok(start,s.id)
    const stop=start.plan.line.stops[start.plan.start]
    assert.equal(stop.code,e.stop,s.id)
    assert.ok(start.plan.line.stops[start.plan.start+start.plan.dir],s.id+' has a next stop')
    assert.equal(start.plan.train,undefined,'no live train is followed');assert.equal(start.plan.service,undefined)
    if(e.kind==='commerce'){
      // Game.open calls virtualWallet.scenarioRide() only without a landing: a commerce spawn has no admission.
      assert.deepEqual(start.landing,{commerce:e.stop,site:e.site,at:1000},s.id)
      const p=entrance(e.stop,e.site)
      assert.equal(p?.site.id,e.site,s.id+': RailWorld.enterCommerce accepts this gate end')
      assert.equal(p.end.line,e.line)
      assert.equal(s.steps[0].do,'enter-commerce')
      assert.ok(s.steps.every(q=>['enter-commerce','stand','link'].includes(q.do)),s.id+' never leaves the public floors')
    }else{
      assert.equal(start.landing,undefined,s.id)
      assert.equal(start.plan.dir,e.dir)
      assert.equal(s.steps[0].do,'alight',s.id+': off the train first, with the G-key function')
    }
  }
  assert.equal(qaStart(net,{...qaSpawns[0],entry:{kind:'ride',line:'G',stop:'NOPE',dir:1}}),undefined)
  assert.equal(qaStart(net,{...qaSpawns[0],entry:{kind:'ride',line:'NOPE',stop:'G01',dir:1}}),undefined)
  assert.equal(qaStart(net,{...qaSpawns[0],entry:{kind:'ride',line:'G',stop:'G01',dir:-1}}),undefined,'no ride off the end of a line')
})

test('commerce spawns stand only on public floors and use real public links from their thresholds',()=>{
  for(const s of qaSpawns.filter(q=>q.entry.kind==='commerce')){
    const first=entrance(s.entry.stop,s.entry.site)
    let here=first.site,walk=new CommerceWalk(here,first.end)
    assert.ok(canStand(here,walk.x,walk.z),s.id+' enters onto the floor')
    for(const step of s.steps.slice(1)){
      if(step.do==='stand'){
        assert.equal(step.site,here.id,s.id+' stands in the site it is in')
        assert.ok(canStand(here,...step.at),s.id+' '+step.at)
        walk.x=step.at[0];walk.z=step.at[1];walk.look=lookToward(step.at,step.toward)
        // The heading really faces the named point.
        const ux=-Math.sin(walk.look),uz=-Math.cos(walk.look),dx=step.toward[0]-step.at[0],dz=step.toward[1]-step.at[1]
        assert.ok(Math.abs(ux*dz-uz*dx)<1e-9*Math.hypot(dx,dz)+1e-9&&ux*dx+uz*dz>0)
      }else if(step.do==='link'){
        const ends=linkEnds(step.key)
        assert.ok(ends,step.key);assert.equal(ends.from.site,here.id,s.id+' '+step.key)
        assert.ok(canStand(here,...ends.from.at))
        assert.ok(publicChoices(publicLinks,here.id,ends.from.at[0],ends.from.at[1]).some(c=>c.key===step.key),'RailWorld.usePublicLink offers '+step.key+' there')
        here=sites.find(q=>q.id===ends.to.site);assert.ok(here&&canStand(here,...ends.to.at))
        walk=new CommerceWalk(here,first.end);[walk.x,walk.z]=ends.to.at
      }else assert.fail(step.do)
    }
  }
  assert.equal(linkEnds('busta-lift-d-2-3:sideways'),undefined)
  assert.equal(linkEnds('busta-direct-up-end:back'),undefined,'one-way link has no way back')
  assert.equal(linkEnds('nope:out'),undefined)
})

// A bare platform walker (the same class RailWorld uses), moved the way walkPlatform moves it.
function platformWalker(onCross){
  const stair={d:0,x:2,width:2.14,floor:1,rise:5,run:9}
  const w=new Walker(-20,-.6,{minD:-60,maxD:60,minX:-.6,maxX:4},stair)
  const crossed=[];w.onCross=enter=>{crossed.push(enter);return onCross(enter)}
  return {w,crossed,mover:{walker:w,move:(a,l)=>w.move(a,l),tap:()=>w.tap()}}
}
const run=g=>{let r=g.next();for(let i=0;!r.done&&i<1e5;i++)r=g.next();assert.ok(r.done,'driver finishes');return r.value}

test('platform drivers: off the platform only through a tap the gate accepts',()=>{
  const ok=platformWalker(()=>true)
  assert.equal(run(platformTo(ok.mover,ok.w.stair.d-1.2,ok.w.stair.x)),true)
  assert.ok(!ok.w.upper&&Math.abs(ok.w.d+1.2)<.07&&Math.abs(ok.w.x-2)<.07)
  assert.equal(ok.w.paid,true)
  // Climbing alone stops at the closed gate, still paid.
  assert.equal(run(climbTo(ok.mover,8)),false)
  assert.ok(ok.w.paid&&ok.w.u<flight.gate,'no walking through a closed gate');assert.deepEqual(ok.crossed,[])
  assert.equal(run(tapOut(ok.mover)),true)
  assert.equal(ok.w.paid,false);assert.deepEqual(ok.crossed,[false],'one exit crossing, through onCross');assert.ok(ok.w.u>flight.gate+.9)
  assert.equal(ok.w.permit,0)

  // A wallet that refuses: the driver gives up on the paid side.
  const no=platformWalker(()=>false)
  run(platformTo(no.mover,-1.2,2))
  assert.equal(run(tapOut(no.mover)),false)
  assert.equal(no.w.paid,true);assert.ok(no.w.u<flight.gate);assert.ok(no.crossed.length>=1&&no.crossed.every(x=>x===false))

  // Paid landing for the のりば board: stops short of the gate, still paid, never tapped.
  const land=platformWalker(()=>true)
  run(platformTo(land.mover,-1.2,2))
  assert.equal(run(climbTo(land.mover,3.6)),true)
  assert.ok(land.w.paid&&land.w.upper&&Math.abs(land.w.u-3.6)<.1);assert.equal(land.w.permit,0);assert.deepEqual(land.crossed,[])
})

test('p46 drivers: along, lane, back to the reader — never through a closed gate, never a tap',()=>{
  // Along to a target offset, stopped by a fitting.
  const a=platformWalker(()=>true)
  let target=-10
  assert.equal(run(alongTo(a.mover,()=>target-a.w.d)),true);assert.ok(Math.abs(a.w.d+10)<1)
  a.w.solids=[{d0:-6,d1:-5.5,x0:-1,x1:1}];target=0
  assert.equal(run(alongTo(a.mover,()=>target-a.w.d)),false,'a fitting in the way stops it');assert.ok(a.w.d<-5.5-.2)
  // Lane: across first, then along; the apron end is reachable, a fitting on the lane stops it short.
  const l=platformWalker(()=>true),got={d:0}
  assert.equal(run(laneTo(l.mover,59.9,.2,got)),true);assert.ok(Math.abs(l.w.d-59.9)<.07&&Math.abs(l.w.x-.2)<.07)
  const k=platformWalker(()=>true);k.w.solids=[{d0:30,d1:31,x0:0,x1:.5}]
  assert.equal(run(laneTo(k.mover,59.9,.2,got)),false);assert.ok(got.d<30&&k.w.d<30)
  assert.equal(k.w.paid,true);assert.deepEqual(k.crossed,[])
  // Back to the reader after tapping out: the closed gate keeps the walker unpaid; no tap is made.
  const b=platformWalker(()=>true)
  run(platformTo(b.mover,-1.2,2));assert.equal(run(tapOut(b.mover)),true)
  const taps=b.crossed.length
  assert.equal(run(backTo(b.mover,flight.gate+1)),true)
  assert.ok(!b.w.paid&&b.w.atReader&&b.w.permit===0);assert.equal(b.crossed.length,taps)
  assert.equal(run(backTo(b.mover,flight.gate-1)),false,'the closed gate stops it on the unpaid side')
  assert.ok(!b.w.paid&&b.w.u>flight.gate);assert.equal(b.crossed.length,taps)
})

test('p46 view helpers: node distance, nearest point along a walk, camera look toward a point',()=>{
  assert.equal(nodeDistance({path:['A','F:x','E:x'],metres:[0,12,20]},'F:x'),12)
  assert.equal(nodeDistance({path:['A'],metres:[0]},'F:x'),undefined)
  const line=d=>({x:d,z:0})
  assert.deepEqual(nearestAlong(line,20,{x:7.3,z:2}),{d:7.25,off:Math.hypot(.05,2)})
  // Path heading +x: camera yaw atan2(a.x−b.x, a.z−b.z) = −π/2; a target to the left (−z… +z) turns it.
  const eye={x:0,z:0},a={x:-1,z:0},b={x:1,z:0}
  for(const t of [{x:5,z:0},{x:0,z:5},{x:-5,z:0},{x:3,z:-4}]){
    const yaw=Math.atan2(a.x-b.x,a.z-b.z)+lookOffset(eye,a,b,t),fx=-Math.sin(yaw),fz=-Math.cos(yaw),l=Math.hypot(t.x,t.z)
    assert.ok(Math.abs(fx-t.x/l)<1e-9&&Math.abs(fz-t.z/l)<1e-9,JSON.stringify(t))
  }
  assert.ok(Math.abs(lookOffset(eye,a,b,{x:5,z:0}))<1e-12)
})

test('guided driver taps each reader and stops at one that refuses',()=>{
  const net={nodes:{A:[0,0,0],G:[10,0,0],B:[30,0,0]},edges:[['A','G',1,0],['G','B',1,0]],gates:['G'],lifts:[],escalators:[]}
  const make=answer=>{const walk=new GuidedWalk(net,walkGraph(net),['A','G','B'],true),crossed=[];walk.onCross=e=>{crossed.push(e);return answer};return {walk,crossed,g:{walk,move:m=>walk.move(m),tap:()=>walk.tap()}}}
  const yes=make(true)
  assert.equal(run(guidedTo(yes.g,Infinity)),true)
  assert.ok(yes.walk.end);assert.equal(yes.walk.paid,false);assert.deepEqual(yes.crossed,[false])
  const part=make(true)
  assert.equal(run(guidedTo(part.g,5)),true);assert.ok(Math.abs(part.walk.distance-5)<.07);assert.equal(part.walk.paid,true)
  // p43 QA: shibuya-exit-a6b stopped 5.5 cm before the end, which is not GuidedWalk.end, so toStreet refused.
  const near=make(true);run(guidedTo(near.g,Infinity));near.walk.move(-(near.walk.length-near.walk.distance)-.055)
  assert.ok(!near.walk.end);assert.equal(run(guidedTo(near.g,Infinity)),true);assert.ok(near.walk.end,'walking to the end reaches walk.end')
  const no=make(false)
  assert.equal(run(guidedTo(no.g,Infinity)),false)
  assert.ok(!no.walk.end&&no.walk.distance<10);assert.equal(no.walk.paid,true)
})

test('drive paces a walk by wall time, not frames: a 255 m exit walk in a few frames; lift waits still take frames',async()=>{
  // p52: ikebukuro-exit-14 (a 255 m guided walk, 374 frames headless in the station area) did not reach ready
  // in 300 s under SwiftShader, at one batch of steps per drawn frame. Each batch here "costs" 2 ms of a fake clock.
  let clock=0,frames=0
  const now=()=>clock,cost=function*(g){let r=g.next();while(!r.done){clock+=2;yield r.value;r=g.next()}return r.value}
  const line={nodes:{A:[0,0,0],B:[255,0,0]},edges:[['A','B',1,0]],gates:[],lifts:[],escalators:[]}
  const walk=new GuidedWalk(line,walkGraph(line),['A','B'],false),g={walk,move:m=>walk.move(m),tap:()=>walk.tap()}
  assert.equal(await drive(cost(guidedTo(g,Infinity)),async()=>{frames++},24,now),true)
  assert.ok(walk.end,'walked to the end')
  // 255 m at 3 m a batch = 85 batches; 12 batches fit a 24 ms budget: 8 frames (one batch a frame was 85).
  assert.ok(frames<=8,frames+' frames');assert.equal(walk.paid,false)
  // A lift: the cabin needs game time, so every WAIT gives up the frame whatever the budget (6.2 s at 0.5 s a frame).
  const tower={nodes:{A:[0,0,0],L:[5,0,0],T:[5,0,2],B:[9,0,2]},edges:[['A','L',1,0],['L','T',2,0],['T','B',1,0]],gates:[],lifts:[2],escalators:[]}
  const up=new GuidedWalk(tower,walkGraph(tower),['A','L','T','B'],false),lg={walk:up,move:m=>up.move(m),tap:()=>up.tap()}
  let ticks=0
  assert.equal(await drive(guidedTo(lg,Infinity),async()=>{ticks++;up.tick(.5)},24,()=>0),true)
  assert.ok(up.end&&ticks>=12,ticks+' frames through the lift ride')
  // A driver that only yields WAIT never runs on within a frame.
  let waited=0;assert.equal(await drive((function*(){for(let i=0;i<5;i++)yield WAIT;return true})(),async()=>{waited++},1e9,()=>0),true);assert.equal(waited,5)
})

test('the spawn code never writes a fare or gate state, and is only reachable from DEV blocks',()=>{
  for(const f of ['src/dev/qa-spawn.ts','src/dev/qa-runner.ts','src/dev/qa-walk.ts','src/dev/qa-area.ts']){
    const code=src(f).replace(/\/\*[\s\S]*?\*\//g,'').replace(/\/\/.*$/gm,'')
    assert.doesNotMatch(code,/\.(paid|permit|notice|upper|publicTrail|admitted|riding|ticket|ic|cash)\s*(=(?!=)|\+\+|--|\+=|-=)/,f)
    assert.doesNotMatch(code,/\b(virtualWallet|scenarioRide|crossGate|FareLedger|fares\.(buy|cross|topUp)|payExtraFare|skipToApproach|enterCommerce|enterComplex|enterShibuya|enterLanding)\b/,f)
    // Platform walkers move only through RailWorld.walkPlatform / Walker.move, never by assignment.
    assert.doesNotMatch(code,/\bwalker\b[^;\n]*\.(d|x)\s*=(?!=)/,f)
  }
  // Every reference to the dev modules sits inside `if(import.meta.env.DEV){`.
  for(const f of ['src/main.ts','src/game.ts']){
    const code=src(f)
    const uses=[...code.matchAll(/import\('\.\/dev\//g)].map(m=>m.index)
    assert.ok(uses.length>=1,f)
    for(const at of uses){
      const guard=code.lastIndexOf('if(import.meta.env.DEV){',at)
      assert.ok(guard>=0&&at-guard<700,f+' dynamic import inside the DEV block')
    }
    assert.doesNotMatch(code,/^import (?!type )[^\n]*['"]\.\/dev\//m,f+' has no static value import of a dev module')
  }
  assert.match(src('src/main.ts'),/parseQaSpawn\(location\.search,import\.meta\.env\.DEV\)/)
})

test('ride spawns name places the game has: のりば boards, complex exits and the Shibuya exit',async()=>{
  const {gunzipSync}=await import('node:zlib')
  const {tracksFor}=await import('../src/station-access/tracks.ts')
  const {platformSign,transferSign}=await import('../src/wayfinding/station-signs.ts')
  const {shibuyaFaceAt,shibuyaTargets}=await import('../src/shibuya/plan.ts')
  const {Course}=await import('../src/course.ts')
  const {Ground}=await import('../src/infrastructure/ground.ts')
  const {stationSurvey}=await import('../src/station-access/atlas.ts')
  const {complexPlan,coursesAt,handBuilt}=await import('../src/station-access/complex-plan.ts')
  const {Complex}=await import('../src/station-access/complex.ts')
  const pub=p=>readFileSync(new URL('../public/data/'+p,import.meta.url))
  const tracks=JSON.parse(pub('courses.json')),atlas=JSON.parse(pub('stations/passenger-atlas.json'))
  const dem=(()=>{const b=gunzipSync(pub('infrastructure/ground.bin'));return new Ground(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength))})()
  for(const s of qaSpawns.filter(q=>q.entry.kind==='ride')){
    const e=s.entry,line=net[e.line],i=line.stops.findIndex(x=>x.code===e.stop),stop=line.stops[i]
    for(const step of s.steps){
      if(step.do==='stair-landing'){
        // The board hangs only where a reviewed transfer exists; its back face is the のりば sign.
        assert.ok(transferSign(stop.name,stop.code),s.id)
        const text=platformSign(e.line,tracksFor(line,i,e.dir)).text.ja
        assert.match(text,new RegExp('^'+s.id.split('-').at(-1)+'番線'),s.id+' '+text)
      }
      if(step.do==='shibuya-exit'){
        const face=shibuyaFaceAt(stop.name,e.line,e.dir)
        assert.ok(face&&shibuyaTargets(face).some(t=>t.kind==='exit'&&t.exit===step.exit),s.id)
      }
      if(step.do==='exit-walk'){
        assert.ok(!handBuilt.has(stop.name))
        const centre={x:stop.x,y:stop.y}
        const list=coursesAt(net,stop.name,centre,(c,d)=>tracks[c]?new Course(net[c],d,tracks):undefined)
        const origin=list.find(q=>q.course.line.code===e.line&&q.course.dir===e.dir)
        assert.ok(origin,s.id)
        const c=new Complex(complexPlan({name:stop.name,centre,courses:list,origin,survey:stationSurvey({name:stop.name,x:centre.x,y:centre.y},atlas),ground:(x,z)=>dem.at(x,z)}))
        const exit=c.exitsFor(e.line).find(x=>x.label===step.label)
        assert.ok(exit,s.id+' exit '+step.label)
        if(step.until==='street')assert.equal(exit.connects,'street',s.id)
      }
    }
  }
})
