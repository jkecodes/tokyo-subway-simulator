// Busta / JR New South 2F deck (QA p43 P2-1): the drawn floor covers the walk, nothing around the deck is
// a see-through hole, nothing built around it stands in a walkable head room, and every sign reads the
// right way round from both sides. Headless: canvases are stubbed, no renderer.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
const ctx2d=()=>new Proxy({},{get(t,k){if(k in t)return t[k];if(k==='measureText')return s=>({width:String(s).length*10});return ()=>{}},set(t,k,v){t[k]=v;return true}})
globalThis.document??={createElement:()=>({width:256,height:256,style:{},getContext:ctx2d,toDataURL:()=>''}),documentElement:{lang:'ja'},fonts:{check:()=>true}}
const {publicSites}=await import('../src/shinjuku-commerce/network.ts')
const {within,canStand}=await import('../src/commerce/walk.ts')
const {CommerceView,floorTriangles}=await import('../src/commerce/view.ts')
const {contextSolids,contextBlocks,inside}=await import('../src/shinjuku-busta/structure.ts')
const {context}=await import('../src/shinjuku-busta/context.ts')
const {stationInterior}=await import('../src/shinjuku-busta/scenery.ts')
const slope=await import('../src/shinjuku-busta/slope.ts')
const {project}=await import('../src/station-access/exits.ts')

const site=id=>publicSites.find(s=>s.id===id)
const ids=['takashimaya-deck','busta-3f','busta-4f','busta-direct-escalator']
/** Walkable sample points of a site on a regular grid, with the floor height there. */
function samples(s,step=.5,where=within){
 const pts=s.floor.flat(2),xs=pts.map(p=>p[0]),zs=pts.map(p=>p[1]),out=[]
 for(let x=Math.min(...xs);x<=Math.max(...xs);x+=step)for(let z=Math.min(...zs);z<=Math.max(...zs);z+=step)if(where(s,x,z))out.push([x,z,s.elevation(x,z)])
 return out
}
const inTri=(x,z,a,b,c)=>{const s=(p,q)=>(q[0]-p[0])*(z-p[1])-(q[1]-p[1])*(x-p[0]),d1=s(a,b),d2=s(b,c),d3=s(c,a),e=1e-7;return !((d1<-e||d2<-e||d3<-e)&&(d1>e||d2>e||d3>e))}

test('every walkable point of the Busta floors and the 2F deck lies on a drawn floor triangle',()=>{
 for(const id of ids){
  const s=site(id),tris=[]
  for(const {floor} of floorTriangles(s,3.1))for(let i=0;i<floor.length;i+=9)tris.push([[floor[i],floor[i+2]],[floor[i+3],floor[i+5]],[floor[i+6],floor[i+8]]])
  const pts=samples(s,.4),missing=pts.filter(([x,z])=>!tris.some(([a,b,c])=>inTri(x,z,a,b,c)))
  assert.ok(pts.length>150,id)
  assert.deepEqual(missing.slice(0,5),[],`${id}: ${missing.length} of ${pts.length} walkable points have no floor`)
 }
})

test('overlapping floor polygons (terrace + Busta deck) are drawn with distinct depth offsets, not z-fighting',()=>{
 const s=site('takashimaya-deck'),v=new CommerceView(s,s.ends[0]),floors=[]
 v.scene.traverse(o=>{if(o.isMesh&&!o.isInstancedMesh&&o.material.color?.getHex()===0xb4b2a8)floors.push(o.material.polygonOffset?o.material.polygonOffsetUnits:0)})
 v.dispose()
 assert.equal(floors.length,s.floor.length)
 assert.equal(new Set(floors).size,floors.length,'each floor polygon has its own depth offset')
})

