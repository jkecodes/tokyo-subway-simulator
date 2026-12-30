import test from 'node:test'
import assert from 'node:assert/strict'

// p68/p69 (JKE 2026-12-29 「ok」, brief 2026-12-30: 新宿's five commerce lines free-walk too). Off the JR, 中央・総武,
// 丸ノ内, 新宿線 and 大江戸線 trains at 新宿 the player used to stay on the platform walk, whose unpaid concourse had the
// way into the commerce site that line's gate opens on (高島屋 2階 JR 口, サブナード, 西口地下広場). Now the free-walk area
// opens at the platform stair top as for every other line. Each of the five lines' unpaid concourses has a doorway into
// its site, whichever line the player arrived on (p69: p68 laid only the arriving line's, which moved that line's ticket
// machines), so the area is one plan: gates, machines and exits as from 西湘本線. Every arrival here is walked as the
// player walks it (tests/qa-world.mjs: RailWorld's stand-in, the real runner and area walker), not a complex built apart.
const H=await import('./qa-world.mjs')
const {qaSpawns,run,net,AREA,areaTapIn,areaPath,follow,walkTo}=await (async()=>({...H,...await import('../src/dev/qa-area.ts')}))()
const {shopEntrance}=await import('../src/station-access/complex-control.ts')
const {exitMenuLabel}=await import('../src/station-access/exits.ts')
const {AreaWalker}=await import('../src/station-access/area/walker.ts')

