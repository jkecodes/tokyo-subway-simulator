// 品川 2F 東西自由通路: both ends down to the street (p48, src/shinagawa-ends). Walked headlessly with the game's own
// CommerceWalk (collision unchanged) and the public-link rules RailWorld uses (publicChoices + the same switch as
// completePublicLink): from each JR gate end to each street end and back. Floors: one connected walk each, every
// walkable spot drawn, stairs without see-through gaps; head room over every walk clear of structure and boards;
// every link labelled both ways and signed near both its ends; the new geometry where OSM puts it.
import test from 'node:test'
import assert from 'node:assert/strict'
const ctx2d=()=>new Proxy({},{get(t,k){if(k in t)return t[k];if(k==='measureText')return s=>({width:String(s).length*10});return ()=>{}},set(t,k,v){t[k]=v;return true}})
globalThis.document??={createElement:()=>({width:256,height:256,style:{},getContext:ctx2d,toDataURL:()=>''}),documentElement:{lang:'ja'},fonts:{check:()=>true}}
const {sites,entrance}=await import('../src/commerce/registry.ts')
const {canStand,CommerceWalk}=await import('../src/commerce/walk.ts')
const {CommerceView,floorTriangles}=await import('../src/commerce/view.ts')
const {publicLinks}=await import('../src/commerce/links.ts')
const {publicChoices,publicApproach,reachOf,LINK_REACH,LINK_APPROACH}=await import('../src/commerce/public-links.ts')
const {shinagawaEndSites,shinagawaLinks,LIFT_SECONDS,dropFloor}=await import('../src/shinagawa-ends/index.ts')
const {ctx,stairPlan,escPlan,th}=await import('../src/shinagawa-ends/geometry.ts')
const {endsSolids,endsBlocks,endsBoards,inPoly}=await import('../src/shinagawa-ends/scenery.ts')
const {mainTextHeight,boardHeight}=await import('../src/station-passages/boards.ts')
const D=JSON.parse((await import('node:fs')).readFileSync(new URL('../docs/stations/shinagawa/passage-ends.json',import.meta.url),'utf8'))
const site=id=>sites.find(s=>s.id===id)
const P='shinagawa-east-west-2f',passage=site(P)
const viewOf=id=>id===P?{view:'2f',side:'konan',site:id}:id.endsWith('street')?{view:'street',side:id.includes('takanawa')?'takanawa':'konan',site:id}:id.endsWith('escalator')?{view:'escalator',side:'konan',site:id}:{view:'stair',side:id.includes('takanawa')?'takanawa':'konan',site:id}
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])

/** Grid route (0.5 m, 8 neighbours, canStand cells, straight runs checked every 0.1 m) between two floor points. */
function route(s,a,b){
 const pts=s.floor.flat(2),x0=Math.min(...pts.map(p=>p[0]))-1,z0=Math.min(...pts.map(p=>p[1]))-1,S=.5
 const W=Math.ceil((Math.max(...pts.map(p=>p[0]))+1-x0)/S)+1,H=Math.ceil((Math.max(...pts.map(p=>p[1]))+1-z0)/S)+1
 const ok=new Uint8Array(W*H),prev=new Int32Array(W*H).fill(-1),at=k=>[x0+(k%W)*S,z0+Math.floor(k/W)*S]
 for(let k=0;k<W*H;k++){const [x,z]=at(k);ok[k]=canStand(s,x,z)?1:0}
 const near=p=>{const i=Math.round((p[0]-x0)/S),j=Math.round((p[1]-z0)/S),c=[]
  for(let a=-4;a<=4;a++)for(let b=-4;b<=4;b++){const k=(j+b)*W+i+a;if(i+a>=0&&j+b>=0&&i+a<W&&j+b<H&&ok[k])c.push(k)}
  c.sort((u,v)=>dist(at(u),p)-dist(at(v),p));return c.find(k=>clear(s,at(k),p))??-1}
 const A=near(a),B=near(b);assert(A>=0&&B>=0,s.id+' route ends on the floor')
 const q=[A];prev[A]=A
 for(let i=0;i<q.length&&prev[B]<0;i++){const k=q[i],cx=k%W,cz=Math.floor(k/W)
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){const nx=cx+dx,nz=cz+dz,n=nz*W+nx
   if(nx<0||nz<0||nx>=W||nz>=H||!ok[n]||prev[n]>=0)continue
   if(dx&&dz&&!(ok[cz*W+nx]&&ok[nz*W+cx]))continue
   prev[n]=k;q.push(n)}}
 assert(prev[B]>=0,`${s.id}: no route ${a} → ${b}`)
 const cells=[];for(let k=B;k!==A;k=prev[k])cells.push(at(k));cells.push(at(A));cells.reverse()
 const out=[a];let i=0
 const all=[a,...cells,b]
 while(i<all.length-1){let j=all.length-1;while(j>i+1&&!clear(s,all[i],all[j]))j--;out.push(all[j]);i=j}
 return out
}
function clear(s,a,b){const n=Math.ceil(dist(a,b)/.1);for(let i=0;i<=n;i++)if(!canStand(s,a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n))return false;return true}
function walkTo(w,b){
 for(const p of route(w.site,[w.x,w.z],b).slice(1)){const from=[w.x,w.z]
  // aim and walk; at a concave corner the walker slides along one axis first, so it keeps walking (as W held)
  for(let k=0;k<4&&w.dist(p)>.01;k++){w.look=Math.atan2(w.x-p[0],w.z-p[1]);w.move(w.dist(p),0)}
  assert(w.dist(p)<.06,`${w.site.id}: stuck before ${p.map(v=>v.toFixed(2))} at ${w.x.toFixed(2)},${w.z.toFixed(2)} (from ${from.map(v=>v.toFixed(3))})`)}
 return w
}
/** RailWorld.usePublicLink / completePublicLink, without the fare walker: the same choice list and switch. */
function take(w,key){
 const c=publicChoices(publicLinks,w.site.id,w.x,w.z).find(c=>c.key===key)
 assert(c,`${key} offered at ${w.site.id} ${w.x.toFixed(1)},${w.z.toFixed(1)}`)
 const s=site(c.target.site);assert(canStand(s,...c.target.at),key+' lands on the floor')
 const n=new CommerceWalk(s,w.origin);[n.x,n.z]=c.target.at;n.look=w.look;n.travel=w.travel;return n
}
const go=(w,steps)=>{for(const s of steps)w=typeof s==='string'?take(w,s):walkTo(w,s);return w}

