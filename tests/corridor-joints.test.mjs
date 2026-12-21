import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'

// Corridor joints of the guided walks (src/station-access/corridor-joints.ts). p38 QA saw "a large black and
// light-blue block" at the corridor corner before 銀座 A9 and A10: the outer side of the 90° turn had no
// wall, floor or ceiling, so the view left the station for the scene background (dark) and the exit's sky
// dome (light blue). Headless and geometric: the walks are built from the game's own data and rays are
// cast through their scene graph; nothing here is a claim about rendered pixels.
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
// Prop models load through fetch: serve them from public/ (nothing leaves the machine).
globalThis.fetch=async p=>{try{return new Response(readFileSync(new URL('../public'+p,import.meta.url)))}catch{return new Response('',{status:404})}}
const {networkFrom}=await import('../src/lines.ts')
const {Course}=await import('../src/course.ts')
const {Ground}=await import('../src/infrastructure/ground.ts')
const {stationSurvey}=await import('../src/station-access/atlas.ts')
const {complexPlan,coursesAt}=await import('../src/station-access/complex-plan.ts')
const {Complex}=await import('../src/station-access/complex.ts')
const {ComplexTrip}=await import('../src/station-access/complex-trip.ts')
const {corridorJoints,JOINT}=await import('../src/station-access/corridor-joints.ts')
const {placeProps,propSize,RUN_END_MARGIN}=await import('../src/station-access/concourse-props.ts')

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
const sign={ja:'',en:'',accent:'#888'}
const ctx={onCross(){},label:()=>sign,gate:()=>sign,exitLabel:e=>({title:e.label,sub:''}),ground,light:'day'}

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

test('銀座 A9 and A10: the corridor corner before the exit stair is closed (no view out to the background or sky)',()=>{
  const c=complex('銀座')
  for(const label of ['A9','A10']){
    const e=c.plan.exits.find(e=>e.label===label);assert.ok(e,label)
    const f=c.plan.faces.find(f=>f.line===c.exitLine.get(e.key))
    // As the game starts it: from the line's unpaid concourse (ComplexControl.begin), and the platform-start form.
    for(const from of ['U:'+f.line,...c.plan.faces.filter(g=>g.line===f.line).map(g=>'P:'+g.id)]){
      const trip=new ComplexTrip(c,from,{kind:'exit',exit:e.key},ctx)
      const l=leaks(trip.inside);trip.dispose()
      assert.deepEqual(l,[],`${label} from ${from}: rays leave the corridor at ${JSON.stringify(l.slice(0,6))}`)
    }
  }
})

test('exit walks of other complexes keep their corridors closed too',()=>{
  // Generic complexes with surveyed (MLIT) and schematic concourses: every exit offered from each line's concourse.
  let walks=0;const open=[]
  for(const name of ['銀座','日本橋','新橋','表参道','九段下']){
    const c=complex(name)
    for(const f of c.plan.faces.filter((f,i,a)=>a.findIndex(g=>g.line===f.line)===i))for(const e of c.exitsFor(f.line)){
      if(c.exitLine.get(e.key)!==f.line)continue
      let trip;try{trip=new ComplexTrip(c,'U:'+f.line,{kind:'exit',exit:e.key},ctx)}catch{continue}
      const l=leaks(trip.inside);walks++
      if(l.length)open.push({walk:name+' '+e.label,crosses:crossesItself(trip.inside.walk),at:l.slice(0,4)})
      trip.dispose()
    }
  }
  assert.ok(walks>=60,walks+' walks')
  // The only openings left are where the exit stair doubles back across its own approach corridor (raw plan,
  // before street orientation; 銀座 C4): a layout matter the joints cannot close. Kept to that one kind and few.
  for(const o of open)assert.ok(o.crosses,`${o.walk}: rays leave the corridor at ${JSON.stringify(o.at)}`)
  assert.ok(open.length<=2,'walks with openings: '+open.map(o=>o.walk).join(', '))
})

