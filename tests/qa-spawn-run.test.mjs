import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

// DEV-ONLY QA spawn (docs/qa/dev-spawn.md), run end to end without a browser: every id in the table is
// driven by the real runner (src/dev/qa-runner.ts runQaSpawn) and its step drivers (qa-walk.ts) against
// a headless stand-in for RailWorld. The stand-in builds what the game builds for those steps — the
// platform Walker with the station's own fitting footprints (the clearance-audit capture of Station),
// the real ComplexControl (complex, exit orientation, street model and shops from public/data), the
// ShibuyaTrip with the Shibuya street pack, CommerceWalk and the public links — and mirrors the RailWorld
// methods the runner calls (getOff, walkPlatform, beginComplex, beginShibuya, beginCommerce,
// usePublicLink, crossGate with the two fare wallets). Not modelled: the train simulation (the train
// is taken as berthed at the stop with its doors open) and drawing. Nothing here claims a look.
// p43 QA found shibuya-exit-a6b STOPPED ("toStreet refused") only in the browser; this runs each spawn to
// its final state so that class of bug fails here first.
const L=await import('../scripts/stations/clearance-lib.mjs')
const pub=p=>readFileSync(new URL('../public'+p,import.meta.url))
globalThis.fetch=async p=>{try{return new Response(pub(String(p)))}catch{return new Response(null,{status:404})}}
// The runner's HUD tag and its frames.
const elements=new Map(),make=document.createElement
document.createElement=(...a)=>{const el=make(...a);el.dataset={};el.setAttribute=()=>{};el.textContent='';return el}
document.getElementById=id=>elements.get(id)??null
document.body={append(el){elements.set(el.id,el)}}
let current
globalThis.requestAnimationFrame=cb=>setTimeout(()=>{current?.frame();cb(performance.now())},0)
console.info=()=>{}

const {qaSpawns,qaStart}=await import('../src/dev/qa-spawn.ts')
const {runQaSpawn}=await import('../src/dev/qa-runner.ts')
const {terrain}=await import('../src/infrastructure/ground.ts')
const {Walker,doorAt,passageStart,flight}=await import('../src/station-access/walker.ts')
const {stationStairSpec,platformGap}=await import('../src/station-access/geometry.ts')
const {clamp}=await import('../src/lines.ts')
const {baseCode}=await import('../src/through.ts')
const {endAt}=await import('../src/toranomon/walk.ts')
const {publicEnd}=await import('../src/azabudai/walk.ts')
const {atEntrance,entrance,entranceOffset,isSiteOpen,sites}=await import('../src/commerce/registry.ts')
const {CommerceWalk,canStand}=await import('../src/commerce/walk.ts')
const {publicChoices}=await import('../src/commerce/public-links.ts')
const {publicLinks}=await import('../src/shinjuku-commerce/network.ts')
const {ComplexControl}=await import('../src/station-access/complex-control.ts')
const {groundOf}=await import('../src/station-access/exit-street.ts')
const {stationSurvey}=await import('../src/station-access/atlas.ts')
const {shibuyaFaceAt,shibuyaLanding,shibuyaTargets}=await import('../src/shibuya/plan.ts')
const {ShibuyaTrip}=await import('../src/shibuya/trip.ts')
const {unzip}=await import('../src/city.ts')
const {FareWallet,destination,icFare}=await import('../src/station-access/fares.ts')
const {FareLedger}=await import('../src/fares/ledger.ts')
const {fareStop}=await import('../src/fares/adapter.ts')
const {tracksidePlan}=await import('../src/scene/trackside.ts')
const net=L.network
const sign={ja:'',en:'',accent:'#888888'}

