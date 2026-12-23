import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'

// p57 (QA, ?qa-spawn=ginza-free-paid): straight ahead, under the 「青山線 のりかえ」 hanging sign, a completely black opening.
// Reproduced headlessly: rays from the spawn's end pose met, 9.6 m off, a 2.6 × 2.4 m box of colour 0x242a30 in the door
// wall of a doorway (area/plan.ts `Portal`): the 銀座線 platform-stair landing's doorway pair to its own paid concourse at
// the 中央改札, 128 m off, whose passage is never drawn. Every doorway of every area had that dark panel. Now each doorway
// opens onto the start of its passage (area/vestibule.ts): a lit vestibule in the corridors' finishes that turns toward
// the paired doorway, a shallow recess, or where another floor lies right behind the door wall, closed stainless leaves.
// A same-line doorway's sign says where it leads (改札方面 / のりば), not のりかえ.
// Headless: the area scene the game builds (AreaView, no render), geometry and colours only (未實測 in a browser).
const L=await import('../scripts/stations/clearance-lib.mjs')
globalThis.fetch=async p=>{try{return new Response(readFileSync(new URL('../public'+p,import.meta.url)))}catch{return new Response('',{status:404})}}
const {ComplexControl}=await import('../src/station-access/complex-control.ts')
const {buildArea}=await import('../src/station-access/area/plan.ts')
const {AreaView,isPlaque}=await import('../src/station-access/area/view.ts')
const {finishColour}=await import('../src/scene/passage-finishes.ts')
const net=L.network

async function area(code,dir=1){
  const line=Object.values(net).find(l=>l.stops.some(s=>s.code===code))
  const course=L.courses.find(q=>q.line.code===line.code&&q.dir===dir),st=course.stations.find(q=>q.stop.code===code)
  const ctl=new ComplexControl();await ctl.prepare(net,course,st)
  for(let i=0;i<1600&&!ctl.settled;i++)await new Promise(r=>setTimeout(r,25))
  assert.ok(ctl.settled,code+' settled')
  const c=ctl.complex,plan=buildArea(c,{passage:ctl.originFace.line}),signs={...ComplexControl.areaSigns(net,c),code:()=>'G'}
  return {c,plan,signs,view:new AreaView(plan,c,signs)}
}
/** Relative luminance (0–1) of an sRGB hex colour. */
const lum=c=>{const f=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(c>>16&255)+.7152*f(c>>8&255)+.0722*f(c&255)}
/** The colour a hit shows: a box bucket's colour, a finish's average, a plain material's colour; a sign plaque counts as lit. */
function shade(h){
  const o=h.object,m=o.material
  if(isPlaque(o))return 1
  if(o.userData.color!==undefined)return lum(o.userData.color)
  const kind=typeof m?.name==='string'&&m.name.startsWith('area-')?m.name.slice(5):undefined
  if(kind&&finishColour[kind]!==undefined)return lum(finishColour[kind])
  return m?.color?lum(m.color.getHex()):0
}
const DARK=.08,FAR=10
/** Rays from 1.5 m before the doorway (where its pair's walk-through arrives, area/walker.ts arrival), eye height, through
 * the opening: each meets a visible mesh within FAR m that is not dark. Returns the failures. */
function through(view,p){
  const ray=new T.Raycaster(),px=-p.uz,pz=p.ux,back=1.5,o=new T.Vector3(p.x-p.ux*back,p.y+1.64,p.z-p.uz*back),bad=[]
  ray.far=FAR
  for(const w of [-1,-.5,0,.5,1])for(const h of [.3,.9,1.5,2.1]){
    const tx=p.x+p.ux*.2+px*w,ty=p.y+h,tz=p.z+p.uz*.2+pz*w,d=new T.Vector3(tx-o.x,ty-o.y,tz-o.z).normalize()
    ray.set(o,d)
    const hit=ray.intersectObjects(view.scene.children,true).find(q=>q.object.isMesh&&q.object.visible)
    if(!hit)bad.push(`w ${w} h ${h}: nothing within ${FAR} m`)
    else if(shade(hit)<DARK)bad.push(`w ${w} h ${h}: dark ${hit.object.name||'#'+(hit.object.userData.color??0).toString(16)} at ${hit.distance.toFixed(1)} m`)
  }
  return bad
}
const STATIONS=[['G09','銀座'],['M16','銀座'],['H09','銀座'],['G08','新橋'],['A10','新橋'],['I09','大手町'],['G11','日本橋'],['G16','上野'],['M08','新宿'],['G01','渋谷']]
const tally={passage:0,recess:0,door:0}
for(const [code,station] of STATIONS){
  test(`${station} (${code}): every doorway of the station area opens onto lit geometry, no dark panel`,{timeout:300000},async t=>{
    let a
    try{a=await area(code)}catch(e){if(code==='G01'){t.skip('no free-walk area at '+code+': '+e.message);return}throw e}
    const {plan,view}=a
    try{
      assert.equal(plan.station,station)
      view.scene.updateMatrixWorld(true)
      assert.equal(view.vestibules.length,plan.portals.length,'one vestibule per doorway')
      let dark=0;view.scene.traverse(o=>{if(o.userData?.color===0x242a30)dark++});assert.equal(dark,0,'no dark door panel (0x242a30) in the scene')
      const fails=[]
      for(const p of plan.portals){const b=through(view,p);if(b.length)fails.push(`doorway ${p.id} (${p.zone} ${p.line}→${p.toLine}, ${view.vestibules[p.id].kind}): ${b.slice(0,3).join('; ')}`)}
      const kinds={passage:0,recess:0,door:0};for(const v of view.vestibules){kinds[v.kind]++;tally[v.kind]++}
      t.diagnostic(`${plan.portals.length} doorways: ${kinds.passage} passage, ${kinds.recess} recess, ${kinds.door} closed`)
      assert.deepEqual(fails,[],code)
      // A vestibule never stands on another floor of the area (it is drawn only where the plan is clear behind the door).
      for(const v of view.vestibules)if(v.kind!=='door')assert.ok(v.sign&&v.depth>=1.2,'doorway '+v.portal+' has its end-wall sign')
      if(code==='G09'){
        // The QA's doorway: the 銀座線 landing's door to its own paid concourse (paired with the door by K:G).
        const K=plan.nodes['K:G'],own=plan.portals.filter(p=>p.zone==='paid'&&p.line==='G'&&p.toLine==='G')
        assert.equal(own.length,2,'one doorway pair within the 銀座線 paid side')
        const far=own.sort((p,q)=>Math.hypot(q.x-K.x,q.z-K.z)-Math.hypot(p.x-K.x,p.z-K.z))[0],v=view.vestibules[far.id]
        assert.equal(v.kind,'passage');assert.ok(v.depth>=4.5,'a vestibule '+v.depth+' m deep');assert.notEqual(v.turn,0,'turning toward its pair')
        assert.match(a.signs.portal(far.toLine,true,'gate').ja,/改札方面$/)
        const signs=[];view.scene.traverse(o=>{if(o.name==='area-vestibule-sign')signs.push(o)})
        assert.equal(signs.length,view.vestibules.filter(x=>x.sign).length)
      }
    }finally{view.dispose()}
  })
}
test('tally',()=>{
  const n=tally.passage+tally.recess+tally.door
  console.log(`# doorways sampled: ${n} (each had the dark panel before p57): ${tally.passage} passage, ${tally.recess} recess, ${tally.door} closed`)
  assert.ok(n>30,n+' doorways')
})
