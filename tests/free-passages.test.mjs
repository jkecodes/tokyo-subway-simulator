// JR free passages (p46): 東京 1F 北自由通路 (丸の内北口 ↔ 八重洲北口) and 品川 2F 東西自由通路 (高輪口 ↔ 港南口).
// Walked headlessly with the game's own CommerceWalk (collision unchanged): end to end both ways from each
// gate end, across the whole width, one connected floor without pockets, every walkable spot drawn.
// Fare: no free-passage point leads into a paid area except through a gate reader with an accepted tap.
// Look: own finishes and JR-style boards (single-sided text faces, both faces where read both ways).
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
const ctx2d=()=>new Proxy({},{get(t,k){if(k in t)return t[k];if(k==='measureText')return s=>({width:String(s).length*10});return ()=>{}},set(t,k,v){t[k]=v;return true}})
globalThis.document??={createElement:()=>({width:256,height:256,style:{},getContext:ctx2d,toDataURL:()=>''}),documentElement:{lang:'ja'},fonts:{check:()=>true}}
const {stationPublicCorridors,shinagawaColumns}=await import('../src/station-passages/public-corridors.ts')
const {entrance,atEntrance,entranceOffset,sites,isSiteOpen}=await import('../src/commerce/registry.ts')
const {canStand,within,CommerceWalk}=await import('../src/commerce/walk.ts')
const {CommerceView,floorTriangles}=await import('../src/commerce/view.ts')
// Every public link the game offers (RailWorld.commercialChoices uses this list).
const {publicLinks}=await import('../src/commerce/links.ts')
const {publicChoices}=await import('../src/commerce/public-links.ts')
const {Walker,flight}=await import('../src/station-access/walker.ts')
const {passagePlan}=await import('../src/station-passages/scenery.ts')
const {mainTextHeight,boardHeight}=await import('../src/station-passages/boards.ts')
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
const half={'tokyo-north-free-1f':4.2,'shinagawa-east-west-2f':10}
const goTo=(w,p)=>{w.look=Math.atan2(w.x-p[0],w.z-p[1]);w.move(w.dist(p),0)}
/** The guide offset sideways by `off` metres, corners mitred (same construction as the floor). */
function offset(path,off){
 const unit=(a,b)=>{const n=Math.hypot(b[0]-a[0],b[1]-a[1]);return [(b[0]-a[0])/n,(b[1]-a[1])/n]}
 return path.map((p,i)=>{const a=unit(path[Math.max(0,i-1)],path[Math.max(1,i)]),b=unit(path[Math.min(i,path.length-2)],path[Math.min(i+1,path.length-1)])
  const d=1+a[0]*b[0]+a[1]*b[1];return [p[0]-(a[1]+b[1])*off/d,p[1]+(a[0]+b[0])*off/d]})
}

