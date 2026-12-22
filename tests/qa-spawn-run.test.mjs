import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'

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
const {publicLinks}=await import('../src/commerce/links.ts')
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
const {StationArea}=await import('../src/station-access/area/control.ts')
const {AREA}=await import('../src/station-access/area/plan.ts')
const {handBuilt}=await import('../src/station-access/complex-plan.ts')
const {boardingState,doorLine}=await import('../src/station-access/boarding.ts')
const {areaTapIn,areaPath,floorAhead,openYaw,yawAlong,OPEN_AHEAD}=await import('../src/dev/qa-area.ts')
const {descend,laneTo,platformTo}=await import('../src/dev/qa-walk.ts')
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
  // RailWorld's free-walk station area (p50): handed over at the platform stair top.
  area;areaOpen=false;pendingTransfer
  get inArea(){return this.areaOpen&&!!this.area}
  get areaReady(){
    const st=this.footStation,c=this.complexes.complex
    if(!st||!c||!this.complexes.face||handBuilt.has(st.stop.name)||c.plan.station!==st.stop.name)return false
    if(endAt(st.stop.code,this.course.line.code)||publicEnd(st.stop.code)||entrance(st.stop.code)||(st.stop.code==='E11'&&st.stop.name==='蔵前'))return false
    return this.onPlatform&&!this.shibuya&&!this.kanda&&!this.commerce&&!this.complexTrip&&!this.surface
  }
  enterArea(start){
    const c=this.complexes.complex,st=this.footStation
    if(this.area&&this.area.complex===c)this.area.enter(start)
    else this.area=new StationArea(c,{signs:{...ComplexControl.areaSigns(net,c),code:()=>'G'},light:'day',ground:groundOf((x,z)=>terrain?.at(x,z)??null,st.ground??0),
      cross:(enter,line)=>this.crossGate(enter,c.plan.faces.find(f=>f.line===line)?.code??this.course.line.code),
      street:e=>this.complexes.streetModel(e,c,q=>{const t=this.area?.plan.exitTops[q.key];return t?[t.ux,t.uz]:c.inward.get(q.key)??[1,0]}),
      station:{ja:st.stop.name,en:st.stop.name,zh:st.stop.name},line:l=>({ja:l,en:l,zh:l})},start,{passage:this.walker?.publicTrail[0]?this.complexes.originFace?.line:undefined})
    this.areaOpen=true;return true
  }
  areaWalk(forward,across){
    const out=this.area.move(forward,across);this.area.tick()
    if(out?.kind==='platform'){if(out.face!==this.complexes.face){this.pendingTransfer=out;return}const w=this.walker;w.upper=true;w.paid=true;w.permit=0;w.d=w.top-.6;w.x=w.stair.x;this.areaOpen=false}
    if(out?.kind==='passage')this.areaOpen=false
  }
  get complexTrip(){return this.complexes.trip}
  frames=0
  frame(){this.frames++;this.clockNow+=.25;this.tickPublicLift();this.shibuya?.tick(.25);this.complexTrip?.tick(.25);if(this.inArea)this.area.tick()}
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
    if(this.inArea){this.areaWalk(forward,across);return false}
    assert.fail('platform moves go through walkPlatformAxis here')
  }
  walkPlatformAxis(along,lat){
    if(this.commerce||this.shibuya||this.complexTrip||this.inArea)return this.walkPlatform(along,lat)
    const w=this.walker,st=this.footStation
    if(!this.onPlatform||!w||!st)return false
    const nextX=w.x+lat
    assert.ok(!publicEnd(st.stop.code),'no Azabudai entrance on a spawn platform')
    if(this.commerceEntrance&&lat>0&&nextX>=w.stair.x+.96&&this.beginCommerce())return false
    const wasU=w.upper?w.u:-Infinity
    w.move(along,lat)
    // RailWorld.walkPlatform: at the top of the platform stair the station area takes over.
    if(w.upper&&w.paid&&!w.inPassage&&w.u>=0&&wasU<0&&this.areaReady&&this.enterArea({face:this.complexes.face}))return false
    // RailWorld.getOn: a step toward the open doors from the boarding line would board the train.
    if(!w.upper&&lat*st.side<0&&nextX*st.side<=st.edge+.21)this.boarded=true
    return false
  }
  facePlatform(yaw){if(this.onPlatform)this.rot=yaw}
  // RailWorld.boarding / getOn / skipToApproach. The stand-in's train is berthed at the stop with its doors open
  // (no simulation), so the boarding test is the real one (station-access/boarding.ts) on a berthed train.
  timedRun;skips=0
  skipToApproach(){const w=this.walker;if(!w||w.upper||!w.paid)return false;this.skips++;return false}
  get boarding(){
    const w=this.walker,st=this.footStation,t=this.train,c=this.course
    if(!this.onPlatform||!w||!st||this.inArea)return
    return boardingState({walker:w,platform:st,sim:{currentIndex:this.sim.current.index,position:this.sim.position,phase:'open',speed:0,doors:1,currentSide:this.sim.current.side,dwell:20},
      train:{halfTrain:c.halfTrain,carLength:t.length,cars:t.cars.length,doorPositions:i=>t.doorPositions(i),doorWidth:c.line.train.doorWidth}})
  }
  getOn(){
    const w=this.walker,st=this.footStation,t=this.train
    if(this.absent||!this.onPlatform||!w||!st||this.boarding?.why!=='ok')return false
    this.car=Math.floor((this.sim.position+this.course.halfTrain-w.d)/t.length)
    this.walker=undefined;this.footStation=undefined;this.area=undefined;this.areaOpen=false;this.mode='passenger';this.riding=true
    return true
  }
}

