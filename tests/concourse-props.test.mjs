import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const {placeProps,propSize}=await import('../src/station-access/concourse-props.ts')
const run={a:{x:0,y:-6,z:0},b:{x:0,y:-6,z:60},width:4.4}

test('props sit on the corridor walls, facing the centre, at the heights of docs/stations/concourse-props.md',()=>{
 const p=placeProps([run],[{x:0,y:-6,z:50}],()=>false)
 const posters=p.filter(q=>q.name==='concourse-poster')
 assert.ok(posters.length>=8,`${posters.length} posters on 60 m`)
 for(const q of p){
  const [,h,d]=propSize[q.name]
  assert.ok(Math.abs(Math.abs(q.x)-(2.2-d/2-.01))<1e-9,'against the wall: '+q.x)
  assert.ok(Math.abs(Math.sin(q.yaw)+Math.sign(q.x))<1e-9,'faces the corridor centre')
  if(q.name==='concourse-hydrant')assert.ok(Math.abs(q.y-(-6+h/2))<1e-9,'stands on the floor')
 }
 for(const q of posters)assert.equal(q.y,-6+1.5)
 // Posters on one wall are at least 2.4 m apart (centre to centre).
 for(const s of [1,-1]){const z=posters.filter(q=>Math.sign(q.x)===s).map(q=>q.z).sort((a,b)=>a-b);for(let i=1;i<z.length;i++)assert.ok(z[i]-z[i-1]>=2.4)}
 assert.equal(p.filter(q=>q.name==='concourse-aed').length,1)
 assert.equal(p.filter(q=>q.name==='concourse-hydrant').length,1)
 const disp=p.filter(q=>q.name==='concourse-display');assert.equal(disp.length,1);assert.ok(Math.abs(disp[0].z-47)<1e-9&&disp[0].y===-4)
})
test('nothing where the walk passes or the wall is cut; narrow-corridor rules leave benches, columns and kiosks out',()=>{
 assert.deepEqual(placeProps([run],[],()=>true),[])
 assert.deepEqual(placeProps([{...run,b:{x:0,y:-6,z:5}}],[],()=>false),[],'runs under 6 m get nothing')
 const names=new Set(placeProps([run],[],()=>false).map(q=>q.name))
 for(const n of names)assert.ok(['concourse-poster','concourse-hydrant','concourse-aed','concourse-display'].includes(n))
 // Sizes match Codex's manifest.
 const m=JSON.parse(readFileSync(new URL('../public/models/concourse-props.json',import.meta.url),'utf8'))
 for(const [n,s] of Object.entries(propSize))assert.deepEqual(m.assets.find(a=>a.name===n).size,s,n)
})
