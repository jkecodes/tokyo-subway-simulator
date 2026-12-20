import test from 'node:test'
import assert from 'node:assert/strict'
import {isetanEast as site,isetanEastLinks as links} from '../src/shinjuku-east/sites.ts'
import {CommerceWalk,canStand} from '../src/commerce/walk.ts'
import {publicChoices} from '../src/commerce/public-links.ts'

test('Isetan B3 is a mapped two-way public threshold, never a railway portal',()=>{
 const a=site.guide[0],b=site.guide.at(-1)
 assert.deepEqual(links[0].from.at,a)
 assert.deepEqual(links[0].from.at,links[0].to.at)
 assert.equal(publicChoices(links,'subnade',...a)[0].target.site,site.id)
 assert.equal(publicChoices(links,site.id,...a)[0].target.site,'subnade')
 assert.deepEqual(publicChoices(links,site.id,...b),[])
 assert.deepEqual(site.ends,[])
 assert(Math.abs(site.elevation(...a))<.001)
 assert(site.points.every(p=>p.ja&&p.en&&p.zh))
})
test('the actual CommerceWalk traverses and retraces B3 without crossing the store',()=>{
 for(const path of [site.guide,[...site.guide].reverse()]){
  const w=new CommerceWalk(site,{point:path[0],facing:0})
  for(const p of path){
   assert(canStand(site,...p))
   const d=w.dist(p)
   w.look=Math.atan2(w.x-p[0],w.z-p[1]);w.move(d,0)
   assert(w.dist(p)<.08)
  }
  assert.equal(w.near,undefined)
  assert(w.travel>35 && w.travel<45)
 }
 const b=site.guide.at(-1)
 assert(!canStand(site,b[0],b[1]-3))
})