// Where the walker's centre can be (CommerceWalk canStand: its 0.2 m probes stay on the floor).
const levels=ids.map(id=>({id,pts:samples(site(id),.5,canStand)}))
const HEAD=2.0   // the project's headroom (scripts/stations/clearance-lib.mjs LIMITS.headroom)
function obb(b){const c=Math.cos(b.yaw),s=Math.sin(b.yaw);return (x,z,m=0)=>{const dx=x-b.x,dz=z-b.z,u=dx*c-dz*s,v=dx*s+dz*c;return Math.abs(u)<=b.w/2+m&&Math.abs(v)<=b.d/2+m}}
test('no structure, building, slab, parapet or pier stands in a walkable head room (2F, 3F, 4F, escalator)',()=>{
 const solids=[...contextSolids('deck'),...contextSolids('slope')],blocks=[...contextBlocks('deck')],hits=[]
 for(const {id,pts} of levels){
  for(const s of solids)for(const poly of s.polys){
   const xs=poly[0].map(p=>p[0]),zs=poly[0].map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs)
   for(const [x,z,y] of pts)if(x>=x0&&x<=x1&&z>=z0&&z<=z1&&s.y0<y+HEAD&&s.y1>y+.05&&inside(x,z,poly)){hits.push(`${id} ${s.kind} at ${x.toFixed(1)},${z.toFixed(1)} y ${s.y0}..${s.y1}`);break}
  }
  for(const b of blocks){const f=obb(b)
   for(const [x,z,y] of pts)if(b.y0<y+HEAD&&b.y1>y+.05&&f(x,z,.18)){hits.push(`${id} ${b.kind} at ${b.x.toFixed(1)},${b.z.toFixed(1)}`);break}
  }
 }
 assert.deepEqual(hits.slice(0,8),[],hits.length+' intrusions')
})

test('decorations and signs of each Busta scene keep out of its walkable head room',()=>{
 const modes={'takashimaya-deck':'deck','busta-3f':'arrivals','busta-4f':'departures','busta-direct-escalator':'slope'},hits=[]
 const m=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),sc=new T.Vector3(),e=new T.Euler()
 for(const {id,pts} of levels){
  const scene=new T.Scene(),done=stationInterior(scene,modes[id],slope.slopeAt,slope.rise,slope.len),boxes=[]
  scene.updateMatrixWorld(true)
  scene.traverse(o=>{
   if(o.isInstancedMesh&&o.parent?.name!=='busta-context')for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);m.decompose(p,q,sc);e.setFromQuaternion(q,'YXZ');boxes.push({kind:'box #'+o.material.color.getHexString(),x:p.x,z:p.z,w:sc.x,d:sc.z,yaw:e.y,y0:p.y-sc.y/2,y1:p.y+sc.y/2})}
   if(o.isMesh&&o.name==='sign'){o.getWorldPosition(p);const g=o.geometry.parameters;boxes.push({kind:'sign',x:p.x,z:p.z,w:g.width,d:.03,yaw:o.rotation.y,y0:p.y-g.height/2,y1:p.y+g.height/2})}
  })
  done()
  // Treads and comb plates (under 6 cm thick) are the escalator's floor surface itself.
  for(const b of boxes){if(b.y1-b.y0<.06)continue;const f=obb(b);for(const [x,z,y] of pts)if(b.y0<y+HEAD&&b.y1>y+.1&&f(x,z)){hits.push(`${id} ${b.kind} at ${b.x.toFixed(1)},${b.z.toFixed(1)} y ${b.y0.toFixed(2)}..${b.y1.toFixed(2)}`);break}}
 }
 assert.deepEqual(hits.slice(0,8),[],hits.length+' intrusions')
})

test('the 2F deck has no see-through hole: every point of its structure is floor, or something standing on it',()=>{
 const deck=site('takashimaya-deck'),solids=contextSolids('deck').filter(s=>s.kind!=='deck-slab'&&s.y0<=.05&&s.y1>=0)
 const band=[slope.slopeAt(-1,-1.05),slope.slopeAt(slope.len+1,-1.05),slope.slopeAt(slope.len+1,1.05),slope.slopeAt(-1,1.05)]
 const open=[]
 for(const poly of context.deck){
  const xs=poly[0].map(p=>p[0]),zs=poly[0].map(p=>p[1])
  for(let x=Math.min(...xs);x<=Math.max(...xs);x+=.5)for(let z=Math.min(...zs);z<=Math.max(...zs);z+=.5){
   if(!inside(x,z,poly)||within(deck,x,z)||inside(x,z,[band]))continue
   if(!solids.some(s=>s.polys.some(p=>inside(x,z,p))))open.push(`${x.toFixed(1)},${z.toFixed(1)}`)
  }
 }
 // A sample exactly on a shared edge may miss both sides; a real hole shows as a cluster.
 assert.ok(open.length<=6,`${open.length} open points: ${open.slice(0,10).join(' ')}`)
 // The six TMG obstacle rings of the 2F floor are all filled: lift D shaft, the escalator well, cores.
 assert.deepEqual(context.holes.map(h=>h.kind).sort(),['core','core','core','core','lift','well'])
})

