import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import * as T from 'three'
import {stationFinishes,isStationSurface,stationSurfacePixels,createStationSurface} from '../src/scene/station-surfaces.ts'
import {Surfaces} from '../src/scene/materials.ts'
const digest=arr=>createHash('sha256').update(arr).digest('hex')

test('original finishes use distinct deterministic patterns within a 2.5 MiB mipmapped budget',()=>{
 const kinds=Object.keys(stationFinishes),color=new Set(),relief=new Set();let bytes=0
 for(const k of kinds){
  assert.ok(isStationSurface(k));const p=stationSurfacePixels(k),v=stationSurfacePixels(k)
  assert.equal(p.albedo.length,p.size*p.size*4);assert.equal(p.albedo.length,p.packed.length)
  assert.equal(digest(p.albedo),digest(v.albedo));color.add(digest(p.albedo));relief.add(digest(p.packed))
  bytes+=p.size*p.size*8*4/3
 }
 assert.equal(color.size,kinds.length);assert.equal(relief.size,kinds.length)
 assert.ok(bytes<=2.5*1024**2)
 assert.equal(isStationSurface('constructor'),false);assert.equal(isStationSurface('tile'),false)
})

test('dielectric glazed panel faces are smooth, joints rougher; bump and roughness share one linear map',()=>{
 let kept=[];const m=createStationSurface('sf-kanda-glass',t=>(kept.push(t),t))
 assert.equal(kept.length,2);assert.equal(m.roughnessMap,m.bumpMap);assert.equal(m.roughnessMap.colorSpace,T.NoColorSpace)
 assert.equal(m.map.colorSpace,T.SRGBColorSpace);assert.equal(m.transparent,false);assert.ok(m.metalness<=.05)
 const bytes=m.roughnessMap.image.data
 let face=false,joint=false
 for(let p=0;p<bytes.length;p+=4){if(bytes[p+1]>97&&bytes[p]<127)joint=true;if(bytes[p+1]<68&&bytes[p]>144)face=true}
 assert.ok(joint&&face)
 for(const t of kept){assert.equal(t.wrapS,T.RepeatWrapping);assert.equal(t.wrapT,T.RepeatWrapping);assert.ok(t.generateMipmaps);t.dispose()}
 m.dispose()
})

test('one station kit allocates only requested finishes, shares across vertex batches and disposes maps once',()=>{
 // Test the actual registry without first creating the unrelated DOM signs.
 const kit=Object.assign(Object.create(Surfaces.prototype),{items:new Map(),copies:new Map(),textures:new Set(),signUsers:new Map(),released:false})
 assert.equal(kit.textures.size,0)
 const m=kit.material('sf-roof-sheet'),copy=kit.material('sf-roof-sheet',true)
 assert.equal(kit.material('sf-roof-sheet'),m);assert.equal(copy.map,m.map);assert.equal(copy.bumpMap,m.bumpMap)
 assert.ok(copy.vertexColors);assert.equal(kit.textures.size,2)
 let disposed=0;for(const t of kit.textures)t.addEventListener('dispose',()=>disposed++)
 kit.dispose();assert.equal(disposed,2);assert.throws(()=>kit.material('sf-roof-sheet'),/Unknown material/)
})
