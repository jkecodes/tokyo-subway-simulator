// p52: stations wired into concourse-surveys.generated.ts from the p50 survey (MLIT underground walkways only, no
// gates claimed; scripts/stations/build-concourse-surveys.mjs). Every exit walk that follows the surveyed walkways
// keeps its corridors closed (horizontal rays at eye height meet the walk's own scenery) and never crosses itself.
// 銀座 is covered by corridor-joints.test.mjs; 秋葉原 by station-complex.test.mjs. Headless and geometric.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'

globalThis.location??={search:'',href:'http://localhost/'}
globalThis.navigator??={languages:['ja'],language:'ja'}
globalThis.Path2D??=class{moveTo(){}lineTo(){}closePath(){}}
const context=()=>new Proxy({},{get(t,k){
  if(k in t)return t[k]
  if(k==='measureText')return s=>({width:String(s).length*10,actualBoundingBoxAscent:8,actualBoundingBoxDescent:2})
  if(k==='getImageData')return (x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h})
  if(k==='createLinearGradient'||k==='createRadialGradient'||k==='createPattern')return ()=>({addColorStop(){}})
  if(k==='canvas')return {width:256,height:256}
  return ()=>{}
},set(t,k,v){t[k]=v;return true}})
globalThis.document??={createElement:()=>({width:256,height:256,style:{},getContext:context,toDataURL:()=>''}),documentElement:{lang:'ja'},fonts:{check:()=>true}}
globalThis.window??={matchMedia:()=>({matches:false,addEventListener(){}}),devicePixelRatio:1}
globalThis.localStorage??={getItem:()=>null,setItem(){}}
globalThis.fetch=async p=>{try{return new Response(readFileSync(new URL('../public'+p,import.meta.url)))}catch{return new Response('',{status:404})}}
const {networkFrom}=await import('../src/lines.ts')
const {Course}=await import('../src/course.ts')
const {Ground}=await import('../src/infrastructure/ground.ts')
const {stationSurvey}=await import('../src/station-access/atlas.ts')
const {complexPlan,coursesAt,handBuilt}=await import('../src/station-access/complex-plan.ts')
const {Complex,ComplexWalk}=await import('../src/station-access/complex.ts')
const {ComplexTrip}=await import('../src/station-access/complex-trip.ts')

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
/** Every solid of a guided view as a box: instanced boxes and props (unit geometry scaled by the instance
 * matrix), the merged corridor finishes (their unit-box matrices in userData.boxes) and plaques/floor strips. */
function solids(view){
  view.scene.updateMatrixWorld(true)
  const out=[],m=new T.Matrix4(),add=mm=>{const inv=mm.clone().invert(),c=new T.Vector3().setFromMatrixPosition(mm),s=new T.Vector3().setFromMatrixScale(mm);out.push({inv,c,r:s.length()/2})}
  for(const o of view.scene.children){
    if(o.isInstancedMesh)for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);add(m.clone())}
    else if(o.isMesh&&o.userData.boxes)for(const mm of o.userData.boxes)add(mm)
    else if(o.isMesh&&o.geometry?.type==='PlaneGeometry'){const g=o.geometry.parameters;add(o.matrixWorld.clone().multiply(new T.Matrix4().makeScale(g.width,g.height,.02)))}
  }
  return out
}
const lo=new T.Vector3(),ld=new T.Vector3()
/** Does the ray (origin o, unit direction d) meet any box? Slab test in each box's unit-cube frame. */
function meets(boxes,o,d){
  for(const b of boxes){
    // Quick reject: the box's bounding sphere lies behind the ray or off its line.
    const vx=b.c.x-o.x,vy=b.c.y-o.y,vz=b.c.z-o.z,t=vx*d.x+vy*d.y+vz*d.z
    if(t<-b.r)continue
    if(vx*vx+vy*vy+vz*vz-t*t>b.r*b.r)continue
    lo.copy(o).applyMatrix4(b.inv);ld.copy(d).transformDirection(b.inv)
    // transformDirection normalises: rescale to keep parameters comparable is unnecessary (only hit/miss matters).
    let t0=-Infinity,t1=Infinity,ok=true
    for(const k of ['x','y','z']){
      const p=lo[k],q=ld[k]
      if(Math.abs(q)<1e-12){if(p< -.5||p>.5){ok=false;break}continue}
      let a=(-.5-p)/q,c=(.5-p)/q;if(a>c)[a,c]=[c,a]
      t0=Math.max(t0,a);t1=Math.min(t1,c);if(t0>t1){ok=false;break}
    }
    if(ok&&t1>0)return true
  }
  return false
}
/** Horizontal rays at eye height from every metre of the walk's level corridors, all round: each must meet the
 * walk's own scenery, not leave for the background or the sky dome (exit tops are groups and do not count). A
 * ray only counts as escaping when two slightly offset neighbours (±4 cm, ±0.3°) escape too: a real opening is
 * metres wide, a seam between two abutting pieces is not. */
function leaks(view){
  const boxes=solids(view),w=view.walk,out=[],o=new T.Vector3(),dir=new T.Vector3()
  const miss=(p,h,ang)=>{o.set(p.x,p.y+h,p.z);dir.set(Math.cos(ang),0,Math.sin(ang));return !meets(boxes,o,dir)}
  for(let i=1;i<w.metres.length;i++){
    const a=w.sample(w.metres[i-1]),b=w.sample(w.metres[i]);if(Math.abs(b.y-a.y)>.12)continue
    for(let d=w.metres[i-1];d<=w.metres[i];d+=1){
      const p=w.sample(d)
      for(let k=0;k<24;k++){
        const ang=k/24*Math.PI*2
        if(miss(p,1.64,ang)&&miss(p,1.6,ang+.005)&&miss(p,1.68,ang-.005))out.push({d:+d.toFixed(1),at:[+p.x.toFixed(1),+p.z.toFixed(1)],deg:k*15})
      }
    }
  }
  return out
}
/** A segment of the walk that crosses the walk line of a segment two or more steps before it (an exit stair
 * doubling back across the corridor that led to it): the walk clearance then cuts each through the other's
 * walls, a layout matter, not a joint. Such walks are listed, not checked for openings. */
