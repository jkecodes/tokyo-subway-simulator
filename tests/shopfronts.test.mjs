import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
globalThis.document??={createElement:()=>({width:0,height:0,getContext:()=>new Proxy({},{get:()=>()=>{}})})}
const {streetFront,concourseFront,drawFronts,categoryColour}=await import('../src/station-access/shopfronts.ts')
const shop=(o)=>({osm:'n1',name:'テスト商店',kind:'convenience',category:'convenience',x:5,z:-1,level:null,inStation:false,...o})
// A 10 × 8 m building whose south wall (z = 0) faces the street.
const building={height:12,ring:[[0,0],[10,0],[10,-8],[0,-8]]}
const flat=()=>0

test('street shopfront: on the wall of the building the shop is in, facing out, with the name sign above the awning',()=>{
 const f=streetFront(shop({front:{x:5,z:3}}),[building],flat)
 assert.ok(f)
 // Every box stands outside the wall (z >= 0), within 1.1 m of it, and on the ground floor.
 for(const b of f.boxes){assert.ok(b.z>=-.01&&b.z<1.1,JSON.stringify(b));assert.ok(b.y+b.h/2<=3.1)}
 assert.ok(Math.abs(f.sign.yaw)<1e-9,'sign faces the street (+z)')
 assert.ok(f.sign.y>3)
 assert.ok(f.boxes.some(b=>b.colour===categoryColour.convenience),'awning in the category colour')
 // Not drawn: in-station shops, upper-floor shops, and shops with no building near them.
 assert.equal(streetFront(shop({inStation:true}),[building],flat),undefined)
 assert.equal(streetFront(shop({level:3}),[building],flat),undefined)
 assert.equal(streetFront(shop({x:40,z:40}),[building],flat),undefined)
})
test('concourse shopfront: on the nearer corridor wall, inside the corridor, never across the walk',()=>{
 const seg={a:{x:0,y:-8,z:0},b:{x:0,y:-8,z:40},width:4.4}
 const f=concourseFront(shop({inStation:true,x:6,z:20}),[seg])
 assert.ok(f)
 for(const b of f.boxes){assert.ok(b.x>1.9&&b.x<2.25,'on the +x wall: '+b.x);assert.ok(Math.abs(b.y-(-8)-1.4)<1.5)}
 assert.ok(Math.abs(f.sign.x-2.07)<.05&&Math.cos(f.sign.yaw)>-1.01)
 // A sign facing the corridor centre (−x).
 assert.ok(Math.abs(Math.sin(f.sign.yaw)+1)<1e-9)
 assert.equal(concourseFront(shop({inStation:true,x:30,z:20}),[seg]),undefined,'too far from any corridor')
 assert.equal(concourseFront(shop({x:3,z:20}),[seg]),undefined,'street shops stay on the street')
})
test('drawFronts: instanced boxes plus one name sign per shop; skipped boxes are left out',()=>{
 const g=new T.Group(),f=streetFront(shop({front:{x:5,z:3}}),[building],flat)
 const d=drawFronts(g,[f])
 assert.ok(g.children.some(o=>o.name==='shopfronts'))
 assert.ok(d.length>0)
 const g2=new T.Group();drawFronts(g2,[f],{skip:()=>true});assert.ok(!g2.children.some(o=>o.name==='shopfronts'))
})
test('the exit street draws the shops of its input on the mapped buildings',async()=>{
 const {addStreet,HouseMaterials}=await import('../src/station-access/exit-scene.ts')
 const g=new T.Group(),mats=new HouseMaterials({light:'day',fog:false}),d=[]
 addStreet(g,{houses:[],ways:[{width:8,path:[[-20,6],[30,6]]}],buildings:[building],path:[[5,6]],shops:[shop({front:{x:5,z:3}})]},flat,mats,{where:'outside'},d)
 const names=[];g.traverse(o=>names.push(o.name))
 assert.ok(names.includes('shopfronts'));assert.ok(names.some(n=>n.startsWith('shop-sign:')))
 d.forEach(x=>x.dispose());mats.dispose()
})
test('several shops on one wall get separate spans; a tenant deep inside a large building gets none',()=>{
 const wide={height:20,ring:[[0,0],[30,0],[30,-40],[0,-40]]},used=new Map()
 const fronts=[0,1,2,3,4,5,6].map(i=>streetFront(shop({osm:'n'+i,x:15,z:-1}),[wide],flat,used)).filter(Boolean)
 assert.ok(fronts.length>=4&&fronts.length<=6,`${fronts.length} fronts on a 30 m wall`)
 const spans=fronts.map(f=>f.boxes[0].x).sort((a,b)=>a-b)
 for(let i=1;i<spans.length;i++)assert.ok(spans[i]-spans[i-1]>=5,'no overlap: '+spans)
 assert.equal(streetFront(shop({osm:'deep',x:15,z:-25}),[wide],flat,new Map()),undefined,'mall inner aisle')
})
test('the shop data files load in the shape the game reads (public/data/shops)',async()=>{
 const {readFileSync}=await import('node:fs')
 const d=JSON.parse(readFileSync(new URL('../public/data/shops/新宿.json',import.meta.url),'utf8'))
 assert.ok(Array.isArray(d.shops)&&d.shops.length>500)
 for(const s of d.shops.slice(0,200)){assert.ok((s.name===undefined||typeof s.name==='string')&&Number.isFinite(s.x)&&Number.isFinite(s.z)&&typeof s.inStation==='boolean');assert.ok(s.category in categoryColour)}
 // Same world frame as the exits: Shinjuku's shops lie around the station (atlas metres, about x −4600, z −1250).
 const mx=d.shops.reduce((a,s)=>a+s.x,0)/d.shops.length,mz=d.shops.reduce((a,s)=>a+s.z,0)/d.shops.length
 assert.ok(Math.abs(mx+4600)<500&&Math.abs(mz+1250)<500,`${mx},${mz}`)
})
test('unnamed shops get no front (no sign to show)',()=>{
 assert.equal(streetFront(shop({name:undefined,front:{x:5,z:3}}),[building],flat),undefined)
})

