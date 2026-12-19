import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {stationAssets,decodeStationAsset} from '../src/scene/station-models.ts'
import {prepareLighting,bindApron,bindWell,configureLighting,floorIndex,reflectionStrength} from '../src/scene/station-lighting.ts'

const file=name=>readFile(new URL('../public/models/'+name,import.meta.url))
const bytes=await file('station-ao.bin')

test('Blender bake covers every vertex of both model sets in under 12 KiB',async()=>{
  assert.ok(bytes.length<=12*1024)
  const data=JSON.parse(gunzipSync(bytes))
  for(const name of stationAssets)for(const suffix of ['','-low']){
    const id=name+suffix,parts=await decodeStationAsset(Uint8Array.from(await file(id+'.glb')).buffer,id)
    for(const g of parts.values()){
      const ao=Buffer.from(data[g.name],'base64')
      assert.equal(ao.length,g.getAttribute('position').count,g.name)
      g.dispose()
    }
  }
})

test('the two wall orientations agree, the island is symmetric and lamp phase wraps',()=>{
  const a={left:-7,right:-2,origin:100,pitch:4,wall:'left'}
  assert.equal(floorIndex(a,99,-7),floorIndex({...a,wall:'right'},103,-2))
  assert.equal(floorIndex(a,99,-5),floorIndex(a,103,-5))
  const tile=Buffer.from(JSON.parse(gunzipSync(bytes)).island,'base64')
  assert.ok(Math.abs(tile[0]-tile[2048])<=3)
  assert.ok(tile[0]<tile[1024])
})

test('missing bake is harmless, low skips the download, and live quality changes restore colours',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',async()=>new Response('bad'))
  await prepareLighting('low')
  assert.equal(fetch.mock.callCount(),0)
  const g=new T.BufferGeometry()
  g.setAttribute('color',new T.Float32BufferAttribute([1,1,1,1,1,1],3))
  bindApron(g,[0,1024])
  const c=g.getAttribute('color')
  await prepareLighting('auto')
  assert.equal(c.getX(0),1)
  fetch.mock.mockImplementation(async()=>new Response(bytes))
  await prepareLighting('high')
  const shaded=c.getX(0)
  assert.ok(shaded<c.getX(1)&&shaded<1)
  const bin=(await decodeStationAsset(Uint8Array.from(await file('bin.glb')).buffer,'bin')).get('body')
  const dark=bin.getAttribute('color').array.slice()
  const well=new T.BufferGeometry()
  well.setAttribute('position',new T.Float32BufferAttribute([1,0,-1,3,0,-1],3))
  bindWell(well,{x:0,z:0},{ux:0,uz:-1,width:2,length:5},false)
  assert.ok(well.getAttribute('color').getX(0)<well.getAttribute('color').getX(1))
  await prepareLighting('auto')
  assert.ok(c.getX(0)>shaded&&c.getX(0)<1)
  await prepareLighting('low')
  assert.equal(reflectionStrength.value,0)
  assert.equal(c.getX(0),1)
  assert.notDeepEqual(bin.getAttribute('color').array,dark)
  await prepareLighting('high')
  assert.equal(c.getX(0),shaded)
  assert.deepEqual(bin.getAttribute('color').array,dark)
  g.dispose();bin.dispose();well.dispose()
  await prepareLighting('low')
  assert.equal(c.getX(0),shaded)
  assert.equal(fetch.mock.callCount(),2)
})

test('quality switches resize the existing shadow passes and release disabled maps',()=>{
  const sun=new T.DirectionalLight(),lamp=new T.SpotLight(),renderer={shadowMap:{}}
  const floor=new T.MeshStandardMaterial(),kit={has:key=>key==='granite',material:()=>floor}
  configureLighting('high',kit,renderer,sun,lamp)
  assert.equal(sun.shadow.mapSize.x,2048)
  const high=floor.roughness
  configureLighting('auto',kit,renderer,sun,lamp)
  assert.equal(sun.shadow.mapSize.x,1024)
  assert.equal(lamp.shadow.mapSize.x,512)
  assert.ok(floor.roughness>high)
  sun.shadow.map=new T.WebGLRenderTarget(4,4)
  configureLighting('low',kit,renderer,sun,lamp)
  assert.equal(sun.shadow.map,null)
  assert.equal(renderer.shadowMap.enabled,false)
  assert.equal(floor.roughness,.47)
})