const FIVE=[['J','J17','新宿高島屋 2階JR口'],['JC','JC05','新宿サブナード'],['M','M08','新宿サブナード'],['S','S01','新宿駅西口地下広場'],['E','E27','新宿駅西口地下広場']]
const out=(line,stop)=>run({id:'p69-'+line,title:'',shows:'',entry:{kind:'ride',line,stop,dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'}]})
const r=n=>n.toFixed(2)
const layout=w=>{const a=w.area,c=w.complexes.complex
  return {gates:a.plan.gates.map(g=>g.line+'@'+r(g.x)+','+r(g.z)).sort(),machines:a.machines.list.map(m=>m.place.line+'@'+r(m.place.x)+','+r(m.place.z)).sort(),
    exits:c.plan.exits.filter(e=>a.plan.exitTops[e.key]).map(exitMenuLabel),doors:a.plan.portals.filter(p=>p.to<0).map(p=>p.toLine+'@'+r(p.x)+','+r(p.z))}}
const drive=(world,gen)=>{let x=gen.next(),n=0;while(!x.done){world.frame();x=gen.next();if(++n>40000)throw Error('driver runs away')}return x.value}
const mover=world=>({get area(){return world.inArea?world.area:undefined},walk:f=>{world.walkPlatform(f,0)}})

let OH
test('新宿 off 西湘本線 (OH01): the free-walk area has the five commerce doorways, one off each commerce line\'s unpaid concourse',{timeout:900000},async()=>{
  const {ok,world,state}=await out('OH','OH01');assert.ok(ok,'ran: '+state);assert.ok(world.inArea)
  OH=layout(world)
  assert.deepEqual([...world.areaShops].sort(),FIVE.map(([l])=>l).sort(),'the five commerce lines')
  assert.deepEqual(OH.doors.map(d=>d.split('@')[0]).sort(),FIVE.map(([l])=>'shop:'+l).sort())
  assert.equal(OH.exits.length,82)
  for(const [l,,title] of FIVE)assert.equal(shopEntrance(net,world.complexes.complex,l).site.title,title,l+' → '+title)
})

for(const [line,stop,title] of FIVE)test(`新宿 off ${line} (${stop}): the free-walk area as from 西湘本線 (gates, ticket machines, exits, doorways); its own doorway leads to ${title}`,{timeout:900000},async()=>{
  const {ok,world,state}=await out(line,stop)
  assert.ok(ok,'ran: '+state);assert.ok(world.inArea,'in the station area');assert.equal(world.area.walker.paid,false,'out through the '+line+' gate')
  const L=layout(world)
  assert.deepEqual(L.gates,OH.gates,'gates');assert.deepEqual(L.machines,OH.machines,'ticket machines');assert.deepEqual(L.doors,OH.doors,'doorways')
  assert.deepEqual(L.exits,OH.exits,'exit menu: the same 82, in the same order');assert.ok(L.exits.every(e=>!e.includes('要確認')),'no 「（要確認）」')
  assert.ok(world.area.machines.list.some(m=>m.place.line===line),'a ticket machine outside the '+line+' gate')
})

test('新宿 off the 丸ノ内線: through its doorway into サブナード and back out into the area at that doorway',{timeout:900000},async()=>{
  const spawn=qaSpawns.find(s=>s.id==='shinjuku-marunouchi-subnade');assert.ok(spawn)
  const {ok,world,state}=await run(spawn);assert.ok(ok,'ran: '+state)
  assert.ok(!world.inArea&&world.commerce,'in the commerce site');assert.equal(world.commerce.walk.site.id,'subnade')
  assert.ok(world.leaveCommerce(),'left by the way in');assert.ok(world.inArea,'back in the station area')
  const w=world.area.walker,d=world.area.plan.portals.find(p=>p.toLine==='shop:M')
  assert.equal(w.paid,false);assert.ok(Math.hypot(w.x-d.x,w.z-d.z)<3,'at the 丸ノ内線 doorway')
})

test('新宿 off 西湘本線: the JR doorway leads into 高島屋 2階 JR 口 too (any of the five, whichever line arrived), and back to it',{timeout:900000},async()=>{
  const {ok,world,state}=await run({id:'p69-oh-jr-door',title:'',shows:'',entry:{kind:'ride',line:'OH',stop:'OH01',dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'},{do:'area-door',at:2,line:'J',through:true}]})
  assert.ok(ok,'ran: '+state);assert.equal(world.commerce?.walk.site.title,'新宿高島屋 2階JR口')
  assert.ok(world.leaveCommerce());assert.ok(world.inArea);const d=world.area.plan.portals.find(p=>p.toLine==='shop:J'),w=world.area.walker
  assert.ok(Math.hypot(w.x-d.x,w.z-d.z)<3,'back at the JR doorway')
})

for(const [line,stop] of FIVE)test(`新宿 ${line} gate: no tap, no way through; tapped, out (the arrival) and back in down to the ${line} platform`,{timeout:900000},async()=>{
  const {ok,world,state}=await out(line,stop);assert.ok(ok,'ran: '+state)
  const a=world.area,g=a.plan.gates.find(q=>q.line===line),lane=(AREA.pedestals[1]+AREA.pedestals[2])/2
  // A walker of its own 3 m outside, in a lane, straight at the line without a tap: stopped at the line.
  const w=new AreaWalker(a.index,{x:g.x+g.ux*3-g.uz*lane,y:g.y,z:g.z+g.uz*3+g.ux*lane},false)
  for(let t=0;t<5;t+=.05)w.move(-g.ux*.05,-g.uz*.05)
  assert.equal(w.paid,false,'no tap: still outside');assert.ok((w.x-g.x)*g.ux+(w.z-g.z)*g.uz>=-1e-6,'not past the line');assert.equal(w.notice,'tap')
  assert.ok(drive(world,areaTapIn(mover(world),line,world.complexes.face)),'tapped in at the '+line+' gate and down the stair')
  assert.ok(!world.inArea,'on the '+line+' platform');assert.deepEqual(world.crossings,[false,true],'one tap out, one tap in')
})

for(const [from,stop,to] of [['J','J17','OH'],['OH','OH01','J'],['J','J17','KO'],['KO','KO01','J'],['M','M08','E'],['E','E27','M'],['JC','JC05','S'],['S','S01','JC']])
  test(`新宿 transfer on foot ${from} → ${to}: out through the ${from} gate, along the unpaid concourses to the ${to} gate, in, down to its platform`,{timeout:900000},async()=>{
    const {ok,world,state}=await out(from,stop);assert.ok(ok,'ran: '+state)
    const a=world.area,plan=a.plan,way=areaPath(plan,'U:'+from,'U:'+to,['unpaid'])
    assert.ok(way,'an unpaid way from the '+from+' to the '+to+' concourse')
    const m=mover(world)
    assert.ok(drive(world,walkTo(m,way[0].x,way[0].z,.3))&&drive(world,follow(m,way)),'walked it ('+way.length+' points)')
    assert.equal(world.area.walker.paid,false)
    const face=plan.stairTops&&Object.keys(plan.stairTops).find(f=>plan.stairTops[f].line===to)
    assert.ok(face,'a '+to+' platform stair')
    // Down another line's stair the stand-in (as RailWorld) hands over to that platform: pendingTransfer, the area kept.
    drive(world,areaTapIn(m,to,face))
    assert.ok(world.area.walker.paid||world.pendingTransfer,'in through the '+to+' gate')
    assert.equal(world.pendingTransfer?.face,face,'down the '+to+' stair, off to its platform')
    assert.deepEqual(world.crossings,[false,true],'out through the '+from+' gate, in through the '+to+' gate')
    // The way is signed: the gate's line on its sign (the area's gate signs name the line).
    assert.ok(world.area.plan.gates.some(g=>g.line===to))
  })

test('新宿 off JR: the far exit 南西側 約390m（番号なし; headless language English: "SW side, ~390 m (unnumbered)"） walked from the JR gate up to the street',{timeout:900000},async()=>{
  const {ok,world,state}=await run({id:'p69-jr-390',title:'',shows:'',entry:{kind:'ride',line:'J',stop:'J17',dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'},{do:'exit-walk',label:'SW side, ~390 m (unnumbered)',until:'street'}]})
  assert.ok(ok,'ran: '+state);assert.ok(world.area?.onStreet,'up on the street')
})