function crossesItself(w){
  const segs=[];for(let i=1;i<w.metres.length;i++)segs.push({a:w.sample(w.metres[i-1]),b:w.sample(w.metres[i])})
  for(let i=0;i<segs.length;i++)for(let j=i+2;j<segs.length;j++){
    const s=segs[i],q=segs[j],dx=s.b.x-s.a.x,dz=s.b.z-s.a.z,l=Math.hypot(dx,dz)||1,ux=dx/l,uz=dz/l
    const n=Math.ceil(Math.hypot(q.b.x-q.a.x,q.b.z-q.a.z)/.25)
    let last
    for(let k=0;k<=n;k++){
      const f=k/n,x=q.a.x+(q.b.x-q.a.x)*f,y=q.a.y+(q.b.y-q.a.y)*f,z=q.a.z+(q.b.z-q.a.z)*f
      const u=(x-s.a.x)*ux+(z-s.a.z)*uz,v=(x-s.a.x)*uz-(z-s.a.z)*ux,sy=s.a.y+(s.b.y-s.a.y)*Math.max(0,Math.min(1,u/l))
      const inside=u>-.1&&u<l+.1&&y>sy-1&&y<sy+3.5
      if(inside&&last!==undefined&&Math.sign(v)!==Math.sign(last))return true
      last=inside?v:undefined
    }
  }
  return false
}

/** Where an exit's stair overlaps a corridor of its own walk farther than 6 m from it along the walk (the turn into
 * the stair aside), in plan within the two half-widths (corridor 2.27 m, stair 1.42 m) and in height (corridor floor
 * to ceiling, stair tread −0.3 m to +3.4 m): a stair doubling back over, beside or across its own approach. */
function stairOverlap(w){
  const foot=w.metres[w.path.findIndex(id=>id.startsWith('F:'))],P=[]
  for(let d=0;d<=w.length+1e-9;d+=.25){const p=w.sample(d),q=w.sample(Math.min(w.length,d+.25)),r=w.sample(Math.max(0,d-.25));P.push({d,x:p.x,y:p.y,z:p.z,slope:Math.abs(q.y-r.y)>.05})}
  for(const s of P){if(!s.slope||s.d<foot)continue
    for(const c of P){if(Math.abs(c.d-s.d)<=6)continue
      const lo=c.slope?c.y-.3:c.y-.2,hi=c.slope?c.y+3.4:c.y+3.18
      if(s.y-.3>=hi||s.y+3.4<=lo)continue
      if(Math.hypot(s.x-c.x,s.z-c.z)<(c.slope?2.84:3.69))return {corridor:+c.d.toFixed(1),stair:+s.d.toFixed(1)}
    }}
}
const sign={ja:'',en:'',accent:'#888'}
const ctx={onCross(){},label:()=>sign,gate:()=>sign,exitLabel:e=>({title:e.label,sub:''}),ground,light:'day'}
const {concourseSurveys}=await import('../src/station-access/concourse-surveys.generated.ts')
const wired=Object.keys(concourseSurveys).filter(n=>n!=='銀座'&&n!=='秋葉原')

test('surveyed stations: the MLIT data is wired net-only (no gate claimed) and each builds its complex',()=>{
  assert.ok(wired.length>=8,wired.length+' stations')
  for(const name of wired){
    const s=concourseSurveys[name]
    assert.deepEqual(s.gates,{},name+': no source says which gate each line uses')
    assert.ok(s.net.pts.length>=10&&s.net.edges.length>=9,name+' walkways')
    assert.ok(!handBuilt.has(name),name+' is hand-built: the survey would not be used')
    const c=complex(name);assert.ok(c.plan.faces.length,name)
  }
})
test('surveyed stations: every exit walk along the surveyed walkways is closed and never crosses itself',{timeout:900000},()=>{
  let walks=0,routed=0;const open=[],per={}
  for(const name of wired){
    const c=complex(name)
    for(const f of c.plan.faces.filter((f,i,a)=>a.findIndex(g=>g.line===f.line)===i))for(const e of c.exitsFor(f.line)){
      if(c.exitLine.get(e.key)!==f.line||!c.realRoute.has(e.key))continue
      routed++;per[name]=(per[name]??0)+1
      let trip;try{trip=new ComplexTrip(c,'U:'+f.line,{kind:'exit',exit:e.key},ctx)}catch{continue}
      const l=leaks(trip.inside),x=crossesItself(trip.inside.walk),o=stairOverlap(trip.inside.walk);walks++
      if(l.length||x||o)open.push({walk:name+' '+e.label,crosses:x,overlap:o,at:l.slice(0,3)})
      trip.dispose()
    }
  }
  console.log(`# ${wired.length} surveyed stations, ${routed} exits routed along MLIT walkways, ${walks} walks built:`,JSON.stringify(per))
  assert.ok(routed>=10&&walks===routed,`${routed} routed, ${walks} built`)
  assert.deepEqual(open,[],'walks with openings or a self-crossing: '+JSON.stringify(open))
})