test('the deck stands on piers over a track bed, with parapets on its open edges and none across the joins',()=>{
 const blocks=contextBlocks('deck')
 assert.ok(blocks.filter(b=>b.kind==='pier').length>=60)
 assert.ok(blocks.filter(b=>b.kind==='glass').length>=150)
 const rails=context.rails.map(([x0,z0,x1,z1])=>[(x0+x1)/2,(z0+z1)/2])
 const deck=site('takashimaya-deck'),near=(p,r)=>rails.filter(([x,z])=>Math.hypot(x-p[0],z-p[1])<r).length
 // Where paths join (JR gate, Koshu-kaido sidewalk, lift D, the escalator foot, the Takashimaya door): no rail.
 for(const p of [deck.ends[0].point,[-59,-41],[-22,30],[12,19],[101,3]])assert.equal(near(p,2),0,String(p))
 // Every rail stands just outside the walkable floor.
 for(const [x0,z0,x1,z1,nx,nz] of context.rails)assert.ok(!within(deck,(x0+x1)/2+nx*.12,(z0+z1)/2+nz*.12))
})

test('surroundings: OSM buildings and Takashimaya are placed by the same projection as the game world',()=>{
 // frame → WGS84 (scripts/shinjuku-busta/prepare.py origin) → game world (exits.ts project)
 const toLL=(x,z)=>[35.6884574-(z+7)/110956,139.7008326+(x+9)/90486]
 const R=6378137*Math.cos(35.68*Math.PI/180),Y0=Math.asinh(Math.tan(35.68*Math.PI/180))
 const fromWorld=(wx,wz)=>{const lon=139.75+wx/R*180/Math.PI,lat=Math.atan(Math.sinh(Y0-wz/R))*180/Math.PI;return [(lon-139.7008326)*90486-9,(35.6884574-lat)*110956-7]}
 for(const p of [[0,0],[60,-40],[-60,40]]){const w=project(...toLL(...p)),b=fromWorld(...w);assert.ok(Math.hypot(b[0]-p[0],b[1]-p[1])<.01)}
 // The projection matches the OSM exits of the passenger atlas (lon/lat and game metres) near the deck.
 const atlas=JSON.parse(readFileSync(new URL('../public/data/stations/passenger-atlas.json',import.meta.url)))
 const gate=project(...toLL(0,0));let n=0
 for(const e of Object.values(atlas.exits))if(Math.hypot(e.xy[0]-gate[0],e.xy[1]-gate[1])<250){const w=project(e.lat,e.lon);assert.ok(Math.hypot(w[0]-e.xy[0],w[1]-e.xy[1])<.6);n++}
 assert.ok(n>=10)
 // Known points: OSM Takashimaya (department store node) inside its massing, east of the 2F JR entrance;
 // the OSM Tokyo Tourist Information Center (Busta 3F) close to the TMG 3F info anchor.
 const shops=JSON.parse(readFileSync(new URL('../public/data/shops/新宿.json',import.meta.url))).shops
 const tk=fromWorld(...['x','z'].map(k=>shops.find(s=>s.osm==='n1315058862')[k]))
 assert.ok(Math.hypot(tk[0]-context.takashimayaNode[0],tk[1]-context.takashimayaNode[1])<.2)
 assert.ok(context.takashimaya.some(p=>inside(tk[0],tk[1],p))&&tk[0]>101&&context.takashimayaHeight>40)
 // The 2F JR entrance block stands at the end of the terrace, where the door mark is.
 assert.ok(context.takashimayaDoor.some(p=>inside(104,3,p)))
 const info=shops.find(s=>s.name==='東京観光情報センター'),fi=fromWorld(info.x,info.z),anchor=site('busta-3f').points.find(p=>p.en.includes('Information'))?.at??[-21,26]
 assert.ok(Math.hypot(fi[0]-anchor[0],fi[1]-anchor[1])<20,String(fi))
 assert.ok(context.osm.length>=50)
})

