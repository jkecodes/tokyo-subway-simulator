import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {entrance,sites,atEntrance,isSiteOpen} from '../src/commerce/registry.ts'
import {within,canStand,CommerceWalk} from '../src/commerce/walk.ts'
const net=JSON.parse(readFileSync(new URL('../public/data/rail.json',import.meta.url)))
// These >280 m inter-station journeys each end at a railway gate, unlike commercial dead ends.
for(const site of sites.filter(s=>['oazo','coredo'].includes(s.id))){
 test(site.id+': free 2D public floor supports every consecutive span in both directions',()=>{
  for(const seq of [site.guide,[...site.guide].reverse()]){
   const w=new CommerceWalk(site,site.ends[0]);[w.x,w.z]=seq[0]
   for(const p of seq.slice(1)){const target=Math.hypot(p[0]-w.x,p[1]-w.z);w.look=Math.atan2(w.x-p[0],w.z-p[1]);w.move(target,0);assert(w.dist(p)<.035,site.id+': '+p+' error '+w.dist(p))}
   assert(w.travel>280);assert(w.near)
  }
 })
 test(site.id+': every signed approach is outside a distinct real station boarding point',()=>{
  for(const e of site.ends){assert(canStand(site,...e.point));assert.equal(entrance(e.code).end,e);assert(net[e.line].stops.some(s=>s.code===e.code&&s.name===e.name));assert.equal(new CommerceWalk(site,e).near,e)}
  assert.match(site.source,/^https:/)
 })
}
test('M17-T09 elevation and opposite sides of the gate; station points stay distinct',()=>{
 const {site}=entrance('M17')
 assert.equal(site.ends[0].code,'M17');assert.equal(site.ends[1].code,'T09')
 assert(Math.abs(site.elevation(...site.ends[0].point))<1e-6);assert.equal(site.elevation(...site.ends[1].point),-3.3)
 assert(!atEntrance({paid:true,positionName:'paid-concourse',u:8.2,lateral:0}))
 assert(!atEntrance({paid:false,positionName:'exit-top',u:18,lateral:0}))
 assert(!entrance('M18'));assert(!entrance('JO20'))
})
test('A6 is a side visit, not a required trip through a shop or a gate-free ride',()=>{
 const p=entrance('G12'),w=new CommerceWalk(p.site,p.end)
 w.x=0;w.z=-137;w.move(0,24);assert(w.dist([24,-137])<.1);assert.equal(w.near,undefined)
 w.move(0,100);assert(w.x<29);assert(!within(p.site,30,-137))
 const n=new CommerceWalk(p.site,p.end);n.clock=1*3600;n.x=0;n.z=-137;n.move(0,24);assert(n.x<=4.05);n.move(0,-1);n.move(8,0);assert(n.z< -144)
})

test('individual facility hours use JST whole minutes and overnight rollover, not shop hours',()=>{
 const s={...sites[0],jstHours:[420,1410]};assert(!isSiteOpen(s,419*60));assert(isSiteOpen(s,420*60));assert(!isSiteOpen(s,1410*60))
 assert(isSiteOpen(s,(24*60+420)*60));assert(isSiteOpen({...s,jstHours:[1380,240]},2*3600));assert(isSiteOpen(sites[0],2*3600))
})
