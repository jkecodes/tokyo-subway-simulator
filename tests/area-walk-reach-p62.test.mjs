import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'

// p62 (p60 QA did not reach these): walked headlessly in the free-walk station area with the game's own StationArea (the
// same walker, collision, gate lines, doorway hand-offs and exit tops as play; the camera turned toward each waypoint of
// the plan's own runs and W pressed in 0.12 m moves, as qa-area.ts walkTo does), each exit's street model loaded as the
// game loads it, so walking up the stair goes out onto the street walk.
//  1. 上野 (G16) exits 6 and 7 from the 銀座線 unpaid concourse (where `ueno-free-concourse` stands) up to the street, and
//     back down from the street to the 銀座線 gate, tapping in.
//  2. 銀座 exits B8, C1, C2 and C6 from the unpaid concourse of the exit's own line up to the street, in the area built from
//     each line's train (G09, M16, H09).
//  3. 銀座 exit B10 the other way round: from its street back down the stair, along the B10 corridor to the 日比谷線
//     unpaid concourse (U:H) and through the 日比谷線 gate (tap); and the forward way to its street.
// Each walk: no doorway taken (the walker is never replaced), no move longer than 0.2 m (W moves 0.12 m), never stalled.
// And (p62 fix, area/station-air.ts mouths): nothing of the street drawn in the head room over the open mouth of an exit
// stair (上野 6 / 7 / 8, 銀座 B8 / C6 …: a building the stair climbs inside lay 0.2–2.3 m over the steps).
// Headless: the plan, the walker and the meshes the area draws; how it looks in a browser is 未實測.
const L=await import('../scripts/stations/clearance-lib.mjs')
globalThis.fetch=async p=>{try{return new Response(readFileSync(new URL('../public'+p,import.meta.url)))}catch{return new Response('',{status:404})}}
const G=await import('../src/infrastructure/ground.ts');await G.loadInfrastructure()
const {ComplexControl}=await import('../src/station-access/complex-control.ts')
const {StationArea}=await import('../src/station-access/area/control.ts')
const {buildArea,AREA}=await import('../src/station-access/area/plan.ts')
const {areaPath,yawToward}=await import('../src/dev/qa-area.ts')
const net=L.network
const MOVE=.12

async function station(code){
  const line=Object.values(net).find(l=>l.stops.some(s=>s.code===code))
  const course=L.courses.find(q=>q.line.code===line.code&&q.dir===1),st=course.stations.find(q=>q.stop.code===code)
  const ctl=new ComplexControl();await ctl.prepare(net,course,st)
  for(let i=0;i<1600&&!ctl.settled;i++)await new Promise(r=>setTimeout(r,25))
  assert.ok(ctl.settled,code+' settled')
  const c=ctl.complex,plan=buildArea(c,{passage:ctl.originFace.line}),none={ja:'',en:'',zh:''};let last=0
  const ground=(x,z)=>{const y=G.terrain.at(x,z);if(y!=null)last=y;return y??last}
  const crossings=[]
  const area=new StationArea(c,{signs:{...ComplexControl.areaSigns(net,c),code:()=>'G'},light:'day',ground,cross:(enter,l)=>{crossings.push([enter,l]);return true},
    station:{ja:'駅',en:'Sta',zh:'站'},line:()=>none,
    street:e=>ctl.streetModel(e,c,q=>{const t=plan.exitTops[q.key];return t?[t.ux,t.uz]:c.inward.get(q.key)??[1,0]})},{face:Object.keys(plan.stairTops)[0]},{plan})
  return {c,plan,area,crossings}
}

