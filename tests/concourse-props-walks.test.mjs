import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'

// Concourse props on the game's own guided walks (src/station-access/concourse-props.ts, prop-art.ts). p43 QA saw
// only blank beige posters and a hydrant cabinet up close; the AED and the gate display were not seen, and a
// headless survey found no departure display on any walk. Built from the game's data and checked against the
// view's own scenery boxes; nothing here is a claim about rendered pixels.
globalThis.location??={search:'',href:'http://localhost/'}
globalThis.navigator??={languages:['ja'],language:'ja'}
globalThis.Path2D??=class{moveTo(){}lineTo(){}closePath(){}}
/** 2D contexts record their text and fill colours (on the canvas, as `rec`) so a face can be seen not to be blank. */
const context=rec=>new Proxy({},{get(t,k){
  if(k in t)return t[k]
  if(k==='fillText')return s=>{rec.texts.push(String(s));rec.fills.add(String(t.fillStyle))}
  if(k==='fill'||k==='fillRect')return ()=>{rec.fills.add(String(t.fillStyle))}
  if(k==='stroke')return ()=>{rec.fills.add(String(t.strokeStyle))}
  if(k==='measureText')return s=>({width:String(s).length*10,actualBoundingBoxAscent:8,actualBoundingBoxDescent:2})
  if(k==='getImageData')return (x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h})
  if(k==='createLinearGradient'||k==='createRadialGradient'||k==='createPattern')return ()=>({addColorStop(){}})
  if(k==='canvas')return {width:256,height:256}
  return ()=>{}
},set(t,k,v){t[k]=v;return true}})
globalThis.document??={createElement:()=>{const rec={texts:[],fills:new Set()};return {width:256,height:256,style:{},rec,getContext:()=>context(rec),toDataURL:()=>''}},documentElement:{lang:'ja'},fonts:{check:()=>true}}
globalThis.window??={matchMedia:()=>({matches:false,addEventListener(){}}),devicePixelRatio:1}
globalThis.localStorage??={getItem:()=>null,setItem(){}}
// Prop models load through fetch: serve them from public/ (nothing leaves the machine).
globalThis.fetch=async p=>{try{return new Response(readFileSync(new URL('../public'+p,import.meta.url)))}catch{return new Response('',{status:404})}}
const {networkFrom}=await import('../src/lines.ts')
const {Course}=await import('../src/course.ts')
const {Ground}=await import('../src/infrastructure/ground.ts')
const {stationSurvey}=await import('../src/station-access/atlas.ts')
const {complexPlan,coursesAt}=await import('../src/station-access/complex-plan.ts')
const {Complex}=await import('../src/station-access/complex.ts')
const {ComplexTrip}=await import('../src/station-access/complex-trip.ts')
const {propSize,propSpan,RUN_END_MARGIN,GATE_REACH,FACE,liveFaces}=await import('../src/station-access/concourse-props.ts')

const pub=p=>readFileSync(new URL('../public/data/'+p,import.meta.url))
const net=networkFrom(JSON.parse(pub('rail.json'))),tracks=JSON.parse(pub('courses.json'))
const dem=(()=>{const b=gunzipSync(pub('infrastructure/ground.bin'));return new Ground(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength))})()
const atlas=JSON.parse(pub('stations/passenger-atlas.json'))
const courses=Object.keys(tracks).flatMap(code=>[1,-1].map(dir=>new Course(net[code],dir,tracks)))
const byKey=new Map(courses.map(c=>[c.line.code+c.dir,c]))
const ground=(x,z)=>dem.at(x,z)??0
function complex(name){
  const stop=Object.values(net).flatMap(l=>l.stops).find(s=>s.name===name),centre={x:stop.x,y:stop.y}
  const list=coursesAt(net,name,centre,(c,d)=>byKey.get(c+d))
  return new Complex(complexPlan({name,centre,courses:list,origin:list[0],survey:stationSurvey({name,x:centre.x,y:centre.y},atlas),ground}))
}
const sign={ja:"",en:"",accent:"#888"}
const ctx={onCross(){},label:()=>sign,gate:()=>sign,exitLabel:e=>({title:e.label,sub:""}),ground,light:"day"}

