import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {Box3,MeshStandardMaterial} from 'three'
import {Batch} from '../src/scene/geometry.ts'
import {landmarks,nearbyLandmarks,isLandmarkBlock,projectLandmark} from '../src/scene/landmarks/catalog.ts'
import {drawLandmark} from '../src/scene/landmarks/models.ts'

test('WGS84 positions use the rail metre grid and Tokyo-area landmarks have separate source records',()=>{
  assert.deepEqual(projectLandmark(35.68,139.75),[0,0])
  const [x,z]=projectLandmark(35.69,139.76)
  assert.ok(x>902&&x<906&&z< -1110&&z> -1117)
  assert.equal(new Set(landmarks.map(l=>l.id)).size,landmarks.length)
  assert.ok(landmarks.length>=40)
  const rail=JSON.parse(readFileSync(new URL('../public/data/rail.json',import.meta.url)))
  const yoyogi=rail.J.stops.find(s=>s.en==='Yoyogi'),docomo=landmarks.find(l=>l.id==='Q2090752')
  assert.ok(Math.hypot(yoyogi.x-docomo.x,yoyogi.y-docomo.z)<180)
  for(const l of landmarks){
    assert.match(l.id,/^Q\d+$/)
    assert.ok(l.lat>35&&l.lat<36&&l.lon>139&&l.lon<140)
    assert.ok(l.height>0&&l.width>0&&l.depth>0&&Number.isFinite(l.yaw))
    assert.ok(isLandmarkBlock(l.x,l.z,l.width,l.depth))
    assert.ok(!isLandmarkBlock(l.x,l.z,10000,10000))
    assert.ok(nearbyLandmarks(l.x,l.z).includes(l))
  }
  assert.deepEqual(nearbyLandmarks(90000,90000),[])
  assert.equal(isLandmarkBlock(90000,90000,1,1),false)
})
test('every original model builds finite instanced geometry, keeps its tip and avoids track clearance',()=>{
  const material=new MeshStandardMaterial(),kit={material:()=>material}
  try{for(const l of landmarks){
    let baseline
    for(const clearance of [-Infinity,15]){
      const batch=new Batch(null,kit)
      drawLandmark(batch,l,8,clearance);batch.finish()
      assert.ok(batch.group.children.length>0,l.name)
      const bounds=new Box3().setFromObject(batch.group)
      assert.ok(bounds.min.y>=Math.max(8,clearance)-1.2,`${l.name}: base ${bounds.min.y}`)
      assert.ok(bounds.max.y>8+l.height*.92&&bounds.max.y<8+l.height*1.06,`${l.name}: tip ${bounds.max.y}`)
      if(baseline)assert.ok(Math.abs(baseline.max.y-bounds.max.y)<.7,l.name+' moves its tip above an overbuild')
      baseline=bounds
      assert.ok(bounds.min.x<l.x&&bounds.max.x>l.x&&bounds.min.z<l.z&&bounds.max.z>l.z,l.name)
      for(const mesh of batch.group.children){
        assert.ok(mesh.isInstancedMesh&&mesh.count>0)
        assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
      }
      batch.dispose()
      assert.equal(batch.group.children.length,0)
    }
    const hidden=new Batch(null,kit);drawLandmark(hidden,l,8,l.height+20)
    assert.equal(hidden.finish().group.children.length,0)
  }}finally{material.dispose()}
})