/** RailWorld as far as the QA runner reaches it (src/scene/world.ts; each method mirrors the one named). */
class World{
  clockNow=12*3600;mode='ride';riding=false;sitting=false;absent=false;rot=0;car=0
  fares=new FareWallet();ledger=new FareLedger();fareMedium='auto';surface;facilities={active:undefined}
  complexes=new ComplexControl();commerce;ridingPublicLift;shibuya;shibuyaD=0;shibuyaCells;kanda;walker;footStation;commerceHome
  boarded=false;crossings=[]
  constructor(spawn){
    const start=qaStart(net,spawn,this.clockNow);assert.ok(start,spawn.id)
    const {line,dir}=start.plan,c=this.course=L.courses.find(q=>q.line===line&&q.dir===dir)??L.courses.find(q=>q.line.code===line.code&&q.dir===dir)
    const st=c.stations.find(q=>q.stop.code===spawn.entry.stop);assert.ok(st,spawn.id+' platform')
    this.sim={current:st,position:st.d}
    this.train={cars:Array.from({length:c.line.train.count}),length:c.line.train.length,doorPositions:()=>c.line.train.doors}
    if(start.landing)assert.ok(this.enterCommerce(start.landing.commerce,start.landing.site),spawn.id+' commerce landing')
    else{this.riding=true;this.ledger.scenarioRide()}
  }
  get onPlatform(){return this.mode==='platform'}
  get complexTrip(){return this.complexes.trip}
  frame(){this.clockNow+=.25;this.tickPublicLift();this.shibuya?.tick(.25);this.complexTrip?.tick(.25)}
  // RailWorld.crossGate: the p8 practice wallet for its own two-stop sector, else the fare ledger.
  crossGate(enter,code=this.course.line.code,name=this.footStation?.stop.name){
    const line=net[code],stop=name&&line?.stops.find(s=>s.name===name);if(!line||!stop)return false
    const st=fareStop(line,stop),publicCode=line.stops.find(s=>s.name===name)?.code
    this.crossings.push(enter)
    if(this.fares.riding){if(enter||!publicCode||![this.fares.riding.from,this.fares.riding.to].includes(publicCode))return false;this.fares.cross(publicCode,this.course.dir,false);return true}
    if(enter&&publicCode&&this.fareMedium==='auto'&&!this.ledger.usableFrom(st).length&&destination(publicCode,this.course.dir)&&(this.fares.ticket?.from===publicCode||this.fares.ic>=icFare)){this.fares.cross(publicCode,this.course.dir,true);return !!this.fares.riding}
    return this.ledger.cross(enter,st,this.fareMedium).ok
  }
  passengerChoice(car){this.car=car}
  getOff(z){
    if(!this.riding||this.sitting||this.absent)return false
    const st=this.sim.current,c=this.course,t=this.train
    if(Math.abs(this.sim.position-st.d)>1.25||doorAt(z,t.doorPositions(this.car),c.line.train.doorWidth)===undefined)return false
    const d=this.sim.position+c.halfTrain-t.length*(this.car+.5)-z
    if(Math.abs(d-st.d)>st.half-.3)return false
    const near=st.side*(st.edge+.21),far=st.side<0?-st.edge-clamp(st.width||5.3,4.1,7.7)+.21:platformGap(c,st)-st.edge-.21
    this.mode='platform';this.riding=false;this.footStation=st
    this.makeFootWalker(st,d,near,near,far);return true
  }
  makeFootWalker(st,d,x,near,far){
    const c=this.course
    const sface=shibuyaFaceAt(st.stop.name,c.line.code,c.dir);if(sface)this.shibuyaD=shibuyaLanding(c,st,sface)
    const w=this.walker=new Walker(d,x,{minD:st.d-st.half+.4,maxD:st.d+st.half-.4,minX:Math.min(near,far),maxX:Math.max(near,far)},stationStairSpec(c,st),endAt(st.stop.code,c.line.code)||entrance(st.stop.code)?undefined:passageStart(st.stop.name,baseCode(c.line.code)))
    w.onCross=enter=>this.crossGate(enter)
    // RailWorld.walkPlatform sets the solids from the station it drew: the same Station, recorded headless.
    w.solids=L.capture(c,st).solids
    void this.complexes.prepare(net,c,st);return w
  }
  enterCommerce(code,site){
    const st=this.sim.current
    if(code!==st.stop.code||!entrance(code,site))return false
    this.commerceHome=site?{code,site}:undefined
    this.mode='platform';this.footStation=st;this.absent=true
    const near=st.side*(st.edge+.21),far=st.side<0?-st.edge-clamp(st.width||5.3,4.1,7.7)+.21:platformGap(this.course,st)-st.edge-.21
    const w=this.makeFootWalker(st,st.d,near,near,far)
    w.upper=true;w.paid=false;w.d=w.top+entranceOffset;w.x=w.stair.x;this.rot=Math.PI;return true
  }
  get commerceEntrance(){
    const code=this.footStation?.stop.code,home=this.commerceHome
    return this.onPlatform&&atEntrance(this.walker)?entrance(code,home&&home.code===code?home.site:undefined):undefined
  }
  beginCommerce(){const p=this.commerceEntrance;if(!p||this.commerce||!isSiteOpen(p.site,this.clockNow))return false;this.commerce={walk:new CommerceWalk(p.site,p.end),dispose(){}};return true}
  get commerceLift(){return this.ridingPublicLift?.choice}
  get commercialChoices(){const w=this.commerce?.walk;return w?publicChoices(publicLinks,w.site.id,w.x,w.z):[]}
  usePublicLink(key){
    const w=this.commerce?.walk,c=this.commercialChoices.find(p=>p.key===key)
    if(!w||!c||this.ridingPublicLift||this.walker?.paid!==false)return false
    const s=sites.find(s=>s.id===c.target.site);if(!s||!isSiteOpen(s,this.clockNow)||!canStand(s,c.target.at[0],c.target.at[1]))return false
    if(c.liftSeconds>0){this.ridingPublicLift={choice:c,arrive:this.clockNow+c.liftSeconds};return true}
    return this.completePublicLink(c)
  }
  tickPublicLift(){const ride=this.ridingPublicLift;if(ride&&this.clockNow>=ride.arrive){this.ridingPublicLift=undefined;this.completePublicLink(ride.choice)}}
  completePublicLink(c){
    const w=this.commerce?.walk,s=sites.find(s=>s.id===c.target.site);if(!s||!w)return false
    const n=new CommerceWalk(s,w.origin);[n.x,n.z]=c.target.at;n.look=w.look;n.pitch=w.pitch;n.travel=w.travel;n.clock=this.clockNow
    this.commerce={walk:n,dispose(){}};return true
  }
  get shibuyaFace(){return this.footStation&&shibuyaFaceAt(this.footStation.stop.name,this.course.line.code,this.course.dir)}
  get shibuyaOffset(){return this.shibuyaD-(this.walker?.d??0)}
  beginShibuya(target){
    const from=this.shibuyaFace,w=this.walker,st=this.footStation
    if(!this.onPlatform||!from||!w||!st||w.upper||!w.paid||this.shibuya||this.kanda||Math.abs(this.shibuyaOffset)>2.1)return false
    if(!shibuyaTargets(from).some(t=>JSON.stringify(t)===JSON.stringify(target)))return false
    this.shibuya=new ShibuyaTrip(from,target,{platforms:stationSurvey(st.stop)?.platforms??[],cells:this.shibuyaCells,ground:(x,z)=>terrain?.at(x,z)??null,
      onCross:entering=>this.crossGate(entering),label:()=>sign,exitLabel:()=>({ja:'',en:''}),light:'day'})
    if(target.kind==='exit')void unzip('/data/urban/-3_1.bin').then(b=>{this.shibuyaCells=JSON.parse(new TextDecoder().decode(b));if(this.shibuya)this.shibuya.cells=this.shibuyaCells})
    return true
  }
  beginComplex(target){
    const w=this.walker,st=this.footStation,c=this.complexes.complex
    if(!this.onPlatform||!w||!st||!c||this.shibuya||this.kanda||this.surface||this.facilities.active)return false
    return this.complexes.begin(target,w,{...ComplexControl.signs(net,c),onCross:(entering,line)=>this.crossGate(entering,c.plan.faces.find(f=>f.line===line)?.code??this.course.line.code),
      ground:groundOf((x,z)=>terrain?.at(x,z)??null,st.ground??0),light:'day'})
  }
  // RailWorld.walkPlatform (the runner's guided moves) and walkPlatformAxis (camera-free platform moves).
  walkPlatform(forward,across){
    if(this.commerce){if(this.ridingPublicLift)return false;this.commerce.walk.clock=this.clockNow;this.commerce.walk.move(forward,across);return false}
    if(this.shibuya){this.shibuya.move(forward);return false}
    if(this.complexTrip){this.complexTrip.move(forward);return false}
    assert.fail('platform moves go through walkPlatformAxis here')
  }
  walkPlatformAxis(along,lat){
    if(this.commerce||this.shibuya||this.complexTrip)return this.walkPlatform(along,lat)
    const w=this.walker,st=this.footStation
    if(!this.onPlatform||!w||!st)return false
    const nextX=w.x+lat
    assert.ok(!publicEnd(st.stop.code),'no Azabudai entrance on a spawn platform')
    if(this.commerceEntrance&&lat>0&&nextX>=w.stair.x+.96&&this.beginCommerce())return false
    w.move(along,lat)
    // RailWorld.getOn: a step toward the open doors from the boarding line would board the train.
    if(!w.upper&&lat*st.side<0&&nextX*st.side<=st.edge+.21)this.boarded=true
    return false
  }
  facePlatform(yaw){if(this.onPlatform)this.rot=yaw}
}

