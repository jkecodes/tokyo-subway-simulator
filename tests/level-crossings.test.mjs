import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {crossingPose,resolveSites,bellGain,setRinging} from '../src/crossings.ts'
import {Course} from '../src/course.ts'
import {coverZones} from '../src/trackStructures.ts'
import {networkFrom} from '../src/lines.ts'
import {gapAt} from '../src/scene/way.ts'
import {mixer} from '../scripts/audio/render.mjs'
const data=n=>JSON.parse(readFileSync(new URL('../public/data/'+n+'.json',import.meta.url)))
const db=data('crossing-sites'),survey=data('road-rail-crossings'),tracks=data('courses'),cover=data('track-structures'),net=networkFrom(data('rail'))
test('grouping preserves source IDs, never introduces an unmapped road, and distinguishes unknown equipment',()=>{
  assert.equal(db.license,'ODbL-1.0');assert.equal(db.sourceSha256,survey.sha256)
  const nodes=Object.values(db.sites).flatMap(s=>s.nodes)
  assert.equal(new Set(nodes).size,nodes.length)
  assert.deepEqual(nodes.sort((a,b)=>a-b),survey.points.map(p=>p.node).sort((a,b)=>a-b))
  const signals=Object.values(db.sites).filter(s=>s.signalOnly)
  assert.equal(signals.length,1);assert.equal(signals[0].nodes.length,4)
  assert.ok(!signals[0].gate&&!signals[0].bell&&!signals[0].light)
  for(const [code,pair] of Object.entries(db.routes))for(const [di,rows] of pair.entries()){
    const src=new Set(survey.routes[code].filter(r=>r[0]===di).map(r=>r[2]))
    assert.equal(new Set(rows.map(r=>r[1])).size,rows.length)
    for(const [d,id] of rows){
      const s=db.sites[id]
      assert.ok(s.nodes.some(n=>src.has(n))&&!s.signalOnly&&Number.isFinite(d)&&Number.isFinite(s.axis))
      assert.ok(s.width>=2&&s.width<=16)
    }
  }
})
test('RM/SG: actual directional placements, not 69 copies or 4 phantom Wakabayashi gates',()=>{
  for(const di of [0,1]){
    const t=tracks.SG[di];t.structures=cover.routes.SG[di];t.zones=coverZones(t.zones,t.structures)
    const c=new Course(net.SG,di?-1:1,tracks),sites=resolveSites(c,db,gapAt)
    assert.equal(sites.length,15);assert.equal(sites.filter(s=>s.gate).length,15);assert.equal(sites.filter(s=>s.light).length,4)
    for(const s of sites){
      assert.equal(c.tunnel(s.d),false);assert.ok(Math.abs(s.d-c.nearest(s.d).d)>c.nearest(s.d).half+s.cut)
      assert.ok(!s.signalOnly)
    }
  }
})
test('reject platform, water, grade-separated rail and ambiguous parallel roads; doublets do not overlap',()=>{
  const sites={1:{axis:0,width:6,nodes:[7]},2:{axis:0,width:6,nodes:[8]}}
  const table={sites,routes:{A:[[[150,1]],[]]}}
  const c={line:{code:'A'},dir:1,frame:()=>({dx:0,dz:-1}),length:500,nearest:()=>({d:0,half:18}),track:{},structure:()=> 'surface',tunnel:()=>false}
  const list=(override={},db_=table)=>resolveSites({...c,...override},db_,()=>3.86)
  assert.equal(list().length,1)
  for(const change of [{structure:()=> 'viaduct'},{tunnel:()=>true},{nearest:()=>({d:150,half:22})},{track:{water:[[145,165]]}},{frame:()=>({dx:1,dz:0})}])assert.equal(list(change).length,0)
  assert.equal(list({},{sites,routes:{A:[[[150,1],[154,2]],[]]}}).length,0)
})
test('warn then lower, hold for whole consist, lift continuously and stop warning; opposing traffic can hold it',()=>{
  const p=(x,time=1,extra=[])=>crossingPose(0,5,[{position:x,half:10,direction:1},...extra],time)
  assert.equal(p(-200).warning,false);assert.equal(p(-120).closed,0);assert.equal(p(-120).warning,true)
  assert.ok(p(-65).closed>0&&p(-65).closed<1)
  assert.equal(p(11).closed,1);assert.equal(p(18).closed,1)
  assert.ok(p(30).closed>0&&p(30).closed<1);assert.equal(p(51).warning,false)
  assert.deepEqual(p(-65,17),p(-65,17));assert.notEqual(p(0,0).flash,p(0,.5).flash)
  assert.equal(p(51,1,[{position:0,direction:-1,half:12}]).closed,1)
  assert.equal(crossingPose(0,5,[{position:65,direction:-1,half:10}],1).closed,p(-65).closed)
})
test('original bell adds audible PCM only inside active mapped envelope, obeys mute/pause',()=>{
  const c={};setRinging(c,[150]);assert.equal(bellGain(c,150),1);assert.equal(bellGain(c,250),0);setRinging(c,[]);assert.equal(bellGain(c,150),0)
  function signal(gain,paused,volume){
    const m=mixer('SG',24000),l=new Float32Array(4096),r=new Float32Array(4096)
    m.receive({type:'frame',at:0.015,rate:1,paused,volume,camera:'passenger',speed:0,position:0,power:0,brake:0,
      tunnel:0,station:0,curve:0,doors:0,clearance:100,passing:Infinity,half:14,earOffset:0,side:1,crossingBell:gain})
    for(let i=0;i<l.length;i+=128)m.render(l,r,i,128)
    return l
  }
  const bg=signal(0,false,1),on=signal(1,false,1)
  assert.ok(on.some((x,i)=>Math.abs(x-bg[i])>.01))
  assert.ok(signal(1,true,1).every(x=>x===0)&&signal(1,false,0).every(x=>x===0))
})
