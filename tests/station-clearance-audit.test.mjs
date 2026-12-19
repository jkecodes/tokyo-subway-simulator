import test from 'node:test'
import assert from 'node:assert/strict'

// Station clearance audit (docs/stations/clearance-audit.md). Headless and geometric: every platform
// face is built with its primitives recorded as boxes; guided walks and the walker's concourse are
// probed against the boxes in their way. No renderer and no pixels; nothing here claims a look.
const L=await import('../scripts/stations/clearance-lib.mjs')
const silence=console.warn

const show=list=>list.slice(0,8).map(f=>`${f.station} ${f.category} ${f.object} → ${f.blocks} ${f.overlap} m`)
const pick=(code,stop,dir=1)=>{const c=L.courses.find(c=>c.line.code===code&&c.dir===dir);return {c,st:c.stations.find(s=>s.stop.code===stop)}}

test('the audit sees what it is meant to catch (furniture on a landing, in the edge strip, a sign over the stair, a box in the envelope)',()=>{
  const {c,st}=pick('G','G09'),m=L.capture(c,st)
  assert.deepEqual([...L.furnitureFindings(m),...L.stairVolumeFindings(m),...L.envelopeFindings(m)],[],'銀座 G09 is clean')
  const {spec,side,edge}=m,f=m.floor
  // A vending machine on the stair landing, a bench straddling the edge strip.
  m.solids.push({kind:'vending',d0:spec.d-1.2,d1:spec.d-.02,x0:spec.x-.4,x1:spec.x+.4})
  const e=side>0?edge:-edge
  m.solids.push({kind:'bench',d0:st.d+30,d1:st.d+32.5,x0:Math.min(e,e+side*.5),x1:Math.max(e,e+side*.5)})
  const fur=L.furnitureFindings(m)
  assert.ok(fur.some(x=>x.category==='stair'&&x.object==='vending'&&x.blocks==='stair landing'),JSON.stringify(fur))
  assert.ok(fur.some(x=>x.category==='edge'&&x.object==='bench'),JSON.stringify(fur))
  // A board hanging 1.6 m above the third tread, and a box standing in the ridden train's path.
  const tread=f+spec.rise*(1/spec.count)*3
  m.prims.push({tag:'test',shape:'box',key:'sign',d0:spec.d+.8,d1:spec.d+.9,x0:spec.x-.5,x1:spec.x+.5,y0:tread+1.6,y1:tread+2.2})
  m.prims.push({tag:'test',shape:'box',key:'post',d0:st.d,d1:st.d+.1,x0:0,x1:.1,y0:1,y1:2})
  assert.ok(L.stairVolumeFindings(m).some(x=>x.object==='test/box:sign'))
  assert.ok(L.envelopeFindings(m).some(x=>x.object==='test/box:post'&&x.blocks==='ridden train envelope'))
  // An undeclared floor-standing box in the middle of the deck.
  const mid=side>0?(edge+m.gap-edge)/2:(m.wall-edge)/2
  m.prims.push({tag:'test',shape:'box',key:'crate',d0:st.d+20,d1:st.d+21,x0:mid-.3,x1:mid+.3,y0:f,y1:f+1})
  assert.ok(L.undeclaredFindings(m).some(x=>x.object==='test/box:crate'))
})

test('every platform face: no furniture on stairs, landings, edge strips, walls or each other; walkway, headroom, envelope clear',()=>{
  const r=L.auditPlatforms()
  assert.ok(r.runs>=2200,`${r.runs} platform faces`)
  assert.ok(r.solids>100000,`${r.solids} declared solids`)
  const open=r.findings.filter(f=>!L.known(f))
  assert.deepEqual(show(open),[],`${open.length} clearance problems`)
  // Known exceptions stay known: no new station joins the terrain list (rail profile vs DEM).
  for(const f of r.findings.filter(f=>L.known(f)))assert.equal(f.category,'terrain',JSON.stringify(f))
  const terrain=new Set(r.findings.filter(f=>f.category==='terrain').map(f=>f.station.split(' ')[0]))
  assert.ok(terrain.size<=16,[...terrain].join(' '))
})

test('quadruple-track platforms are laid out for the opposite track along their whole length',async()=>{
  const {platformGap,gapRange,stationStairSpec}=await import('../src/station-access/geometry.ts')
  for(const [code,stop,dir] of [['DT','DT07',1],['DT','DT10',-1],['JC','JC03',-1],['DT','DT08',1],['OM','OM16',1]]){
    const {c,st}=pick(code,stop,dir),g=gapRange(c,st),gap=platformGap(c,st)
    assert.equal(gap,st.side>0?g.min:g.max,`${stop}: ${gap} of ${g.min}…${g.max}`)
    if(st.side>0)assert.ok(Math.abs(stationStairSpec(c,st).x-gap/2)<1e-9,`${stop}: the stair stands on the island that is drawn`)
    const m=L.capture(c,st)
    assert.deepEqual(show(L.envelopeFindings(m)),[],`${stop} ${dir}`)
  }
})

test('every guided walk (generic complexes, Shibuya, Kanda): no wall, rail, slab, sign or strip in the walker\'s way',async()=>{
  console.warn=()=>{}
  try{
    const r=await L.auditWalks()
    assert.ok(r.complexes>600&&r.walks>3500,`${r.complexes} complexes, ${r.walks} walks`)
    assert.deepEqual(show(r.findings),[],`${r.findings.length} walk clearance problems`)
  }finally{console.warn=silence}
})

test('a corridor turn: the incoming side wall no longer runs across the outgoing corridor',async()=>{
  const {WalkClearance}=await import('../src/station-access/walk-clearance.ts')
  // An L-shaped walk: 10 m north, then 10 m east. The first leg's east wall (x = 2.27) crosses the second leg.
  const walk={length:20,sample:d=>d<=10?{x:0,y:0,z:d}:{x:d-10,y:0,z:10}}
  const clear=new WalkClearance(walk)
  const wall=clear.pieces(2.27,1.5,5,.13,3,10.12)
  assert.ok(wall.length>=6&&wall.length<9,`${wall.length} pieces kept of the first leg's wall`)
  const z=wall.map(m=>m.elements[14])
  assert.ok(z.every(v=>v<9.4),'no piece left across the second leg')
  assert.equal(clear.pieces(-2.27,1.5,5,.13,3,10.12).length,9,'the outer wall stays whole')
})

test('the walker\'s concourse, gate lane and exit stair: nothing drawn inside the walker\'s reach',async()=>{
  console.warn=()=>{}
  try{
    const r=await L.auditAccess()
    assert.ok(r.runs>=2200,`${r.runs}`)
    assert.deepEqual(show(r.findings),[],`${r.findings.length} problems`)
  }finally{console.warn=silence}
})