test('the escalator openings in the 3F and 4F slabs follow the escalator the walker rides',()=>{
 assert.deepEqual(context.escalator.low,slope.low);assert.deepEqual(context.escalator.high,slope.high)
 for(const [x,z] of slope.slopeRing){
  const h=slope.rise(x,z)
  for(const [polys,y] of [[context.slab3,4.5],[context.slab4,9]])if(h+HEAD>y-.4&&h+.05<y)assert.ok(!polys.some(p=>inside(x,z,p)),`slab at ${y} over ${x},${z}`)
 }
})

test('every sign is two single-sided faces back to back, never one double-sided textured plane',()=>{
 const modes=['deck','arrivals','departures','slope']
 for(const mode of modes){
  const scene=new T.Scene(),done=stationInterior(scene,mode,slope.slopeAt,slope.rise,slope.len),signs=[]
  scene.updateMatrixWorld(true)
  scene.traverse(o=>{if(o.isMesh&&o.material?.map){assert.notEqual(o.material.side,T.DoubleSide,mode+' '+o.name);if(o.name==='sign')signs.push(o)}})
  assert.ok(signs.length%2===0&&(mode==='slope'||signs.length>=2),mode)   // the escalator itself has none (HUD names)
  const n=o=>new T.Vector3(0,0,1).applyQuaternion(o.getWorldQuaternion(new T.Quaternion())),at=o=>o.getWorldPosition(new T.Vector3())
  for(const s of signs)assert.ok(signs.some(t=>t!==s&&at(t).distanceTo(at(s))<.05&&n(t).dot(n(s))<-.99),mode+': a face without its back')
  done()
 }
 // The shared commerce view's plaques on these sites are single-sided too (paired back to back there).
 for(const id of ids){const s=site(id),v=new CommerceView(s,s.ends[0]??{point:s.guide[0],facing:0})
  v.scene.traverse(o=>{if(o.isMesh&&o.material?.map&&o.geometry?.type==='PlaneGeometry')assert.notEqual(o.material.side,T.DoubleSide,id)})
  v.dispose()}
})

