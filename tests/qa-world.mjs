// Headless stand-in for RailWorld and the QA spawn runner (moved from qa-spawn-run.test.mjs in p55, so that the
// pacing test can drive the same world): see the header of qa-spawn-run.test.mjs.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const L=await import('../scripts/stations/clearance-lib.mjs')
const pub=p=>readFileSync(new URL('../public'+p,import.meta.url))
// p55: `ioDelay(path)` (ms, default none) holds each response back, for the pacing test (qa-gate-props-pacing).
let ioDelay=()=>0
export const setIoDelay=f=>{ioDelay=f}
// A delayed response is given up as the browser gives it up: at its request's abort signal (station-models.ts' timeout).
globalThis.fetch=async (p,o)=>{
  const ms=ioDelay(String(p))
  if(ms>0)await new Promise((ok,no)=>{const t=setTimeout(ok,ms),s=o?.signal;if(s?.aborted)no(s.reason);s?.addEventListener?.('abort',()=>{clearTimeout(t);no(s.reason)})})
  try{return new Response(pub(String(p)))}catch{return new Response(null,{status:404})}
}
// The runner's HUD tag and its frames.
const elements=new Map(),make=document.createElement
document.createElement=(...a)=>{const el=make(...a);el.dataset={};el.setAttribute=()=>{};el.textContent='';return el}
document.getElementById=id=>elements.get(id)??null
document.body={append(el){elements.set(el.id,el)}}
let current
export const setCurrent=w=>{current=w}
// p55: `pace(frame)` schedules each frame (default: at once, setTimeout 0); the pacing test makes it slow or bursty.
let pace=f=>setTimeout(f,0)
export const setPace=f=>{pace=f??(g=>setTimeout(g,0))}
globalThis.requestAnimationFrame=cb=>pace(()=>{current?.frame();cb(performance.now())})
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
const {areaCommerceStations,atEntrance,entrance,entranceOffset,isSiteOpen,sites}=await import('../src/commerce/registry.ts')
const {CommerceWalk,canStand}=await import('../src/commerce/walk.ts')
const {publicChoices}=await import('../src/commerce/public-links.ts')
const {publicLinks}=await import('../src/commerce/links.ts')
const {ComplexControl,shopEntrance}=await import('../src/station-access/complex-control.ts')
const {groundOf}=await import('../src/station-access/exit-street.ts')
const {stationSurvey}=await import('../src/station-access/atlas.ts')
const {shibuyaFaceAt,shibuyaLanding,shibuyaTargets}=await import('../src/shibuya/plan.ts')
const {ShibuyaTrip}=await import('../src/shibuya/trip.ts')
const {unzip}=await import('../src/city.ts')
const {FareWallet,destination,icFare}=await import('../src/station-access/fares.ts')
const {FareLedger}=await import('../src/fares/ledger.ts')
const {fareStop,facilitiesAt,makeFareAdapter}=await import('../src/fares/adapter.ts')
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
    if(endAt(st.stop.code,this.course.line.code)||publicEnd(st.stop.code)||entrance(st.stop.code)&&!areaCommerceStations.has(st.stop.name)||(st.stop.code==='E11'&&st.stop.name==='蔵前'))return false
    return this.onPlatform&&!this.shibuya&&!this.kanda&&!this.commerce&&!this.complexTrip&&!this.surface
  }
  // RailWorld.areaShops (p68/p69): at 新宿 the lines whose gate opens on a commerce site, each with a doorway into it.
  get areaShops(){const st=this.footStation,c=this.complexes.complex;if(!st||!c||!areaCommerceStations.has(st.stop.name)||c.plan.station!==st.stop.name)return [];return [...new Set(c.plan.faces.map(f=>f.line))].filter(l=>shopEntrance(net,c,l))}
  // RailWorld.areaDoor: into the area at a doorway (that portal, else the own line's commerce doorway, else the passage's).
  areaDoor(portal){if(!this.areaReady)return false;if(!this.area||this.area.complex!==this.complexes.complex)this.enterArea({face:this.complexes.face})
    const own=this.complexes.originFace?.line,P=this.area.plan.portals,d=P.find(p=>p.id===portal&&p.to<0)??P.find(p=>p.to<0&&p.toLine==='shop:'+own)??P.find(p=>p.to<0)
    if(!d){this.areaOpen=false;return false}return this.enterArea({portal:d.id})}
  areaShopDoor
  enterArea(start){
    const c=this.complexes.complex,st=this.footStation
    if(this.area&&this.area.complex===c)this.area.enter(start)
    else this.area=new StationArea(c,{signs:{...ComplexControl.areaSigns(net,c),code:()=>'G'},light:'day',ground:groundOf((x,z)=>terrain?.at(x,z)??null,st.ground??0),
      cross:(enter,line)=>this.crossGate(enter,c.plan.faces.find(f=>f.line===line)?.code??this.course.line.code),
      street:e=>this.complexes.streetModel(e,c,q=>{const t=this.area?.plan.exitTops[q.key];return t?[t.ux,t.uz]:c.inward.get(q.key)??[1,0]}),
      station:{ja:st.stop.name,en:st.stop.name,zh:st.stop.name},line:l=>({ja:l,en:l,zh:l}),
      // p65: RailWorld.areaFor's ticket machines outside every line's gate (their fare adapter on this world's ledger; no view).
      machine:l=>{const code=c.plan.faces.find(f=>f.line===l)?.code,line=code?net[code]:undefined,stop=line?.stops.find(s=>s.name===st.stop.name)
        return line&&stop&&facilitiesAt(line,stop).includes('local')?makeFareAdapter(this.ledger,'local',line,stop):undefined}},start,{passage:this.walker?.publicTrail[0]?this.complexes.originFace?.line:undefined,shops:this.walker?.publicTrail[0]?[]:this.areaShops})
    this.areaOpen=true;return true
  }
  areaWalk(forward,across){
    const out=this.area.move(forward,across);this.area.tick()
    if(out?.kind==='platform'){if(out.face!==this.complexes.face){this.pendingTransfer=out;return}const w=this.walker;w.upper=true;w.paid=true;w.permit=0;w.d=w.top-.6;w.x=w.stair.x;this.areaOpen=false}
    if(out?.kind==='passage'&&out.shop){
      // RailWorld.leaveArea (p69): through a doorway into the commerce site its line's gate opens on.
      const e=shopEntrance(net,this.area.complex,out.shop)
      if(!e||this.commerce||!isSiteOpen(e.site,this.clockNow)){this.area.enter({portal:out.portal});return}
      const w=this.walker;w.upper=true;w.paid=false;w.d=w.top+entranceOffset;w.x=w.stair.x;this.rot=Math.PI;this.areaOpen=false
      this.commerce={walk:new CommerceWalk(e.site,e.end),dispose(){}};this.areaShopDoor=out.portal;return
    }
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
  // RailWorld.leaveCommerce: back at the site's way in, then (p68, 新宿) the area at its doorway.
  leaveCommerce(){const w=this.commerce?.walk;if(!w||w.near!==w.origin)return false;this.commerce=undefined;const d=this.areaShopDoor;this.areaShopDoor=undefined;if(this.areaShops.length)this.areaDoor(d);return true}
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
export {L,pub,elements,current,qaSpawns,qaStart,runQaSpawn,terrain,Walker,doorAt,passageStart,flight,stationStairSpec,platformGap,clamp,baseCode,endAt,publicEnd,atEntrance,entrance,entranceOffset,isSiteOpen,sites,CommerceWalk,canStand,publicChoices,publicLinks,ComplexControl,groundOf,stationSurvey,shibuyaFaceAt,shibuyaLanding,shibuyaTargets,ShibuyaTrip,unzip,FareWallet,destination,icFare,FareLedger,fareStop,tracksidePlan,StationArea,AREA,handBuilt,boardingState,doorLine,areaTapIn,areaPath,floorAhead,openYaw,yawAlong,OPEN_AHEAD,descend,laneTo,platformTo,net,sign,World,run}
