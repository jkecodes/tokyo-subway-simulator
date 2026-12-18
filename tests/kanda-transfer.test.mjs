import test from 'node:test'
import assert from 'node:assert/strict'
import {KandaWalk,journey,faces,kandaData,faceAt} from '../src/kanda/walk.ts'
import {sharedAreas,transferEdges} from '../src/station-picker/transfer-evidence.ts'
test('Kanda picker: three JR services share one paid-area marker; G13 connects outside both gates',()=>{
 assert.deepEqual(sharedAreas.find(g=>g.stops.includes('J/神田')).stops,['J/神田','JK/神田','JC/神田'])
 assert.equal(transferEdges.filter(e=>e.a==='G/神田'&&e.kind==='exit-gates').length,3)
 assert.equal(faceAt('神田','JC',1),'R5');assert.equal(faceAt('新神田','G',1),undefined)
})
test('all 56 directed Kanda face pairs follow connected mapped public paths and gate topology',()=>{
 for(const a of faces)for(const b of faces)if(a!==b){
   const w=new KandaWalk(a.id,b.id),p=journey(a.id,b.id),n=Number(a.id[0]!==b.id[0])*2
   assert.equal(w.readers.length,n)
   for(let i=1;i<p.length;i++)assert(kandaData.edges.some(([x,y,,one])=>(p[i-1]===String(x)&&p[i]===String(y))||(!one&&p[i-1]===String(y)&&p[i]===String(x))))
   if(n){assert(w.length>115&&w.length<250);assert(p.includes('4414274946'));assert(p.includes('6329181638'))}
   w.move(9999)
   for(let g=0;g<n;g++){assert(Math.abs(w.distance-w.readers[g])<.1);assert.equal(w.paid,g===0);assert.equal(w.tap(),true);w.move(9999)}
   assert(w.end&&w.paid);assert.deepEqual(w.sample(w.length).x,kandaData.nodes[b.id][0])
 }
})
test('IC authorizes one individual passage only; going back through the same reader needs a new tap',()=>{
 const w=new KandaWalk('M2','R5');w.move(w.readers[0]+1);assert.equal(w.paid,true);w.tap();w.move(1.1);assert.equal(w.paid,false)
 w.move(-3);assert.equal(w.paid,false);w.tap();w.move(-3);assert.equal(w.paid,true)
})
test('real station area includes six numbered metro exits, JR north entrance, streets and blocks',()=>{
 const rows=Object.values(kandaData.exits);for(const name of [...'123456','北口','東口','西口','南口'])assert(rows.some(([ref])=>ref===name))
 assert(kandaData.roads.length>30&&kandaData.blocks.length>150)
})
test('all 168 directed JR circulation options are traversable; elevators need a lift ride, escalators respect mapped direction',()=>{
 for(const a of faces)for(const b of faces)if(a!==b)for(const mode of ['stairs','lift','escalator']){
   const w=new KandaWalk(a.id,b.id,mode);let taps=0
   for(let i=0;i<15&&!w.end;i++){w.move(9999)
      if(w.needsLift){assert.equal(mode,'lift');const before=w.distance;w.move(1);assert.equal(w.distance,before);assert(w.callLift());w.tick(3);assert(w.distance>before&&w.cabin);w.tick(5);assert(!w.cabin)}
      else if(w.atReader!==undefined){assert(w.tap());taps++}}
   assert(w.end&&w.paid,mode+' '+a.id+' '+b.id)
   assert.equal(taps,a.id[0]===b.id[0]?0:2)
 }
 const e=new KandaWalk('M2','R5','escalator');const i=e.equipment[0].i
 // Isolate the belt's ordinary W stepping: stop before gates, authorize them, then observe passive carriage.
 for(const g of e.readers){e.move(g-e.distance+.3);assert(e.tap());e.move(.5)}
 e.move(e.metres[i]-e.distance+.05);const d=e.distance;e.tick(1);assert(e.distance>d);e.move(-10);assert(e.distance>d)
})