const T2=th
const trips={
 'Takanawa · Route 15 side stairs → bus stop sidewalk':{out:[T2.w686575955.top,'shinagawa-takanawa-stair-west-top:out',T2.w686575955.bottom,'shinagawa-takanawa-stair-west-foot:out',[-139.9,7]],
  back:[T2.w686575955.bottom,'shinagawa-takanawa-stair-west-foot:back',T2.w686575955.top,'shinagawa-takanawa-stair-west-top:back'],street:'shinagawa-takanawa-street'},
 'Takanawa · Keikyu side stairs → forecourt':{out:[T2.w686575951.top,'shinagawa-takanawa-stair-east-top:out',T2.w686575951.bottom,'shinagawa-takanawa-stair-east-foot:out',[-133,-55]],
  back:[T2.w686575951.bottom,'shinagawa-takanawa-stair-east-foot:back',T2.w686575951.top,'shinagawa-takanawa-stair-east-top:back'],street:'shinagawa-takanawa-street'},
 'Takanawa · lift (Route 15 side)':{out:[T2.n6435373301['2f'],'shinagawa-takanawa-lift-west:out',[-139.5,25]],back:[T2.n6435373301.ground,'shinagawa-takanawa-lift-west:back'],street:'shinagawa-takanawa-street'},
 'Takanawa · lift (Keikyu side)':{out:[T2.n6435373302['2f'],'shinagawa-takanawa-lift-east:out',[-128,-20]],back:[T2.n6435373302.ground,'shinagawa-takanawa-lift-east:back'],street:'shinagawa-takanawa-street'},
 'Konan · main stair → bus island and the bus stop sidewalk':{out:[T2.w686588779.top,'shinagawa-konan-stair-top:out',T2.w686588779.bottom,'shinagawa-konan-stair-foot:out',[214,-62],[179.6,-86]],
  back:[T2.w686588779.bottom,'shinagawa-konan-stair-foot:back',T2.w686588779.top,'shinagawa-konan-stair-top:back'],street:'shinagawa-konan-street'},
 'Konan · down the stair, back up the escalator (up only)':{out:[T2.w686588779.top,'shinagawa-konan-stair-top:out',T2.w686588779.bottom,'shinagawa-konan-stair-foot:out',[163.5,-66]],
  back:[T2.w1503807250.bottom,'shinagawa-konan-escalator-foot:out',T2.w1503807250.top,'shinagawa-konan-escalator-top:out'],street:'shinagawa-konan-street'},
}
for(const code of ['J25','JK20'])for(const [name,t] of Object.entries(trips)){
 test(`${code} gate end → ${name} → back to the same gate (CommerceWalk collision, public links)`,()=>{
  const e=entrance(code,P);assert.equal(e?.site,passage)
  let w=go(new CommerceWalk(passage,e.end),t.out)
  assert.equal(w.site.id,t.street,'at street level');assert(w.elevation<-5.5,'one storey below the passage: '+w.elevation.toFixed(2))
  w=go(w,t.back);assert.equal(w.site,passage)
  w=walkTo(w,e.end.point);assert.equal(w.near,e.end,'back at the gate it came in by')
 })
}

test('every Shinagawa link: thresholds on both floors, offered there, labelled both ways; lifts take time; escalator up only',()=>{
 assert.equal(shinagawaLinks.length,10)
 for(const l of shinagawaLinks){
  assert(publicLinks.includes(l))
  for(const t of [l.from,l.to])assert(canStand(site(t.site),...t.at),l.id+' '+t.site)
  assert(publicChoices(publicLinks,l.from.site,...l.from.at).some(c=>c.key===l.id+':out'))
  assert.equal(publicChoices(publicLinks,l.to.site,...l.to.at).some(c=>c.key===l.id+':back'),l.both)
  for(const n of [l.label,l.reverseLabel].filter(Boolean))for(const k of ['ja','en','zh'])assert(n[k]?.length>3,l.id+' '+k)
  if(l.both){assert(l.reverseLabel&&l.reverseLabel.ja!==l.label.ja,l.id+' reads differently each way')}
  if(l.id.includes('lift')){assert.equal(l.liftSeconds,LIFT_SECONDS);assert(LIFT_SECONDS>0)}else assert(!l.liftSeconds)
  if(l.id.includes('escalator'))assert.equal(l.both,false,'up only')
  // a lift joins 2F and the street: the arrival is a storey away
  const dy=site(l.to.site).elevation(...l.to.at)-site(l.from.site).elevation(...l.from.at)
  if(l.id.includes('lift'))assert(dy<-5.5,l.id+' '+dy)
  else assert(Math.abs(dy)<.05,l.id+': a stair or escalator link steps across, not up ('+dy.toFixed(3)+')')
 }
 // the escalator top never offers the way down, and no 2F point offers the escalator
 for(let x=135;x<150;x+=.25)for(let z=-72;z<-60;z+=.25)if(canStand(passage,x,z))assert(!publicChoices(publicLinks,P,x,z).some(c=>c.key.startsWith('shinagawa-konan-escalator')))
 for(const s of shinagawaEndSites){assert.equal(s.ends.length,0,s.id+' has no railway end');assert(entrance('J25',s.id)?.site!==s)}
})