// p41: fronts built out from the wall plane, with openings, varied per shop, and only on walls that face open street.
const {FRONT_CLEAR,inBuilding}=await import('../src/station-access/shopfronts.ts')
const {edgeDistance}=await import('../src/station-access/exit-street.ts')
/** Offset of a box from the front's wall plane along the outward normal: [back face, front face]. */
const span=(f,b)=>{const o=(b.x-f.wall.x)*f.wall.nx+(b.z-f.wall.z)*f.wall.nz;return [o-b.d/2,o+b.d/2]}
test('street shopfront sits flush on its wall: back faces on the wall plane (0–5 cm out), nothing inside the building',()=>{
 const slope=(x)=>x*.06   // 6 % fall along the wall: the front must not float at the low end
 for(const ground of [flat,slope])for(const category of Object.keys(categoryColour)){
  const f=streetFront(shop({osm:'w'+category,category,front:{x:5,z:3}}),[building],ground)
  assert.ok(f&&f.wall&&f.host===building,category)
  assert.ok(Math.abs(f.wall.z)<1e-9&&f.wall.nz===1,'wall plane is the outline edge z = 0, facing +z')
  const backs=f.boxes.map(b=>span(f,b)[0])
  assert.ok(Math.min(...backs)>=0,'never behind the wall: '+Math.min(...backs))
  assert.ok(Math.min(...backs)<=.05,'the front touches the wall')
  for(const b of f.boxes)if(['interior','frame','riser','fascia','awning'].includes(b.role))assert.ok(span(f,b)[0]<=.02,b.role+' fixed to the wall')
  // Piers and risers reach down to (below) the pavement at both ends of the span.
  const ends=f.boxes.filter(b=>b.role==='frame').sort((a,b)=>a.x-b.x),[l,r]=[ends[0],ends.at(-1)]
  for(const b of [l,r])assert.ok(b.y-b.h/2<=ground(b.x,b.z)+1e-9,'no gap under the front at x='+b.x.toFixed(2))
  assert.ok(Math.abs(f.sign.z-.03)<1e-9,'the name sign lies 3 cm off the wall, not on a stand-off')
 }
})
test('street shopfront has real openings: glazed windows showing the lit shop, and a framed, recessed door',()=>{
 for(const [i,category] of Object.keys(categoryColour).entries()){
  const f=streetFront(shop({osm:'n9'+i,category,front:{x:5,z:3}}),[building],flat)
  const glass=f.boxes.filter(b=>b.glass),wins=glass.filter(b=>b.role==='window'),lit=f.boxes.find(b=>b.glow)
  assert.ok(wins.length>=1&&f.boxes.filter(b=>b.role==='door-glass').length>=1,category+': window and door glass')
  for(const g of glass)assert.ok(span(f,g)[0]>span(f,lit)[1],'glass in front of the lit interior')
  const leaves=f.boxes.filter(b=>b.role==='door')
  assert.ok(leaves.length>=4,'door stiles, rails, kick plate')
  const tall=Math.max(...leaves.map(b=>b.y+b.h/2))-Math.min(...leaves.map(b=>b.y-b.h/2))
  assert.ok(tall>=2,'door at least 2 m high: '+tall)
  // The door leaf is set back behind the frame's face.
  const frameFace=Math.max(...f.boxes.filter(b=>b.role==='frame').map(b=>span(f,b)[1]))
  for(const b of leaves)assert.ok(span(f,b)[1]<frameFace,'door recessed in its frame')
  const width=Math.max(...glass.map(b=>Math.abs(b.x-f.wall.x)+b.w/2))*2
  assert.ok(width<=f.boxes[0].w+.1)
 }
})
test('street shopfront keeps the pavement clear: only the awning (above 2.4 m) reaches out, at most 1.1 m',()=>{
 for(const category of Object.keys(categoryColour))for(let n=0;n<6;n++){
  const f=streetFront(shop({osm:'w'+category+n,category,front:{x:5,z:3}}),[building],flat)
  for(const b of f.boxes){
   const [,front]=span(f,b),bottom=b.y-b.h/2-f.wall.y
   if(bottom<2.4)assert.ok(front<=.2,`${b.role} at ${bottom.toFixed(2)} m reaches ${front.toFixed(2)} m into the walk`)
   else assert.ok(front<=1.1,`${b.role} reaches ${front.toFixed(2)} m`)
  }
 }
})
test('a street of fronts is not stamped: layout, frame finish and width vary per shop and category',()=>{
 const cats=Object.keys(categoryColour),fronts=[]
 for(let i=0;i<42;i++){const b={height:10,ring:[[i*20,0],[i*20+12,0],[i*20+12,-8],[i*20,-8]]};fronts.push(streetFront(shop({osm:'n'+(1000+i*37),category:cats[i%cats.length],x:i*20+6,z:-1}),[b],flat))}
 assert.ok(fronts.every(Boolean))
 const layouts=new Set(fronts.map(f=>f.layout)),frames=new Set(fronts.map(f=>f.boxes.find(b=>b.role==='frame').colour)),widths=new Set(fronts.map(f=>f.boxes.find(b=>b.role==='fascia').w.toFixed(1)))
 const doors=new Set(fronts.map(f=>f.layout.split(':').slice(0,2).join(':'))),bays=new Set(fronts.map(f=>f.boxes.filter(b=>b.role==='frame').length))
 assert.ok(layouts.size>=15&&frames.size>=10&&widths.size>=10&&doors.size>=4&&bays.size>=3,JSON.stringify({layouts:layouts.size,frames:frames.size,widths:widths.size,doors:doors.size,bays:bays.size}))
 // The same shop keeps its look.
 const again=streetFront(shop({osm:'n1000',category:cats[0],x:6,z:-1}),[{height:10,ring:[[0,0],[12,0],[12,-8],[0,-8]]}],flat)
 assert.deepEqual(again.boxes,fronts[0].boxes)
})
test('no front on a party wall or facing a building a metre away, and none on an outline that is not drawn',()=>{
 // A and B stand 1 m apart (x = 10..11); A's street wall is z = 0. The shop is nearest the gap.
 const A={height:12,ring:[[0,0],[10,0],[10,-8],[0,-8]]},B={height:12,ring:[[11,0],[20,0],[20,-8],[11,-8]]}
 const f=streetFront(shop({x:9.5,z:-4}),[A,B],flat)
 assert.ok(f&&f.host===A)
 assert.ok(Math.abs(f.wall.nz-1)<1e-9,'opens onto the street wall z = 0, not into the 1 m gap: '+JSON.stringify(f.wall))
 for(const u of [-1,0,1])for(const o of [.5,1.4,FRONT_CLEAR])assert.ok(!inBuilding([f.wall.x+u+f.wall.nx*o,f.wall.z+f.wall.nz*o],[A,B]))
 // Courtyard: every wall of the host faces another building within 2.4 m → no front at all.
 const C={height:9,ring:[[0,0],[6,0],[6,-6],[0,-6]]},around=[[[-3,3],[9,3],[9,1],[-3,1]],[[-3,-7],[9,-7],[9,-9],[-3,-9]],[[-3,3],[-1,3],[-1,-9],[-3,-9]],[[7,3],[9,3],[9,-9],[7,-9]]].map(r=>({height:9,ring:r}))
 assert.equal(streetFront(shop({x:3,z:-3}),[C,...around],flat),undefined)
 // An outline that the street does not draw (a headhouse replaces it, or it lies outside the drawn area).
 assert.equal(streetFront(shop({front:{x:5,z:3}}),[building],flat,undefined,()=>false),undefined)
 assert.ok(streetFront(shop({front:{x:5,z:3}}),[building],flat,undefined,b=>b===building))
})
test('drawFronts: a front is drawn whole or not at all; glass is see-through',()=>{
 const f1=streetFront(shop({osm:'n1',front:{x:5,z:3}}),[building],flat),other={height:9,ring:[[30,0],[40,0],[40,-8],[30,-8]]}
 const f2=streetFront(shop({osm:'n2',x:35,z:-1}),[other],flat)
 const g=new T.Group();drawFronts(g,[f1,f2],{skip:b=>b===f1.boxes[3]})
 const signs=[];g.traverse(o=>o.name.startsWith('shop-sign:')&&signs.push(o.name))
 assert.deepEqual(signs,['shop-sign:n2'],'the front with a skipped box is left out with its sign')
 const total=g.children.filter(o=>o.name==='shopfronts').reduce((a,m)=>a+m.count,0)
 assert.equal(total,f2.boxes.length)
 const glass=g.children.find(o=>o.material?.name==='shopfront-glass')
 assert.ok(glass&&glass.material.transparent&&glass.material.opacity<.5)
})

