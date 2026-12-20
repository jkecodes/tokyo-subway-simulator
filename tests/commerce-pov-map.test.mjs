import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {currentMap} from '../src/pov/location.ts'
import {CommerceWalk,within} from '../src/commerce/walk.ts'
import {setLanguage} from '../src/i18n.ts'

test('commerce inset follows player heading and current landmark, keeping shop holes and suppressing north',()=>{
 const floor=[[[[0,0],[30,0],[30,18],[0,18],[0,0]],[[9,5],[16,5],[16,11],[9,11],[9,5]]]]
 const gate={code:'M08',line:'M',name:'新宿',en:'Shinjuku',gate:'東改札',gateEn:'East gate',gateZh:'東閘口',point:[3,3],facing:0}
 const site={id:'test-busta',title:'新宿バスタ',en:'Busta Shinjuku',zh:'新宿巴士總站',source:'fixture',
  floor,ends:[gate],guide:[[3,3],[24,8]],elevation:()=>0,points:[
  {at:[3,3],ja:'2F 入口',en:'2F entrance',zh:'2F 入口',kind:'stairs'},
  {at:[24,8],ja:'4F 待合室',en:'4F waiting room',zh:'4F 候車室',kind:'junction'}]}
 const walk=new CommerceWalk(site,gate)
 const src={mode:'platform',course:{line:{color:'#aaa'}},viewDistance:0,camera:new PerspectiveCamera(),commerce:{walk}}
 setLanguage('zh-Hant')
 try{
  let m=currentMap(src)
  assert.deepEqual(m.center,{x:3,z:3})
  // At a gate end the place is that gate (issue #8), so the caption names it.
  assert.match(m.caption,/新宿巴士總站.*東閘口/)
  assert.ok(m.marks.some(p=>p.name.includes('東閘口')))
  assert.equal(m.geographic,false)
  assert.deepEqual(m.path,[])
  assert.deepEqual(m.layers[1].pts,floor[0][1].map(([x,z])=>({x,z})))
  assert.equal(within(site,12,8),false)
  // Follow the forward edge of the footprint, then into the other end.
  walk.move(0,21)
  walk.look=Math.PI/2
  walk.move(0,-5)
  m=currentMap(src)
  assert.deepEqual(m.center,{x:walk.x,z:walk.z})
  assert.ok(m.center.x>23 && m.center.z>7)
  assert.equal(m.angle,-Math.PI/2)
  assert.match(m.caption,/4F 候車室/)
  setLanguage('en');assert.match(currentMap(src).caption,/Busta Shinjuku.*4F waiting room/)
  setLanguage('ja');assert.match(currentMap(src).caption,/新宿バスタ.*4F 待合室/)
 }finally{setLanguage('ja')}
})

test('Subnade B1 and Takashimaya 2F use their own modeled locations, not the departing rail camera',async()=>{
 const {sites}=await import('../src/commerce/registry.ts')
 setLanguage('zh-Hant')
 try{
  for(const [id,wanted,caption] of [
   ['subnade',p=>p.en.includes('shopping floor B1'),/新宿 Subnade.*B1/],
   ['takashimaya-deck',p=>p.en.includes('2F JR entrance'),/高島屋.*2 樓/],
  ]){
   const site=sites.find(s=>s.id===id),point=site.points.find(wanted)
   const walk=new CommerceWalk(site,{...site.ends[0],point:point.at})
   const camera=new PerspectiveCamera();camera.position.set(999,10,999)
   const m=currentMap({mode:'platform',course:{line:{color:'#aaa'}},viewDistance:0,camera,commerce:{walk}})
   assert.deepEqual(m.center,{x:point.at[0],z:point.at[1]})
   assert.match(m.caption,caption)
   assert.equal(m.layers.length,site.floor.flat().filter(r=>r.length>=3).length)
   assert.equal(m.geographic,false)
  }
 }finally{setLanguage('ja')}
})