for(const s of shinagawaEndSites){
 test(s.id+': one connected walk, every walkable spot drawn, guide walkable',()=>{
  const pts=s.floor.flat(2),S=.25,x0=Math.min(...pts.map(p=>p[0])),z0=Math.min(...pts.map(p=>p[1]))
  const ok=new Set(),key=(i,j)=>i+','+j
  for(let i=0;x0+i*S<=Math.max(...pts.map(p=>p[0]));i++)for(let j=0;z0+j*S<=Math.max(...pts.map(p=>p[1]));j++)if(canStand(s,x0+i*S,z0+j*S))ok.add(key(i,j))
  const start=[...ok][0].split(',').map(Number),seen=new Set([key(...start)]),todo=[start]
  while(todo.length){const [i,j]=todo.pop();for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){const k=key(i+a,j+b);if(ok.has(k)&&!seen.has(k)){seen.add(k);todo.push([i+a,j+b])}}}
  assert.equal(seen.size,ok.size,`${ok.size-seen.size} walkable grid points cannot be reached`)
  const tris=[];for(const {floor} of floorTriangles(s,3.1))for(let i=0;i<floor.length;i+=9)tris.push([[floor[i],floor[i+2]],[floor[i+3],floor[i+5]],[floor[i+6],floor[i+8]]])
  const inTri=(x,z,a,b,c)=>{const f=(p,q)=>(q[0]-p[0])*(z-p[1])-(q[1]-p[1])*(x-p[0]),d1=f(a,b),d2=f(b,c),d3=f(c,a),t=1e-7;return !((d1<-t||d2<-t||d3<-t)&&(d1>t||d2>t||d3>t))}
  const missing=[...ok].filter((k,n)=>n%2===0).map(k=>k.split(',').map(Number)).filter(([i,j])=>!tris.some(([a,b,c])=>inTri(x0+i*S,z0+j*S,a,b,c)))
  assert.deepEqual(missing.slice(0,3),[],missing.length+' walkable points without floor')
  const w=new CommerceWalk(s,{point:s.guide[0],facing:0});for(const p of s.guide.slice(1))walkTo(w,p)
  const v=new CommerceView(s,{point:s.guide[0],facing:0,code:'',line:'',name:'',en:'',gate:''});v.dispose()
 })
}

test('stairs have no see-through gap: a tread or the landing under every walker on the flight; steps within station limits',()=>{
 const blocks=endsBlocks(viewOf('shinagawa-konan-stair'))
 const inBlock=(b,x,z)=>{const c=Math.cos(b.yaw),s=Math.sin(b.yaw),dx=x-b.x,dz=z-b.z,lx=dx*c-dz*s,lz=dx*s+dz*c;return Math.abs(lx)<=b.w/2+1e-6&&Math.abs(lz)<=b.d/2+1e-6}
 for(const s of ctx.stairs){
  const p=stairPlan(s);assert(p.h<=.17+1e-9&&p.h>.14,s.id+' riser '+p.h);assert(p.land>=1.5-1e-9,s.id+' landing '+p.land)
  for(let d=.02;d<p.L-.02;d+=.07)for(const c of [-s.width/2+.25,0,s.width/2-.25]){
   const x=s.top[0]+p.u[0]*d+p.a[0]*c,z=s.top[1]+p.u[1]*d+p.a[1]*c,y=p.y(d)
   assert(blocks.some(b=>b.kind==='tread'&&inBlock(b,x,z)&&b.y1>=y-.01&&b.y1<=y+.2),`${s.id}: nothing under d ${d.toFixed(2)} c ${c}`)
  }
 }
 const e=escPlan();assert(Math.abs(e.angle*180/Math.PI)<=30.5,'escalator at most 30°: '+(e.angle*180/Math.PI).toFixed(1))
})