/** Every solid of a guided view as a box (as in corridor-joints.test.mjs), props and their faces left out. */
function scenery(view){
  view.scene.updateMatrixWorld(true)
  const out=[],m=new T.Matrix4()
  for(const o of view.scene.children){
    if(o.name?.startsWith('prop'))continue
    if(o.isInstancedMesh)for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);out.push(m.clone().invert())}
    else if(o.isMesh&&o.userData.boxes)for(const mm of o.userData.boxes)out.push(mm.clone().invert())
  }
  return out
}
const inside=(inv,p)=>{const l=p.clone().applyMatrix4(inv);return Math.abs(l.x)<.5&&Math.abs(l.y)<.5&&Math.abs(l.z)<.5}
const settle=async v=>{for(let k=0;k<100&&v.props&&!v.scene.children.some(o=>o.name==='prop-face:poster'||o.name==='prop-face:aed-sign');k++)await new Promise(r=>setTimeout(r,20))}
/** The props of a view: model instances (one per placement) and the face meshes. */
function props(v){
  const out=[],m=new T.Matrix4(),pos=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3()
  for(const o of v.scene.children)if(o.isInstancedMesh&&o.name.startsWith('prop:'))for(let i=0;i<o.count;i++){
    o.getMatrixAt(i,m);m.decompose(pos,q,s);const key=o.name+pos.toArray().map(x=>x.toFixed(3)).join()
    if(!out.some(p=>p.key===key))out.push({key,name:o.name.slice(5),x:pos.x,y:pos.y,z:pos.z,yaw:new T.Euler().setFromQuaternion(q,'YXZ').y})
  }
  return out
}
const faces=v=>v.scene.children.filter(o=>o.isMesh&&o.name.startsWith('prop-face:'))
const tex=o=>[o.material].flat().find(m=>m.map).map
const height={'concourse-poster':1.5,'concourse-display':2,'concourse-aed':1.25,'concourse-hydrant':.65}

/** Check one walk's props; returns the problems found and what was placed. */
function audit(trip){
  const v=trip.inside,w=v.walk,solid=scenery(v),bad=[],ps=props(v)
  const segs=[];for(let i=1;i<w.metres.length;i++){const a=w.sample(w.metres[i-1]),b=w.sample(w.metres[i]);if(Math.abs(b.y-a.y)<.12)segs.push({a,b,d0:w.metres[i-1]})}
  for(const p of ps){
    const [pw,ph,pd]=propSize[p.name],fx=Math.sin(p.yaw),fz=Math.cos(p.yaw),rot=new T.Quaternion().setFromEuler(new T.Euler(0,p.yaw,0))
    // The run it hangs on: flush against its wall line (corridor 4.4 m), facing its centre line.
    let best;const ds=[]
    for(const s of segs){
      const dx=s.b.x-s.a.x,dz=s.b.z-s.a.z,l=Math.hypot(dx,dz),u=((p.x-s.a.x)*dx+(p.z-s.a.z)*dz)/l,lat=((p.x-s.a.x)*dz-(p.z-s.a.z)*dx)/l
      if(u<0||u>l||Math.abs(p.y-height[p.name]-s.a.y)>.01)continue
      const n=Math.sign(lat),face=-(fx*dz/l*n-fz*dx/l*n),flush=Math.abs(Math.abs(lat)-(2.2-pd/2-.01))<1e-3
      const end=Math.min(u-pw/2,l-u-pw/2),score=(flush&&face>.999?100:0)+Math.min(end,5)
      if(score>=100+Math.min(RUN_END_MARGIN,5)-1e-6)ds.push(s.d0+u)
      if(!best||score>best.score)best={score,flush,face,end,d:s.d0+u}
    }
    const at=`${p.name} @${best?.d.toFixed(1)}`
    if(!best){bad.push(at+': on no level run at its height');continue}
    if(!best.flush)bad.push(at+': not flush on the wall')
    if(best.face<.999)bad.push(at+': not facing the corridor')
    if(best.end<RUN_END_MARGIN-1e-6)bad.push(at+': at a run end '+best.end.toFixed(2))
    if(v.clear.blocks(p.x,p.y,p.z,pw,ph,pd,p.yaw))bad.push(at+': in the walk')
    // Nothing of the scenery inside it (centre and front corners), and the wall within 3 cm behind both edges.
    const pts=[[0,0,0],[.48,.48,.48],[-.48,.48,.48],[.48,-.48,.48],[-.48,-.48,.48]].map(([a,b,c])=>new T.Vector3(a*pw,b*ph,c*pd).applyQuaternion(rot).add(new T.Vector3(p.x,p.y,p.z)))
    if(pts.some(q=>solid.some(inv=>inside(inv,q))))bad.push(at+': through the scenery')
    for(const k of [-.48,0,.48]){const q=new T.Vector3(k*pw,0,-pd/2-.03).applyQuaternion(rot).add(new T.Vector3(p.x,p.y,p.z));if(!solid.some(inv=>inside(inv,q)))bad.push(at+': no wall behind at '+k)}
    // Where corridors lie over one another (a walk turning back past its gate) a prop can belong to several runs.
    p.ds=ds.length?ds:[best.d]
  }
  for(let i=0;i<ps.length;i++)for(let j=i+1;j<ps.length;j++){
    const a=ps[i],b=ps[j],[aw]=propSize[a.name],[bw]=propSize[b.name],[al,ah]=propSpan(a.name),[bl,bh]=propSpan(b.name)
    if(Math.hypot(a.x-b.x,a.z-b.z)<(aw+bw)/2&&a.y-al<b.y+bh&&b.y-bl<a.y+ah)bad.push(`${a.name} and ${b.name} overlap`)
  }
  // Gate areas: an AED and a display either side within reach of every gate line.
  for(const r of w.readers){
    if(!ps.some(p=>p.name==='concourse-aed'&&p.ds.some(d=>Math.abs(d-r)<=GATE_REACH+.5)))bad.push(`no AED within ${GATE_REACH} m of the gate at ${r.toFixed(1)}`)
    for(const side of [-1,1])if(!ps.some(p=>p.name==='concourse-display'&&p.ds.some(d=>Math.sign(d-r)===side&&Math.abs(d-r)<=GATE_REACH+.5)))bad.push(`no display ${side<0?'before':'after'} the gate at ${r.toFixed(1)}`)
  }
  if(!w.readers.length&&!ps.some(p=>p.name==='concourse-aed')&&w.length>30)bad.push('no AED on a gateless walk')
  // Faces: one per poster and display (on its panel), one sign per AED; painted, not blank.
  const f=faces(v)
  for(const [kind,face] of [['concourse-poster','prop-face:poster'],['concourse-display','prop-face:display'],['concourse-aed','prop-face:aed-sign']]){
    const n=ps.filter(p=>p.name===kind).length,m=f.filter(o=>o.name===face)
    if(m.length!==n)bad.push(`${n} ${kind} but ${m.length} faces`)
    for(const o of m){const c=tex(o).image;if(!c.rec||!c.rec.texts.some(s=>s.trim())||c.rec.fills.size<2)bad.push(face+' blank '+tex(o).name+' '+JSON.stringify({t:c.rec?.texts.length,f:[...c.rec?.fills??[]]}))}
  }
  const keys=f.filter(o=>o.name==='prop-face:poster').map(o=>tex(o).name)
  if(new Set(keys).size!==keys.length)bad.push('repeated posters')
  return {bad,ps,keys,f}
}
function* exitTrips(name){
  const c=complex(name)
  for(const f of c.plan.faces.filter((f,i,a)=>a.findIndex(g=>g.line===f.line)===i))for(const e of c.exitsFor(f.line)){
    if(c.exitLine.get(e.key)!==f.line)continue
    for(const from of ['U:'+f.line,'P:'+c.plan.faces.find(g=>g.line===f.line).id]){
      let trip;try{trip=new ComplexTrip(c,from,{kind:'exit',exit:e.key},ctx)}catch{continue}
      yield {trip,label:`${name} ${e.label} from ${from}`}
    }
  }
}