async function run(spawn,host={}){
  elements.clear()
  const world=current=new World(spawn)
  const ok=await runQaSpawn(spawn,{world,alive:()=>true,running:()=>true,view(){},...host})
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
/** Every instance of the meshes named `name`: world position and yaw (deduplicated over a model's parts). */
function instances(scene,name){
  const out=[],m=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),k=new T.Vector3()
  scene.updateMatrixWorld(true)
  scene.traverse(o=>{if(!o.isInstancedMesh||o.name!==name)return
    for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);m.premultiply(o.matrixWorld).decompose(p,q,k)
      if(!out.some(v=>Math.hypot(v.x-p.x,v.z-p.z)<.05&&Math.abs(v.y-p.y)<.05))out.push({x:p.x,y:p.y,z:p.z,yaw:new T.Euler().setFromQuaternion(q,'YXZ').y})}})
  return out
}

for(const spawn of qaSpawns){
  test('runs to ready: '+spawn.id,{timeout:240000},async t=>{
    const {ok,world,state}=await run(spawn)
    t.diagnostic(state+' · '+world.frames+' frames')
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
        if(last.offers){
          // p52: standing in the link's F zone, facing through it (the HUD button reads its label).
          const l=publicLinks.find(q=>q.id===last.offers.split(':')[0]),t=last.offers.endsWith(':out')?l.from:l.to
          assert.ok(world.commercialChoices.some(q=>q.key===last.offers),spawn.id+' offers '+last.offers)
          assert.ok(-Math.sin(c.look)*(t.at[0]-c.x)-Math.cos(c.look)*(t.at[1]-c.z)>0,spawn.id+' faces the threshold')
        }
        break
      }
      case 'stair-landing':
        assert.ok(w.upper&&w.paid&&Math.abs(w.u-last.u)<.1&&w.permit===0&&world.crossings.length===0,spawn.id)
        assert.equal(world.rot,Math.PI);break
      case 'area-enter':{
        // The free-walk station area (p50): handed over at the stair top; the camera faces what the spawn names.
        assert.ok(world.inArea,'in the station area');const a=world.area,aw=a.walker,line=world.complexes.originFace.line
        const yaw=a.view.yaw,fwd={x:-Math.sin(yaw),z:-Math.cos(yaw)}
        if(last.toward==='concourse'){
          assert.ok(aw.paid&&world.crossings.length===0,'inside the gates, no gate crossed');assert.equal(aw.permit,0)
          const t=a.plan.stairTops[world.complexes.face];assert.ok(Math.hypot(aw.x-t.x,aw.z-t.z)<1,'on the stair-top landing')
          // p53: along the way in as far as the landing sees it (ginza-free-paid faced a wall 1.3 m off, straight at K).
          const face=world.complexes.face,path=areaPath(a.plan,'L:S:'+face,'K:'+line,['paid'])??areaPath(a.plan,'S:'+face,'K:'+line,['paid'])
          const along=yawAlong(a,path);assert.ok(along!==undefined,'a point of the way in is in sight')
          assert.ok(angle(yaw,openYaw(a,along))<1e-9,'facing along the way into the paid concourse')
          // (Not simply toward K: at 銀座 the 銀座線 landing reaches its paid concourse through a doorway pair, K is 130 m off.)
          const t2=a.plan.stairTops[face];assert.ok(fwd.x*-t2.ux+fwd.z*-t2.uz>-.2,'not back down the platform stair')
        }else if(last.toward==='gate'){
          // p53: the line's own gate, 2.3 m ahead in a lane, from the paid side, not tapped (through any doorway pair).
          const g=a.plan.gates.find(q=>q.line===line),lane=(AREA.pedestals[0]+AREA.pedestals[1])/2,px=-g.uz,pz=g.ux
          assert.ok(aw.paid&&aw.permit===0&&world.crossings.length===0,'inside the gates, no gate crossed, no tap')
          const along=(aw.x-g.x)*g.ux+(aw.z-g.z)*g.uz,lat=(aw.x-g.x)*px+(aw.z-g.z)*pz
          assert.ok(Math.abs(along+2.3)<.2&&Math.abs(lat-lane)<.2,`${along.toFixed(2)} m along, ${lat.toFixed(2)} m across the ${line} gate`)
          assert.ok(Math.abs(aw.y-g.y)<.3,'on the gate floor');assert.ok(fwd.x*g.ux+fwd.z*g.uz>.95,'facing through the gate')
          assert.equal(aw.atReader,undefined,'short of its reader: X there taps, W walks up to the gate line')
          // p55 (ginza-free-m QA: exit B4's stair rising through the passage doorway's wall at 1 o'clock, 11 m off): no
          // stair treads (flightBoxes, colour 0xb9b6ad) hit by a fan of rays from the eye within 20 m. Geometry only.
          {const sc=a.view.scene,ray=new T.Raycaster(),o=new T.Vector3(aw.x,aw.y+1.64,aw.z),seen=[];ray.far=20;sc.updateMatrixWorld(true)
            for(let d=-60;d<=60;d+=3)for(let p=-24;p<=33;p+=3){const t=yaw-d*Math.PI/180,q=p*Math.PI/180
              ray.set(o,new T.Vector3(-Math.sin(t)*Math.cos(q),Math.sin(q),-Math.cos(t)*Math.cos(q)))
              const h=ray.intersectObjects(sc.children,true).find(h=>h.object.isMesh&&h.object.visible);if(h?.object.userData.color===0xb9b6ad)seen.push(d+'° '+h.distance.toFixed(1)+' m')}
            assert.deepEqual(seen,[],'stair treads in sight from the gate pose')}
        }else if(last.toward==='mezzanine'){
          // p53: the line's own paid mezzanine below the gate floor, short of its doorway up, facing it.
          const g=a.plan.gates.find(q=>q.line===line),top=a.plan.stairTops[world.complexes.face]
          assert.ok(aw.paid&&world.crossings.length===0,'inside the gates');assert.ok(Math.abs(aw.y-top.y)<.3&&g.y-aw.y>=2,`on the mezzanine (${aw.floor}), below the gate floor`)
          const d=a.plan.portals.filter(p=>p.zone==='paid'&&Math.abs(p.y-aw.y)<.3).sort((p,q)=>Math.hypot(p.x-aw.x,p.z-aw.z)-Math.hypot(q.x-aw.x,q.z-aw.z))[0]
          assert.ok(d&&Math.hypot(d.x-aw.x,d.z-aw.z)<6,'its doorway up is a few metres ahead');assert.ok(fwd.x*(d.x-aw.x)+fwd.z*(d.z-aw.z)>0,'facing it')
        }else{
          assert.ok(!aw.paid,'outside the gates');assert.deepEqual(world.crossings,[false],'tapped out once')
          const U=a.plan.nodes['U:'+line],K=a.plan.nodes['K:'+line];assert.ok(Math.hypot(aw.x-U.x,aw.z-U.z)<.3,'at the unpaid concourse node')
          assert.ok(angle(yaw,openYaw(a,Math.atan2(-(U.x-K.x),-(U.z-K.z))))<1e-9,'facing away from the gate')
        }
        break
      }
      case 'exit-walk':{
        if(world.inArea){
          // The free-walk station area (p50): the walker went out through its gate once and along the area's corridors.
          const a=world.area,c=a.complex,e=c.plan.exits.find(x=>x.label===last.label),aw=a.walker,t=a.plan.exitTops[e.key]
          assert.ok(e,'exit '+last.label);assert.deepEqual(world.crossings,[false],'tapped out once at the platform gate')
          if(last.until==='street'){
            assert.ok(a.onStreet,'out on the street');assert.equal(a.street.exit,e.key)
            if(last.face==='shops'){
              const {scenePoints}=await import('../src/dev/qa-runner.ts')
              const st=a.street.view,eye=st.eye(),signs=scenePoints(st.scene,n=>n.startsWith('shop-sign:'))
              assert.ok(signs.length>0,'shopfronts drawn at this exit')
              const p=signs.sort((a,b)=>Math.hypot(a.x-eye.x,a.z-eye.z)-Math.hypot(b.x-eye.x,b.z-eye.z))[0]
              assert.ok(Math.hypot(p.x-eye.x,p.z-eye.z)<40,'a shop sign within 40 m');assert.ok(faces(st,eye,1.2,p),'facing it')
              assert.ok(st.walk.distance<st.walk.length,'still on the street walk, short of the far exit')
            }
            break
          }
          assert.equal(aw.paid,false)
          if(last.until==='top'){
            assert.ok(Math.hypot(aw.x-t.x,aw.z-t.z)<AREA.stairHalf+.3&&Math.abs(aw.y-t.y)<1,'just below the exit top')
            // Walking on goes out once the street model is in.
            const t0=performance.now();for(;!a.onStreet&&performance.now()-t0<60000;){world.walkPlatform(.05,0);await new Promise(r=>setTimeout(r,20))}
            assert.ok(a.onStreet,spawn.id+': out onto the street from the top')
          }
          if(last.until==='stair-foot'){
            const F=a.plan.nodes['F:'+e.key],E=a.plan.nodes['E:'+e.key],d=Math.hypot(aw.x-F.x,aw.z-F.z)
            assert.ok(d>.9&&d<1.6,`${d.toFixed(2)} m from the stair foot`)
            const yaw=a.view.yaw,fwd={x:-Math.sin(yaw),z:-Math.cos(yaw)},l=Math.hypot(E.x-F.x,E.z-F.z)
            assert.ok((fwd.x*(E.x-F.x)+fwd.z*(E.z-F.z))/l>.99,'facing up the stair');assert.ok(E.y>F.y+1,'the exit stair rises from here')
          }
          if(last.until==='prop'){
            const {scenePoints}=await import('../src/dev/qa-runner.ts')
            const ps=scenePoints(a.view.scene,n=>n==='prop:'+last.prop),eye={x:aw.x,z:aw.z}
            const p=ps.sort((a,b)=>Math.hypot(a.x-eye.x,a.z-eye.z)-Math.hypot(b.x-eye.x,b.z-eye.z))[0]
            assert.ok(p,'the prop is drawn');assert.ok(Math.hypot(p.x-eye.x,p.z-eye.z)<4.5,'standing in front of it')
            const yaw=a.view.yaw;assert.ok(angle(yaw,Math.atan2(-(p.x-eye.x),-(p.z-eye.z)))<.05,'facing the '+last.prop)
            if(last.prop==='concourse-aed'){
              // p48 QA (ginza-gate-props): ready in front of the AED cabinet by the gates, the cabinet's front toward the
              // walker (on the corridor wall, not behind it), and the gate it serves with its departure displays.
              const q=instances(a.view.scene,'prop:'+last.prop).sort((u,v)=>Math.hypot(u.x-eye.x,u.z-eye.z)-Math.hypot(v.x-eye.x,v.z-eye.z))[0]
              const d=Math.hypot(q.x-eye.x,q.z-eye.z);assert.ok(d<=3.4,`${d.toFixed(2)} m from the AED`)
              assert.ok((Math.sin(q.yaw)*(eye.x-q.x)+Math.cos(q.yaw)*(eye.z-q.z))/d>.3,'the AED faces the walker')
              assert.ok(Math.abs(q.y-1.25-aw.y)<.05,'the cabinet at its height over this floor (not floating)')
              const g=a.plan.gates.find(x=>x.line===world.complexes.originFace.line),{GATE_REACH}=await import('../src/station-access/concourse-props.ts')
              assert.ok(Math.hypot(q.x-g.x,q.z-g.z)<=GATE_REACH,'the AED within reach of the gate the walker came out through')
              const ds=instances(a.view.scene,'prop:concourse-display').filter(v=>Math.hypot(v.x-g.x,v.z-g.z)<=GATE_REACH)
              for(const side of [-1,1])assert.ok(ds.some(v=>((v.x-g.x)*g.ux+(v.z-g.z)*g.uz)*side>=1),'a departure display '+(side<0?'before':'past')+' the gate')
            }
          }
          if(last.until==='corridor')assert.ok(aw.travel>5,'part-way along the corridor')
          break
        }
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
        if(world.inArea){const aw=world.area.walker;assert.ok(!aw.paid&&aw.atReader&&aw.permit===0,'at the reader, outside the gate, not tapped')}
        else{assert.ok(w.upper&&!w.paid&&w.atReader&&w.permit===0,'at the reader, outside the gate, not tapped');assert.equal(world.rot,Math.PI)}
        // The practice machine (panel.ts `fare-machine`) is offered here: destination of this stop and direction.
        assert.equal(destination(st.stop.code,world.course.dir),'G08')
        assert.equal(world.ledger.ic,1000,'fare ledger IC as the game starts it')
        break
      }
      case 'board-door':{
        // On the platform inside the gates (never through a gate), in front of a door within reach, facing the track:
        // the boarding test says G boards here (the stand-in's train is berthed with its doors open).
        const st=world.footStation
        assert.ok(!w.upper&&w.paid&&world.crossings.length===0,'on the platform, inside the gates')
        assert.equal(world.skips,0,'the spawn never skips time')
        const b=world.boarding;assert.equal(b.why,'ok',JSON.stringify(b));assert.ok(b.inFront&&b.toEdge===0)
        assert.ok(Math.abs(w.x-st.side*(st.edge+last.lane))<.07,'at the boarding lane')
        assert.equal(world.rot,st.side*Math.PI/2,'facing the track')
        break
      }
      default:assert.fail(last.do)
    }
    // p53: a spawn left in the station area faces at least 1.5 m of floor (not a wall at arm's length), except one that
    // faces a wall prop on purpose (it stands 2.5 m from it).
    if(world.inArea&&!world.area.onStreet&&!(last.do==='exit-walk'&&last.until==='prop')){
      const ahead=floorAhead(world.area,world.area.view.yaw,OPEN_AHEAD);t.diagnostic('floor ahead '+ahead.toFixed(1)+' m')
      assert.ok(ahead>=OPEN_AHEAD-1e-9,`${spawn.id}: a wall ${ahead.toFixed(1)} m ahead`)
    }
    covered.push(spawn.id)
  })
}