// p56 (p55 STATUS: lift D was a plain glass box with no door leaves, frame or sign). On each of its floors (2F deck,
// 3F, 4F): two leaves split by a dark seam, set back in a frame, a transom with the lift D sign, the indicator and the
// call plate, all inside the shaft ring (nothing on a walk), facing the walk anchor; the glass open over the door;
// leaves and frame in hairline metal, not the cores' wall panel or the shaft glass. Rays from eye height on the
// approach (standable spots 1.5–7 m out, ±2 m across) meet the lift front first. Headless (未實測 in a browser).
test('lift D: a recognisable door on every floor, seen first from the approach',async()=>{
 const {liftDFace:F,liftDParts,LIFT_D,LIFT_D_FLOORS,LIFT_D_FACE}=await import('../src/shinjuku-busta/lift-d.ts')
 const ring=context.holes.find(h=>h.kind==='lift').rings[0]
 const toward=[L=>L.deck,L=>L.arrivals,L=>L.departures]
 const {levels}=await import('../src/shinjuku-busta/levels.ts')
 assert.deepEqual(LIFT_D_FLOORS.map(f=>f.y),[0,4.5,9])
 // The face looks at the walk anchor of every floor (the same point on all three).
 for(const pick of toward){const a=pick(levels).anchors.lift,k=(a[0]-F.mid[0])*F.out[0]+(a[1]-F.mid[1])*F.out[1],s=(a[0]-F.mid[0])*F.u[0]+(a[1]-F.mid[1])*F.u[1]
  assert.ok(k>.8&&k<2.5&&Math.abs(s)<1.2,`anchor ${a} in front of the door: ${k.toFixed(2)} out, ${s.toFixed(2)} across`)}
 const parts=liftDParts(),leaves=parts.filter(p=>p.kind==='door').sort((a,b)=>a.s-b.s),frame=parts.filter(p=>p.kind==='frame')
 assert.equal(leaves.length,2);assert.equal(parts.filter(p=>p.kind==='seam').length,1);assert.ok(frame.length>=3)
 assert.ok(leaves[1].s-leaves[1].w/2-(leaves[0].s+leaves[0].w/2)>=LIFT_D.seam-1e-6,'a gap between the leaves')
 assert.ok(Math.max(...frame.map(p=>p.k+p.d/2))-Math.max(...leaves.map(p=>p.k+p.d/2))>=LIFT_D.recess-1e-6,'leaves set back in the frame')
 for(const p of parts){assert.ok(p.k+p.d/2<=0,p.kind+' inside the shaft face')
  for(const e of [-1,1])for(const f of [-1,1]){const s=p.s+e*p.w/2,k=p.k+f*p.d/2,x=F.mid[0]+F.u[0]*s+F.out[0]*k,z=F.mid[1]+F.u[1]*s+F.out[1]*k
   assert.ok(inside(x,z,ring)||k>-.006,p.kind+' corner inside the ring')}}
 const sites={'takashimaya-deck':0,'busta-3f':4.5,'busta-4f':9}
 for(const [id,y] of Object.entries(sites)){
  const s=site(id),v=new CommerceView(s,s.ends[0]??{point:s.guide[0],facing:0});v.scene.updateMatrixWorld(true)
  try{
   const named=n=>{const out=[];v.scene.traverse(o=>{if(o.name===n)out.push(o)});return out}
   const here=o=>{const p=o.getWorldPosition(new T.Vector3());return Math.abs(p.y-y)<3.2&&p.y>=y-.01}
   const facing=o=>{const n=new T.Vector3(0,0,1).applyQuaternion(o.getWorldQuaternion(new T.Quaternion()));return n.x*F.out[0]+n.z*F.out[1]>.99}
   for(const n of ['lift-d-sign','lift-indicator','lift-call']){const o=named(n).filter(here);assert.equal(o.length,1,id+' '+n);assert.ok(facing(o[0]),id+' '+n+' faces the walk');assert.equal(o[0].material.side,T.FrontSide)}
   const leaf=named('busta-lift-door')[0]?.material,fr=named('busta-lift-frame')[0]?.material,glass=named('busta-lift-glass')[0]
   assert.ok(leaf&&fr&&glass,id+' lift parts drawn')
   for(const m of [leaf,fr]){assert.ok(m.metalness>=.4&&m.map,id+' hairline metal');assert.ok(!m.transparent)}
   assert.notEqual(leaf.map,fr.map);assert.notEqual(fr.color.getHex()===0xcdc8bc&&!fr.map,true)
   // the glass of the door face is open over the door, up to the transom
   const m=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),sc=new T.Vector3()
   for(let i=0;i<glass.count;i++){glass.getMatrixAt(i,m);m.decompose(p,q,sc)
    const k=(p.x-F.mid[0])*F.out[0]+(p.z-F.mid[1])*F.out[1],a=(p.x-F.mid[0])*F.u[0]+(p.z-F.mid[1])*F.u[1]
    if(Math.abs(k)<.05&&Math.abs(a)<LIFT_D.half)assert.ok(p.y+sc.y/2<=y+1e-6||p.y-sc.y/2>=y+LIFT_D.transom-1e-6,id+' glass across the door')}
   let rays=0
   // From every standable spot with a straight walk to the door (no floor edge, so no wall, in between).
   const anchor=[L=>L.deck,L=>L.arrivals,L=>L.departures][Object.keys(sites).indexOf(id)](levels).anchors.lift
   for(let d=1.5;d<=7;d+=.5)for(let a=-2;a<=2;a+=.5){const x=F.mid[0]+F.u[0]*a+F.out[0]*d,z=F.mid[1]+F.u[1]*a+F.out[1]*d;if(!canStand(s,x,z))continue
    let walk=true;for(let t=0;t<=1;t+=.02){const e=F.mid[0]+F.out[0]*.35,f=F.mid[1]+F.out[1]*.35;if(!canStand(s,x+(e-x)*t,z+(f-z)*t)){walk=false;break}}
    if(!walk)continue
    const o=new T.Vector3(x,s.elevation(x,z)+1.6,z)
    for(const [da,dy,k] of [[-.3,1.2,LIFT_D_FACE-LIFT_D.recess],[.3,1.2,LIFT_D_FACE-LIFT_D.recess],[0,LIFT_D.head-.1,LIFT_D_FACE]]){
     const to=new T.Vector3(F.mid[0]+F.u[0]*da+F.out[0]*k,y+dy,F.mid[1]+F.u[1]*da+F.out[1]*k),r=new T.Raycaster(o,to.clone().sub(o).normalize(),0,12)
     const h=r.intersectObjects(v.scene.children,true).find(h=>h.object.isMesh&&!h.object.material?.transparent);rays++
     // (the walk's own lift D plaque, hung at the anchor, may stand in front of the indicator: it names the lift too)
     if(h&&Math.abs(h.point.z-anchor[1])<.05&&Math.abs(h.point.x-anchor[0])<1.3&&h.object.geometry?.type==='PlaneGeometry')continue
     assert.ok(h&&/^(busta-lift-|lift-)/.test(h.object.name),`${id}: from ${x.toFixed(1)},${z.toFixed(1)} met ${h?.object.name||'unnamed'} first`)
     assert.ok(h.distance<=o.distanceTo(to)+.05,`${id}: met ${h.object.name} at ${h.distance.toFixed(2)} of ${o.distanceTo(to).toFixed(2)}`)}}
   assert.ok(rays>=30,id+' rays '+rays)
  }finally{v.dispose()}
 }
})

