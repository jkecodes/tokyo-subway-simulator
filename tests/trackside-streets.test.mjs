import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {course} from './trackside-env.mjs'
const {furniturePlan,StreetFurniture,TRACK_KEEP,POLE_WIDTH,TREE_WIDTH,POLE_SPACING}=await import('../src/streets/furniture.ts')

// Utility poles and street trees along surveyed roads (public/data/streets, ODbL).
// The game rejects spots near the open course centreline (StreetCorridor.nearTrack)
// and inside building footprints; this test re-creates that filter headless.
const read=n=>JSON.parse(readFileSync(new URL('../public/data/streets/'+n,import.meta.url)))
const index=read('index.json')
const tile=id=>{const [a,b]=id.split(',').map(Number);return {id,x0:a*256,z0:b*256,data:read(id.replace(',','_')+'.json')}}

async function corridor(code){
  const c=await course(code,1),samples=[]
  for(let d=0;d<=c.length;d+=10)if(!c.tunnel(d)){const p=c.frame(d);samples.push([p.x,p.z])}
  const near=(x,z)=>samples.some(([u,v])=>(x-u)**2+(z-v)**2<(TRACK_KEEP+5)**2)
  // Exact horizontal distance to the open course centreline, every 2 m.
  const fine=[];for(let d=0;d<=c.length;d+=2)if(!c.tunnel(d)){const p=c.frame(d);fine.push([p.x,p.z])}
  const distance=(x,z)=>Math.sqrt(Math.min(...fine.map(([u,v])=>(x-u)**2+(z-v)**2)))
  const tiles=index.tiles.map(tile).filter(t=>samples.some(([u,v])=>u>t.x0-300&&u<t.x0+556&&v>t.z0-300&&v<t.z0+556))
  return {c,near,distance,tiles}
}
const plan=(t,near,level)=>furniturePlan(t.data.r,t.data.b.map(b=>b[1]),t.x0,t.z0,()=>0,near,level)
function inRing(r,x,z){let hit=false;for(let i=0,j=r.length-2;i<r.length;j=i,i+=2){const xi=r[i],zi=r[i+1],xj=r[j],zj=r[j+1];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)hit=!hit}return hit}

for(const code of ['DT','JV','SG'])test(`street furniture keeps clear of the railway and buildings, deterministic, sane density: ${code}`,async()=>{
  const {near,distance,tiles}=await corridor(code)
  assert.ok(tiles.length>0,code+' has no street tiles')
  let poles=0,trees=0,eligible=0,wide=0
  for(const t of tiles){
    const a=plan(t,near,1),b=plan(t,near,1),hi=plan(t,near,2),off=plan(t,near,0)
    assert.deepEqual(a,b,'deterministic')
    assert.equal(off.poles.length+off.trees.length+off.wires.length,0,'low quality draws none')
    assert.ok(hi.trees.length>=a.trees.length)
    for(const [w,line] of t.data.r){
      let l=0;for(let i=2;i<line.length;i+=2)l+=Math.hypot(line[i]-line[i-2],line[i+1]-line[i-1])
      if(w>=POLE_WIDTH[0]&&w<=POLE_WIDTH[1])eligible+=l
      if(w>=TREE_WIDTH)wide+=l
    }
    for(const o of [...a.poles,...a.trees]){
      assert.ok(distance(o.x,o.z)>=TRACK_KEEP,`${code} ${o.x.toFixed(1)},${o.z.toFixed(1)} ${distance(o.x,o.z).toFixed(1)} m from the track`)
      for(const b of t.data.b)assert.ok(!inRing(b[1],o.x-t.x0,o.z-t.z0),`${code} object inside a building at ${o.x.toFixed(1)},${o.z.toFixed(1)}`)
    }
    assert.equal(a.wires.length%12,0)
    for(let i=0;i<a.wires.length;i+=6)assert.ok(Math.hypot(a.wires[i]-a.wires[i+3],a.wires[i+2]-a.wires[i+5])<POLE_SPACING,'wire span')
    poles+=a.poles.length;trees+=a.trees.length
    // At most four draw calls a tile, and the tile's buffers are released.
    const furniture=new StreetFurniture(),g=furniture.build(a)
    assert.ok(g.children.length<=4)
    furniture.release(g);furniture.dispose()
  }
  const perKm=poles/(eligible/1000)
  assert.ok(perKm>3&&perKm<1000/POLE_SPACING*1.6,`${code}: ${perKm.toFixed(1)} poles per km of narrow road`)
  if(wide>200)assert.ok(trees>0,code+' wide roads without trees')
  console.log(`${code}: ${tiles.length} tiles, ${poles} poles (${perKm.toFixed(1)}/km of ${(eligible/1000).toFixed(1)} km narrow road), ${trees} trees on ${(wide/1000).toFixed(1)} km wide road`)
})
