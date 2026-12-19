import test from 'node:test'
import assert from 'node:assert/strict'
import {geometry} from '../src/shinkansen/alignment.ts'
test('both physical corridors are curved continuous N02 polylines, never straight station joins',()=>{
 for(const [code,dist,at] of [['BX',25556.86,6621.24],['NX',31428.01,3712.64]]){
  const {indices,points}=geometry[code];assert.equal(indices.length,3);assert.equal(points[indices[1]][2],at);assert.equal(points.at(-1)[2],dist)
  for(let i=1;i<points.length;i++){const [x,y,d]=points[i],[a,b,c]=points[i-1];assert.ok(d>c);assert.ok(Math.abs(d-c-Math.hypot(x-a,y-b))<.025)}
  assert.ok(points.length>300);assert.ok(Math.hypot(points.at(-1)[0]-points[0][0],points.at(-1)[1]-points[0][1])<dist*.96)
 }
})

import {boardableRunsAt,samples,sampleFor,runId,serviceDate} from '../src/shinkansen/catalog.ts'
import {carNumber,sellableSeats,ticketSeat} from '../src/shinkansen/seats.ts'
import {stationRun} from '../src/services.ts'
import {trainForRun} from '../src/station-picker/formation.ts'
import {Course} from '../src/course.ts'
import {Simulation} from '../src/simulation.ts'
import {Dispatch} from '../src/platform-service/dispatch.ts'
import {networkFrom} from '../src/lines.ts'
import {readFileSync} from 'node:fs'
const net=networkFrom(JSON.parse(readFileSync(new URL('../public/data/rail.json',import.meta.url))))
const independent=[
 ['BX','21A',1,'N700S',[16,23,4],['09:30','09:37','09:47']],
 ['BX','24A',-1,'N700S',[1,22,19],['15:57','16:09','16:15']],
 ['NX','3001B',1,'E5',[22,20,17],['06:32','06:38','06:56']],
 ['NX','601E',1,'E7',[23,19,18],['06:52','06:58','07:16']],
 ['NX','304C',-1,'E7',[13,22,23],['08:36','08:55','09:00']]
]
for(const [code,number,dir,series,platforms,times] of independent)test(number+' actual selectable platform, stock, dated dispatch and two physical station stops',async()=>{
 const start=dir===1?0:2,j=stationRun(net[code],start,dir,number),line=trainForRun(net,j),c=new Course(line,dir,{})
 assert.equal(line.train.series,series);assert.equal(j.service.id,number);assert.deepEqual(c.stations.map(s=>Number(s.platform)),platforms)
 const dispatch=await Dispatch.load()
 for(const [k,s] of c.stations.entries()){
  const d=Date.parse(serviceDate+'T'+times[k]+':00+09:00')/1000
  const b=dispatch.next(line,s.i,dir,d-20,3)
  if(k===2){assert.deepEqual(b,[]);continue}
  assert.equal(b[0].number,number);assert.equal(b[0].id,runId(sampleFor(code,dir,number)));assert.equal(b[0].dep,d);assert.deepEqual(dispatch.next(line,s.i,dir,d+86400,2),[])
 }
 const sim=new Simulation(c,{...j,line},'ride')
 while(sim.phase!=='end'&&sim.elapsed<4400)sim.step(.2)
 assert.equal(sim.phase,'end');assert.equal(sim.current.i,dir===1?2:0);assert.equal(sim.results.length,2);assert.ok(sim.results.every(s=>!s.corrected&&Math.abs(s.error)<.14))
})
test('seat identities are stable through reversal, no sales at synthetic stops or for unknown seats/classes',()=>{
 for(const s of samples){
  const count=s.stock==='BX'?16:s.stock==='NX'?10:12
  for(let i=0;i<count;i++)assert.equal(carNumber(s.stock,i,1),carNumber(s.stock,count-i-1,-1))
  const probe=sellableSeats(s,2),ids=probe.map(p=>p.id)
  assert.equal(new Set(ids).size,20);assert.equal(new Set(probe.map(p=>p.x+','+p.z)).size,20)
  assert.equal(ticketSeat(s,2,'2:4A').carClass,s.number==='3001B'?'reserved':'free')
  assert.equal(ticketSeat(s,2,'4:4A'),undefined);assert.equal(ticketSeat(s,2,'2:1F'),undefined);assert.equal(ticketSeat(s,1,'1:4A'),undefined)
 }
 assert.deepEqual(boardableRunsAt('BX','NX01'),[]);assert.deepEqual(boardableRunsAt('not-a-line','BX01'),[])
 assert.deepEqual(boardableRunsAt('NX','NX03').map(s=>s.number),['304C'])
 assert.deepEqual(boardableRunsAt('NX','NX01').map(s=>s.track),[22,23])
})