const seg=(a,b,kind='corridor')=>({a:{x:a[0],y:0,z:a[1]},b:{x:b[0],y:0,z:b[1]},kind})
const walls=j=>j.filter(b=>b.part==='wall')
/** Joint boxes within 3 m of a node (the walk's two ends get their own end walls). */
const near=(j,x,z)=>j.filter(b=>Math.hypot(b.x-x,b.z-z)<3)
test('a 90° turn gets a wall round its outer corner, with floor and ceiling, and nothing on the inner side',()=>{
  const j=near(corridorJoints([seg([0,-10],[0,0]),seg([0,0],[10,0])]),0,0)
  const w=walls(j);assert.ok(w.length>=5,'outer corner facets: '+w.length)
  for(const b of w){
    // Outer side of a left turn from +z to +x: behind the incoming corridor's end (z > 0) and left of it (x < 0).
    assert.ok(b.z>0&&b.x<0,'outer side: '+b.x.toFixed(2)+','+b.z.toFixed(2))
    const r=Math.hypot(b.x,b.z);assert.ok(r>JOINT.corridor-.1&&r<JOINT.corridor+.1,'on the corridor wall line: '+r)
  }
  assert.ok(j.some(b=>b.part==='floor')&&j.some(b=>b.part==='ceiling'))
  for(const b of j.filter(b=>b.part!=='wall'))assert.ok(b.z>-.1&&b.x<.1,'floor and ceiling only in the outer corner')
})
test('a dead end or a hairpin is closed by an end wall; a straight run of one width gets nothing',()=>{
  assert.deepEqual(corridorJoints([seg([0,0],[0,10]),seg([0,10],[0,20])]).filter(b=>Math.hypot(b.x,b.z-10)<3),[])
  const end=walls(corridorJoints([seg([0,0],[0,10])])).filter(b=>b.z>5)
  assert.ok(end.length>=10&&end.every(b=>b.z>=10-.1),'end wall beyond the last node')
  // Out 10 m and back the same way (a walk that turns back past a gate line): an end wall at the turn.
  const hp=walls(corridorJoints([seg([0,0],[0,10]),seg([0,10],[0,0])])).filter(b=>b.z>5)
  assert.ok(hp.length>=10&&hp.every(b=>b.z>=10-.1),'end wall at the hairpin')
})
test('a corridor meeting a narrower stair gets the end-face strips beside the stair mouth',()=>{
  const j=near(walls(corridorJoints([seg([0,0],[0,10]),seg([0,10],[0,20],'stair')])),0,10)
  assert.equal(j.length,2)
  for(const b of j){assert.ok(Math.abs(b.z-10)<.01);const x=Math.abs(b.x);assert.ok(x>JOINT.stair&&x<JOINT.corridor,'between the stair wall and the corridor wall: '+x)}
  // Platform slabs are open floors: nothing at a node that touches one.
  assert.deepEqual(corridorJoints([seg([0,0],[0,10],'platform'),seg([0,10],[10,10])]).filter(b=>Math.hypot(b.x,b.z-10)<1e-6||Math.hypot(b.x,b.z-10)<3),[])
})

test('props keep clear of run ends; a gate display goes on the run the walk crosses the gate on',()=>{
  const run={a:{x:0,y:-4,z:0},b:{x:0,y:-4,z:30},width:4.4}
  for(const q of placeProps([run],[{x:0,y:-4,z:28}],()=>false)){
    const [w]=propSize[q.name];assert.ok(q.z-w/2>=RUN_END_MARGIN-1e-9&&q.z+w/2<=30-RUN_END_MARGIN+1e-9,q.name+' at '+q.z)
  }
  // 銀座 from the platform: K→G→U (paid side, through the gate) and then U→A back along the same line. The
  // reader lies on the U→A run as a point, but the walk crosses it on the short K→G run; the display used to
  // hang 1 m from the hairpin, next to the open corridor end.
  const back={a:{x:0,y:-4,z:9},b:{x:0,y:-4,z:-8},width:4.4,d0:9}
  assert.deepEqual(placeProps([back],[{x:0,y:-4,z:5,d:5}],()=>false).filter(q=>q.name==='concourse-display'),[])
  const before=placeProps([{...run,d0:0}],[{x:0,y:-4,z:28,d:28}],()=>false).filter(q=>q.name==='concourse-display')
  assert.equal(before.length,1);assert.ok(Math.abs(before[0].z-25)<1e-9)
})