for(const site of stationPublicCorridors){
 test(site.id+': from each gate end the walker reaches the far end of the passage and the other gate, both ways',()=>{
  const g=site.guide,extremes=[g[0],g.at(-1)]
  for(const e of site.ends){
   assert.equal(entrance(e.code)?.site,site,e.code+' enters this passage from its unpaid concourse')
   for(const far of extremes){
    const w=new CommerceWalk(site,e),i=g.findIndex(p=>p===e.point),from=i>=0?i:g.reduce((b,p,k)=>Math.hypot(p[0]-e.point[0],p[1]-e.point[1])<Math.hypot(g[b][0]-e.point[0],g[b][1]-e.point[1])?k:b,0)
    const route=far===g[0]?g.slice(0,from+1).reverse():g.slice(from)
    for(const p of route.slice(1)){goTo(w,p);assert(w.dist(p)<.05,`${e.code} → ${far}: stuck before ${p} at ${w.x.toFixed(2)},${w.z.toFixed(2)}`)}
    // and back to the gate it came from
    for(const p of [...route].reverse().slice(1))goTo(w,p)
    goTo(w,e.point);assert.equal(w.near,e,e.code+' back at its own gate')
   }
   for(const other of site.ends.filter(o=>o!==e)){
    const w=new CommerceWalk(site,e),a=g.findIndex(p=>p===e.point),b=g.findIndex(p=>p===other.point)
    const route=a<b?g.slice(a,b+1):g.slice(b,a+1).reverse()
    for(const p of route.slice(1))goTo(w,p)
    assert.equal(w.near,other,`${e.code} → ${other.code}: at the other gate`)
    assert.equal(w.place.ja,other.gate,'the HUD names that gate')
   }
  }
 })

 test(site.id+': the whole width is walkable end to end both ways (no pinch, no blocking geometry)',()=>{
  const h=half[site.id],lanes=site.id==='shinagawa-east-west-2f'?[-h+.5,-8.5,-3,0,3,8.5,h-.5]:[-h+.5,-2,0,2,h-.5]
  for(const off of lanes){
   const lane=offset(site.guide,off)
   for(const seq of [lane,[...lane].reverse()]){
    const w=new CommerceWalk(site,site.ends[0]);[w.x,w.z]=seq[0];assert(canStand(site,...seq[0]),`lane ${off} start`)
    for(const p of seq.slice(1)){goTo(w,p);assert(w.dist(p)<.05,`${site.id} lane ${off}: stuck before ${p.map(v=>v.toFixed(1))} at ${w.x.toFixed(2)},${w.z.toFixed(2)}`)}
   }
  }
 })

 test(site.id+': one connected floor (no unreachable pocket) and every walkable spot has a drawn floor',()=>{
  const pts=site.floor.flat(2),xs=pts.map(p=>p[0]),zs=pts.map(p=>p[1]),S=.5,x0=Math.min(...xs),z0=Math.min(...zs)
  const key=(i,j)=>i+','+j,ok=new Set()
  for(let i=0;x0+i*S<=Math.max(...xs);i++)for(let j=0;z0+j*S<=Math.max(...zs);j++)if(canStand(site,x0+i*S,z0+j*S))ok.add(key(i,j))
  const e=site.ends[0].point,start=[...ok].map(k=>k.split(',').map(Number)).reduce((b,c)=>Math.hypot(x0+c[0]*S-e[0],z0+c[1]*S-e[1])<Math.hypot(x0+b[0]*S-e[0],z0+b[1]*S-e[1])?c:b)
  const seen=new Set([key(...start)]),todo=[start]
  while(todo.length){const [i,j]=todo.pop();for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){const k=key(i+a,j+b);if(ok.has(k)&&!seen.has(k)){seen.add(k);todo.push([i+a,j+b])}}}
  assert.equal(seen.size,ok.size,`${ok.size-seen.size} walkable grid points cannot be reached`)
  const tris=[];for(const {floor} of floorTriangles(site,3.1))for(let i=0;i<floor.length;i+=9)tris.push([[floor[i],floor[i+2]],[floor[i+3],floor[i+5]],[floor[i+6],floor[i+8]]])
  const inTri=(x,z,a,b,c)=>{const s=(p,q)=>(q[0]-p[0])*(z-p[1])-(q[1]-p[1])*(x-p[0]),d1=s(a,b),d2=s(b,c),d3=s(c,a),t=1e-7;return !((d1<-t||d2<-t||d3<-t)&&(d1>t||d2>t||d3>t))}
  const missing=[...ok].filter((k,n)=>n%3===0).map(k=>k.split(',').map(Number)).filter(([i,j])=>!tris.some(([a,b,c])=>inTri(x0+i*S,z0+j*S,a,b,c)))
  assert.deepEqual(missing.slice(0,3),[],missing.length+' walkable points without floor')
 })
}

test('Shinagawa columns are solid: walking at one stops in front of it, and none stands on a gate or the centre line',()=>{
 const site=stationPublicCorridors.find(s=>s.id==='shinagawa-east-west-2f')
 assert(shinagawaColumns.length>=20)
 for(const c of shinagawaColumns){
  assert(!within(site,c.x,c.z),'column is a hole in the floor')
  for(const e of site.ends)assert(Math.hypot(c.x-e.point[0],c.z-e.point[1])>5)
  const w=new CommerceWalk(site,site.ends[0]);[w.x,w.z]=[c.x-c.u[0]*3,c.z-c.u[1]*3];goTo(w,[c.x+c.u[0]*3,c.z+c.u[1]*3])
  assert(Math.hypot(w.x-c.x,w.z-c.z)>=c.half+.19,'stopped short of the column')
 }
})