test('銀座 exit walks: props flush on the walls, facing the corridor, clear of the walk, the scenery and each other; AED and displays at every gate area; painted faces',async()=>{
  const base=liveFaces();let walks=0,gates=0;const problems=[],counts={}
  for(const {trip,label} of exitTrips('銀座')){
    await settle(trip.inside);walks++;gates+=trip.inside.walk.readers.length
    const {bad,ps,f}=audit(trip)
    for(const p of ps)counts[p.name]=(counts[p.name]??0)+1
    if(bad.length)problems.push(label+': '+bad.slice(0,4).join('; '))
    // Disposing the view releases its faces (other views of the same station may still share them).
    const disposed=new Set(),all=new Set(f.map(tex));for(const t of all)t.addEventListener('dispose',()=>disposed.add(t))
    trip.dispose()
    assert.equal(disposed.size,all.size,label+': faces disposed with the view')
  }
  assert.ok(walks>=50&&gates>=25,walks+' walks, '+gates+' gates')
  assert.deepEqual(problems,[])
  assert.ok(counts['concourse-display']>=2*gates,'displays: '+counts['concourse-display'])
  assert.ok(counts['concourse-aed']>=walks-2,'AEDs: '+counts['concourse-aed'])
  assert.equal(liveFaces(),base,'no faces left behind')
})
test('銀座 A9 and A10 from the platform: the gate area has its AED and both displays, the posters all differ, and differ from 大手町\'s',async()=>{
  const c=complex('銀座'),seen=new Set()
  for(const label of ['A9','A10']){
    const e=c.plan.exits.find(e=>e.label===label),f=c.plan.faces.find(f=>f.line===c.exitLine.get(e.key))
    const trip=new ComplexTrip(c,'P:'+f.id,{kind:'exit',exit:e.key},ctx);await settle(trip.inside)
    const {bad,ps,keys,f:fs}=audit(trip)
    assert.deepEqual(bad,[],label)
    assert.equal(ps.filter(p=>p.name==='concourse-display').length,2,label+' displays')
    assert.equal(ps.filter(p=>p.name==='concourse-aed').length,1,label+' AED')
    assert.ok(keys.length>=2,label+' posters')
    // The board names this station and the line's directions.
    const board=fs.find(o=>o.name==='prop-face:display');assert.ok(tex(board).image.rec.texts.some(s=>s.startsWith('銀座駅')))
    for(const k of keys)seen.add(k)
    trip.dispose()
  }
  const o=complex('大手町');let other=[]
  for(const {trip} of exitTrips('大手町')){await settle(trip.inside);other.push(...audit(trip).keys);trip.dispose();if(other.length>40)break}
  assert.ok(other.length>40&&other.every(k=>!seen.has(k)),'other station, other posters')
})