// p52: from each of the four Shinagawa vertical-move spawns, what the player then does — F at the threshold,
// (for a stair or the escalator) W along the flight to its far end, F again — lands one storey away.
const shinagawaMoves={
  'shinagawa-takanawa-stair-top':{then:'shinagawa-takanawa-stair-west-foot:out',site:'shinagawa-takanawa-street',down:true},
  'shinagawa-takanawa-lift':{site:'shinagawa-takanawa-street',down:true},
  'shinagawa-konan-stair-top':{then:'shinagawa-konan-stair-foot:out',site:'shinagawa-konan-street',down:true},
  'shinagawa-konan-escalator':{then:'shinagawa-konan-escalator-top:out',site:'shinagawa-east-west-2f',down:false},
}
for(const [id,m] of Object.entries(shinagawaMoves))test('p52 '+id+': F (and W along the flight, F) lands on the expected level',async()=>{
  const spawn=qaSpawns.find(s=>s.id===id),{ok,world,state}=await run(spawn);assert.ok(ok,state)
  const key=spawn.steps.at(-1).offers,start=world.commerce.walk.elevation
  assert.ok(world.usePublicLink(key),key)
  const lift=world.commerceLift
  if(lift){assert.ok(lift.liftSeconds>0);world.clockNow+=lift.liftSeconds;world.tickPublicLift()}
  if(m.then){
    const l=publicLinks.find(q=>q.id===m.then.split(':')[0]),goal=l.from.at
    let w=world.commerce.walk;assert.equal(w.site.id,l.from.site,'on the flight')
    for(let i=0;i<300&&!world.commercialChoices.some(c=>c.key===m.then);i++){w.look=Math.atan2(w.x-goal[0],w.z-goal[1]);world.walkPlatform(.2,0)}
    assert.ok(world.commercialChoices.some(c=>c.key===m.then),'walked to the far end: '+m.then+' offered')
    assert.ok(world.usePublicLink(m.then),m.then)
  }
  const end=world.commerce.walk
  assert.equal(end.site.id,m.site);assert.ok(canStand(end.site,end.x,end.z))
  const dy=end.elevation-start
  if(m.down)assert.ok(dy<-5.5,id+' one storey down: '+dy.toFixed(2));else assert.ok(dy>5.5&&Math.abs(end.elevation)<.05,id+' up on the 2F floor: '+dy.toFixed(2))
  assert.equal(world.walker.paid,false,'still outside the gates');assert.equal(world.fares.ic,0)
})