test('head room: no solid, parapet, post or board inside 2.1 m over any walk (2F floors, stairs, escalator, streets)',()=>{
 const inBlock=(b,x,z,pad=0)=>{const c=Math.cos(b.yaw),s=Math.sin(b.yaw),dx=x-b.x,dz=z-b.z,lx=dx*c-dz*s,lz=dx*s+dz*c;return Math.abs(lx)<=b.w/2+pad&&Math.abs(lz)<=b.d/2+pad}
 let checked=0
 for(const s of [passage,...shinagawaEndSites]){
  const v=viewOf(s.id),solids=endsSolids(v),blocks=endsBlocks(v),boards=endsBoards(v)
  const pts=s.floor.flat(2),S=s.id===P?1:.5,x0=Math.min(...pts.map(p=>p[0])),z0=Math.min(...pts.map(p=>p[1]))
  for(let x=x0;x<=Math.max(...pts.map(p=>p[0]));x+=S)for(let z=z0;z<=Math.max(...pts.map(p=>p[1]));z+=S){
   if(!canStand(s,x,z))continue
   if(s.id===P&&x>-140&&x<130&&z<-45)continue          // the old passage strip: tests/free-passages.test.mjs
   const y=s.elevation(x,z);checked++
   for(const o of solids)if(o.polys.some(p=>inPoly(x,z,p))){
    if(o.kind==='station'&&Math.abs(y)<.6)continue       // the 2F mass seen from outside is the hall the walker stands in
    assert(o.y1<=y+.05||o.y0>=y+2.1,`${s.id}: ${o.kind} ${o.y0.toFixed(2)}–${o.y1.toFixed(2)} over ${x.toFixed(1)},${z.toFixed(1)} floor ${y.toFixed(2)}`)
   }
   for(const b of blocks){
    const step=['tread','nosing','esc-step'].includes(b.kind)   // the steps are what the walker stands on
    if(!inBlock(b,x,z,step?0:.2))continue
    assert(b.y1<=y+(step?.2:.05)||b.y0>=y+2.1,`${s.id}: ${b.kind} ${b.y0.toFixed(2)}–${b.y1.toFixed(2)} at ${x.toFixed(1)},${z.toFixed(1)} floor ${y.toFixed(2)}`)
   }
   for(const b of boards){
    const plate={x:b.x,z:b.z,w:b.width,d:.06,yaw:b.yaw}
    if(inBlock(plate,x,z,.2))assert(b.y-boardHeight(b.width)/2>=y+2.1,`board ${b.front.ja} low over ${s.id} ${x.toFixed(1)},${z.toFixed(1)}`)
    const top=b.y+b.width*.125+.08
    for(const [q,base] of [[b.post,0],...(b.posts??[]).map(q=>[q,b.postBase])])if(q&&dist(q,[x,z])<=.26)assert(base>=y+2.1||top<=y+.05,`post of ${b.front.ja} in the walk of ${s.id}`)
   }
  }
 }
 assert(checked>5000,checked)
})

test('boards: two faces back to back at every link end, readable, and drawn single-sided',()=>{
 const boards=endsBoards(viewOf(P))
 for(const b of boards){assert(b.back&&b.front.ja!==b.back.ja,b.front.ja);assert(mainTextHeight(b.width)>=.3)}
 for(const l of shinagawaLinks)for(const t of [l.from,l.to])assert(boards.some(b=>dist([b.x,b.z],t.at)<15),`no board within 15 m of ${l.id} (${t.site})`)
 for(const s of [passage,site('shinagawa-takanawa-street'),site('shinagawa-konan-street')]){
  const v=new CommerceView(s,s.ends[0]??{point:s.guide[0],facing:0,code:'',line:'',name:'',en:'',gate:''}),faces=[]
  v.scene.traverse(o=>{if(o.isMesh&&o.geometry?.type==='PlaneGeometry'&&o.userData.ja)faces.push(o)})
  for(const b of boards){
   const here=faces.filter(o=>Math.hypot(o.position.x-b.x,o.position.z-b.z)<.05&&Math.abs(o.position.y-b.y)<.01)
   assert.equal(here.length,2,b.front.ja);assert.deepEqual(here.map(o=>o.userData.ja).sort(),[b.front.ja,b.back.ja].sort())
   for(const o of here)assert.equal(o.material.side,0,'FrontSide')
  }
  v.dispose()
 }
})

test('alignment with the OSM data (docs/stations/shinagawa/passage-ends.json), within the documented shifts',()=>{
 const osm=ctx.osm,on=(p,a,b)=>Math.abs((p[0]-a[0])*(b[1]-a[1])-(p[1]-a[1])*(b[0]-a[0]))/dist(a,b)
 for(const [id,at] of Object.entries(osm.lifts)){const l=ctx.lifts.find(q=>q.id===id);assert(dist(l.at,at)<.06,id)}
 const st=id=>ctx.stairs.find(s=>s.id===id),[a955,b955]=osm.stairs.w686575955,[a951,b951]=osm.stairs.w686575951,[a779,b779]=osm.stairs.w686588779
 assert(dist(st('w686575955').bottom,b955)<.06&&on(st('w686575955').top,a955,b955)<.06&&dist(st('w686575955').top,a955)<1.6)
 assert(dist(st('w686575951').top,a951)<.06&&on(st('w686575951').bottom,a951,b951)<.06&&dist(st('w686575951').bottom,b951)<3.5)
 assert(dist(st('w686588779').bottom,b779)<.06&&Math.abs(st('w686588779').top[1]-b779[1])<2&&dist(st('w686588779').top,a779)<7.5)
 const [ea,eb]=osm.stairs.w1503807250
 assert(Math.abs(ctx.escalator.top[0]-ea[0])<.06&&Math.abs(ctx.escalator.bottom[0]-eb[0])<.06&&Math.abs(ctx.escalator.top[1]-ea[1])<4.1&&Math.abs(ctx.escalator.bottom[1]-eb[1])<4.1)
 // the street walk takes in the sidewalk OSM joins to the passage's west end; the 2F roof ends at the East Building face
 assert(canStand(site('shinagawa-takanawa-street'),...osm.westEnd))
 assert(Math.abs(ctx.facadeX-osm.eastEnd[0])<1)
 for(const side of ['takanawa','konan'])for(const b of ctx.bus[side]){const o=D[side].busStops.find(q=>q.osm===b.osm);assert(dist(b.at,[o.localX,o.localZ])<3.6,b.osm)}
 // the passage's own west end keeps the documented offset from OSM (not realigned)
 const g=passage.guide[0];assert.deepEqual([+(g[0]-osm.westEnd[0]).toFixed(1),+(g[1]-osm.westEnd[1]).toFixed(1)],D.passage.gameVsOsm.westEndDeltaM)
 // ground levels from GSI DEM5A: every sample within 0.35 m of the fitted plane; the passage 9.8 m T.P.
 for(const side of ['takanawa','konan']){const [a,b,c]=ctx.ground[side];for(const [x,z,e] of ctx.dem[side])assert(Math.abs(a+b*x+c*z-e)<.35,side+' '+x+','+z)}
 assert.equal(ctx.passageTP,9.8)
})