async function run(spawn){
  elements.clear()
  const world=current=new World(spawn)
  const ok=await runQaSpawn(spawn,{world,alive:()=>true,running:()=>true,view(){}})
  current=undefined
  return {ok,world,state:elements.get('qa-spawn-tag')?.dataset.state??''}
}
const angle=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))
/** The camera yaw of a guided or street view looks at `p` from `eye` (within `tol` rad). */
function faces(view,eye,delta,p,tol=.05){
  const d=view.walk.distance,a=view.walk.sample(d-delta),b=view.walk.sample(d+delta)
  return angle(Math.atan2(a.x-b.x,a.z-b.z)+view.look,Math.atan2(eye.x-p.x,eye.z-p.z))<tol
}
const covered=[]

for(const spawn of qaSpawns){
  test('runs to ready: '+spawn.id,{timeout:240000},async t=>{
    const {ok,world,state}=await run(spawn)
    t.diagnostic(state)
    assert.ok(ok,spawn.id+': '+state)
    assert.match(state,/^ready/,spawn.id)
    assert.equal(world.boarded,false,'never steps back onto the train')
    const last=spawn.steps.at(-1),w=world.walker
    // No spawn writes a fare: the IC balances are the game's starting ones, whatever the gates did.
    assert.equal(world.fares.ic,0);assert.equal(world.fares.cash,2000)
    switch(last.do){
      case 'stand':{
        const c=world.commerce.walk
        assert.equal(c.site.id,last.site);assert.deepEqual([c.x,c.z],[...last.at]);assert.ok(canStand(c.site,c.x,c.z))
        assert.equal(w.paid,false,'a commerce spawn stays outside the gates')
        break
      }
      case 'stair-landing':
        assert.ok(w.upper&&w.paid&&Math.abs(w.u-last.u)<.1&&w.permit===0&&world.crossings.length===0,spawn.id)
        assert.equal(world.rot,Math.PI);break
      case 'exit-walk':{
        const trip=world.complexTrip,e=trip.exit
        assert.equal(e.label,last.label);assert.equal(world.crossings.filter(x=>!x).length,1,'tapped out once at the platform gate')
        const walk=trip.inside.walk
        assert.equal(walk.paid,false)
        if(last.until==='corridor')assert.ok(Math.abs(walk.distance-walk.length*.45)<.07)
        if(last.until==='stair-foot'){
          const i=walk.path.indexOf('F:'+e.key),foot=walk.metres[i]
          assert.ok(Math.abs(walk.distance-Math.max(0,foot-1.2))<.07,`${walk.distance} vs foot ${foot}`)
          // Ahead of the spawn the walk climbs the exit stair to the street.
          assert.ok(walk.sample(walk.length).y>walk.sample(foot).y+1,'the exit stair rises from here')
          assert.equal(trip.inside.look,0,'facing along the walk, up the stair')
        }
        if(last.until==='top'){
          assert.ok(walk.end&&trip.phase==='inside'&&!trip.sealed)
          // F at the top would go out: once the street model is in, toStreet() accepts.
          const t0=performance.now();while(!trip.streetReady&&performance.now()-t0<60000)await new Promise(r=>setTimeout(r,20))
          assert.ok(trip.toStreet(),spawn.id+': toStreet from the top')
        }
        if(last.until==='prop'){
          const {scenePoints}=await import('../src/dev/qa-runner.ts')
          const v=trip.inside,eye=walk.sample(),ps=scenePoints(v.scene,n=>n==='prop:'+last.prop)
          const p=ps.sort((a,b)=>Math.hypot(a.x-eye.x,a.z-eye.z)-Math.hypot(b.x-eye.x,b.z-eye.z))[0]
          assert.ok(p,'the prop is drawn');assert.ok(Math.hypot(p.x-eye.x,p.z-eye.z)<4.5,'standing in front of it')
          assert.ok(faces(v,eye,.55,p),'facing the '+last.prop)
        }
        if(last.until==='street'){
          assert.equal(trip.phase,'street')
          if(last.face==='shops'){
            const {scenePoints}=await import('../src/dev/qa-runner.ts')
            const st=trip.street,eye=st.eye(),signs=scenePoints(st.scene,n=>n.startsWith('shop-sign:'))
            assert.ok(signs.length>0,'shopfronts drawn at this exit')
            const p=signs.sort((a,b)=>Math.hypot(a.x-eye.x,a.z-eye.z)-Math.hypot(b.x-eye.x,b.z-eye.z))[0]
            assert.ok(Math.hypot(p.x-eye.x,p.z-eye.z)<40,'a shop sign within 40 m (A10: the nearest drawn sign is about 27 m from the street walk)');assert.ok(faces(st,eye,1.2,p),'facing it')
            assert.ok(st.walk.distance<st.walk.length,'still on the street walk, short of the far exit')
          }
        }
        break
      }
      case 'shibuya-exit':
        assert.equal(world.shibuya.phase,'street');assert.equal(world.shibuya.inside.walk.paid,false);break
      case 'platform-end':{
        const st=world.footStation,c=world.course
        assert.ok(!w.upper&&w.paid,'on the platform, inside the gates')
        assert.ok(Math.abs(w.d-(last.end>0?w.apron.maxD:w.apron.minD))<.12&&Math.abs(w.x-st.side*(st.edge+last.lane))<.07,`${w.d} ${w.x}`)
        assert.equal(world.rot,last.end>0?0:Math.PI)
        if(spawn.id==='speed-board'){
          // The board (trackside.ts: on the left of the ridden track, 0.46 m face at 1.95 m, facing an approaching
          // train) stands ahead, readable from here, and no part of the station stands between.
          const b=tracksidePlan(c).boards.filter(q=>(q.d-w.d)*last.end>0).sort((p,q)=>Math.abs(p.d-w.d)-Math.abs(q.d-w.d))[0]
          assert.ok(b&&Math.abs(b.d-w.d)<20,`board ${b&&Math.abs(b.d-w.d).toFixed(1)} m ahead`)
          assert.equal(last.end,1,'the board face looks toward −d (toward an approaching train): read from lower d')
          const eye={d:w.d,x:w.x,y:stationStairSpec(c,st).floor+1.6},to={d:b.d-.05,x:-2.35,y:1.95}
          const m=L.capture(c,st)
          const hit=m.prims.find(p=>{let t0=0,t1=1
            for(const [k,lo,hi] of [['d',p.d0,p.d1],['x',p.x0,p.x1],['y',p.y0,p.y1]]){
              const o=eye[k],v=to[k]-eye[k]
              if(Math.abs(v)<1e-9){if(o<lo||o>hi)return false;continue}
              let a=(lo-o)/v,z=(hi-o)/v;if(a>z)[a,z]=[z,a];t0=Math.max(t0,a);t1=Math.min(t1,z);if(t0>t1)return false
            }
            return true})
          assert.equal(hit,undefined,`sight line blocked by ${hit?.tag} ${hit?.key}`)
        }
        break
      }
      case 'reader':{
        const st=world.footStation
        assert.ok(w.upper&&!w.paid&&w.atReader&&w.permit===0,'at the reader, outside the gate, not tapped')
        assert.equal(world.rot,Math.PI)
        // The practice machine (panel.ts `fare-machine`) is offered here: destination of this stop and direction.
        assert.equal(destination(st.stop.code,world.course.dir),'G08')
        assert.equal(world.ledger.ic,1000,'fare ledger IC as the game starts it')
        break
      }
      default:assert.fail(last.do)
    }
    covered.push(spawn.id)
  })
}

