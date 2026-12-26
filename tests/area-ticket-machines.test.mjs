import test from 'node:test'
import assert from 'node:assert/strict'

// p65 (issue #17, from the p61 QA of the new private main lines): at 京成上野 (KS01) outside the gates, Y showed no ticket
// machine and no IC top-up, so a fare journey could not start there. The free-walk station area now has ticket machines
// (券売機・ICチャージ, kind 'local': the existing fare adapter on the fare ledger) against a wall on the unpaid side of every
// line's gate (area/machines.ts), solid to the area walker. Driven here headless: the dev spawn keisei-ueno-machine walks
// there with the real runner and area walker (tests/qa-world.mjs, RailWorld's stand-in with the same machine hook as
// RailWorld.areaFor), then what Y opens (the machine's fare adapter) is used as the machine's screen uses it. The fares are
// gameFare's, unchanged: this file only checks that the machine offers them and the ledger takes them. Nothing about a
// rendered view is claimed (no model is drawn headless).
const H=await import('./qa-world.mjs')
const {qaSpawns,run,areaTapIn,AREA,net,fareStop}=H
const {gameFare,topUps}=await import('../src/fares/ledger.ts')
const {facilitiesAt,concourseFacilities}=await import('../src/fares/adapter.ts')
const {AREA_MACHINE,machineSolid,machineFront,machineAt}=await import('../src/station-access/area/machines.ts')
const {BODY_RADIUS}=await import('../src/station-access/walker.ts')

const spawn=qaSpawns.find(s=>s.id==='keisei-ueno-machine')
const ks=net.KS,origin=ks.stops.find(s=>s.code==='KS01')

test('facilitiesAt: every stop of the new main lines has ticket machines (local); the platform concourse keeps its old ones only',()=>{
  for(const code of ['OH','KO','KS'])for(const s of net[code].stops)assert.deepEqual(facilitiesAt(net[code],s),['local'],code+' '+s.name)
  // 東京 JR keeps its reserved-seat machine and staffed counter; 銀座's three lines their machine on the platform concourse.
  const tokyo=net.JC.stops.find(s=>s.name==='東京');assert.deepEqual(facilitiesAt(net.JC,tokyo),['local','reserved','counter'])
  assert.deepEqual(concourseFacilities(net.KS,origin),[]);assert.deepEqual(concourseFacilities(net.G,net.G.stops.find(s=>s.name==='銀座')),['local'])
})