// p52: p49 QA walked the ground and the deck but never found where F works at the four vertical moves.
test('wide stairs: F is offered across the whole flight at head and foot, and the arrival keeps the lane',()=>{
 for(const l of shinagawaLinks.filter(q=>/stair/.test(q.id))){
  const s=ctx.stairs.find(q=>l.id.includes(q.id==='w686588779'?'konan':q.id==='w686575955'?'west':'east')),p=stairPlan(s)
  for(const [t,other,key] of [[l.from,l.to,l.id+':out'],[l.to,l.from,l.id+':back']]){
   assert.ok(t.span&&other.span,l.id+' spanned at both ends');assert.deepEqual(t.at,other.at,l.id+': one spot, two floors')
   assert.ok(Math.abs(t.span.axis[0]*p.u[0]+t.span.axis[1]*p.u[1])<1e-9,'span runs across the flight')
   assert.ok(t.span.half>=s.width/2-.35,l.id+' covers the stair width')
   const here=site(t.site),there=site(other.site)
   for(let o=-s.width/2+.25;o<=s.width/2-.25+1e-9;o+=.25){
    const x=t.at[0]+t.span.axis[0]*o,z=t.at[1]+t.span.axis[1]*o
    assert.ok(canStand(here,x,z),`${l.id} ${t.site}: lane ${o.toFixed(2)} on the floor`)
    const c=publicChoices(publicLinks,t.site,x,z).find(q=>q.key===key);assert.ok(c,`${key} offered in lane ${o.toFixed(2)}`)
    assert.ok(canStand(there,...c.target.at),key+' lands on the floor')
    const lane=(c.target.at[0]-other.at[0])*other.span.axis[0]+(c.target.at[1]-other.at[1])*other.span.axis[1]
    assert.ok(Math.abs(lane-Math.max(-other.span.half,Math.min(other.span.half,o)))<1e-9,key+' keeps the lane')
   }
  }
 }
 // the 8 m 港南口 stair: 3 m off the axis was outside the old 1.65 m disc
 const k=th.w686588779,c=publicChoices(publicLinks,P,k.top[0],k.top[1]-3)
 assert.ok(c.some(q=>q.key==='shinagawa-konan-stair-top:out'))
 // wide zones never reach another link's zone
 for(const l of shinagawaLinks)for(const t of [l.from,l.to])for(const m of shinagawaLinks)for(const u of [m.from,m.to])
  if(m!==l&&u.site===t.site&&!(u.at[0]===t.at[0]&&u.at[1]===t.at[1]))
   for(let o=-(t.span?.half??0);o<=(t.span?.half??0)+1e-9;o+=.1)assert.ok(reachOf(u,t.at[0]+(t.span?.axis[0]??0)*o,t.at[1]+(t.span?.axis[1]??0)*o)>2*LINK_REACH-.2,l.id+' and '+m.id+' overlap')
})