test('every spawn id was run to its final state headless',()=>{
  assert.deepEqual([...covered].sort(),qaSpawns.map(s=>s.id).sort())
})

test('ginza-fare-g09-g08 then plays the IC fare: top-up ¥1,000, tap in, ride to 新橋, tap out → ¥822',async()=>{
  // After the spawn, what the player does (each call is what a button or key does), to prove the
  // check QA makes is reachable from this spawn point without any written wallet state.
  const {world}=await run(qaSpawns.find(s=>s.id==='ginza-fare-g09-g08'))
  const w=world.walker
  assert.ok(world.fares.topUp(),'ticket machine top-up');assert.equal(world.fares.ic,1000);assert.equal(world.fares.cash,1000)
  assert.ok(w.tap());for(let i=0;i<40&&!w.paid;i++)w.move(-.12,0)
  assert.equal(w.paid,true,'tapped in');assert.deepEqual(world.fares.riding,{from:'G09',to:'G08',paper:false})
  // Off at 新橋 G08 (same direction), through its gate.
  const g08=world.course.stations.find(s=>s.stop.code==='G08');world.footStation=g08
  assert.ok(world.crossGate(false));assert.equal(world.fares.ic,1000-icFare);assert.equal(world.fares.ic,822)
})

test('the closed works area of the west plaza cannot be walked into',async()=>{
  const {world}=await run(qaSpawns.find(s=>s.id==='shinjuku-west-closed-edge'))
  const c=world.commerce.walk,{westPlaza}=await import('../src/shinjuku-commerce/west-footprint.ts')
  const edge=Math.min(...westPlaza.closed[0].map(p=>p[0]))
  for(let i=0;i<60;i++)c.move(.3,0)
  assert.ok(c.x<edge,`stopped at x ${c.x.toFixed(2)} before the closed edge ${edge}`)
  assert.ok(!canStand(c.site,edge+3,-60),'inside the closed block is not floor')
})
