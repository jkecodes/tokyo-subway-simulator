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
