import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {entrance,atEntrance,sites,isSiteOpen} from '../src/commerce/registry.ts'
import {CommerceWalk,canStand,within} from '../src/commerce/walk.ts'
import {westSite} from '../src/shinjuku-commerce/west.ts'
import {westPlaza as W} from '../src/shinjuku-commerce/west-footprint.ts'
const rail=JSON.parse(readFileSync(new URL('../public/data/rail.json',import.meta.url)))
const atlas=JSON.parse(readFileSync(new URL('../public/data/stations/passenger-atlas.json',import.meta.url)))
const walk=(w,pts)=>{for(const p of pts){const len=w.dist(p);w.look=Math.atan2(w.x-p[0],w.z-p[1]);w.move(len,0);assert(w.dist(p)<.1,JSON.stringify({p,x:w.x,z:w.z}))}}
const byCode=c=>westSite.ends.find(e=>e.code===c)

test('west plaza: every documented connection walks in both directions on the public floor',()=>{
 for(const pts of [W.spine,...Object.values(W.paths)])for(const seq of [pts,[...pts].reverse()]){
  const w=new CommerceWalk(westSite,westSite.ends[0]);[w.x,w.z]=seq[0];walk(w,seq.slice(1));assert(canStand(westSite,w.x,w.z))
 }
 const w=new CommerceWalk(westSite,byCode('E01'));walk(w,W.spine);assert.equal(w.near.code,'E27');assert(w.travel>500)
})
test('west plaza ends are real simulator gates; E01/S01/E27 start here, M08 west is arrival-only',()=>{
 for(const e of westSite.ends){
  assert(rail[e.line].stops.some(s=>s.code===e.code&&s.name===e.name),e.code)
  assert(canStand(westSite,...e.point));assert.equal(new CommerceWalk(westSite,e).near,e)
 }
 for(const c of ['E01','S01','E27'])assert.equal(entrance(c).site,westSite)
 // Starting from the Marunouchi platform still enters Subnade at the east gate (one branch per stair).
 assert.equal(entrance('M08').site.id,'subnade');assert.equal(sites.at(-1),westSite)
 // Nothing here admits anyone: a walker inside the gates is never at a commerce entrance.
 assert(!atEntrance({paid:true,positionName:'unpaid-concourse',u:8.2,lateral:0}))
 assert(isSiteOpen(westSite,3*3600),'no passage hours asserted (unknown), never a closed default')
})
test('Odakyu and Keio gates are signed places, never boarding points (no such trains in the game)',()=>{
 const odakyu=westSite.points.find(p=>p.ja.startsWith('小田急線')),keio=westSite.points.find(p=>p.ja.startsWith('京王線'))
 assert.match(odakyu.en,/no playable/);assert.match(keio.en,/exit only.*no playable/)
 for(const p of [odakyu,keio]){assert(within(westSite,...p.at));assert(!westSite.ends.some(e=>Math.hypot(e.point[0]-p.at[0],e.point[1]-p.at[1])<1.9))}
 assert(!Object.keys(rail).some(c=>/^(OH|KO)/.test(c)))
})
test('anchors are the repo atlas data: platform-end gates and exits, not free placements',()=>{
 const O=[-4600,-1250],loc=xy=>[xy[0]-O[0],xy[1]-O[1]],close=(a,b,t)=>Math.hypot(a[0]-b[0],a[1]-b[1])<=t
 const ring=w=>atlas.platforms[w].ring??atlas.platforms[w].xy
 const odakyuNorth=Math.min(...['497641328','497641329','497641330'].flatMap(w=>ring(w).map(p=>p[1])))
 assert(Math.abs(W.anchors.odakyu[1]-(odakyuNorth-3-O[1]))<.2)
 assert.equal(atlas.platforms['673390871'].level,'-3');assert.equal(atlas.platforms['497641328'].level,'-1')
 assert(close(W.anchors['exit-9'],loc(atlas.exits['6307824564'].xy),.1))
 const e01=rail.E.stops.find(s=>s.code==='E01');assert(close(W.anchors.e01,loc([e01.x,e01.y+12]),.2))
 assert.match(readFileSync(new URL('../src/shinjuku-commerce/west-footprint.ts',import.meta.url),'utf8'),/SCHEMATIC/)
})
test('inside a commerce walk the fare reader and practice machine stay off (no gate is skipped or added)',()=>{
 const world=readFileSync(new URL('../src/scene/world.ts',import.meta.url),'utf8'),game=readFileSync(new URL('../src/game.ts',import.meta.url),'utf8')
 assert.match(world,/if\(this\.azabudai\|\|this\.commerce\)return/)
 assert.match(game,/world\.complexTrip\|\|world\.commerce\)return/)
 assert.match(world,/enterCommerce[\s\S]{0,700}w\.paid=false/)
})

