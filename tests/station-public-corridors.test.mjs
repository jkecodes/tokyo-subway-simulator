import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {stationPublicCorridors} from '../src/station-passages/public-corridors.ts'
import {atEntrance,entrance,sites} from '../src/commerce/registry.ts'
import {canStand,CommerceWalk} from '../src/commerce/walk.ts'
const net=JSON.parse(readFileSync(new URL('../public/data/rail.json', import.meta.url)))
for (const site of stationPublicCorridors) {
 test(site.id+' has a continuous walk in both directions and valid routes',()=>{
  for(const end of site.ends){
   assert.equal(entrance(end.code)?.site,site)
   assert.equal(sites.filter(s=>s.ends.some(e=>e.code===end.code)).length,1)
   assert(net[end.line].stops.some(s=>s.code===end.code&&s.name===end.name))
   assert(canStand(site,...end.point))
  }
  for(const path of [site.guide,[...site.guide].reverse()]){
   const w=new CommerceWalk(site,site.ends[0]); [w.x,w.z]=path[0]
   for(const next of path.slice(1)){
    const distance=w.dist(next)
    w.look=Math.atan2(w.x-next[0],w.z-next[1]);w.move(distance,0)
    assert(w.dist(next)<0.045,`${site.id}: ${next}, distance still ${w.dist(next)}`)
   }
   assert(w.travel>120)
  }
 })
}
test('source corridor entrance does not admit readers from paid or platform zones',()=>{
 assert(!atEntrance({paid:true,positionName:'paid-concourse',u:8.2,lateral:0}))
 assert(!atEntrance({paid:false,positionName:'platform',u:8.2,lateral:0}))
 assert(atEntrance({paid:false,positionName:'unpaid-concourse',u:8.2,lateral:0}))
})
