import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'

// The free-walk station area (p50, src/station-access/area/): the whole network of a generic complex as one
// walkable 2.5-D floor, one scene, one free walker. Headless and geometric: the areas are built from the game's own
// data (the complex as ComplexControl builds it at the stop, its exits turned to their street data), walked by the
// area's own walker (its collision, fare zones and gate lines) and flooded with it (area/reach.ts), and rays are
// cast through the scene's own triangles. Nothing here is a claim about rendered pixels.
const L=await import('../scripts/stations/clearance-lib.mjs')
const {ComplexControl}=await import('../src/station-access/complex-control.ts')
const {complexPlan,coursesAt,handBuilt}=await import('../src/station-access/complex-plan.ts')
const {Complex}=await import('../src/station-access/complex.ts')
const {stationSurvey}=await import('../src/station-access/atlas.ts')
const {terrain}=await import('../src/infrastructure/ground.ts')
const {groundOf}=await import('../src/station-access/exit-street.ts')
const {buildArea,AREA}=await import('../src/station-access/area/plan.ts')
const {AreaIndex,AreaWalker,AREA_WALK,stairArrival,exitArrival,arrival}=await import('../src/station-access/area/walker.ts')
const {flood,reached}=await import('../src/station-access/area/reach.ts')
const {AreaView}=await import('../src/station-access/area/view.ts')
const {StationArea}=await import('../src/station-access/area/control.ts')
const {BODY_RADIUS}=await import('../src/station-access/walker.ts')
const net=L.network

/** The complex the game builds at this stop (ComplexControl.prepare; exits turned to their street data). */
async function game(code,dir=1){
  const line=Object.values(net).find(l=>l.stops.some(s=>s.code===code))
  const course=L.courses.find(q=>q.line.code===line.code&&q.dir===dir),st=course.stations.find(q=>q.stop.code===code)
  const ctl=new ComplexControl();await ctl.prepare(net,course,st)
  // Until the complex settles (every line's course in, every exit turned): the layout the game ends with. Waiting only for
  // the exits to turn could catch a complex still missing courses (p52: 銀座's platform stairs slid elsewhere then).
  for(let i=0;i<1600&&!ctl.settled;i++)await new Promise(r=>setTimeout(r,25))
  assert.ok(ctl.settled,code+': complex settled');assert.ok(ctl.complex?.plan.inward,code+': exits oriented')
  return {ctl,complex:ctl.complex,course,st}
}
const NAMED=[['銀座','G09'],['大手町','I09'],['日本橋','G11'],['新橋','G08']]
const built={}
for(const [name,code] of NAMED){
  const g=await game(code),plan=buildArea(g.complex)
  built[name]={...g,plan,index:new AreaIndex(plan),signs:{...ComplexControl.areaSigns(net,g.complex),code:()=>'G'}}
}
/** Every exit top, and every platform stair top, as flood targets (just inside the top). */
const exitAt=t=>({x:t.x+t.ux*.9,z:t.z+t.uz*.9,y:t.y})
const faceAt=t=>({x:t.x+t.ux*.9,z:t.z+t.uz*.9,y:t.y-.45})

test('four named areas: from a platform stair top, every exit top and every platform stair is walkable (gates tapped, doorways walked)',{timeout:900000},()=>{
  for(const [name] of NAMED){
    const {plan,index,ctl,complex:c}=built[name]
    // Walking is reversible (the same collision both ways, a gate crosses both ways with a tap, doorways come in
    // pairs), so what one stair top reaches, every reached place reaches back.
    const r=flood(index,stairArrival(plan,ctl.face,.3),true,{taps:true,portals:true})
    const exits=Object.entries(plan.exitTops).filter(([,t])=>!reached(r,exitAt(t),1.2,false)).map(([k])=>c.exit(k).label)
    const faces=Object.entries(plan.stairTops).filter(([,t])=>!reached(r,faceAt(t),1.2,true)).map(([k])=>k)
    assert.ok(Object.keys(plan.exitTops).length>=19,`${name}: ${Object.keys(plan.exitTops).length} exits`)
    assert.deepEqual(exits,[],`${name}: exits not reached`)
    assert.deepEqual(faces,[],`${name}: platform stairs not reached`)
    assert.ok(r.gates>=c.lines.length,`${name}: ${r.gates} gate crossings`)
  }
})

