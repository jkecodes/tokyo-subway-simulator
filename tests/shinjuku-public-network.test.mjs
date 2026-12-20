import test from 'node:test'
import assert from 'node:assert/strict'
import {publicSites,publicLinks} from '../src/shinjuku-commerce/network.ts'
import {publicChoices} from '../src/commerce/public-links.ts'
import {canStand,CommerceWalk} from '../src/commerce/walk.ts'
import {levels} from '../src/shinjuku-busta/levels.ts'
const site=id=>publicSites.find(s=>s.id===id)
test('all eight public threshold pairs are inside their floor boundaries',()=>{
 assert.equal(publicLinks.length,8)
 for(const link of publicLinks){for(const s of [link.from,link.to])assert(canStand(site(s.site),...s.at),link.id+' '+s.site)
   assert(publicChoices(publicLinks,link.from.site,...link.from.at).some(c=>c.key===link.id+':out'))
   assert(!publicChoices(publicLinks,link.from.site,link.from.at[0]+3,link.from.at[1]).some(c=>c.key===link.id+':out'))}
})
test('D remains at the same plan coordinate, takes time, and escalator is upward only',()=>{
 const lift=publicLinks.filter(l=>l.id.startsWith('busta-lift-'))
 assert.equal(lift.length,2)
 for(const l of lift){assert(l.both);assert(l.liftSeconds>0);assert.deepEqual(l.from.at,l.to.at);assert(site(l.to.site).elevation(...l.to.at)>site(l.from.site).elevation(...l.from.at))}
 const end=publicLinks.find(l=>l.id==='busta-direct-up-end')
 assert(!end.both);assert(!publicChoices(publicLinks,end.to.site,...end.to.at).some(c=>c.key===end.id+':back'))
 for(const s of publicSites.filter(s=>s.id.startsWith('busta-')))assert.equal(s.ends.length,0)
})
test('mapped Busta public floor segments are walkable with actual walker collision',()=>{
 const go=(s,paths)=>{
  const seed=site('takashimaya-deck').ends[0], w=new CommerceWalk(s,seed)
  for(const path of Object.values(paths)){
   ;[w.x,w.z]=path[0]
   for(const p of path.slice(1)){
    const len=w.dist(p);w.look=Math.atan2(w.x-p[0],w.z-p[1]);w.move(len,0);assert(w.dist(p)<.12,`${s.id} blocked at ${p}`)
   }
  }
 }
 go(site('takashimaya-deck'),levels.deck.paths)
 go(site('busta-3f'),levels.arrivals.paths)
 go(site('busta-4f'),levels.departures.paths)
})