test('JR west gates: TMG gate rows are the anchors, arrival-only ends, walkable both ways from the plaza',()=>{
 const reg=JSON.parse(readFileSync(new URL('../docs/stations/shinjuku-commerce/entrances.json',import.meta.url),'utf8')).entries
 const by=id=>reg.find(e=>e.id===id)
 const west=by('jr-west'),central=by('jr-central-west-keio')
 for(const [e,code,anchor] of [[west,'JC05',W.anchors.jrw],[central,'J17',W.anchors.jrcw]]){
  assert.deepEqual(anchor,e.local,'anchor = register value');assert.equal(e.placed,'end');assert.ok(e.source.tmg.entity&&e.source.tmg.geometry,'TMG ids kept')
  assert(anchor[0]>=e.extent.x[0]-3&&anchor[0]<=e.extent.x[1]+3&&anchor[1]>=e.extent.z[0]-3&&anchor[1]<=e.extent.z[1]+3,code+' anchor is on its gate row')
  const end=byCode(code);assert.deepEqual(end.point,anchor);assert(canStand(westSite,...end.point))
 }
 // Arrival only: starting from a JR platform still enters the east walk (first site wins) and no fare gate is added or skipped.
 assert.equal(entrance('JC05').site.id,'subnade');assert.notEqual(entrance('J17').site,westSite)
 for(const k of ['plaza:jrw','plaza:jrcw']){const w=new CommerceWalk(westSite,westSite.ends[0]);[w.x,w.z]=W.paths[k][0];walk(w,W.paths[k].slice(1));assert(canStand(westSite,w.x,w.z),k)}
})
test('the entrance register places only what has a source coordinate; every other row says why not',()=>{
 const reg=JSON.parse(readFileSync(new URL('../docs/stations/shinjuku-commerce/entrances.json',import.meta.url),'utf8')).entries
 const ids=['jr-west','jr-central-west-keio','ace-south','ace-north','lumine1-entrance','lumine-est','newoman','busta-station']
 for(const id of ids)assert(reg.some(e=>e.id===id),id)
 for(const e of reg){
  assert(Number.isFinite(e.lat)&&Number.isFinite(e.lon)&&e.local.length===2,e.id)
  assert(e.source.tmg||e.source.osm,e.id+' has a source')
  if(!['end','place'].includes(e.placed))assert.ok(e.reason,e.id+' without a reason')
 }
 // Place rows are inside the plaza floor.
 for(const id of ['ace-south','ace-north'])assert(within(westSite,...reg.find(e=>e.id===id).local),id)
 // Nothing is placed that the register could not place: Lumine, Lumine Est, NEWoMan, Busta are all "no".
 for(const id of ['lumine1-entrance','lumine-est','newoman','busta-station'])assert.equal(reg.find(e=>e.id===id).placed,'no',id)
})
test('issue #8: at the JR west / central-west gates the HUD place names that gate, not the nearby Keio or Odakyu mark',()=>{
 for(const [code,path,ja,en] of [['JC05','plaza:jrw','JR 西改札','JR West gate'],['J17','plaza:jrcw','JR 中央西改札（京王口）','JR Central West gate (Keio side)']]){
  const w=new CommerceWalk(westSite,byCode('E01'));[w.x,w.z]=W.paths[path][0];walk(w,W.paths[path].slice(1))
  assert.equal(w.near?.code,code);assert.equal(w.place.ja,ja);assert.equal(w.place.en,en)
 }
 // Away from any gate the nearest marked point still names the spot.
 const w=new CommerceWalk(westSite,byCode('E01'));[w.x,w.z]=[-44,0];assert.equal(w.near,undefined);assert.equal(w.place.ja,'新宿駅西口地下広場')
})
test('walking back up from a platform reached through a west-plaza JR gate returns to the west plaza, not Subnade',()=>{
 for(const code of ['JC05','J17','M08']){
  assert.notEqual(entrance(code).site.id,'shinjuku-west','first listed site is still the east side')
  const back=entrance(code,'shinjuku-west');assert.equal(back.site.id,'shinjuku-west');assert.equal(back.end.code,code)
 }
 assert.equal(entrance('E01','subnade').site.id,'shinjuku-west','an unknown preference falls back to the listed site')
 const game=readFileSync(new URL('../src/game.ts',import.meta.url),'utf8'),world=readFileSync(new URL('../src/scene/world.ts',import.meta.url),'utf8')
 assert.match(game,/\{commerce:e\.code,site:w\.site\.id,at:/)
 assert.match(game,/enterCommerce\(landing\.commerce,landing\.site\)/)
 assert.match(world,/entrance\(code,home&&home\.code===code\?home\.site:undefined\)/)
})