test('four named areas: the unpaid floor is one piece (every exit from every exit, no tap), and each paid side is one piece (no tap)',{timeout:900000},()=>{
  for(const [name] of NAMED){
    const {plan,index,complex:c}=built[name]
    const keys=Object.keys(plan.exitTops),start=exitArrival(plan,keys[0])
    const u=flood(index,start,false,{taps:false,portals:true})
    assert.deepEqual(keys.filter(k=>!reached(u,exitAt(plan.exitTops[k]),1.2,false)).map(k=>c.exit(k).label),[],`${name}: exits not reached outside the gates`)
    assert.ok(![...u.cells.values()].some(q=>q.paid),`${name}: inside the gates without a tap`)
    // Paid: flood from a stair top of each line not yet reached (in-gate transfer doorways join lines). Every line's
    // stair tops lie in one piece: its own platforms are all reachable from each other without leaving the gates.
    const faces=Object.entries(plan.stairTops),left=new Set(faces.map(([k])=>k))
    while(left.size){
      const k=[...left][0],line=plan.stairTops[k].line,p=flood(index,stairArrival(plan,k,.3),true,{taps:false,portals:true})
      assert.ok(![...p.cells.values()].some(q=>!q.paid),`${name}: outside the gates without a tap`)
      const got=faces.filter(([,t])=>reached(p,faceAt(t),1.2,true)).map(([f])=>f)
      for(const f of got)left.delete(f)
      const own=faces.filter(([,t])=>t.line===line).map(([f])=>f)
      assert.deepEqual(own.filter(f=>!got.includes(f)),[],`${name} ${line}: its paid side is in pieces`)
      left.delete(k)
    }
  }
})

/** Every generic complex (every station with a course, but the hand-built ones), as complex.test builds them. */
const byKey=new Map(L.courses.map(c=>[c.line.code+c.dir,c]))
const names=[...new Set(Object.values(net).flatMap(l=>l.stops.map(s=>s.name)))].filter(n=>!handBuilt.has(n))
function complexAt(name){
  const stop=Object.values(net).flatMap(l=>l.stops).find(s=>s.name===name),centre={x:stop.x,y:stop.y}
  const list=coursesAt(net,name,centre,(c,d)=>byKey.get(c+d));if(!list.length)return
  return new Complex(complexPlan({name,centre,courses:list,origin:list[0],survey:stationSurvey({name,x:centre.x,y:centre.y}),ground:(x,z)=>terrain?.at(x,z)??null}))
}
// Measured at p50 (the ceilings may only fall): blocked centre-line samples, the stations they are at, and doorways
// that walking straight in from their arrival does not go through (another door caught first, a platform stair or
// an exit crossed on the way, or no floor at the arrival). None of these is at 銀座, 大手町, 日本橋 or 新橋.
const SAMPLES=103,STATIONS=35,DOORS=36
test('every generic complex: its area builds and the centre line of every corridor and landing is walkable in its own fare zone (measured residual only falls)',{timeout:900000},()=>{
  // A blocked sample is a place on a corridor's centre line where its own zone's walker may not stand: floor of the
  // other zone laid over it, or a stair passing through it (none at 銀座, 大手町, 日本橋; 新橋 3, on exit 1B's landing
  // under exit A2's stair). Such a run may still be walked round where the floor beside it is free; the four named
  // areas are flooded in full above.
  let bad=0,all=0,n=0,doors=0
  const at=new Map(),badDoors=[],t0=performance.now()
  for(const name of names){
    const c=complexAt(name);if(!c)continue
    const plan=buildArea(c),index=new AreaIndex(plan);n++
    for(const r of plan.runs)if(r.kind==='landing'||r.kind==='corridor')for(const f of [.25,.5,.75]){
      all++
      if(!index.surface(r.a.x+(r.b.x-r.a.x)*f,r.a.z+(r.b.z-r.a.z)*f,r.a.y,r.zone==='paid')){bad++;at.set(name,(at.get(name)??0)+1)}
    }
    // Every doorway: from where its pair's walk-through arrives (just inside it), walking straight into it goes
    // through this doorway (not another door, a stair down to a platform, or an exit on the way).
    for(const p of plan.portals){
      if(p.to<0)continue
      doors++
      const q=arrival(p);let w;try{w=new AreaWalker(index,q,p.zone==='paid')}catch{badDoors.push(`${name} ${p.id} (no floor)`);continue}
      let ev;for(let i=0;i<60&&!ev;i++){w.move(p.ux*.1,p.uz*.1);ev=w.event}
      if(ev?.kind!=='portal'||ev.portal!==p)badDoors.push(`${name} ${p.id} (${ev?.kind??'stopped'})`)
    }
  }
  console.log(`# ${n} generic areas built in ${((performance.now()-t0)/1000).toFixed(1)} s; ${bad} of ${all} centre-line samples blocked, at ${at.size} stations; ${badDoors.length} of ${doors} doorways not walked straight into: ${badDoors.join(', ')}`)
  assert.ok(n>=600,`${n} areas`)
  for(const [name] of [['銀座'],['大手町'],['日本橋']])assert.ok(!at.has(name),`${name}: ${at.get(name)} blocked`)
  for(const [name] of NAMED)assert.ok(!badDoors.some(d=>d.startsWith(name+' ')),`${name}: ${badDoors.filter(d=>d.startsWith(name+' '))}`)
  assert.ok(badDoors.length<=DOORS,`${badDoors.length} doorways: ${badDoors.join(', ')}`)
  assert.ok(bad<=SAMPLES&&at.size<=STATIONS,`${bad} blocked samples at ${at.size} stations: ${[...at].map(([k,v])=>k+' '+v).join(', ')}`)
})

