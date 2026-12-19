import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {networkFrom} from '../src/lines.ts'
import {stationGraph} from '../src/station-picker/stations.ts'
import {LabelGroups,LABEL_GROUP_RADIUS} from '../src/map-labels.ts'
const net=networkFrom(JSON.parse(readFileSync(new URL('../public/data/rail.json',import.meta.url))))
const graph=stationGraph(net)
// Same greedy pass as the map: every marker whose primary stop carries the name tries to label.
const labelled=name=>{
 const g=new LabelGroups();let n=0
 for(const m of graph.markers){const s=m.primary.line.stops[m.primary.index];if(s.name!==name)continue
  if(g.taken(s.name,m.x,m.y))continue;g.add(s.name,m.x,m.y);n++}
 return n
}
const markers=name=>graph.markers.filter(m=>m.primary.line.stops[m.primary.index].name===name).length
test('multi-line hubs draw one station-name label per group (QA: 渋谷×4, 飯田橋×3, 新宿×3, 大手町×3, 新橋×3)',()=>{
 for(const name of ['渋谷','飯田橋','新宿','大手町','新橋']){
  assert.ok(markers(name)>=2,name+' has several markers (the old duplicate case)')
  assert.equal(labelled(name),1,name)
 }
})
test('label groups keep far-apart namesakes separate and only skip the same name',()=>{
 const g=new LabelGroups();g.add('新宿',0,0)
 assert.ok(g.taken('新宿',LABEL_GROUP_RADIUS-1,0));assert.ok(!g.taken('新宿',LABEL_GROUP_RADIUS+1,0))
 assert.ok(!g.taken('新宿三丁目',10,0));assert.ok(!g.taken('西新宿',10,0))
})