// p52: at 銀座 (one paid area, each line's own surveyed 中央改札 gate), a player who comes up any platform stair of any line
// into the free-walk area walks to that line's gate, is stopped at the gate line until they tap at its reader, and with
// the tap walks out onto the unpaid side: once through, past that line's own gate, with the fare check of that line.
for(const [line,stop] of [['G','G09'],['M','M16'],['H','H09']])for(const dir of [1,-1])test(`銀座 free-walk area: up the ${line} (${dir>0?'+':'−'}) stair, the ${line} gate stops the walker until a tap, then lets it out`,{timeout:240000},async()=>{
  const {areaPath,follow,walkTo}=await import('../src/dev/qa-area.ts')
  const {world,state}=await run({id:'ginza-tap-'+line+dir,title:'',shows:'',entry:{kind:'ride',line,stop,dir},steps:[{do:'alight',near:'stair'},{do:'area-enter',toward:'concourse'}]})
  assert.match(state,/^ready/);assert.ok(world.inArea,'in the station area')
  const codes=[],cross=world.crossGate.bind(world);world.crossGate=(enter,code,name)=>{codes.push(code);return cross(enter,code,name)}
  const drive=g=>{let r=g.next(),n=0;while(!r.done){world.frame();r=g.next();assert.ok(++n<20000,'driver runs away')}return r.value}
  const m={get area(){return world.inArea?world.area:undefined},walk:f=>{world.walkPlatform(f,0)}}
  const a=world.area,plan=a.plan,face=world.complexes.face,g=plan.gates.find(q=>q.line===line)
  assert.equal(plan.stairTops[face].line,line)
  const path=areaPath(plan,'L:S:'+face,'K:'+line,['paid'])
  assert.ok(path,'a way inside the gates from the stair top to the '+line+' concourse')
  assert.ok(drive(walkTo(m,path[0].x,path[0].z,.3))&&drive(follow(m,path)),'walked to the '+line+' paid concourse');assert.ok(world.area.walker.paid)
  const lane=(AREA.pedestals[0]+AREA.pedestals[1])/2,px=-g.uz,pz=g.ux,at=k=>[g.x+g.ux*k+px*lane,g.z+g.uz*k+pz*lane]
  assert.ok(drive(walkTo(m,...at(-2.3))),'up to the gate lane')
  // No tap: the gate line holds.
  drive(walkTo(m,...at(2.3)));const w=world.area.walker
  assert.ok(w.paid,'still inside the gates');assert.equal(w.notice,'tap');assert.deepEqual(world.crossings,[],'no gate crossed')
  assert.equal(w.atReader?.line,line,'at the '+line+' reader');assert.ok(w.tap(),'tap')
  assert.ok(drive(walkTo(m,...at(2.3))),'through the gate');assert.equal(world.area.walker,w)
  assert.ok(!w.paid,'outside the gates');assert.deepEqual(world.crossings,[false],'tapped out once');assert.deepEqual(codes,[line],'through the '+line+' gate')
  const U=plan.nodes['U:'+line];assert.ok(drive(walkTo(m,U.x,U.z,.2)),'on to the '+line+' unpaid concourse')
})