test('a gate line cannot be crossed without a tap, from either side, at any offset or angle; a tap lets one crossing through',()=>{
  let tries=0,through=0
  const lanes=AREA.pedestals.slice(1).map((v,i)=>(v+AREA.pedestals[i])/2)
  for(const [name] of NAMED){
    const {plan,index}=built[name]
    for(const g of plan.gates){
      const px=-g.uz,pz=g.ux
      for(const side of [-1,1]){
        const paid=side<0
        for(let lat=-g.half-.2;lat<=g.half+.2+1e-9;lat+=.1)for(const back of [1.2,2])for(let deg=-80;deg<=80;deg+=10){
          const x=g.x+g.ux*side*back+px*lat,z=g.z+g.uz*side*back+pz*lat
          let w;try{w=new AreaWalker(index,{x,z,y:g.y},paid)}catch{continue}
          if(w.paid!==paid||!index.surface(x,z,g.y,paid))continue
          let asked=0;w.onCross=()=>{asked++;return true}
          const a=deg*Math.PI/180,ix=-side*g.ux,iz=-side*g.uz,dx=ix*Math.cos(a)-iz*Math.sin(a),dz=ix*Math.sin(a)+iz*Math.cos(a)
          for(let k=0;k<50;k++)w.move(dx*.1,dz*.1)
          tries++
          const along=(w.x-g.x)*g.ux+(w.z-g.z)*g.uz,lt=(w.x-g.x)*px+(w.z-g.z)*pz
          assert.equal(w.paid,paid,`${name} ${g.line}: the zone changed without a tap (lat ${lat.toFixed(1)}, ${deg}°)`)
          assert.equal(asked,0,'no fare check without a tap')
          if(Math.abs(lt)<g.half+.3)assert.ok(paid?along<0:along>=0,`${name} ${g.line}: past the line without a tap (along ${along.toFixed(2)})`)
        }
        for(const lane of lanes){
          // At the reader in a lane: one tap lets one crossing through, and the world's gate check is asked once.
          const at={x:g.x+g.ux*side*1.2+px*lane,z:g.z+g.uz*side*1.2+pz*lane,y:g.y}
          const w=new AreaWalker(index,at,paid),asked=[];w.onCross=(enter,line)=>{asked.push([enter,line]);return true}
          assert.ok(w.atReader,`${name} ${g.line}: at the reader`);assert.ok(w.tap())
          for(let k=0;k<30;k++)w.move(-side*g.ux*.1,-side*g.uz*.1)
          assert.equal(w.paid,!paid,`${name} ${g.line}: the tapped crossing went through`)
          assert.deepEqual(asked,[[!paid,g.line]])
          // Straight back: the tap is spent.
          for(let k=0;k<30;k++)w.move(side*g.ux*.1,side*g.uz*.1)
          assert.equal(w.paid,!paid,`${name} ${g.line}: one tap, one crossing`);assert.equal(asked.length,1)
          // A crossing the wallet refuses keeps the walker on its side.
          const r=new AreaWalker(index,at,paid);r.onCross=()=>false;r.tap()
          for(let k=0;k<30;k++)r.move(-side*g.ux*.1,-side*g.uz*.1)
          assert.equal(r.paid,paid,'a refused crossing leaves the zone as it was')
          assert.ok(paid?(r.x-g.x)*g.ux+(r.z-g.z)*g.uz<0:(r.x-g.x)*g.ux+(r.z-g.z)*g.uz>=0)
          through++
        }
      }
    }
  }
  console.log(`# ${tries} untapped approaches, ${through} tapped crossings`)
  assert.ok(tries>5000&&through>=4*NAMED.length,`${tries} approaches, ${through} tapped crossings`)
})