/** Walk the waypoints (from the walker's place) with W, the camera turned toward each; stops on the street. */
function walk(area,pts,log){
  const s=log??{maxStep:0,moves:0,swaps:0,stalls:[],returned:[],runs:[],minY:Infinity,maxY:-Infinity}
  let w=area.walker
  for(let i=0;i<pts.length&&!area.onStreet;i++){
    const q=pts[i],last=i===pts.length-1;let still=0
    for(let k=0;k<4000;k++){
      const aw=area.walker,d=Math.hypot(q.x-aw.x,q.z-aw.z);if(d<.15)break
      area.view.yaw=yawToward(aw,q);area.view.pitch=0
      const p={x:aw.x,y:aw.y,z:aw.z},out=area.move(Math.min(MOVE,d),0);s.moves++
      if(out)s.returned.push(out.kind)
      if(area.walker!==w){s.swaps++;w=area.walker}
      // (On the move that goes out onto the street the walker is left where it handed over: its last place inside.)
      const n=area.walker,st=Math.hypot(n.x-p.x,n.y-p.y,n.z-p.z);s.maxStep=Math.max(s.maxStep,st);s.minY=Math.min(s.minY,n.y);s.maxY=Math.max(s.maxY,n.y)
      const r=n.run;if(r){const id=r.kind+' '+r.from+'>'+r.to;if(s.runs.at(-1)!==id)s.runs.push(id)}
      if(area.onStreet){s.handoff=n.y;break}
      if(st<.01){
        // A bend's node can stand in a corner the body cannot reach exactly (qa-area.ts follow): close to it, go on.
        if(++still>40){if(last||d>2.5)s.stalls.push(`${n.x.toFixed(1)},${n.y.toFixed(2)},${n.z.toFixed(1)} toward ${q.node??''} (${d.toFixed(1)} m off)`);break}
      }else still=0
    }
  }
  return s
}
/** Nodes of a run list (in walking order, each once). */
const nodesOf=runs=>[...new Set(runs.flatMap(r=>r.split(' ')[1].split('>')))]
const fmt=(name,s,end)=>`${name}: ${s.moves} moves, max ${s.maxStep.toFixed(3)} m a move, y ${s.minY.toFixed(2)}…${s.maxY.toFixed(2)}${end?', '+end:''}`

/** From the unpaid concourse of the exit's line up its stair onto its street. */
async function upToStreet(st,label,t){
  const {c,plan,area}=st,e=c.plan.exits.find(x=>x.label===label);assert.ok(e,'exit '+label)
  const line=c.exitLine.get(e.key),U=plan.nodes['U:'+line],top=plan.exitTops[e.key]
  assert.ok(top&&top.street,`exit ${label}: its top goes out to the street`)
  assert.ok(await area.model(e),`exit ${label}: its street model loads`)
  area.enter({at:{x:U.x,y:U.y,z:U.z,ux:1,uz:0},paid:false})
  const path=areaPath(plan,'U:'+line,'E:'+e.key,['unpaid']);assert.ok(path,`a way from U:${line} to exit ${label}`)
  assert.ok(!path.some(p=>p.jump),`exit ${label}: the way goes through no doorway`)
  const s=walk(area,path.slice(1)),foot=plan.nodes['F:'+e.key]
  t.diagnostic(fmt(`${label} up`,s,`${area.onStreet?'out on the street, handed over at y '+s.handoff.toFixed(2):'NOT out'} · ${path.length} waypoints · nodes ${nodesOf(s.runs).join(' ')}`))
  assert.deepEqual(s.stalls,[],`exit ${label}: never stalled`)
  assert.equal(s.swaps,0,`exit ${label}: no doorway taken on the way`);assert.deepEqual(s.returned,[],`exit ${label}: no platform or passage hand-off`)
  assert.ok(s.maxStep<.2,`exit ${label}: no jump (largest move ${s.maxStep.toFixed(3)} m)`)
  assert.ok(area.onStreet,`exit ${label}: out on its street`);assert.equal(area.street.exit,e.key)
  assert.match(area.placeName().ja,new RegExp(`${label} 出口 · 地上$`))
  // Up the stair from its foot's floor to within the exit top's reach of the street level (0, the exit's own ground).
  assert.ok(Math.abs(s.minY-foot.y)<.05&&foot.y<-3.5,`exit ${label}: from the stair foot's floor (${foot.y})`)
  assert.ok(s.maxY>top.y-.5&&Math.abs(top.y)<.01,`exit ${label}: up to ${s.maxY.toFixed(2)}, the top at ${top.y}`)
  assert.ok(nodesOf(s.runs).includes('F:'+e.key)&&s.runs.some(r=>r.startsWith('stair F:'+e.key)),`exit ${label}: up its own stair`)
  return s
}
/** From the exit's street back down into the station (as walking back off the street walk does), along the way to the
 * unpaid concourse of `line`, and through that line's gate with a tap. */
