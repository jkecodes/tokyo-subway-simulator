import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

// p58: no doorway of a free-walk station area is drawn as the near-black closed panel (0x242a30, every doorway until p56)
// or opens onto the void. scripts/stations/doorway-audit.mjs checks every doorway of every area from every arrival
// (about 2,300 arrivals; tens of minutes, docs/qa/doorway-audit.md); this test checks a deterministic sample of
// arrivals with the same rays (scripts/stations/doorway-audit-lib.mjs): the stations p57 left with the most fallbacks,
// and every 60th arrival of the audit's list. Headless geometry and colours only (未實測 in a browser).
const L=await import('../scripts/stations/clearance-lib.mjs')
const {DARK,RAYS,pieces,through}=await import('../scripts/stations/doorway-audit-lib.mjs')
globalThis.fetch=async p=>{try{return new Response(readFileSync(new URL('../public'+p,import.meta.url)))}catch{return new Response('',{status:404})}}
const {ComplexControl}=await import('../src/station-access/complex-control.ts')
const {handBuilt}=await import('../src/station-access/complex-plan.ts')
const {buildArea}=await import('../src/station-access/area/plan.ts')
const {AreaView}=await import('../src/station-access/area/view.ts')
const {VESTIBULE}=await import('../src/station-access/area/vestibule.ts')
const {passageStart}=await import('../src/station-access/walker.ts')
const {baseCode}=await import('../src/through.ts')
const warn=console.warn;console.warn=(...a)=>{if(!String(a[0]).startsWith('THREE.Material'))warn(...a)}
const net=L.network

// The audit's arrival list, in its order (doorway-audit.mjs `builds`).
const all=[]
{
  const seen=new Set()
  for(const course of L.courses)for(const st of course.stations){
    const name=st.stop.name,k=name+'|'+course.line.code+'|'+course.dir;if(handBuilt.has(name)||seen.has(k))continue
    seen.add(k);all.push({station:name,line:course.line.code,dir:course.dir,course,st})
  }
  all.sort((a,b)=>a.station.localeCompare(b.station,'ja')||a.line.localeCompare(b.line)||b.dir-a.dir)
}
const named=[['銀座','G',1],['銀座','H',-1],['新橋','JT',-1],['大手町','T',1],['京橋','G',1]]
const sample=[...named.map(([s,l,d])=>all.find(b=>b.station===s&&b.line===l&&b.dir===d)),...all.filter((_,i)=>i%60===0)]

test(`doorway audit sample: ${sample.length} arrivals of ${all.length}, every doorway lit, no dark panel, no void within ${RAYS.backs.map(b=>b[1]).join('/')} m`,{timeout:900000},async t=>{
  assert.ok(all.length>2000,all.length+' arrivals')
  const ctl=new ComplexControl(),tally={passage:0,recess:0,door:0},bad=[]
  try{
    for(const b of sample){
      await ctl.prepare(net,b.course,b.st)
      for(let i=0;i<2400&&!ctl.settled;i++)await new Promise(r=>setTimeout(r,25))
      assert.ok(ctl.settled,b.station+' settled')
      const c=ctl.complex,plan=buildArea(c,{passage:passageStart(b.station,baseCode(b.line))?ctl.originFace?.line:undefined})
      const view=new AreaView(plan,c,{...ComplexControl.areaSigns(net,c),code:()=>'G'})
      try{
        assert.equal(view.vestibules.length,plan.portals.length,b.station+': one treatment per doorway')
        let panels=0;view.scene.traverse(o=>{if(o.userData?.color===0x242a30)panels++})
        assert.equal(panels,0,b.station+': no dark door panel (0x242a30)')
        const ps=pieces(view.scene)
        for(const p of plan.portals){
          const v=view.vestibules[p.id],r=through(ps,p);tally[v.kind]++
          if(r.dark||r.void)bad.push(`${b.station} ${b.line}${b.dir>0?'+':'-'} doorway ${p.id} (${v.kind}): ${r.worst}`)
          // The fallback says what stopped the fuller treatment (the audit's reason), and only a fallback has one.
          if(v.kind==='door'||v.kind==='recess'||v.depth<VESTIBULE.depths[0]||!v.turn)assert.ok(v.limit?.by.length,`${b.station} doorway ${p.id}: ${v.kind} without its reason`)
          else assert.equal(v.limit,undefined)
          if(v.kind!=='door')assert.ok(v.sign&&v.depth>=1.2)
        }
      }finally{view.dispose()}
    }
  }finally{ctl.dispose()}
  t.diagnostic(`${tally.passage+tally.recess+tally.door} doorways: ${tally.passage} vestibule, ${tally.recess} recess, ${tally.door} closed; luminance floor ${DARK}`)
  assert.deepEqual(bad,[])
  assert.ok(tally.passage&&tally.door,'the sample meets vestibules and closed leaves')
})

// The full audit's committed result (docs/qa/doorway-audit.json, written by the script): it covers every arrival the game
// has now, and no doorway in it showed a dark panel, a near-black surface or the void. Rerun the script when this fails
// on the arrival count (a line or a stop was added).
test('the committed full audit covers every arrival and records no near-black or void doorway',()=>{
  const a=JSON.parse(readFileSync(new URL('../docs/qa/doorway-audit.json',import.meta.url),'utf8'))
  const col=Object.fromEntries(a.doorColumns.map((c,i)=>[c,i])),bcol=Object.fromEntries(a.buildColumns.map((c,i)=>[c,i]))
  assert.equal(a.failed.length,0,'every arrival built')
  assert.deepEqual(new Set(a.builds.map(b=>b[bcol.station]+'|'+b[bcol.line]+'|'+b[bcol.dir])),new Set(all.map(b=>b.station+'|'+b.line+'|'+b.dir)),'one row per arrival the game has')
  let doors=0,bad=[]
  for(const [k,p] of Object.entries(a.plans)){
    assert.equal(p.panels,0,k+': dark panel');assert.equal(p.vestibules,p.doors.length,k)
    for(const d of p.doors){doors++;if(d[col.dark]||d[col.void]||d[col.min]<a.dark)bad.push(`${p.station} ${k} ${d[col.id]}: ${d[col.worst]}`)}
  }
  // p66: the complex is laid out the same whatever line arrives, so fewer distinct plans (1,343 for 2,588 arrivals, from
  // 2,587) and so fewer doorways counted per plan (4,315, from over 5,000).
  assert.deepEqual(bad,[]);assert.ok(doors>4000,doors+' doorways')
})