test('京成上野: machines stand on the unpaid side of the KS gate, against its wall, clear of the lanes; Y offers the KS stops at gameFare; top-up and a ticket work on the ledger',async()=>{
  assert.ok(spawn,'spawn keisei-ueno-machine')
  const {ok,world,state}=await run(spawn)
  assert.ok(ok,'spawn ran: '+state);assert.match(state,/^ready/)
  const a=world.area,g=a.plan.gates.find(q=>q.line==='KS')
  assert.ok(world.inArea&&a&&g,'in the 京成上野 station area, with the KS gate')
  const ms=a.machines.list.filter(m=>m.place.line==='KS')
  assert.ok(ms.length>=1&&ms.length<=2,'one bank of one or two machines by the KS gate: '+ms.length)
  for(const m of ms){
    const p=m.place,s=machineSolid(p),f=machineFront(p)
    // Unpaid side of the gate line, within sight of it, beyond its pedestals.
    const along=(p.x-g.x)*g.ux+(p.z-g.z)*g.uz
    assert.ok(along>AREA.pedestalDepth/2+AREA_MACHINE.pastGate,'past the gate line on the unpaid side: '+along.toFixed(2))
    assert.ok(Math.hypot(p.x-g.x,p.z-g.z)<AREA_MACHINE.reach,'near the gate')
    // Out of every lane: the lanes' centres (between the pedestals) keep a body's width from the machine.
    const lanes=AREA.pedestals.slice(1).map((v,i)=>(v+AREA.pedestals[i])/2)
    for(const l of lanes)for(let t=-1;t<=AREA_MACHINE.reach;t+=.25){
      const x=g.x+g.ux*t-g.uz*l,z=g.z+g.uz*t+g.ux*l,dx=x-s.x,dz=z-s.z
      const da=Math.abs(dx*s.ux+dz*s.uz)-s.hd,dl=Math.abs(-dx*s.uz+dz*s.ux)-s.hw
      assert.ok(Math.hypot(Math.max(0,da),Math.max(0,dl))>BODY_RADIUS+.2,'lane '+l+' clear of the machine at '+t.toFixed(2)+' m from the gate')
    }
    // On unpaid floor of the gate's floor; its front faces into the corridor (floor in front of it).
    assert.ok(a.index.surface(f.x+Math.sin(p.yaw)*.6,f.z+Math.cos(p.yaw)*.6,p.y,false),'unpaid floor in front of it')
    assert.ok(Math.abs(p.y-g.y)<.05,'on the gate floor')
    // Solid: walking straight into its front stops a body's radius short of it.
    assert.ok(a.index.solids.some(o=>Math.hypot(o.x-s.x,o.z-s.z)<1e-6),'an obstacle to the walker')
  }
  // The spawn stands in front of the first machine, facing it, within reach: what Y opens (the HUD's 券売機 button).
  const m=a.machine;assert.ok(m&&ms.includes(m),'at a KS machine')
  assert.equal(machineAt(a.machines.list.map(q=>q.place),{...a.walker,paid:true}),undefined,'never from inside the gates')
  const w=a.walker,yaw=a.view.yaw;for(let i=0;i<30;i++)a.move(.1,0)
  const s=machineSolid(m.place),dx=w.x-s.x,dz=w.z-s.z
  const gap=Math.hypot(Math.max(0,Math.abs(dx*s.ux+dz*s.uz)-s.hd),Math.max(0,Math.abs(-dx*s.uz+dz*s.ux)-s.hw))
  assert.ok(gap>=BODY_RADIUS-1e-6,'walking into it stops at its front: '+gap.toFixed(3));void yaw
  // Its offers: every KS stop but 京成上野, both ways, at gameFare from KS01 (the fare is not this file's to set).
  const snap=m.adapter.snapshot(),from=fareStop(ks,origin)
  assert.equal(snap.station.ja,'京成上野')
  const names=snap.offers.map(o=>o.label.ja)
  assert.deepEqual(names,ks.stops.filter(s=>s.name!=='京成上野').map(s=>s.name),'offers every other KS stop')
  for(const o of snap.offers){const stop=ks.stops.find(s=>s.name===o.label.ja);assert.equal(o.products[0].price,gameFare(from,fareStop(ks,stop)),o.label.ja)}
  assert.deepEqual(snap.topUps,topUps,'IC top-up amounts')
  // Top-up: cash → IC by the amount chosen.
  const L=world.ledger,cash0=L.cash,ic0=L.ic
  assert.equal(snap.balance,ic0);assert.equal(snap.cash,cash0)
  assert.ok(m.adapter.dispatch({type:'top-up',amount:1000}).ok,'top-up ¥1,000')
  assert.deepEqual([L.cash,L.ic],[cash0-1000,ic0+1000])
  // A ticket to 日暮里: cash − its fare; tap in at the KS gate (the walker's own lane, X, W: the area drivers) takes it,
  // tap out at 日暮里 (RailWorld.crossGate there, as its gate calls it) uses it up; IC is not touched.
  const nippori=snap.offers.find(o=>o.label.ja==='日暮里'),price=nippori.products[0].price
  assert.ok(m.adapter.dispatch({type:'purchase',offerId:nippori.id,productId:'ordinary'}).ok,'ticket to 日暮里')
  assert.equal(L.cash,cash0-1000-price)
  const ticket=[...L.tickets.values()].find(t=>t.product.destination.station==='日暮里');assert.equal(ticket.state,'unused')
  const drive=gen=>{let r=gen.next(),n=0;while(!r.done){world.frame();r=gen.next();assert.ok(++n<20000,'driver runs away')}return r.value}
  const mover={get area(){return world.inArea?world.area:undefined},walk:f=>{world.walkPlatform(f,0)}}
  assert.ok(drive(areaTapIn(mover,world.complexes.originFace.line,world.complexes.face)),'tap in at the KS gate and down the stair')
  assert.equal(ticket.state,'entered','the ticket let the walker in')
  assert.ok(world.crossGate(false,'KS','日暮里'),'tap out at 日暮里')
  assert.equal(ticket.state,'used');assert.deepEqual([L.cash,L.ic],[cash0-1000-price,ic0+1000],'IC untouched by the ticket journey')
})

test('the new main lines: every gate of every OH, KO and KS station area gets a machine on its unpaid side',async()=>{
  const {ComplexControl,groundOf,terrain,StationArea,L,handBuilt}=H
  const {FareLedger}=await import('../src/fares/ledger.ts')
  const {makeFareAdapter}=await import('../src/fares/adapter.ts')
  const none=[]
  for(const code of ['OH','KO','KS'])for(const s of net[code].stops){
    if(handBuilt.has(s.name))continue
    const course=L.courses.find(q=>q.line.code===code&&q.dir===1),st=course.stations.find(q=>q.stop.code===s.code);if(!st)continue
    const ctl=new ComplexControl();await ctl.prepare(net,course,st)
    for(let i=0;i<1600&&!ctl.settled;i++)await new Promise(r=>setTimeout(r,25))
    const c=ctl.complex;assert.ok(c,s.name+' complex')
    const w=new FareLedger()
    const area=new StationArea(c,{signs:{...ComplexControl.areaSigns(net,c),code:()=>'G'},light:'day',ground:groundOf((x,z)=>terrain?.at(x,z)??null,0),cross:()=>true,street:()=>Promise.resolve(undefined),
      station:{ja:s.name,en:s.name,zh:s.name},line:l=>({ja:l,en:l,zh:l}),
      machine:l=>{const f=c.plan.faces.find(q=>q.line===l)?.code,ln=f?net[f]:undefined,stop=ln?.stops.find(q=>q.name===s.name);return ln&&stop?makeFareAdapter(w,'local',ln,stop):undefined}},{face:ctl.face})
    for(const g of area.plan.gates){
      const ms=area.machines.list.filter(m=>m.place.line===g.line)
      if(!ms.length)none.push(s.code+' '+s.name+' '+g.line)
      for(const m of ms)assert.ok(((m.place.x-g.x)*g.ux+(m.place.z-g.z)*g.uz)>0||Math.hypot(m.place.x-g.x,m.place.z-g.z)>2,s.name+' '+g.line+': not on the paid side by its gate')
    }
    area.dispose()
  }
  assert.deepEqual(none,[],'gates with no machine')
})