test('the walker keeps to the floor: every body point on floor of its zone; stairs climb to the exit top',()=>{
  for(const [name] of NAMED){
    const {plan,index}=built[name]
    let n=0
    for(const r of plan.runs){
      if(r.kind!=='corridor'&&r.kind!=='stair')continue
      const at={x:(r.a.x+r.b.x)/2,z:(r.a.z+r.b.z)/2,y:(r.a.y+r.b.y)/2},paid=r.zone==='paid'
      if(!index.surface(at.x,at.z,at.y,paid))continue
      // Only from where the whole body stands (the walker's own start check is the floor under its centre).
      const ring=(x,z,y,p)=>[...Array(8)].every((_,q)=>index.surface(x+Math.cos(q/8*Math.PI*2)*BODY_RADIUS,z+Math.sin(q/8*Math.PI*2)*BODY_RADIUS,y,p))
      if(!ring(at.x,at.z,index.surface(at.x,at.z,at.y,paid).h,paid))continue
      for(let deg=0;deg<360;deg+=60){
        const w=new AreaWalker(index,at,paid),a=deg*Math.PI/180
        for(let k=0;k<40;k++){
          w.move(Math.cos(a)*.15,Math.sin(a)*.15)
          const s=index.surface(w.x,w.z,w.y,w.paid);assert.ok(s&&Math.abs(s.h-w.y)<1e-6,`${name}: off the floor at ${w.x.toFixed(2)},${w.z.toFixed(2)}`)
          assert.ok(ring(w.x,w.z,w.y,w.paid),`${name}: body over the floor's edge at ${w.x.toFixed(2)},${w.z.toFixed(2)}`)
        }
        n++
      }
    }
    assert.ok(n>300,`${name}: ${n} walks`)
  }
  // Up an exit stair: the floor rises with it, and the exit top is reached.
  const {plan,index,complex:c}=built['銀座'],e=c.plan.exits.find(x=>x.label==='A9'),run=plan.runs.find(r=>r.kind==='stair'&&r.role?.exit===e.key)
  const lo=run.a.y<run.b.y?run.a:run.b,hi=lo===run.a?run.b:run.a,l=Math.hypot(hi.x-lo.x,hi.z-lo.z),w=new AreaWalker(index,{x:lo.x+(hi.x-lo.x)/l*.3,z:lo.z+(hi.z-lo.z)/l*.3,y:lo.y},false)
  for(let k=0;k<300&&w.event?.kind!=='exit';k++)w.move((hi.x-lo.x)/l*.1,(hi.z-lo.z)/l*.1)
  assert.ok(w.y>lo.y+3,`climbed to ${w.y.toFixed(2)}`)
  assert.deepEqual(w.event,{kind:'exit',exit:e.key})
})