async function downToGate(st,label,line,t){
  const {c,plan,area,crossings}=st,e=c.plan.exits.find(x=>x.label===label)
  assert.ok(await area.model(e))
  area.enter({at:{...plan.nodes['U:'+line],ux:1,uz:0},paid:false})
  assert.ok(area.toStreet(e.key),'out on the street of '+label);area.move(-MOVE,0)
  assert.ok(!area.onStreet,'back off the street walk into the station');const w0=area.walker,top=plan.exitTops[e.key]
  assert.equal(w0.paid,false);assert.ok(Math.hypot(w0.x-top.x,w0.z-top.z)<2&&w0.y>-1.5,`just below the exit ${label} top (y ${w0.y.toFixed(2)})`)
  const path=areaPath(plan,'E:'+e.key,'U:'+line,['unpaid']);assert.ok(path&&!path.some(p=>p.jump))
  const s=walk(area,path.slice(1))
  const g=plan.gates.find(q=>q.line===line),lane=(AREA.pedestals[0]+AREA.pedestals[1])/2,px=-g.uz,pz=g.ux
  // To the gate's unpaid side in a lane, then on through it: the line stops the walker until a tap at the reader.
  walk(area,[{x:g.x+g.ux*2.3+px*lane,z:g.z+g.uz*2.3+pz*lane,node:'gate '+line}],s)
  let taps=0
  for(let k=0;k<200&&!area.walker.paid;k++){
    const aw=area.walker,q={x:g.x-g.ux*2.3+px*lane,z:g.z-g.uz*2.3+pz*lane};area.view.yaw=yawToward(aw,q)
    const p={x:aw.x,z:aw.z};area.move(MOVE,0);s.moves++;if(area.walker!==aw)s.swaps++
    s.maxStep=Math.max(s.maxStep,Math.hypot(area.walker.x-p.x,area.walker.z-p.z))
    if(area.notice==='tap'&&area.walker.atReader){area.walker.tap();taps++}
  }
  t.diagnostic(fmt(`${label} down to the ${line} gate`,s,`tapped ${taps}× · ${area.walker.paid?'inside the gates':'still outside'} · nodes ${nodesOf(s.runs).join(' ')}`))
  assert.deepEqual(s.stalls,[],'never stalled');assert.equal(s.swaps,0,'no doorway taken');assert.deepEqual(s.returned,[])
  assert.ok(s.maxStep<.2,`no jump (largest move ${s.maxStep.toFixed(3)} m)`)
  assert.ok(nodesOf(s.runs).includes('U:'+line),'reached the '+line+' unpaid concourse')
  assert.ok(area.walker.paid&&taps===1,'through the '+line+' gate after one tap');assert.deepEqual(crossings.at(-1),[true,line])
  return s
}
/** Rays straight up through the head room over the open part of an exit stair (where no street slab covers it,
 * corridor-build.ts flightBoxes) and 1.5 m on past its top, on its centre line and 1 m to each side: what of the exit
 * tops' drawn streets they meet within 2.1 m (from 0.2 m over the step). */
function overMouth(area,key,tops){
  const q=area.view.climbs.get(key),l=Math.hypot(q.a.x-q.b.x,q.a.z-q.b.z),ray=new T.Raycaster(),up=new T.Vector3(0,1,0),hits=[]
  const meshes=tops.flatMap(k=>{const g=area.view.tops.get(k);if(!g?.full)return [];g.group.updateMatrixWorld(true);const m=[];g.group.traverse(o=>{if(o.isMesh){for(const x of [o.material].flat())x.side=T.DoubleSide;m.push(o)}});return m})
  let n=0
  for(let d=-1.5;d<=l;d+=.25){
    const y=q.b.y+(d>0?(q.a.y-q.b.y)*d/l:0);if(y+2.25< -.35)break
    for(const v of [-1,0,1]){
      const x=q.b.x+(q.a.x-q.b.x)*d/l-q.uz*v,z=q.b.z+(q.a.z-q.b.z)*d/l+q.ux*v;n++
      ray.set(new T.Vector3(x,y+.2,z),up);ray.far=2.1
      const h=ray.intersectObjects(meshes,false)[0];if(h)hits.push(`${[h.object.material].flat()[0].name||'part'} ${(h.point.y-y).toFixed(2)} m over the step, ${d.toFixed(2)} m down, ${v} m across`)
    }
  }
  return {n,hits}
}

