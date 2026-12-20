import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {entrance} from '../src/commerce/registry.ts'
import {CommerceWalk,within,canStand} from '../src/commerce/walk.ts'
import {shinjukuSites,arcadeSideWalk} from '../src/shinjuku-commerce/sites.ts'
import {publicSites} from '../src/shinjuku-commerce/network.ts'
import {footprints as F} from '../src/shinjuku-commerce/footprints.ts'
const rail=JSON.parse(readFileSync('public/data/rail.json'))
const walk=(w,points)=>{for(const p of points){const len=w.dist(p);w.look=Math.atan2(w.x-p[0],w.z-p[1]);w.move(len,0);assert(w.dist(p)<.10,JSON.stringify({p,x:w.x,z:w.z,err:w.dist(p)}))}}
for(const [i,d] of Object.values(F).entries()){
 const s=publicSites.find(s=>s.id===shinjukuSites[i].id)
 test(s.id+' official gate/retail floor paths are independently walkable in both directions',()=>{
  for(const e of s.ends){assert(rail[e.line].stops.some(st=>st.code===e.code&&e.name===st.name));assert(canStand(s,...e.point));assert.equal(entrance(e.code).site,s)}
  for(const path of Object.values(d.paths))for(const pts of [path,[...path].reverse()]){
   const w=new CommerceWalk(s,s.ends[0]);[w.x,w.z]=pts[0];walk(w,pts);assert(canStand(s,w.x,w.z))
  }
 })
}
test('B10 chooses a public arcade branch; Seibu is a point of interest, never a train or a fare transfer',()=>{
 const s=shinjukuSites[0],w=new CommerceWalk(s,s.ends[1]);walk(w,F.subnade.paths['m8:b10']);walk(w,arcadeSideWalk)
 assert.equal(w.near,undefined);assert(w.dist(F.subnade.anchors.seibu)<.06);assert(w.travel>400)
 assert.equal(entrance('SS01'),undefined);assert(!Object.values(rail).some(l=>l.stops.some(s=>s.name==='西武新宿')))
 walk(w,[...arcadeSideWalk].reverse());walk(w,F.subnade.paths['b10:m9']);assert.equal(w.near.code,'M09')
 // Keep cut-throughs across shops closed; this arcade includes multiple true internal voids.
 assert(s.floor.some(poly=>poly.length>=5));assert(!within(s,144,-166));assert.equal(s.elevation(37,-194),s.elevation(237,-139));assert(s.elevation(194,-37)<s.elevation(186,-18))
})
test('no fictional escalator through the store: basement and elevated deck are different spaces',()=>{
 const basement=entrance('F13'),deck=entrance('J17')
 assert.notEqual(basement.site,deck.site);assert.equal(deck.site.openAir,true);assert(!basement.site.openAir)
 const w=new CommerceWalk(basement.site,basement.end);walk(w,basement.site.guide);assert.equal(w.near,undefined)
 assert(w.dist(F.takashimaya.anchors.lift)>20);const r=new CommerceWalk(deck.site,deck.end);walk(r,deck.site.guide);assert.equal(r.near,undefined);assert(r.travel>=99&&r.travel<120)
})

test('all Shinjuku public landings and facility places carry Traditional Chinese wayfinding',()=>{
 for(const s of shinjukuSites){assert.match(s.zh,/新宿/);for(const e of s.ends){assert(e.zh&&e.gateEn&&e.gateZh)}for(const p of s.points)assert(p.zh)}
 assert.match(shinjukuSites[0].points.find(p=>p.en.includes('no playable')).zh,/不可搭車/)
})