test('approach hint: each link is named a few metres before its F zone, with the way to it',()=>{
 for(const l of shinagawaLinks)for(const [t,key,name] of [[l.from,l.id+':out',l.label],...(l.both?[[l.to,l.id+':back',l.reverseLabel??l.label]]:[])]){
  const s=site(t.site)
  // the nearest point of the zone line: the threshold, or across a wide stair the point of its span straight ahead
  const zone=(x,z)=>{const o=t.span?Math.max(-t.span.half,Math.min(t.span.half,(x-t.at[0])*t.span.axis[0]+(z-t.at[1])*t.span.axis[1])):0
   return [t.at[0]+(t.span?.axis[0]??0)*o,t.at[1]+(t.span?.axis[1]??0)*o]}
  // start points about 5.6 m out on the floor; straight in where the line is clear, else along a floor route
  const starts=[];for(let dx=-6;dx<=6;dx+=.5)for(let dz=-6;dz<=6;dz+=.5){const q=[t.at[0]+dx,t.at[1]+dz],d=reachOf(t,...q)
   if(d>LINK_REACH+3.7&&d<LINK_REACH+4.2&&canStand(s,...q))starts.push(q)}
  const straight=starts.filter(q=>clear(s,q,zone(...q)))
  assert.ok(starts.length,key+' has floor 5.6 m out')
  for(const q of straight.length?straight.filter((_,i)=>i%3===0):[starts[0]]){
   const path=straight.length?[zone(...q)]:route(s,q,t.at).slice(1),w=new CommerceWalk(s,{point:t.at,facing:0})
   ;[w.x,w.z]=q
   let last=Infinity,named=false,k=0,done=false
   for(let i=0;i<400&&!done;i++){
    const goal=straight.length?zone(w.x,w.z):path[Math.min(k,path.length-1)]
    if(Math.hypot(w.x-goal[0],w.z-goal[1])<.12){if(k<path.length-1){k++;continue}}
    else w.look=Math.atan2(w.x-goal[0],w.z-goal[1])
    const off=publicChoices(publicLinks,s.id,w.x,w.z),ahead=publicApproach(publicLinks,s.id,w.x,w.z,w.look)
    if(off.some(c=>c.key===key)){assert.equal(ahead,undefined,'no hint once F works');done=true;break}
    if(ahead?.key===key){named=true;assert.equal(ahead.name,name);assert.ok(ahead.metres<=LINK_APPROACH)
     if(straight.length){assert.equal(ahead.bearing,'ahead',key+' lies ahead');assert.ok(ahead.metres<=last+1e-9);last=ahead.metres}
     else assert.notEqual(ahead.bearing,'behind',key)}
    w.move(.1,0)
   }
   assert.ok(done,`${key}: reached the F zone from ${q.map(v=>v.toFixed(1))}`)
   assert.ok(named,`${key}: named before the zone, from ${q.map(v=>v.toFixed(1))}`)
  }
 }
 // bearings follow the heading
 const t=th.n6435373301['2f'],at=[t[0],t[1]+4]
 const look=Math.atan2(at[0]-t[0],at[1]-t[1])   // facing the lift door
 assert.equal(publicApproach(publicLinks,P,...at,look)?.bearing,'ahead')
 assert.equal(publicApproach(publicLinks,P,...at,look+Math.PI)?.bearing,'behind')
 // look + 90° faces the walker's old left (forward (-sin, -cos), right (cos, -sin)): the door is then on the right
 assert.equal(publicApproach(publicLinks,P,...at,look+Math.PI/2)?.bearing,'right')
 assert.equal(publicApproach(publicLinks,P,...at,look-Math.PI/2)?.bearing,'left')
 assert.equal(publicApproach(publicLinks,P,0,-58,0),undefined,'nothing named mid-passage')
})

test('tactile strips (点状ブロック) mark every stair head and foot, lift door and escalator landing, flat on the floor',()=>{
 const tiles=endsBlocks(viewOf(P)).filter(b=>b.kind==='tactile')
 assert.equal(tiles.length,ctx.stairs.length*2+ctx.lifts.length*2+2)
 for(const l of shinagawaLinks)for(const t of [l.from,l.to]){
  const near=tiles.filter(b=>Math.hypot(b.x-t.at[0],b.z-t.at[1])<2.2)
  assert.ok(near.length>=1,`a strip by ${l.id} (${t.site})`)
  const y=site(t.site).elevation(...t.at)
  assert.ok(near.some(b=>Math.abs(b.y1-y)<.05),`${l.id} strip at the floor of ${t.site}: ${near.map(b=>b.y1.toFixed(2))} vs ${y.toFixed(2)}`)
 }
})

// Gemini QA (p52): the 高輪口 lift's F button at 1F read 「エレベーター ↑ 2F 2F 東西自由通路（高輪口） (F)」.
test('no public link label names its floor twice or repeats a word (every link the game offers, both ways, ja/en/zh)',()=>{
 assert.equal(dropFloor('↑ 2F','2F 東西自由通路（高輪口）'),'東西自由通路（高輪口）')
 assert.equal(dropFloor('↓ 1F','高輪口　国道15号（第一京浜）歩道'),'高輪口　国道15号（第一京浜）歩道')
 const lift=shinagawaLinks.find(l=>l.id==='shinagawa-takanawa-lift-west')
 assert.deepEqual(lift.reverseLabel,{ja:'エレベーター ↑ 2F 東西自由通路（高輪口）',en:'Lift · ↑ 2F East–West Free Passage · Takanawa side',zh:'電梯 ↑ 2F 東西自由通道（高輪口）'})
 const bad=[];let n=0
 for(const l of publicLinks)for(const name of [l.label,l.reverseLabel].filter(Boolean))for(const k of ['ja','en','zh']){
  const t=name[k],floors=t.match(/(?<![A-Za-z0-9])B?\d+F(?![A-Za-z0-9])/g)??[],words=t.split(/[\s　・·]+/).filter(Boolean);n++
  if(new Set(floors).size<floors.length||words.some((w,i)=>i&&w===words[i-1]))bad.push(l.id+' '+k+': '+t)
 }
 assert.deepEqual(bad,[]);assert.ok(n>=90,n+' labels')
})