test('no free-passage point leads into a paid area without a gate reader and an accepted tap',()=>{
 const ids=new Set(stationPublicCorridors.map(s=>s.id))
 // 1. Tokyo: no public link leaves or enters the passage. Shinagawa (p48): its only public links are the stairs,
 //    lifts and escalator of its two ends down to the street; every site those links reach (and anything linked
 //    from there) has no railway end and links back only among themselves, so the passage's only ways into a paid
 //    area stay its two gate ends (and back out the gate it came in by).
 const shin='shinagawa-east-west-2f',ends=['shinagawa-takanawa-stair-west-top','shinagawa-takanawa-stair-east-top','shinagawa-takanawa-lift-west','shinagawa-takanawa-lift-east','shinagawa-konan-stair-top','shinagawa-konan-escalator-top']
 assert(!publicLinks.some(l=>l.from.site==='tokyo-north-free-1f'||l.to.site==='tokyo-north-free-1f'))
 assert.deepEqual(publicLinks.filter(l=>ids.has(l.from.site)||ids.has(l.to.site)).map(l=>l.id).sort(),[...ends].sort())
 const reach=new Set([shin]);for(let grew=true;grew;){grew=false;for(const l of publicLinks)for(const [a,b] of [[l.from.site,l.to.site],[l.to.site,l.from.site]])if(reach.has(a)&&!reach.has(b)){reach.add(b);grew=true}}
 assert(reach.size>=7)
 for(const id of reach)if(id!==shin){const s=sites.find(q=>q.id===id);assert(s&&id.startsWith('shinagawa-'),id);assert.equal(s.ends.length,0,id+' has no railway end');assert(!ids.has(id))}
 for(const s of sites)if(s.ends.length&&s.id!==shin)assert(!reach.has(s.id),s.id)
 for(const site of stationPublicCorridors){
  const own=publicLinks.filter(l=>l.from.site===site.id||(l.both&&l.to.site===site.id)).map(l=>l.from.site===site.id?l.id+':out':l.id+':back')
  for(let x=-130;x<220;x+=1)for(const z of [-150,-130,-110,-90,-60,-50,-20,0,15])if(within(site,x,z))for(const c of publicChoices(publicLinks,site.id,x,z))assert(own.includes(c.key)&&reach.has(c.target.site)&&c.target.site!==site.id,c.key)
  if(site.id!==shin)assert.deepEqual(own,[])
  assert(isSiteOpen(site,3*3600),'no closing hours that would trap a walker inside')
 }
 for(const id of reach)assert(isSiteOpen(sites.find(q=>q.id===id),3*3600),id+' is never closed')
 // 2. Every way out of a commerce walk (game.ts): a public link, a ride restart that lands *unpaid* at that
 //    gate end's station (RailWorld.enterCommerce), or leaving by the gate it came in by.
 const game=src('src/game.ts'),branch=game.slice(game.indexOf('if(world.commerce&&(k.startsWith'),game.indexOf("if(k==='access-link'&&world.beginCommerce())"))
 assert(branch.length>200&&branch.length<1500)
 assert.match(branch,/world\.usePublicLink\(key\)/);assert.match(branch,/\{commerce:e\.code,site:w\.site\.id,at:world\.clockNow\}/);assert.match(branch,/world\.leaveCommerce\(\)/)
 assert.doesNotMatch(branch,/enterLanding|enterTora|enterKamata|enterKanda|enterShibuya|enterComplex|paid|crossGate/)
 const world=src('src/scene/world.ts')
 assert.match(world,/enterCommerce\(code:string,site\?:string\)\{[\s\S]{0,600}w\.upper=true;w\.paid=false;w\.d=w\.top\+commerceOffset;w\.x=w\.stair\.x/)
 assert.match(world,/usePublicLink\(key:string\)\{[\s\S]{0,200}this\.walker\?\.paid!==false\)return false/)
 assert.match(world,/leaveCommerce\(\)\{const w=this\.commerce\?\.walk;if\(!w\|\|w\.near!==w\.origin\)return false/)
 assert.match(world,/if\(this\.azabudai\|\|this\.commerce\)return/,'no fare reader is offered inside a commerce walk')
 // 3. The walker RailWorld.enterCommerce makes (same class, same placement) stands outside the gate line,
 //    can only reach the platform through the reader with an accepted tap, and pays through onCross.
 for(const accept of [false,true]){
  const stair={d:0,x:2,width:2.14,floor:1,rise:5,run:9},w=new Walker(-20,-.6,{minD:-60,maxD:60,minX:-.6,maxX:4},stair),calls=[]
  w.upper=true;w.paid=false;w.d=w.top+entranceOffset;w.x=w.stair.x;w.onCross=enter=>{calls.push(enter);return accept}
  assert.equal(w.positionName,'unpaid-concourse');assert(atEntrance(w),'and it is the free passage threshold')
  for(const across of [0,-3,3,-.8,.8]){w.move(-30,across);assert(w.upper&&!w.paid&&w.u>=flight.gate,`no way past the gate line (across ${across})`)}
  assert.deepEqual(calls,[],'walking up to the gate never charges')
  // at the reader: a tap is needed; with it the wallet decides
  w.move(.3,0);assert(w.atReader);assert(w.tap());w.move(-30,0)
  assert.deepEqual(calls,[true]);assert.equal(w.paid,accept);assert.equal(!w.upper,accept)
 }
})

const read=(site)=>{const v=new CommerceView(site,site.ends[0]),planes=[],boxes=[];v.scene.updateMatrixWorld(true)
 v.scene.traverse(o=>{if(o.isMesh&&o.geometry?.type==='PlaneGeometry'&&o.material?.map)planes.push(o);if(o.isInstancedMesh)boxes.push(o)});return {v,planes,boxes}}
for(const site of stationPublicCorridors){
 test(site.id+': own finishes and JR-style boards, adverts and tactile line, not the bare default passage',()=>{
  assert(site.look?.floor&&site.look.wall&&site.look.plaque,'own look')
  for(const other of sites.filter(s=>!stationPublicCorridors.includes(s)))assert.notDeepEqual(other.look,site.look)
  const {v,planes,boxes}=read(site),colours=new Set()
  v.scene.traverse(o=>{if(o.isMesh&&!o.isInstancedMesh&&o.geometry?.type==='BufferGeometry')colours.add(o.material.color.getHex())})
  assert(colours.has(new T.Color(site.look.floor).getHex()),'floor in the site colour')
  const signs=planes.filter(o=>o.userData.style)
  assert(signs.some(o=>o.userData.style==='jr-exit'),'yellow exit boards');assert(signs.length>=6)
  const ads=planes.filter(o=>o.name==='light-box'||o.name==='column-screen');assert(ads.length>=(site.id==='shinagawa-east-west-2f'?40:20),'adverts: '+ads.length)
  assert(new Set(ads.map(o=>o.userData.advert)).size===4,'all four generated adverts used')
  assert(boxes.some(b=>b.material.color.getHex()===0xe9b50c),'yellow tactile guide line')
  // the COREDO A6 shop gallery no longer appears outside COREDO
  assert(!boxes.some(b=>[0xa4322a,0x624b3c].includes(b.material.color.getHex())),'no COREDO gallery frame here')
  for(const o of planes){assert.notEqual(o.material.side,T.DoubleSide,'text and pictures are single-sided');const s=new T.Vector3();o.matrixWorld.decompose(new T.Vector3(),new T.Quaternion(),s);assert(s.x>0)}
  v.dispose()
 })
 test(site.id+': every board is two faces back to back, each facing the walkers it is meant for, readable from 14 m',()=>{
  const plan=passagePlan(site.id,site.guide,half[site.id],site.look?.height??3.1,(x,z)=>within(site,x,z)),{v,planes}=read(site)
  for(const s of plan.signs){
   assert(boardHeight(s.width)/2<=s.y-2.05,'head room under the board');assert(s.y+boardHeight(s.width)/2<=(site.look?.height??3.1))
   assert(mainTextHeight(s.width)>=.3)
   for(const [f,back] of [[s.front,false],[s.back,true]]){
    const yaw=s.yaw+(back?Math.PI:0),n=[Math.sin(yaw),Math.cos(yaw)]
    const face=planes.filter(o=>Math.hypot(o.position.x-s.x,o.position.z-s.z)<.05&&Math.abs(o.position.y-s.y)<.01).filter(o=>{const m=new T.Vector3(0,0,1).applyQuaternion(o.quaternion);return m.x*n[0]+m.z*n[1]>.999})
    assert.equal(face.length,1);assert.equal(face[0].userData.ja,f.ja)
    const p=s.seenFrom.find(q=>(q[0]-s.x)*n[0]+(q[1]-s.z)*n[1]>0);assert(p,f.ja+' has walkers in front of it')
    const d=Math.hypot(p[0]-s.x,p[1]-s.z);assert(d<=mainTextHeight(s.width)*120);for(let t=0;t<1;t+=.02)assert(within(site,s.x+(p[0]-s.x)*t,s.z+(p[1]-s.z)*t))
   }
  }
  v.dispose()
 })
}