test('hand-offs: up a platform stair and back down ends where it began; each exit top and each doorway hands back consistently',async()=>{
  for(const [name] of NAMED){
    const {plan,index,ctl,complex:c,signs}=built[name]
    // StationArea with the world's hooks as RailWorld.areaFor builds them (no street model: exits report loading).
    const area=new StationArea(c,{signs,light:'day',ground:groundOf((x,z)=>terrain?.at(x,z)??null,0),cross:()=>true,street:()=>Promise.resolve(undefined),
      station:{ja:name,en:name,zh:name},line:l=>({ja:l,en:l,zh:l})},{face:ctl.face},{plan})
    const t=plan.stairTops[ctl.face]
    // RailWorld.walkPlatform hands over at the stair top (u ≥ 0): the area starts on that top, inside the gates,
    // looking away from the stair, and names the place.
    assert.ok(Math.hypot(area.walker.x-t.x,area.walker.z-t.z)<.1&&Math.abs(area.walker.y-t.y)<.01&&area.walker.paid)
    // The camera looks along (−sin yaw, −cos yaw): away from the stair is −(ux, uz).
    assert.ok(Math.hypot(-Math.sin(area.view.yaw)+t.ux,-Math.cos(area.view.yaw)+t.uz)<1e-6,'facing away from the stair')
    assert.match(area.place.ja,new RegExp(`^${name}駅 B?\\d?F? ?.*改札内`),area.place.ja)
    // Turn round and walk down: at AREA_WALK.platformDepth it hands back (RailWorld.leaveArea puts the platform walker
    // at top − 0.6, the same depth: the round trip from the platform scene's u = −0.6 ends at u = −0.6).
    area.view.yaw=Math.atan2(-t.ux,-t.uz)
    let out;for(let i=0;i<30&&!out;i++)out=area.move(.05,0)
    assert.deepEqual(out,{kind:'platform',face:ctl.face})
    const depth=(area.walker.x-t.x)*t.ux+(area.walker.z-t.z)*t.uz
    assert.ok(depth>=AREA_WALK.platformDepth&&depth<AREA_WALK.platformDepth+.06,`${name}: handed back ${depth.toFixed(3)} m down`)
    // Back up the same stair: the area takes it again at the same top.
    area.enter({face:ctl.face})
    assert.ok(Math.hypot(area.walker.x-t.x,area.walker.z-t.z)<.1&&area.walker.paid&&area.walker.permit===0)
    // Every exit: back down from its street the walker stands just below the top, outside the gates; the top it came
    // from is held (no bounce straight back out), and walking up again reaches it.
    for(const k of Object.keys(plan.exitTops)){
      area.enter({exit:k})
      const top=plan.exitTops[k],w=area.walker
      assert.equal(w.paid,false,`${name} exit ${k}: outside the gates`)
      assert.equal(area.move(0,0),undefined,'held')
      area.view.yaw=Math.atan2(top.ux,top.uz)
      let ev;for(let i=0;i<40&&w.event?.kind!=='exit';i++)ev=area.move(.1,0)
      assert.equal(ev,undefined)
      assert.deepEqual(w.event,{kind:'exit',exit:k},`${name} exit ${c.exit(k).label}: up to its top again`)
      assert.match(area.placeName().ja,new RegExp(`${c.exit(k).label.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')} 出口`))
    }
    // Doorways: arrive beyond one, walk back into it, arrive beyond its pair (as RailWorld's area does).
    for(const p of plan.portals.filter(q=>q.to>=0)){
      area.enter({portal:p.id})
      const a=arrival(p);assert.ok(Math.hypot(area.walker.x-a.x,area.walker.z-a.z)<1e-6&&area.walker.paid===(p.zone==='paid'))
      area.view.yaw=Math.atan2(-p.ux,-p.uz)
      for(let i=0;i<60;i++){area.move(.1,0);if(Math.hypot(area.walker.x-arrival(plan.portals[p.to]).x,area.walker.z-arrival(plan.portals[p.to]).z)<1e-6)break}
      const b=arrival(plan.portals[p.to])
      assert.ok(Math.hypot(area.walker.x-b.x,area.walker.z-b.z)<1e-6,`${name}: through doorway ${p.id} to ${p.to}`)
      assert.equal(area.walker.paid,p.zone==='paid','a doorway keeps the fare zone')
    }
    // Fast travel stays in the walker's own zone: an exit only from outside, a stair top only from inside.
    area.enter({face:ctl.face})
    assert.equal(area.travel({exit:Object.keys(plan.exitTops)[0]}),false,'no exit from inside the gates')
    area.enter({exit:Object.keys(plan.exitTops)[0]})
    assert.equal(area.travel({face:ctl.face}),false,'no stair top from outside the gates')
    area.dispose()
  }
})

