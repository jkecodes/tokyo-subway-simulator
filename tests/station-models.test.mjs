import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import {Batch} from '../src/scene/geometry.ts'
import {stationAssets,stationMesh,prepareStationModels} from '../src/scene/station-models.ts'

const read=path=>readFile(new URL('../public'+path,import.meta.url))

test('station kit has two bounded, self-contained LODs and no external textures',async()=>{
  assert.equal(new Set(stationAssets).size,22)
  let total=0
  for(const name of stationAssets){
    let previous=Infinity
    for(const low of [false,true]){
      const file=name+(low?'-low':'')+'.glb'
      const data=await read('/models/'+file)
      const gltf=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)))
      assert.equal(gltf.images,undefined)
      assert.equal(gltf.buffers.length,1)
      assert.equal(gltf.buffers[0].uri,undefined)
      const triangles=gltf.meshes.flatMap(m=>m.primitives).reduce((sum,p)=>sum+gltf.accessors[p.indices].count/3,0)
      assert.ok(triangles>0&&triangles<previous&&triangles<=(low?300:1600),file)
      assert.ok(data.length<=(low?25:100)*1024,file)
      previous=triangles
      total+=data.length
    }
  }
  assert.ok(total<=900*1024)
})

test('missing and malformed assets fall back independently and can be retried',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',async path=>{
    if(path.endsWith('gate.glb'))throw Error('offline')
    if(path.endsWith('ticket.glb'))return new Response('bad')
    return new Response(await read(path))
  })
  await prepareStationModels(false)
  assert.equal(stationMesh('gate'),undefined)
  assert.equal(stationMesh('ticket'),undefined)
  assert.ok(stationMesh('bench'))
  assert.equal(new Batch({},{}).model('gate',0,0,0,1,1,1),false)
  fetch.mock.mockImplementation(async path=>new Response(await read(path)))
  await prepareStationModels(false)
  for(const name of stationAssets)assert.ok(stationMesh(name),name)
})

test('both LODs stay within unit boxes and platform door frames slide with the glass',async t=>{
  t.mock.method(globalThis,'fetch',async path=>new Response(await read(path)))
  for(const low of [false,true]){
    await prepareStationModels(low)
    for(const name of stationAssets){
      const shape=stationMesh(name)
      assert.ok(shape,name)
      shape.computeBoundingBox()
      for(const v of [...shape.boundingBox.min,...shape.boundingBox.max])assert.ok(Math.abs(Math.abs(v)-.5)<1e-5,name)
    }
    for(const yaw of [0,.8,-1.4]){
      const mat=new T.MeshBasicMaterial()
      const b=new Batch({frame:()=>({x:0,y:0,z:0,dx:-Math.sin(yaw),dz:-Math.cos(yaw),yaw})},{material:()=>mat})
      b.model('platform-door',0,0,.64,.067,1.22,.96)
      b.box('glass',0,0,.64,.033,1,.96)
      b.finish()
      const [frame,glass]=b.group.children
      for(const distance of [.46,.93,0,-.93,0]){
        b.slide(distance)
        const at=mesh=>new T.Vector3().fromArray(mesh.instanceMatrix.array,12)
        assert.ok(at(frame).distanceTo(at(glass))<1e-6)
        assert.ok(Math.abs(at(frame).x+distance*Math.sin(yaw))<1e-6)
        assert.ok(Math.abs(at(frame).z+distance*Math.cos(yaw))<1e-6)
      }
      b.dispose();mat.dispose()
    }
  }
})
