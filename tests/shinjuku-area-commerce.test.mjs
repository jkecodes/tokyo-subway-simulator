import test from 'node:test'
import assert from 'node:assert/strict'

// p68 (JKE 2026-12-29 「ok」: 新宿's five lines free-walk too): off the JR, 中央・総武, 丸ノ内, 新宿線 and 大江戸線 trains at
// 新宿 the player used to stay on the platform walk, whose unpaid concourse had the way into the commerce site that line
// reaches (高島屋 2階 JR 口, サブナード, 西口地下広場). Now the free-walk area opens at the platform stair top as for every
// other line, with a doorway off the arriving line's unpaid concourse into that site; leaving the site by its way in
// brings the player back into the area at that doorway. Driven headless with the real runner and area walker
// (tests/qa-world.mjs, RailWorld's stand-in with the same areaReady / areaCommerce / leaveArea / leaveCommerce).
const H=await import('./qa-world.mjs')
const {qaSpawns,run}=H
const {entrance}=await import('../src/commerce/registry.ts')

const lines=[['J','J17'],['JC','JC05'],['M','M08'],['S','S01'],['E','E27']]

for(const [line,stop] of lines)test(`新宿 off ${line} (${stop}): out through the gate in the free-walk area, its doorway leads to ${entrance(stop).site.title}`,{timeout:900000},async()=>{
  const {ok,world,state}=await run({id:'p68-'+line,title:'',shows:'',entry:{kind:'ride',line,stop,dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'},{do:'area-door',at:2}]})
  assert.ok(ok,'ran: '+state)
  assert.ok(world.inArea,'in the station area');assert.equal(world.area.walker.paid,false,'outside the gates')
  assert.equal(world.areaCommerce?.site.id,entrance(stop).site.id,'the doorway is the way into '+entrance(stop).site.title)
  const d=world.area.plan.portals.filter(p=>p.to<0);assert.equal(d.length,1,'one doorway out of the area');assert.equal(d[0].line,world.complexes.originFace.line,'off the arriving line\'s unpaid concourse')
})

test('新宿 off the 丸ノ内線: through the doorway into サブナード, and back out of it into the area at the doorway',{timeout:900000},async()=>{
  const spawn=qaSpawns.find(s=>s.id==='shinjuku-marunouchi-subnade');assert.ok(spawn)
  const {ok,world,state}=await run(spawn)
  assert.ok(ok,'ran: '+state)
  assert.ok(!world.inArea&&world.commerce,'in the commerce site');assert.equal(world.commerce.walk.site.id,'subnade')
  assert.ok(world.leaveCommerce(),'left by the way in')
  assert.ok(world.inArea,'back in the station area');const w=world.area.walker,d=world.area.plan.portals.find(p=>p.to<0)
  assert.equal(w.paid,false);assert.ok(Math.hypot(w.x-d.x,w.z-d.z)<3,'at the doorway ('+Math.hypot(w.x-d.x,w.z-d.z).toFixed(2)+' m)')
})

test('新宿 off 西湘本線 (OH01): the area has no commerce doorway (that line reaches none)',{timeout:900000},async()=>{
  const {ok,world,state}=await run({id:'p68-OH',title:'',shows:'',entry:{kind:'ride',line:'OH',stop:'OH01',dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'}]})
  assert.ok(ok,'ran: '+state);assert.ok(world.inArea)
  assert.equal(world.areaCommerce,undefined);assert.equal(world.area.plan.portals.filter(p=>p.to<0).length,0)
})

test('the other platform-walk stations keep their commerce entrance on the platform walk (東京 M17 → 丸の内オアゾ)',{timeout:900000},async()=>{
  const {ok,world,state}=await run({id:'p68-M17',title:'',shows:'',entry:{kind:'ride',line:'M',stop:'M17',dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'}]})
  assert.ok(ok,'ran: '+state);assert.ok(!world.inArea,'no free-walk area at 東京 from the 丸ノ内線')
})