/** Triangles of a scene (instances expanded) in a 2 m plan grid, for rays. */
function triangles(scene){
  const tris=[],v=new T.Vector3(),m=new T.Matrix4()
  scene.updateMatrixWorld(true)
  scene.traverse(o=>{
    if(!o.isMesh)return
    for(let p=o;p;p=p.parent)if(!p.visible)return
    const g=o.geometry,P=g.getAttribute('position'),I=g.index,n=I?I.count:P.count
    const mats=o.isInstancedMesh?Array.from({length:o.count},(_,i)=>{o.getMatrixAt(i,m);return new T.Matrix4().multiplyMatrices(o.matrixWorld,m)}):[o.matrixWorld]
    for(const M of mats)for(let i=0;i+2<n;i+=3){
      const t=new Float64Array(9)
      for(let k=0;k<3;k++){v.fromBufferAttribute(P,I?I.getX(i+k):i+k).applyMatrix4(M);t[k*3]=v.x;t[k*3+1]=v.y;t[k*3+2]=v.z}
      tris.push(t)
    }
  })
  const CELL=2,grid=new Map(),key=(i,j)=>i*100003+j
  tris.forEach((t,n)=>{
    const x0=Math.min(t[0],t[3],t[6]),x1=Math.max(t[0],t[3],t[6]),z0=Math.min(t[2],t[5],t[8]),z1=Math.max(t[2],t[5],t[8])
    for(let i=Math.floor(x0/CELL);i<=Math.floor(x1/CELL);i++)for(let j=Math.floor(z0/CELL);j<=Math.floor(z1/CELL);j++){const k=key(i,j);let q=grid.get(k);if(!q)grid.set(k,q=[]);q.push(n)}
  })
  const stamp=new Int32Array(tris.length);let ray=0
  const hitTri=(t,o,d)=>{
    const e1x=t[3]-t[0],e1y=t[4]-t[1],e1z=t[5]-t[2],e2x=t[6]-t[0],e2y=t[7]-t[1],e2z=t[8]-t[2]
    const px=d.y*e2z-d.z*e2y,py=d.z*e2x-d.x*e2z,pz=d.x*e2y-d.y*e2x,det=e1x*px+e1y*py+e1z*pz
    if(Math.abs(det)<1e-12)return false
    const inv=1/det,sx=o.x-t[0],sy=o.y-t[1],sz=o.z-t[2],u=(sx*px+sy*py+sz*pz)*inv;if(u<-1e-6||u>1+1e-6)return false
    const qx=sy*e1z-sz*e1y,qy=sz*e1x-sx*e1z,qz=sx*e1y-sy*e1x,w=(d.x*qx+d.y*qy+d.z*qz)*inv;if(w<-1e-6||u+w>1+1e-6)return false
    return (e2x*qx+e2y*qy+e2z*qz)*inv>1e-4
  }
  return {count:tris.length,hits(o,d,max=400){
    ray++
    let i=Math.floor(o.x/CELL),j=Math.floor(o.z/CELL)
    const si=d.x>0?1:-1,sj=d.z>0?1:-1,h=Math.hypot(d.x,d.z)||1e-9
    const di=Math.abs(d.x)<1e-9?Infinity:CELL/Math.abs(d.x),dj=Math.abs(d.z)<1e-9?Infinity:CELL/Math.abs(d.z)
    let ni=Math.abs(d.x)<1e-9?Infinity:(si>0?(i+1)*CELL-o.x:o.x-i*CELL)/Math.abs(d.x),nj=Math.abs(d.z)<1e-9?Infinity:(sj>0?(j+1)*CELL-o.z:o.z-j*CELL)/Math.abs(d.z)
    for(let s=0;s<4000;s++){
      const q=grid.get(key(i,j))
      if(q)for(const n of q){if(stamp[n]===ray)continue;stamp[n]=ray;if(hitTri(tris[n],o,d))return true}
      const t=Math.min(ni,nj);if(t===Infinity||t*h>max)return false
      if(ni<nj){i+=si;ni+=di}else{j+=sj;nj+=dj}
    }
    return false
  }}
}
test('no sight line out of the area: rays from eye height along every corridor and landing meet the station (銀座, 大手町, 日本橋, 新橋)',{timeout:900000},()=>{
  const escaped=[]
  for(const [name] of NAMED){
    const {plan,complex:c,signs}=built[name]
    const v=new AreaView(plan,c,signs,'day'),tri=triangles(v.scene),tops=[...v.climbs.values()]
    // A ray may leave only through a street opening: up through the street plane over an exit's stair, out over
    // the flight of a stair down to the street (an elevated concourse's exit), or out of a level exit's open end.
    const opening=(o,d)=>tops.some(q=>{
      const run=Math.hypot(q.a.x-q.b.x,q.a.z-q.b.z)
      if(d.y>1e-3){const t=(q.b.y-.02-o.y)/d.y;if(t>0){const x=o.x+d.x*t,z=o.z+d.z*t,u=(x-q.b.x)*q.ux+(z-q.b.z)*q.uz,w=-(x-q.b.x)*q.uz+(z-q.b.z)*q.ux;if(u>-.5&&u<run+.5&&Math.abs(w)<AREA.corridorHalf+.3)return true}}
      // A stair down to the street from an upper concourse (an elevated station's exit): out over its flight.
      if(q.a.y>q.b.y+.5){const h=Math.hypot(d.x,d.z);if(h>1e-6)for(let t=0;t<60;t+=.25){const x=o.x+d.x/h*t,z=o.z+d.z/h*t,y=o.y+d.y/h*t,u=(x-q.b.x)*q.ux+(z-q.b.z)*q.uz,w=-(x-q.b.x)*q.uz+(z-q.b.z)*q.ux
        if(u>-.5&&u<run+.5&&Math.abs(w)<AREA.stairHalf+.3&&y>q.b.y&&y<q.a.y+3.3)return true}}
      if(Math.abs(q.b.y-q.a.y)<.05&&Math.abs(o.y-1.64-q.b.y)<.1){const t=(q.b.x-o.x)*d.x+(q.b.z-o.z)*d.z;if(t>0&&Math.hypot(o.x+d.x*t-q.b.x,o.z+d.z*t-q.b.z)<AREA.corridorHalf+.3)return true}
      return false
    })
    const out=[],o={x:0,y:0,z:0},d={x:0,y:0,z:0}
    const dir=(a,e)=>{d.x=Math.cos(e)*Math.cos(a);d.y=Math.sin(e);d.z=Math.cos(e)*Math.sin(a);return d}
    let rays=0
    for(const r of plan.runs){
      if(r.kind!=='corridor'&&r.kind!=='landing')continue
      const l=Math.hypot(r.b.x-r.a.x,r.b.z-r.a.z)
      for(let s=.5;s<l;s+=2){
        const f=s/l;o.x=r.a.x+(r.b.x-r.a.x)*f;o.y=r.a.y+1.64;o.z=r.a.z+(r.b.z-r.a.z)*f
        for(const el of [-15,0,15,30,50])for(let az=0;az<360;az+=10){
          const A=az*Math.PI/180,E=el*Math.PI/180;rays++
          if(opening(o,dir(A,E))||tri.hits(o,dir(A,E)))continue
          out.push(`${r.from}→${r.to} at ${o.x.toFixed(1)},${o.y.toFixed(1)},${o.z.toFixed(1)} az ${az} el ${el}`)
        }
      }
    }
    console.log(`# ${name}: ${rays} rays, ${tri.count} triangles, ${out.length} escaped${out.length?': '+out.slice(0,12).join('; '):''}`)
    v.dispose()
    assert.ok(rays>10000,`${name}: ${rays} rays`)
    escaped.push(...out.map(o=>name+' '+o))
  }
  assert.deepEqual(escaped.slice(0,12),[],`${escaped.length} rays leave the areas`)
})