// p55 (QA, ?qa-spawn=shinagawa-takanawa-lift): the 2F lift front read as a plain tiled wall: the passage wall stood
// between the walk and the lift's glass face, the door, frame and plate behind it. Rays from eye height at each lift's
// threshold, 2F and street, toward its door: past the glass the first thing met is a door leaf (not a wall), and at
// the height of the sign above the frame the lift sign. Headless ray test on the scene the game builds (CommerceView);
// nothing here is a claim about rendered pixels (未實測 in a browser).
test('高輪口 lifts: a visible front at both levels, door leaves in a frame and the lift sign, no wall in front of it',async()=>{
 const T=await import('three')
 const {liftFronts,liftOpenings}=await import('../src/shinagawa-ends/geometry.ts')
 const fronts=liftFronts();assert.equal(fronts.length,ctx.lifts.length*2)
 assert.equal(liftOpenings().length,ctx.lifts.length);assert.equal(passage.openings.length,ctx.openings.length+ctx.lifts.length)
 const first=(scene,o,d)=>{scene.updateMatrixWorld(true);const r=new T.Raycaster(o,d,0,8)
  return r.intersectObjects(scene.children,true).find(h=>h.object.isMesh&&!h.object.material?.transparent)}
 for(const f of fronts){
  const id=f.level==='2f'?P:'shinagawa-takanawa-street',s=site(id),t=th[f.id][f.level==='2f'?'2f':'ground']
  assert.ok(canStand(s,...t),f.id+' '+f.level+' threshold on the floor')
  const v=new CommerceView(s,{point:s.guide[0],facing:0,code:'',line:'',name:'',en:'',gate:''})
  try{
   const names=[]
   for(const [dx,y] of [[-.25,1],[.25,1.6],[-.6,1.3],[.6,1.3],[0,LIFT_SIGN_Y]]){   // (the two leaves meet at the centre)
    const o=new T.Vector3(t[0],f.y+1.6,t[1]),to=new T.Vector3(f.x+dx,f.y+y,y===LIFT_SIGN_Y?f.z-f.n[1]*(f.wall-.02):f.z),h=first(v.scene,o,to.clone().sub(o).normalize())
    names.push(h?.object.name??'nothing')
    assert.ok(h,`${f.id} ${f.level}: something at the door`)
    // (p56: the leaves stand up to 0.2 m behind the glass face, recessed in their frame)
    assert.ok(h.distance<=o.distanceTo(to)+.25,`${f.id} ${f.level}: met at the lift, ${h.distance.toFixed(2)} m (${h.object.name||'unnamed'})`)
   }
   assert.deepEqual(names,['shinagawa-lift-door','shinagawa-lift-door','shinagawa-lift-door','shinagawa-lift-door','lift-sign'],f.id+' '+f.level)
   // The frame round it: jambs and head of the lift's own frame, the plate above.
   assert.ok(endsBlocks(viewOf(id)).filter(b=>b.kind==='lift-frame'&&Math.abs(b.x-f.x)<1.2&&Math.abs(b.z-f.z)<.3&&Math.abs(b.y0-f.y)<2.4).length>=3,f.id+' '+f.level+' frame')
   let plate=false;v.scene.traverse(o=>{if(o.name==='lift-plate'&&Math.abs(o.position.x-f.x)<.05&&Math.abs(o.position.z-f.z)<.3&&o.position.y>f.y+LIFT_SIGN_Y)plate=true});assert.ok(plate,f.id+' '+f.level+' plate')
  }finally{v.dispose()}
 }
})
const LIFT_SIGN_Y=2.52