test('上野 (G16): exits 6 and 7 from the 銀座線 unpaid concourse up to the street and back down through the gate; nothing over their stair mouths',{timeout:900000},async t=>{
  const st=await station('G16'),{c,area}=st
  for(const label of ['6','7']){
    assert.equal(c.exitLine.get(c.plan.exits.find(x=>x.label===label).key),'G','exit '+label+' is reached from the 銀座線 side')
    await upToStreet(st,label,t)
    await downToGate(st,label,'G',t)
  }
  // Head room over each street exit's open stair mouth, every exit's street that reaches it loaded in turn (the area keeps
  // the four nearest full; each is checked as it is loaded). 6, 7 and 8 are doorways in the mapped building over them.
  const keys=[...area.view.climbs.keys()].filter(k=>c.exit(k).connects==='street'),bad=[];let rays=0
  for(const k of keys){
    const e=c.exit(k);if(!await area.model(e))continue
    const near=keys.filter(o=>Math.hypot(area.view.climbs.get(o).b.x-e.x,area.view.climbs.get(o).b.z-e.z)<70)
    for(const m of near){const r=overMouth(area,m,[k]);rays+=r.n;for(const h of r.hits)bad.push(`exit ${e.label}'s street over exit ${c.exit(m).label}: ${h}`)}
  }
  for(const label of ['6','7'])assert.ok(overMouth(area,c.plan.exits.find(x=>x.label===label).key,[]).n>40,'exit '+label+' mouth sampled')
  t.diagnostic(`${keys.length} street exits, ${rays} rays over their mouths, ${bad.length} hits`);for(const b of bad)t.diagnostic(b)
  area.dispose()
  assert.deepEqual(bad.slice(0,6),[],bad.length+' hits')
})

for(const code of ['H09','G09','M16'])test(`銀座 (${code} build): exits B8, C1, C2, C6 up to the street; B10 both ways (street → 日比谷線 gate, tap in)`,{timeout:900000},async t=>{
  const st=await station(code)
  for(const label of ['B8','C1','C2','C6','B10'])await upToStreet(st,label,t)
  const s=await downToGate(st,'B10','H',t)
  // The reverse way passes the mouth of the exit B2 / 地下連絡通路 doorway beside U:H without being taken through it.
  assert.ok(s.runs.some(r=>/^corridor .*B10/.test(r)||/^landing .*B10/.test(r)),'along the B10 corridor')
  st.area.dispose()
})

test('銀座 (H09 build): nothing of the street over the open mouth of B8, C1, C2, C6 or B10 (nor of the doorway exits)',{timeout:900000},async t=>{
  const {c,area}=await station('H09')
  // B1 is left out here: its mapped headhouse (an OSM shelter) stands across its stair (p62 finding, not changed).
  const keys=[...area.view.climbs.keys()].filter(k=>c.exit(k).connects==='street'&&c.exit(k).label!=='B1'),bad=[]
  for(const k of keys){const e=c.exit(k);if(!await area.model(e))continue;for(const h of overMouth(area,k,[k]).hits)bad.push(`exit ${e.label}: ${h}`)}
  for(const label of ['B8','C1','C2','C6','B10'])assert.ok(keys.includes(c.plan.exits.find(x=>x.label===label).key))
  t.diagnostic(`${keys.length} exits, ${bad.length} hits`)
  area.dispose()
  assert.deepEqual(bad.slice(0,6),[],bad.length+' hits')
})