test('one scene per station: triangles, draw calls and build time (銀座, 大手町, the largest generic area)',()=>{
  const rows=[]
  for(const name of ['銀座','大手町']){
    const {complex:c,signs}=built[name],t0=performance.now(),plan=buildArea(c),ms=performance.now()-t0,v=new AreaView(plan,c,signs,'day')
    rows.push([name,ms,v.stats()]);v.dispose()
  }
  // The largest generic complex (most runs) of the busiest stations.
  let big;for(const name of ['新宿','東京','池袋','上野','品川']){const c=complexAt(name);if(!c)continue;const t0=performance.now(),p=buildArea(c),ms=performance.now()-t0;if(!big||p.runs.length>big.plan.runs.length)big={name,c,plan:p,ms}}
  const v=new AreaView(big.plan,big.c,{...ComplexControl.areaSigns(net,big.c),code:()=>'G'},'day');rows.push([big.name+` (${big.plan.runs.length} runs)`,big.ms,v.stats()]);v.dispose()
  for(const [name,ms,s] of rows){
    console.log(`# ${name}: plan ${ms.toFixed(0)} ms, view ${s.buildMs.toFixed(0)} ms, ${s.triangles} triangles, ${s.drawCalls} draw calls (${s.meshes} meshes)`)
    assert.ok(s.triangles<1.5e6&&s.drawCalls<1500,name)
  }
})
