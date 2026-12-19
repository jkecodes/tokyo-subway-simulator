import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {entrance,sites,atEntrance,isSiteOpen} from '../src/commerce/registry.ts'
import {within,canStand,CommerceWalk} from '../src/commerce/walk.ts'
const net=JSON.parse(readFileSync(new URL('../public/data/rail.json',import.meta.url)))
for(const site of sites){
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
 const n=new CommerceWalk(p.site,p.end);n.clock=Date.parse('2026-12-19T01:00:00+09:00')/1000;n.x=0;n.z=-137;n.move(0,24);assert(n.x<=4.05);n.move(0,-1);n.move(8,0);assert(n.z< -144)
 // Public JR north arm stays open even when the A6 gallery cannot be entered.
 n.x=0;n.z=-312;n.look=0;n.move(0,24);assert(n.x>23.9)
})

test('individual facility hours use JST whole minutes and overnight rollover, not shop hours',()=>{
 const at=h=>Date.parse('2026-12-19T'+h+':00+09:00')/1000
 const s={...sites[0],jstHours:[420,1410]};assert(!isSiteOpen(s,at('06:59')));assert(isSiteOpen(s,at('07:00')));assert(isSiteOpen(s,at('10:17')));assert(isSiteOpen(s,at('23:29')));assert(!isSiteOpen(s,at('23:30')))
 assert(isSiteOpen(s,at('07:00')+86400));assert(isSiteOpen({...s,jstHours:[1380,240]},at('02:00')));assert(isSiteOpen(sites[0],at('02:00')))
})

test('OAZO and COREDO wayfinding has independent Japanese, English and Traditional Chinese labels',()=>{
 for(const id of ['oazo','coredo']){
  const s=sites.find(s=>s.id===id);assert(s.en&&s.zh)
  for(const p of s.points)assert(p.ja&&p.en&&p.zh)
  for(const e of s.ends)assert(e.gate&&e.gateEn&&e.gateZh&&e.zh)
 }
})
