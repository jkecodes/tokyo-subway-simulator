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