// p58 (QA p56, busta-3f): beside the frame the hall wall was open to the shaft and the void behind it. From standable
// spots in the 3F and 4F halls, rays at both sides of the front, low to high, stop at the door face, never past it.
test('lift D: the 3F and 4F hall wall closes on the front, no gap beside or over the frame',async()=>{
 const {liftDFace:F,LIFT_D,HALL}=await import('../src/shinjuku-busta/lift-d.ts')
 for(const [id,y] of [['busta-3f',4.5],['busta-4f',9]]){
  const s=site(id),v=new CommerceView(s,s.ends[0]??{point:s.guide[0],facing:0});v.scene.updateMatrixWorld(true)
  try{
   let rays=0;const edge=LIFT_D.half+LIFT_D.jamb,targets=[]
   for(const a of [-1.34,-1.05,-edge-.02,edge+.02,1.05,1.34])for(const h of [.1,.6,1.6,2.5,HALL.height-.05])targets.push([a,h])
   for(const a of [-.6,0,.6])targets.push([a,HALL.height-.04])
   for(let d=1;d<=4;d+=.5)for(let a=-1;a<=1;a+=.5){
    const x=F.mid[0]+F.u[0]*a+F.out[0]*d,z=F.mid[1]+F.u[1]*a+F.out[1]*d;if(!canStand(s,x,z))continue
    const o=new T.Vector3(x,y+1.6,z)
    for(const [b,h] of targets){const to=new T.Vector3(F.mid[0]+F.u[0]*b,y+h,F.mid[1]+F.u[1]*b),r=new T.Raycaster(o,to.clone().sub(o).normalize(),0,30)
     const hit=r.intersectObjects(v.scene.children,true).find(q=>q.object.isMesh&&!q.object.material?.transparent);rays++
     assert.ok(hit&&hit.distance<=o.distanceTo(to)+.02,`${id}: open at ${b.toFixed(2)}, ${h} from ${d} m: ${hit?.object.name} ${hit?.distance.toFixed(2)}`)}}
   assert.ok(rays>200,id+' rays '+rays)
  }finally{v.dispose()}
 }
})