test('every spawn id was run to its final state headless',()=>{
  assert.deepEqual([...covered].sort(),qaSpawns.map(s=>s.id).sort())
})

test('ginza-fare-g09-g08 then plays the IC fare: top-up ¥1,000, tap in, ride to 新橋, tap out → ¥822',async()=>{
  // After the spawn, what the player does (each call is what a button or key does), to prove the
  // check QA makes is reachable from this spawn point without any written wallet state.
  const {world}=await run(qaSpawns.find(s=>s.id==='ginza-fare-g09-g08'))
  const area=world.inArea,w=area?world.area.walker:world.walker,g=area?world.area.plan.gates.find(q=>q.line===world.complexes.originFace.line):undefined
  assert.ok(world.fares.topUp(),'ticket machine top-up');assert.equal(world.fares.ic,1000);assert.equal(world.fares.cash,1000)
  assert.ok(w.tap());for(let i=0;i<40&&!w.paid;i++)area?w.move(-g.ux*.12,-g.uz*.12):w.move(-.12,0)
  assert.equal(w.paid,true,'tapped in');assert.deepEqual(world.fares.riding,{from:'G09',to:'G08',paper:false})
  // Off at 新橋 G08 (same direction), through its gate.
  const g08=world.course.stations.find(s=>s.stop.code==='G08');world.footStation=g08
  assert.ok(world.crossGate(false));assert.equal(world.fares.ic,1000-icFare);assert.equal(world.fares.ic,822)
})

