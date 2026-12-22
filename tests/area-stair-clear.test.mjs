import test from 'node:test'
import assert from 'node:assert/strict'

// p54 (Gemini real-Chrome QA of ginza-free-m): standing on the 丸ノ内線 paid side before its gate at 銀座, QA saw at the
// right-rear a stair section sticking out through a wall, floating. The geometry: exit B5's stair, turned about its exit
// top (area/plan.ts: complex.ts puts it by the 日比谷線 unpaid concourse node) onto the surveyed walkway of exit A8, so
// its landing lay inside the A8 corridor and its foot on that corridor's edge, the flight leaving through the corridor
// wall (seen from the 丸ノ内線 gate along the 銀座線 gate's corridors, about 23 m off). Now a turn avoids a direction whose
// flight clips another exit's surveyed walkway without standing across it. Headless and geometric (the area plan the game builds, from public/data): nothing
// here is a claim about rendered pixels (未實測 in a browser).
const L=await import('../scripts/stations/clearance-lib.mjs')
const {ComplexControl}=await import('../src/station-access/complex-control.ts')
const {buildArea,AREA}=await import('../src/station-access/area/plan.ts')
const net=L.network

/** The complex the game builds at this stop (ComplexControl.prepare, settled: every course in, every exit turned). */
async function game(code,dir=1){
  const line=Object.values(net).find(l=>l.stops.some(s=>s.code===code))
  const course=L.courses.find(q=>q.line.code===line.code&&q.dir===dir),st=course.stations.find(q=>q.stop.code===code)
  const ctl=new ComplexControl();await ctl.prepare(net,course,st)
  for(let i=0;i<1600&&!ctl.settled;i++)await new Promise(r=>setTimeout(r,25))
  assert.ok(ctl.settled,code+': complex settled')
  return ctl.complex
}
const inside=(poly,x,z)=>{let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const [xi,zi]=poly[i],[xj,zj]=poly[j];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)c=!c}return c}
/** Each exit stair's flight, walls included (sampled every 0.1 m up, 13 points across), that stands on a floor of its
 * foot level other than its own way there (its landing, its side passage, its approach corridors and their joints). */
function stairsOnOtherFloors(c,plan){
  const W=AREA.stairHalf+AREA.stairWallOff+AREA.wallThick,out=[]
  for(const r of plan.runs){
    if(r.kind!=='stair'||!r.role||!('exit' in r.role))continue
    const key=r.role.exit,foot=r.a.y<r.b.y?r.a:r.b,top=foot===r.a?r.b:r.a
    const own=new Set(plan.runs.filter(q=>q.role&&'exit' in q.role&&q.role.exit===key).flatMap(q=>[q.from,q.to]))
    const mine=n=>n==='F:'+key||n==='L:F:'+key||n==='M:F:'+key
    const l=Math.hypot(top.x-foot.x,top.z-foot.z),ux=(top.x-foot.x)/l,uz=(top.z-foot.z)/l
    for(const s of plan.shapes){
      if(s.kind!=='floor'||s.slab||Math.abs(s.y0-foot.y)>.05)continue
      const o=s.run!==undefined?plan.runs[s.run]:undefined
      if(o?.role&&'exit' in o.role&&o.role.exit===key)continue
      if(s.joint&&own.has(s.joint)||o&&(own.has(o.from)&&own.has(o.to)||mine(o.from)||mine(o.to)))continue
      let n=0
      for(let t=0;t<=l;t+=.1)for(let k=-6;k<=6;k++){const w=W*k/6;if(inside(s.poly,foot.x+ux*t-uz*w,foot.z+uz*t+ux*w))n++}
      if(n)out.push({exit:c.exit(key)?.label??key,on:s.joint?'joint '+s.joint:o.from+'->'+o.to,of:o?.role&&'exit' in o.role?c.exit(o.role.exit)?.label??o.role.exit:undefined,m2:+(n*.1*W/6).toFixed(2)})
    }
  }
  return out
}

test('銀座 as the game builds it from a 丸ノ内線 train (ginza-free-m) and from a 銀座線 train: no exit stair stands on another exit\'s corridor',{timeout:600000},async()=>{
  for(const code of ['M16','G09']){
    const c=await game(code),plan=buildArea(c)
    assert.equal(plan.station,'銀座')
    assert.deepEqual(stairsOnOtherFloors(c,plan),[],code)
    if(code==='M16'){
      // B5 is still turned (its stair as complex.ts places it stands by the 日比谷線 unpaid concourse node), but off the
      // A8 walkway: neither its landing nor its flight on that corridor.
      const b5=c.plan.exits.find(e=>e.label==='B5'),a8=c.plan.exits.find(e=>e.label==='A8')
      assert.ok(plan.turned.includes(b5.key),'B5 turned');assert.ok(c.realRoute.has(a8.key),'A8 a surveyed walkway')
      const W=AREA.stairHalf+AREA.stairWallOff+AREA.wallThick,F=plan.nodes['F:'+b5.key],E=plan.nodes['E:'+b5.key],Lf=plan.nodes['L:F:'+b5.key]
      const corridors=plan.runs.filter(r=>r.kind==='corridor'&&r.role&&'exit' in r.role&&r.role.exit===a8.key).map(r=>plan.shapes.find(s=>s.run===r.id))
      assert.ok(corridors.length>2)
      const l=Math.hypot(E.x-Lf.x,E.z-Lf.z),ux=(E.x-Lf.x)/l,uz=(E.z-Lf.z)/l
      for(let t=0;t<=l;t+=.1)for(let k=-6;k<=6;k++){const w=W*k/6,x=Lf.x+ux*t-uz*w,z=Lf.z+uz*t+ux*w
        assert.ok(!corridors.some(s=>inside(s.poly,x,z)),`B5 landing or stair at ${t.toFixed(1)} m from its landing end stands in the A8 corridor`)}
      assert.ok(Math.hypot(F.x-Lf.x,F.z-Lf.z)>2)
    }
  }
})

test('銀座 from a 日比谷線 train (ginza-free-h): only the known B5 mouth on the walkway beside it',{timeout:600000},async()=>{
  // Not turned in this build (no hub in its way), B5's stair as complex.ts places it has the corner of its mouth on the
  // surveyed walkway of the unnumbered exit next to it (about 3 m² of the flight's first 0.8 m). Not fixed in p54:
  // turning every stair whose flight touches another exit's walkway turned five more 銀座 exits (A8, B1, B2, B10, …) away
  // from their street data. Pinned so that any other stair on another exit's corridor fails here.
  const c=await game('H09'),plan=buildArea(c),found=stairsOnOtherFloors(c,plan)
  assert.deepEqual(found.map(f=>f.exit+' on '+f.of),['B5 on '+c.exit('s:#2900870463:2900870463').label])
  assert.ok(found[0].m2<4,found[0].m2+' m²')
})
