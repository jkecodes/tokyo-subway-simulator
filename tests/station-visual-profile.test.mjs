import test from 'node:test'
import assert from 'node:assert/strict'
import {visualProfile,awajichoWallRuns,streetFeature,streetViewpoint} from '../src/station-realism/visual-profile.ts'
import {ginzaGate} from '../src/station-realism/gate-architecture.ts'
test('station / platform face selects the reference; shared name never exports a design to the other operator',()=>{
 const p=(name,code)=>visualProfile({name,code})
 assert.equal(p('神田','G13').wall,'showa-windows')
 for(const k of ['J02','JC02','JK27'])assert(p('神田',k).jrRoof)
 assert.equal(p('銀座','G13'),undefined);assert.equal(p('淡路町','M19').wall,'awajicho-panels')
 assert.deepEqual(['G09','M16','H09'].map(k=>p('銀座',k).gate),['radial','triangular','square'])
})
test('Otemachi-end brickwork mirrors correctly and an unsourced end stays undecorated',()=>{
 const pos=awajichoWallRuns(120,280,360,200),neg=awajichoWallRuns(120,280,55,200)
 assert.equal(pos.at(-1).z,280);assert(pos.at(-1).brick);assert(neg[0].brick)
 for(const r of [pos,neg]){assert.equal(r[0].z,r[1].a);assert.equal(r[0].a,120);assert.equal(r.find(p=>p.brick).z-r.find(p=>p.brick).a,27)}
 assert(!awajichoWallRuns(120,280,undefined,200).some(x=>x.brick))
})
test('two modelled headhouses use the specific mapped public entrances, no projection onto another exit',()=>{
 for(const [n,id] of [['神田',6783449294],['銀座',2430629070]]){
  assert.equal(streetViewpoint(n).node,id);assert(streetFeature(n,id))
  assert.equal(streetFeature('淡路町',id),undefined)
 }
 assert.equal(streetFeature('銀座',1327305155),undefined)
})
test('the three actual roof patterns issue distinct seam layouts above head height',()=>{
 const sets=['radial','triangular','square'].map(form=>{
  const seams=[],b={sweep(){},pole(){},coord:(d,x,y)=>({d,x,y}),rod:(_k,a,z)=>seams.push([a,z])}
  ginzaGate(b,20,3,2,form,0xffaa33)
  assert(seams.every(p=>p.every(q=>q.y>=4.6)))
  return seams
 })
 assert(sets[0].every(([a])=>a.d===20.2&&a.x===3))
 assert(sets[1].length>sets[2].length);assert(sets[2].every(([a,b])=>a.x===b.x||a.d===b.d))
})
test('two entrance extracts contain ordinary outdoor approaches and source-traceable building rings, not indoor transfer shortcuts',async()=>{
 const {readFile}=await import('node:fs/promises')
 const a=JSON.parse(await readFile(new URL('../public/data/stations/entrance-blocks-odbl.json',import.meta.url),'utf8'))
 for(const [id,buildings,roads,foot] of [['2430629070',79,22,75],['6783449294',102,42,42]]){
  assert.equal(a.sourceWays[id].b.length,buildings);assert.equal(a.sourceWays[id].r.length,roads);assert.equal(a.sourceWays[id].p.length,foot)
  const rings=Object.values(a.sites[id]).flatMap(r=>r.b)
  assert.equal(rings.length,buildings);for(const [h,r] of rings){assert(h>=0&&h<=120);assert(r.length>=6&&r.length%2===0&&r.every(Number.isFinite))}
 }
 assert(!a.sourceWays['2430629070'].b.includes(234945946),'avoid generating an occupied building over the bespoke headhouse')
 assert(!a.sourceWays['2430629070'].p.includes(669756651),'an underground passage is not a pavement on the street')
})