test('a pause the game makes after a frame hitch does not hold a spawn; a player pause is waited out and shown',{timeout:120000},async()=>{
  // Game.frame pauses itself when a frame takes over 2 s (SwiftShader, while a big scene is built). The runner
  // waited through every pause, so a spawn could sit at "exit-walk …" for ever (p48 QA: ikebukuro-exit-14 at 12 m).
  const spawn=qaSpawns.find(s=>s.id==='ikebukuro-exit-14')
  let fired=false,stage='on',resumed=0
  const hitch={running:()=>{if(!fired&&current.frames>=10){fired=true;stage='pause'}return stage==='on'},
    resumeAfterHitch:()=>{if(stage!=='pause')return false;stage='on';resumed++;return true}}
  const a=await run(spawn,hitch)
  assert.ok(fired,'the hitch happened during the spawn');assert.ok(a.ok,a.state);assert.match(a.state,/^ready/)
  assert.equal(resumed,1,'resumed once, after the hitch');assert.deepEqual(a.world.crossings,[false],'still tapped out once at the gate')
  // The player's own pause (Esc) is not resumed by the runner: the tag says the game is paused; after it the spawn goes on.
  let seen='',left=false
  const own={running:()=>{const f=current.frames,p=f>=8&&f<108;if(p&&f>8)seen||=elements.get('qa-spawn-tag')?.textContent??'';if(f>=108)left=true;return !p},resumeAfterHitch:()=>false}
  const b=await run(spawn,own)
  assert.ok(left,'the pause was waited out');assert.ok(b.ok,b.state);assert.match(b.state,/^ready/)
  assert.match(seen,/game paused: resume to go on/)
  // While walking, the tag shows how far the walk has come (so a slow walk reads as moving).
  assert.equal(typeof elements.get('qa-spawn-tag').dataset.progress,'string')
  // p53: a hitch pause on the frame right after ready (the built scene's first frames) is resumed too, then the runner
  // settles (src/dev/qa-runner.ts QA_SETTLE); the spawn's end state is untouched.
  let late=false,lateResumed=0,lateStage='on'
  const after={running:()=>{if(!late&&/^ready/.test(elements.get('qa-spawn-tag')?.dataset.state??'')){late=true;lateStage='pause'}return lateStage==='on'},
    resumeAfterHitch:()=>{if(lateStage!=='pause')return false;lateStage='on';lateResumed++;return true}}
  const c=await run(qaSpawns.find(s=>s.id==='ginza-board-door'),after)
  assert.ok(late,'the hitch came after ready');assert.ok(c.ok,c.state);assert.match(c.state,/^ready/)
  assert.equal(lateResumed,1,'resumed after ready');assert.equal(lateStage,'on');assert.equal(elements.get('qa-spawn-tag').dataset.settled,'settled')
})

test('the G09 → G08 fare journey in node: top-up, tap in, down to a door, G boards, 新橋 tap out → IC ¥822',async()=>{
  // From ginza-fare-g09-g08's end (at the reader outside the gates), each call is what a button or key does: the
  // 券売機 IC チャージ button, then X at the reader and W through the gate (the same area drivers the spawns use), down
  // the platform stair, along to a door at the boarding lane, G (getOn, the real boarding test on a berthed train),
  // and off at 新橋 (G08) through its gate. The fare is the practice wallet's own (fares.ts); nothing is written.
  const {world}=await run(qaSpawns.find(s=>s.id==='ginza-fare-g09-g08'))
  const drive=g=>{let r=g.next(),n=0;while(!r.done){world.frame();r=g.next();assert.ok(++n<20000,'driver runs away')}return r.value}
  const platform={get walker(){return world.walker},move:(a,l)=>world.walkPlatformAxis(a,l),tap:()=>!!world.walker?.tap()}
  const areaMover={get area(){return world.inArea?world.area:undefined},walk:f=>{world.walkPlatform(f,0)}}
  assert.ok(world.fares.topUp(),'券売機 → IC チャージ');assert.equal(world.fares.ic,1000);assert.equal(world.fares.cash,1000)
  if(world.inArea)assert.ok(drive(areaTapIn(areaMover,world.complexes.originFace.line,world.complexes.face)),'tap in and down the stair')
  else{const w=world.walker;assert.ok(w.tap());for(let i=0;i<40&&!w.paid;i++)world.walkPlatformAxis(-.12,0)}
  assert.deepEqual(world.fares.riding,{from:'G09',to:'G08',paper:false},'tapped in on the practice IC')
  assert.ok(drive(descend(platform)),'down onto the platform');assert.ok(!world.walker.upper&&world.walker.paid)
  // To the door nearest the stair foot, 0.4 m from the edge (where the HUD hint says 「ここで乗車できます（G）」).
  const c=world.course,st=world.footStation,t=world.train,stair=stationStairSpec(c,st)
  const doorsAt=(p)=>doorLine({halfTrain:c.halfTrain,carLength:t.length,cars:t.cars.length,doorPositions:i=>t.doorPositions(i),doorWidth:c.line.train.doorWidth},p.d)
    .filter(q=>Math.abs(q.d-p.d)<=p.half-.3&&q.d<stationStairSpec(c,p).d-.6).sort((a,b)=>Math.abs(a.d-stair.d)-Math.abs(b.d-stair.d))
  const door=doorsAt(st)[0]
  assert.ok(drive(platformTo(platform,door.d,world.walker.x)));assert.ok(drive(laneTo(platform,door.d,st.side*(st.edge+.4))))
  assert.equal(world.boarding.why,'ok');assert.equal(world.boarded,false)
  assert.ok(world.getOn(),'G boards');assert.ok(world.riding&&!world.walker)
  // 新橋 (the next stop this way), off at a door short of its stair, out through its gate.
  const g08=c.stations.find(s=>s.stop.code==='G08');assert.equal(g08.index,st.index+1);world.sim={current:g08,position:g08.d}
  const off=doorsAt(g08)[0];world.passengerChoice(off.car);assert.ok(world.getOff(off.z),'off at 新橋')
  assert.ok(world.crossGate(false),'tap out at 新橋')
  assert.equal(world.fares.ic,1000-icFare);assert.equal(world.fares.ic,822);assert.equal(world.fares.cash,1000);assert.equal(world.fares.riding,undefined)
})

