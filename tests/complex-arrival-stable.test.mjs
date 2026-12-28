import test from 'node:test'
import assert from 'node:assert/strict'

// p66 (Muse p65 QA, P2-1): at 新宿 the 西湘本線 and JC gates had one ticket machine when the player came in on 西湘本線
// and two when they came in on 府中本線. The cause was wider: ComplexControl laid the arriving line's face out first, so
// every gate (and what stands by it) of a big station sat elsewhere depending on the line the player arrived on. The
// complex is now laid out in network order whatever line arrives; here 新宿 is built as the game builds it from three
// arriving lines, and its gates, ticket machines and exits must be the same each time.
const H=await import('./qa-world.mjs')
const {ComplexControl,groundOf,terrain,StationArea,L,net}=H
const {FareLedger}=await import('../src/fares/ledger.ts')
const {makeFareAdapter}=await import('../src/fares/adapter.ts')

async function layout(code){
  const course=L.courses.find(q=>q.line.code===code&&q.dir===1),st=course.stations.find(q=>q.stop.name==='新宿')
  const ctl=new ComplexControl();await ctl.prepare(net,course,st)
  for(let k=0;k<1600&&!ctl.settled;k++)await new Promise(r=>setTimeout(r,25))
  assert.ok(ctl.settled,code+': settled')
  const c=ctl.complex,w=new FareLedger(),s=st.stop
  const area=new StationArea(c,{signs:{...ComplexControl.areaSigns(net,c),code:()=>'G'},light:'day',ground:groundOf((x,z)=>terrain?.at(x,z)??null,0),cross:()=>true,street:()=>Promise.resolve(undefined),
    station:{ja:s.name,en:s.name,zh:s.name},line:l=>({ja:l,en:l,zh:l}),
    machine:l=>{const f=c.plan.faces.find(q=>q.line===l)?.code,ln=f?net[f]:undefined,stop=ln?.stops.find(q=>q.name===s.name);return ln&&stop?makeFareAdapter(w,'local',ln,stop):undefined}},{face:ctl.face})
  const r=n=>n.toFixed(2)
  const out={gates:area.plan.gates.map(g=>g.line+'@'+r(g.x)+','+r(g.z)).sort(),
    machines:area.machines.list.map(m=>m.place.line+'@'+r(m.place.x)+','+r(m.place.z)).sort(),
    exits:c.plan.exits.map(e=>e.key+' '+(e.label?.ja??e.label)).sort()}
  area.dispose();return out
}

test('新宿: gates, ticket machines and exit names are the same whichever line the player arrives on (OH, KO, J)',{timeout:900000},async()=>{
  const oh=await layout('OH'),ko=await layout('KO'),j=await layout('J')
  for(const [k,v] of [['KO',ko],['J',j]]){
    assert.deepEqual(v.gates,oh.gates,k+' vs OH: gates')
    assert.deepEqual(v.machines,oh.machines,k+' vs OH: machines')
    assert.deepEqual(v.exits,oh.exits,k+' vs OH: exits')
  }
  for(const l of ['OH','KO','JC'])assert.ok(oh.machines.some(m=>m.startsWith(l+'@')),l+' gate has a machine')
})

// p67 (Muse p66 QA, P2-1): off the JR train at 新宿 (J17) the player does not enter the free-walk area (新宿's JR, JC, M,
// S and E arrivals reach the station's commerce sites from the platform walk's unpaid concourse), and that concourse's
// exit menu offered only JR's nearest 43 exits, nine unnumbered ones with 「（要確認）」 after the name. Walked here as the
// player does (the real runner: off at J17, up the stair, out through the gate), the menu must offer the 82 exits, named
// as the free-walk area names them from a 西湘本線 arrival.
test('新宿 off JR (J17), out through the gate on the platform walk: the exit menu lists the same exits, named the same, as the free-walk area from 西湘本線',{timeout:900000},async()=>{
  const {run}=H
  const {exitMenuLabel}=await import('../src/station-access/exits.ts')
  const {ok,world,state}=await run({id:'p67-shinjuku-jr',title:'新宿 JR 改札外',shows:'',entry:{kind:'ride',line:'J',stop:'J17',dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'}]})
  assert.ok(ok,'ran: '+state)
  assert.ok(!world.inArea,'the JR arrival stays on the platform walk (commerce sites)')
  const jr=world.complexes.exits().map(exitMenuLabel)
  assert.equal(jr.length,82,'every exit of 新宿')
  assert.ok(jr.every(l=>!l.includes('要確認')),'no 「（要確認）」 suffix')
  const course=L.courses.find(q=>q.line.code==='OH'&&q.dir===1),st=course.stations.find(q=>q.stop.name==='新宿')
  const ctl=new ComplexControl();await ctl.prepare(net,course,st)
  for(let k=0;k<1600&&!ctl.settled;k++)await new Promise(r=>setTimeout(r,25))
  assert.deepEqual(jr,ctl.complex.plan.exits.map(exitMenuLabel),'the same list, in the same order, as the area menu from OH')
})