// p56 (issue #15, QA p53 lift-2f-door.png / lift-1f-back.png / lift-1f-near.png: the 2F front still read as a tiled
// wall, the 1F front as a concrete wall). At every 高輪口 lift door, 2F and street: two leaves split by a dark seam and
// set back in their frame, the frame's jambs and head, a hall indicator in the head (numeral, ▲ / ▼ lamps lit for the
// way the car goes from that floor) and a call plate on the jamb, all facing the walk; the glass shaft open in front
// of the door; frame and leaves in hairline metal, unlike the wall round them. Rays from eye height on the approach
// (every standable spot 1.5–8 m out, ±3 m across, both levels) meet the lift front first. Headless (未實測 in a browser).
test('高輪口 lifts (p56): leaves with a centre seam, recessed in a metal frame, indicator and call plate, seen first from the approach',async()=>{
 const T=await import('three')
 const {liftFronts}=await import('../src/shinagawa-ends/geometry.ts')
 const {LIFT_JAMB,LIFT_HEAD,LIFT_RECESS,LIFT_SEAM,LIFT_DOOR_H,liftGlassOpening}=await import('../src/shinagawa-ends/scenery.ts')
 const hitFirst=(scene,o,to)=>{const r=new T.Raycaster(o,to.clone().sub(o).normalize(),0,14)
  return r.intersectObjects(scene.children,true).find(h=>h.object.isMesh&&!h.object.material?.transparent)}
 const along=(f,b)=>(f.z-b.z)*f.n[1]   // metres from the glass face toward the walk (geometry.ts liftFronts: z = f.z − n·k)
 for(const f of liftFronts()){
  const id=f.level==='2f'?P:'shinagawa-takanawa-street',s=site(id),blocks=endsBlocks(viewOf(id)),near=b=>Math.abs(b.x-f.x)<1.2&&Math.abs(b.z-f.z)<.4&&b.y0>=f.y-.05&&b.y0<f.y+2.4
  const leaves=blocks.filter(b=>b.kind==='lift-door'&&near(b)).sort((a,b)=>a.x-b.x),seam=blocks.filter(b=>b.kind==='lift-seam'&&near(b))
  const frame=blocks.filter(b=>b.kind==='lift-frame'&&near(b)&&b.y1>f.y+1)
  const what=f.id+' '+f.level
  assert.equal(leaves.length,2,what+' two leaves');assert.equal(seam.length,1,what+' seam')
  assert.ok(leaves[1].x-leaves[1].w/2-(leaves[0].x+leaves[0].w/2)>=LIFT_SEAM-1e-6,what+': a gap between the leaves')
  assert.ok(Math.abs(seam[0].x-f.x)<1e-6&&along(f,seam[0])<Math.min(...leaves.map(b=>along(f,b))),what+': the seam behind the gap')
  for(const b of leaves)assert.ok(Math.abs(b.y1-b.y0-LIFT_DOOR_H)<1e-6&&b.y0===f.y,what+' leaf height')
  const frameFace=Math.max(...frame.map(b=>along(f,b)+b.d/2)),leafFace=Math.max(...leaves.map(b=>along(f,b)+b.d/2))
  assert.ok(frame.length>=3,what+' jambs and head');assert.ok(frameFace-leafFace>=LIFT_RECESS-1e-6,what+': leaves set back '+(frameFace-leafFace).toFixed(3))
  assert.ok(frameFace<=f.wall+1e-6,what+': the frame stays behind the walk edge')
  // The glass of the shaft is open in front of the door, up to the panels / the transom over it.
  const glass=blocks.filter(b=>b.kind==='lift'&&Math.abs(b.z-f.z)<.05&&Math.abs(b.x-f.x)<LIFT_JAMB+.06-1e-6)
  for(const b of glass)assert.ok(b.y1<=f.y||b.y0>=f.y+liftGlassOpening(f)-1e-6,what+': glass across the door at '+b.y0.toFixed(2)+'–'+b.y1.toFixed(2))
  const v=new CommerceView(s,{point:s.guide[0],facing:0,code:'',line:'',name:'',en:'',gate:''})
  try{
   v.scene.updateMatrixWorld(true)
   const meshes=new Map();v.scene.traverse(o=>{if(o.isMesh)meshes.set(o.name,[...(meshes.get(o.name)??[]),o])})
   // Indicator and call plate: on the head and on the right-hand jamb, facing the walk, with this floor's lamps.
   const facing=o=>{const n=new T.Vector3(0,0,1).applyQuaternion(o.getWorldQuaternion(new T.Quaternion()));return n.x*-f.n[0]+n.z*-f.n[1]>.99}
   const right=[-f.n[1],f.n[0]]
   const ind=(meshes.get('lift-indicator')??[]).filter(o=>Math.abs(o.position.x-f.x)<.05&&Math.abs(o.position.z-f.z)<.4&&Math.abs(o.position.y-(f.y+LIFT_HEAD-.1))<.05)
   const call=(meshes.get('lift-call')??[]).filter(o=>Math.abs(o.position.x-(f.x+right[0]*LIFT_JAMB))<.05&&Math.abs(o.position.z-(f.z+right[1]*LIFT_JAMB))<.4&&Math.abs(o.position.y-(f.y+1.1))<.05)
   assert.equal(ind.length,1,what+' indicator');assert.equal(call.length,1,what+' call plate')
   for(const o of [...ind,...call]){assert.ok(facing(o),what+' '+o.name+' faces the walk');assert.equal(o.material.side,T.FrontSide)}
   // Metal, and not the wall's material: leaves and frame differ from the wall panels round them and from each other.
   const mat=n=>meshes.get(n)?.[0]?.material,leaf=mat('shinagawa-lift-door'),fr=mat('shinagawa-lift-frame'),wall=mat(f.level==='2f'?'shinagawa-lift-wall':'shinagawa-lift-transom')
   assert.ok(leaf&&fr&&wall,what+' materials')
   for(const m of [leaf,fr]){assert.ok(m.metalness>=.4,what+' metal');assert.ok(m.map&&m.map!==wall.map,what+' its own finish')}
   assert.notEqual(leaf.map,fr.map,what+': leaves and frame differ')
   if(f.level==='2f')assert.equal(wall.map?.userData?.finish,'wall-panel')
   // From the approach: the first opaque thing toward the leaves (and the indicator) is the lift front.
   let rays=0;const leafAt=leafFace
   for(let d=1.5;d<=8;d+=.5)for(let a=-3;a<=3;a+=.5){const x=f.x+a,z=f.z-f.n[1]*d;if(!canStand(s,x,z))continue
    const o=new T.Vector3(x,s.elevation(x,z)+1.6,z)
    for(const [dx,y,z0] of [[-.45,1.2,leafAt],[.45,1.2,leafAt],[0,1.2,leafAt],[0,LIFT_HEAD-.1,f.wall-.05]]){   // aimed at the leaves' face, the head's face
     const to=new T.Vector3(f.x+dx,f.y+y,f.z-f.n[1]*z0),h=hitFirst(v.scene,o,to);rays++
     assert.ok(h&&/^(shinagawa-lift-|lift-)/.test(h.object.name),`${what}: from ${x.toFixed(1)},${z.toFixed(1)} met ${h?.object.name||'unnamed'} first`)
     assert.ok(h.distance<=o.distanceTo(to)+(dx?.05:.12),`${what}: met ${h.object.name} at ${h.distance.toFixed(2)} of ${o.distanceTo(to).toFixed(2)} m`)
    }
   }
   assert.ok(rays>=80,what+' rays '+rays)
   // Straight at the centre line: the seam between the leaves.
   const t=th[f.id][f.level==='2f'?'2f':'ground'],o=new T.Vector3(t[0],f.y+1.6,t[1])
   assert.equal(hitFirst(v.scene,o,new T.Vector3(f.x,f.y+1,f.z))?.object.name,'shinagawa-lift-seam',what+' seam seen')
   assert.equal(hitFirst(v.scene,o,new T.Vector3(f.x,f.y+LIFT_HEAD-.1,f.z-f.n[1]*(f.wall-.05)))?.object.name,'lift-indicator',what+' indicator seen')
  }finally{v.dispose()}
 }
})