test('p54 to-gate (the 0 key) at 新橋: off the G09 → G08 practice ride, up to 2.3 m before the G gate, still paid, nothing tapped; then W, X, W → IC ¥822',{timeout:240000},async()=>{
  // The same journey as above, but off at 新橋 at the door farthest from its stair (Gemini's real-Chrome QA got this far
  // and could not find the way up the 新橋 stair to the reader). Then the helper, then what QA does at the gate.
  const {runQaToGate}=await import('../src/dev/qa-runner.ts')
  const {walkTo,follow}=await import('../src/dev/qa-area.ts')
  const {world}=await run(qaSpawns.find(s=>s.id==='ginza-fare-g09-g08'))
  const drive=g=>{let r=g.next(),n=0;while(!r.done){world.frame();r=g.next();assert.ok(++n<20000,'driver runs away')}return r.value}
  const platform={get walker(){return world.walker},move:(a,l)=>world.walkPlatformAxis(a,l),tap:()=>!!world.walker?.tap()}
  const m={get area(){return world.inArea?world.area:undefined},walk:f=>{world.walkPlatform(f,0)}}
  assert.ok(world.fares.topUp())
  if(world.inArea)assert.ok(drive(areaTapIn(m,world.complexes.originFace.line,world.complexes.face)),'tap in and down the stair')
  else{const w=world.walker;assert.ok(w.tap());for(let i=0;i<40&&!w.paid;i++)world.walkPlatformAxis(-.12,0)}
  assert.ok(drive(descend(platform)))
  const c=world.course,st=world.footStation,t=world.train,stair=stationStairSpec(c,st)
  const doorsAt=p=>doorLine({halfTrain:c.halfTrain,carLength:t.length,cars:t.cars.length,doorPositions:i=>t.doorPositions(i),doorWidth:c.line.train.doorWidth},p.d)
    .filter(q=>Math.abs(q.d-p.d)<=p.half-.3).sort((a,b)=>Math.abs(a.d-stationStairSpec(c,p).d)-Math.abs(b.d-stationStairSpec(c,p).d))
  const door=doorsAt(st).filter(q=>q.d<stair.d-.6)[0]
  assert.ok(drive(platformTo(platform,door.d,world.walker.x)));assert.ok(drive(laneTo(platform,door.d,st.side*(st.edge+.4))))
  assert.ok(world.getOn(),'G boards at 銀座')
  const g08=c.stations.find(s=>s.stop.code==='G08');world.sim={current:g08,position:g08.d}
  const off=doorsAt(g08).at(-1);world.passengerChoice(off.car);assert.ok(world.getOff(off.z),'off at 新橋, the door farthest from the stair')
  assert.ok(off.d>world.walker.top,'that door is past the stair top: the helper has to walk round the stair')
  const held={from:'G09',to:'G08',paper:false},crossed=[...world.crossings]
  const helper=async()=>{current=world;try{return await runQaToGate({world,alive:()=>true,running:()=>true,view(){}})}finally{current=undefined}}
  const tag=()=>elements.get('qa-spawn-tag').dataset
  const atGate=()=>{
    assert.ok(world.inArea,'in the 新橋 station area');const a=world.area,aw=a.walker,line=world.complexes.originFace.line
    assert.equal(a.plan.station,'新橋');assert.equal(line,'G')
    const g=a.plan.gates.find(q=>q.line===line),lane=(AREA.pedestals[0]+AREA.pedestals[1])/2,px=-g.uz,pz=g.ux
    const along=(aw.x-g.x)*g.ux+(aw.z-g.z)*g.uz,lat=(aw.x-g.x)*px+(aw.z-g.z)*pz,yaw=a.view.yaw
    assert.ok(Math.abs(along+2.3)<.2&&Math.abs(lat-lane)<.2,`${along.toFixed(2)} m along, ${lat.toFixed(2)} m across the G gate`)
    assert.ok(Math.abs(aw.y-g.y)<.3,'on the gate floor');assert.ok(-Math.sin(yaw)*g.ux-Math.cos(yaw)*g.uz>.95,'facing through the gate')
    assert.ok(aw.paid,'still inside the gates');assert.equal(aw.permit,0,'not tapped');assert.equal(aw.atReader,undefined,'short of the reader')
    assert.deepEqual(world.fares.riding,held,'IC G09 → G08 still held');assert.equal(world.fares.ic,1000);assert.equal(world.fares.cash,1000)
    assert.deepEqual(world.crossings,crossed,'the helper crossed no gate');assert.equal(world.boarded,false)
    return {a,aw,g,lane,px,pz}
  }
  assert.ok(await helper(),tag().state);assert.equal(tag().qaSpawn,'to-gate');assert.match(tag().state,/^ready \(G gate 2\.3 m ahead/);assert.equal(tag().settled,'settled')
  const {a,g}=atGate()
  // From elsewhere on the paid side (back to the stair-top landing of the G platform stair): the same stop.
  const back=areaPath(a.plan,'L:S:'+world.complexes.face,'K:G',['paid']).reverse()
  assert.ok(drive(walkTo(m,back[0].x,back[0].z,.3))&&drive(follow(m,back)),'back to the stair-top landing');assert.ok(Math.hypot(a.walker.x-g.x,a.walker.z-g.z)>5)
  assert.ok(await helper(),tag().state);assert.match(tag().state,/^ready/)
  const {aw,lane,px,pz}=atGate()
  // What QA does: W up to the reader, X taps, W through. The practice wallet charges the fare at the crossing.
  assert.ok(drive(walkTo(m,g.x-g.ux*.5+px*lane,g.z-g.uz*.5+pz*lane)),'W up to the reader');assert.equal(aw.atReader,g)
  assert.ok(aw.tap(),'X taps');assert.ok(drive(walkTo(m,g.x+g.ux*2.3+px*lane,g.z+g.uz*2.3+pz*lane)),'W through');assert.ok(!aw.paid,'outside the gates')
  assert.deepEqual(world.crossings,[...crossed,false],'tapped out once, at the 新橋 G gate')
  assert.equal(world.fares.ic,1000-icFare);assert.equal(world.fares.ic,822);assert.equal(world.fares.cash,1000);assert.equal(world.fares.riding,undefined)
  // Outside the gates the helper refuses (it never taps back in).
  assert.equal(await helper(),false);assert.match(tag().state,/^STOPPED at to-gate: outside the gates/);assert.equal(world.fares.ic,822)
})

test('boarding: the walker boards only in front of an open door, within reach of the edge, inside the gates',()=>{
  const c=L.courses.find(q=>q.line.code==='G'&&q.dir===-1),st=c.stations.find(s=>s.stop.code==='G09'),tr=c.line.train
  const train={halfTrain:c.halfTrain,carLength:tr.length,cars:tr.count,doorPositions:()=>tr.doors,doorWidth:tr.doorWidth}
  const sim={currentIndex:st.index,position:st.d,phase:'open',speed:0,doors:1,currentSide:st.side,dwell:15}
  const door=doorLine(train,st.d).sort((a,b)=>Math.abs(a.d-st.d)-Math.abs(b.d-st.d))[0]
  const at=(d,lane,more={})=>boardingState({walker:{d,x:st.side*(st.edge+lane),upper:false,paid:true,...more.walker},platform:st,sim:{...sim,...more.sim},train})
  assert.equal(at(door.d,.4).why,'ok')
  assert.equal(at(door.d,.4).closesIn,15)
  const tol=tr.doorWidth/2-.18
  assert.equal(at(door.d+tol-.01,.4).why,'ok');assert.equal(at(door.d+tol+.05,.4).why,'door')
  assert.ok(Math.abs(at(door.d+1,.4).along+1)<1e-9,'the hint points back to the door')
  assert.equal(at(door.d,.64).why,'ok');assert.equal(at(door.d,.9).why,'edge');assert.ok(Math.abs(at(door.d,.9).toEdge-.25)<1e-9)
  assert.equal(at(door.d,.4,{walker:{paid:false}}).why,'not-paid')
  assert.equal(at(door.d,.4,{walker:{upper:true}}).why,'stairs')
  assert.equal(at(door.d,.4,{sim:{phase:'closing',doors:.6}}).why,'doors-closed')
  assert.equal(at(door.d,.4,{sim:{phase:'opening',doors:.5}}).why,'arriving')
  assert.equal(at(door.d,.4,{sim:{phase:'driving',position:st.d-80,speed:9,doors:0}}).why,'arriving')
  assert.equal(at(door.d,.4,{sim:{currentIndex:st.index+1,position:st.d+300}}).why,'no-train')
  // With no train in, the hint already points at where its door will stop (the platform door marks).
  assert.equal(at(door.d,.4,{sim:{currentIndex:st.index+1,position:st.d+300}}).inFront,true)
})

test('the closed works area of the west plaza cannot be walked into',async()=>{
  const {world}=await run(qaSpawns.find(s=>s.id==='shinjuku-west-closed-edge'))
  const c=world.commerce.walk,{westPlaza}=await import('../src/shinjuku-commerce/west-footprint.ts')
  const edge=Math.min(...westPlaza.closed[0].map(p=>p[0]))
  for(let i=0;i<60;i++)c.move(.3,0)
  assert.ok(c.x<edge,`stopped at x ${c.x.toFixed(2)} before the closed edge ${edge}`)
  assert.ok(!canStand(c.site,edge+3,-60),'inside the closed block is not floor')
})
