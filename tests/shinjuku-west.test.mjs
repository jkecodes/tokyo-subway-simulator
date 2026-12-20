import test from 'node:test'
import assert from 'node:assert/strict'
import {canStand,CommerceWalk} from '../src/commerce/walk.ts'
import {publicChoices} from '../src/commerce/public-links.ts'
import {shinjukuSites} from '../src/shinjuku-commerce/sites.ts'
import {extendTerrace} from '../src/shinjuku-busta/index.ts'
import {westSites,westLinks} from '../src/shinjuku-west/index.ts'
import {westGeometry as g} from '../src/shinjuku-west/geometry.ts'
function traverse(site,path){
 const walk=new CommerceWalk(site,{point:path[0],facing:0})
 for(const p of path){
  const len=walk.dist(p);walk.look=Math.atan2(walk.x-p[0],walk.z-p[1]);walk.move(len,0)
  assert(walk.dist(p)<.11,JSON.stringify({site:site.id,at:p,got:[walk.x,walk.z]}))
 }
}
test('West passages, stair and public crossings can be walked and retraced',()=>{
 for(const [site,paths] of [[westSites[0],[g.promenade,g.reroute,g.eastwest,g.keio,g.mall,g.department]],[westSites[1],[g.stairs]],[westSites[2],[g.street]]])
  for(const path of paths){traverse(site,path);traverse(site,[...path].reverse())}
 assert(westSites[1].elevation(...g.stairs[1])>westSites[1].elevation(...g.stairs[0]))
 assert(!canStand(westSites[0],-113,43),'closed diagonal across the west works must not become walkable')
})
test('Every West public threshold sits inside both floors and is bidirectional without railway portals',()=>{
 const sites=[...shinjukuSites.slice(0,2),extendTerrace(shinjukuSites[2]),...westSites]
 for(const l of westLinks){
  for(const p of [l.from,l.to])assert(canStand(sites.find(s=>s.id===p.site),...p.at),l.id+' '+p.site)
  assert(publicChoices(westLinks,l.to.site,...l.to.at).some(c=>c.target.site===l.from.site))
 }
 for(const site of westSites){assert.equal(site.ends.length,0);assert(site.points.every(p=>p.zh&&p.en&&p.ja))}
})
