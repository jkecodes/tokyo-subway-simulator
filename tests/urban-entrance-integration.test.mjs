import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene, MeshBasicMaterial} from 'three'
import {StreetCorridor} from '../src/streets/corridor.ts'
import {chooseSkin} from '../src/streets/skin-profile.ts'

test('changing street viewpoint swaps rather than doubles a cell; color and land-use indices must stay with their source geometry',()=>{
 const scene=new Scene(),mat=new MeshBasicMaterial()
 const renderer=new StreetCorridor(scene,{line:{code:'SG'},frame:()=>({x:10,z:10}),tunnel:()=>false},{surface:()=>0},{clashes:()=>false})
 const id='0,0',building=(dx)=>[7,[dx,12,dx+8,12,dx+8,22,dx,22]],base={r:[],b:[building(12)]},site={r:[],b:[building(45)],p:[[2,[35,12,35,80]]]}
 renderer.requested=true;renderer.siteData={sites:{7:{[id]:site}}};renderer.available.add(id)
 renderer.skins.material=()=>mat
 renderer.colours={[id]:{0:0xff3355}};renderer.zones={[id]:{0:4}}
 const show=()=>{assert.equal(scene.children.filter(x=>x.name==='Corridor tile '+id).length,1);return renderer.sectors.get(id)}
 renderer.ready.set(id,base);renderer.update(10,'low','day')
 let current=show()
 assert.equal(current.walls.geometry.attributes.skinPaint.getW(0),1)
 assert.equal(current.group.getObjectByName('Public approach pavement'),undefined)
 renderer.update(10,'low','day',{x:10,z:10,node:7});current=show()
 assert(current.group.getObjectByName('Public approach pavement'))
 assert.equal(current.walls.geometry.attributes.skinPaint.getW(0),0,'the independent entrance survey has no matching colour tag')
 const inferred=chooseSkin(49,17,7,80,undefined)
 assert.equal(current.walls.geometry.attributes.skinKey.getX(0),16*inferred.variant+inferred.style,'do not assign the railway row’s land use to a different outline')
 renderer.ready.set(id,base);renderer.update(10,'low','night');current=show()
 assert.equal(current.walls.geometry.attributes.skinPaint.getW(0),1)
 assert.equal(current.group.getObjectByName('Public approach pavement'),undefined)
 renderer.dispose();mat.dispose()
})