// Real data: the urban packs (OSM outlines, cut into 256 m cells) and the shop files, as the exit street loads them.
const {readFileSync,existsSync}=await import('node:fs')
const {gunzipSync}=await import('node:zlib')
const {urbanNear,cellsNear}=await import('../src/station-access/exit-street.ts')
const pub=p=>new URL('../public/data/'+p,import.meta.url)
const urbanIndex=JSON.parse(readFileSync(pub('urban/index.json'),'utf8')),packCache=new Map()
function streetAround(x,z,r=260){
 const cells={}
 for(const k of cellsNear(x,z,r)){const [i,j]=k.split(',').map(Number),p=Math.floor(i/8)+'_'+Math.floor(j/8)
  if(!packCache.has(p))packCache.set(p,urbanIndex.packs[p]?JSON.parse(gunzipSync(readFileSync(pub('urban/'+p+'.bin')))):{})
  if(packCache.get(p)[k])cells[k]=packCache.get(p)[k]}
 return urbanNear(cells,x,z,r)
}
const RP=6378137*Math.cos(35.68*Math.PI/180),Y0=Math.asinh(Math.tan(35.68*Math.PI/180))
const exitsCsv=readFileSync(new URL('../docs/stations/exits/exits.csv',import.meta.url),'utf8').trim().split('\n').slice(1).map(l=>l.split(','))
const exitAt=(station,id)=>{const r=exitsCsv.find(r=>r[0]===station&&r[2]===id);return r&&[RP*(+r[5]-139.75)*Math.PI/180,RP*(Y0-Math.asinh(Math.tan(+r[4]*Math.PI/180)))]}
/** The fronts the exit street would build at (x, z): nearest the exit first, 48 at most, one per wall span. */
function frontsAt(shops,x,z){
 const {buildings}=streetAround(x,z),used=new Map(),fronts=[]
 for(const q of shops.filter(q=>!q.inStation&&Math.hypot(q.x-x,q.z-z)<180).sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))){if(fronts.length>=48)break;const f=streetFront(q,buildings,flat,used);if(f)fronts.push(f)}
 return {buildings,fronts}
}
test('Shinjuku exits (OSM data): every front is on its own building wall and opens onto open street',()=>{
 const shops=JSON.parse(readFileSync(pub('shops/新宿.json'),'utf8')).shops
 const ids=[...new Set(exitsCsv.filter(r=>r[0]==='新宿'&&r[2]).map(r=>r[2]))].slice(0,6)
 let n=0
 for(const id of ids){
  const [x,z]=exitAt('新宿',id),{buildings,fronts}=frontsAt(shops,x,z)
  n+=fronts.length
  for(const f of fronts){
   const r=f.host.ring,d=Math.min(...r.map((a,i)=>edgeDistance([f.wall.x,f.wall.z],a,r[(i+1)%r.length])))
   assert.ok(d<.01,`${f.shop.name}: wall point ${d.toFixed(3)} m off its outline`)
   for(const b of f.boxes)assert.ok(['x','y','z','w','h','d','yaw'].every(k=>Number.isFinite(b[k]))&&b.w>0&&b.h>0&&b.d>0,`${f.shop.name}: ${b.role} ${JSON.stringify(b)}`)
   for(const b of f.boxes)assert.ok(span(f,b)[0]>=-1e-6,`${f.shop.name}: ${b.role} ${span(f,b)[0]} behind its wall`)
   const W=f.boxes.find(b=>b.role==='fascia').w,tx=f.wall.nz,tz=-f.wall.nx
   for(const u of [-W/2+.3,0,W/2-.3])for(const o of [.5,1.4,FRONT_CLEAR])
    assert.ok(!inBuilding([f.wall.x+tx*u+f.wall.nx*o,f.wall.z+tz*u+f.wall.nz*o],buildings),`${f.shop.name} (${id}) faces a building ${o} m out`)
  }
 }
 assert.ok(n>=100,n+' fronts at '+ids.length+' Shinjuku exits')
})
test('Ginza A9 / A10: fronts when 銀座 has a shop file; today it has none, which is why the street shows no shops',async()=>{
 const A9=exitAt('銀座','A9'),A10=exitAt('銀座','A10')
 assert.ok(A9&&A10,'both exits are in docs/stations/exits/exits.csv')
 // The street itself is there: mapped buildings around both exits (the facades the tester saw).
 for(const p of [A9,A10])assert.ok(streetAround(...p).buildings.length>200)
 const index=JSON.parse(readFileSync(pub('shops/index.json'),'utf8'))
 if(existsSync(pub('shops/銀座.json'))){
  const shops=JSON.parse(readFileSync(pub('shops/銀座.json'),'utf8')).shops
  for(const p of [A9,A10])assert.ok(frontsAt(shops,...p).fronts.length>0)
  assert.ok('銀座' in index.stations)
  return
 }
 // No file: the p33 survey (scripts/streets/station-shops.py) covers the 30 concourse-audit stations, and 銀座 is not one.
 const audit=JSON.parse(readFileSync(new URL('../docs/stations/concourse-audit/stations.json',import.meta.url),'utf8'))
 assert.ok(!audit.stations.some(s=>s.station==='銀座')&&!('銀座' in index.stations))
 // The game asks for /data/shops/銀座.json, gets a 404, and so draws no fronts.
 const {loadShops}=await import('../src/station-access/shopfronts.ts'),was=globalThis.fetch
 globalThis.fetch=async()=>({ok:false,json:async()=>null})
 try{assert.deepEqual(await loadShops('銀座'),[])}finally{globalThis.fetch=was}
 // Shops of the other files near the exits are not loaded for 銀座 (and are few: only 有楽町 reaches A9).
 const nearby={}
 for(const st of Object.keys(index.stations)){const s=JSON.parse(readFileSync(pub('shops/'+index.stations[st].file),'utf8')).shops
  for(const [k,p] of [['A9',A9],['A10',A10]]){const c=s.filter(q=>Math.hypot(q.x-p[0],q.z-p[1])<180).length;if(c)nearby[st+' '+k]=c}}
 assert.deepEqual(nearby,{'有楽町 A9':3})
})
