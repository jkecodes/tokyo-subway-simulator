import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {networkFrom} from '../src/lines.ts'
import {Course} from '../src/course.ts'
import {Simulation} from '../src/simulation.ts'
import {stationRun} from '../src/services.ts'
import {displayLine} from '../src/identity.ts'
import {announcementFor} from '../src/pa/journey.ts'
import {announcementText} from '../src/announce.ts'
import {confirmedSide} from '../src/pa/sides.ts'
const read=k=>JSON.parse(readFileSync(new URL('../public/data/'+k+'.json',import.meta.url)))
const net=networkFrom(read('rail')),tracks=read('courses')
function sim(c,start,d=1,id='local'){
  const line=net[c],idx=line.stops.findIndex(s=>s.name===start)
  return new Simulation(new Course(line,d,tracks),stationRun(line,idx,d,id),'ride')
}
const pa=(s,event)=>announcementFor(net,s,event)
test('rapid uses actual next call, not intervening stations, in both directions',()=>{
  for(const [from,to,d,count] of [['東陽町','浦安',1,3],['西船橋','浦安',-1,4]]){
    const s=sim('T',from,d,'rapid'),{info}=pa(s,'depart')
    assert.equal(info.nextJa,to);assert.equal(info.service.en,'Rapid');assert.equal(info.skipped,count)
    assert.match(announcementText('depart',info)[1].text,new RegExp('pass '+count+' stations'))
  }
})
test('paid and exit-gate links are announced without adding an unrelated public passage',()=>{
  const s=sim('M','銀座'),n=pa(s,'approach')
  assert.equal(n.info.nextJa,'東京')
  assert.deepEqual(n.info.transfers,[]) // No T/Otemachi or JR groups from a nearby public passage.
  const a=pa(sim('M','御茶ノ水',-1),'approach').info
  assert.equal(a.nextJa,'淡路町')
  assert.deepEqual(a.transfers.map(x=>x.ja).sort(),['C','S'].map(code=>displayLine(code).name).sort())
  const h=pa(sim('G','新橋'),'approach').info
  assert.equal(h.nextJa,'銀座')
  assert.deepEqual(h.transfers.map(x=>x.en).sort(),['M','H','Y'].map(code=>displayLine(code).en).sort())
})
test('announces correct line at both seams of the TB three-line run, not a transfer onto own train',()=>{
  for(const [from,d,host,next] of [['高円寺',1,'JB','T'],['原木中山',1,'T','JB'],['船橋',-1,'JB','T'],['落合',-1,'T','JB']]){
    const {info}=pa(sim('TB',from,d),'approach')
    assert.equal(info.lineJa,displayLine(host).name);assert.equal(info.through?.en,displayLine(next).en)
    assert.ok(!info.transfers.some(x=>x.en===info.through.en))
  }
})
test('door side needs an audited direction, with no speech on disagreement or generated stock',()=>{
  assert.equal(pa(sim('C','西日暮里'),'approach').info.side,1)
  assert.equal(pa(sim('C','北千住',-1),'approach').info.side,-1)
  assert.equal(confirmedSide('C','町屋',1,-1),undefined)
  assert.equal(pa(sim('DT',net.DT.stops[0].name),'approach').info.side,undefined)
})
test('a through feed destination outside the modeled route is not incorrectly announced as a terminus',()=>{
  const s=sim('G','田原町');s.current=s.final;s.target=s.final
  assert.equal(pa(s,'arrival').kind,'terminus')
  s.plan={...s.plan,train:{destination:'大和',type:'種別不明'}}
  const n=pa(s,'arrival');assert.equal(n.kind,'boundary');assert.equal(n.info.service,undefined)
  assert.doesNotMatch(announcementText(n.kind,n.info)[1].text,/last stop/)
})
test('opening/closing/ordinary arrival never replay an approaching notice',()=>{
  const s=sim('H','築地')
  for(const e of ['arrival','open','opened','close','unlock','reopen','change'])assert.equal(pa(s,e),undefined)
})
