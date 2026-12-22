import test from 'node:test'
import assert from 'node:assert/strict'

// p54 (Gemini real-Chrome QA of ginza-free-m): standing on the 丸ノ内線 paid side before its gate at 銀座, QA saw at the
// right-rear a stair section sticking out through a wall, floating. The geometry: exit B5's stair, turned about its exit
// top (area/plan.ts: complex.ts puts it by the 日比谷線 unpaid concourse node) onto the surveyed walkway of exit A8, so
// its landing lay inside the A8 corridor and its foot on that corridor's edge, the flight leaving through the corridor
// wall (seen from the 丸ノ内線 gate along the 銀座線 gate's corridors, about 23 m off). Now a turn avoids a direction whose
// flight clips another exit's surveyed walkway without standing across it. Headless and geometric (the area plan the game builds, from public/data): nothing
// here is a claim about rendered pixels (未實測 in a browser).
import {readFileSync} from 'node:fs'
import * as T from 'three'
// p55: the street data the exits are turned to (ComplexControl.orientExits) loads through fetch: serve it from public/
// (nothing leaves the machine), as the game and the QA spawn run see it. Before p55 this file built 銀座 with every
// fetch failing, so with no exit turned to its street (B4 at 銀座 then stood elsewhere).
const L=await import('../scripts/stations/clearance-lib.mjs')
globalThis.fetch=async p=>{try{return new Response(readFileSync(new URL('../public'+p,import.meta.url)))}catch{return new Response('',{status:404})}}
const {ComplexControl}=await import('../src/station-access/complex-control.ts')
const {buildArea,AREA}=await import('../src/station-access/area/plan.ts')
const {AreaView}=await import('../src/station-access/area/view.ts')
const net=L.network

/** The complex the game builds at this stop (ComplexControl.prepare, settled: every course in, every exit turned). */
async function game(code,dir=1){return (await control(code,dir)).complex}
async function control(code,dir=1){
  const line=Object.values(net).find(l=>l.stops.some(s=>s.code===code))
  const course=L.courses.find(q=>q.line.code===line.code&&q.dir===dir),st=course.stations.find(q=>q.stop.code===code)
  const ctl=new ComplexControl();await ctl.prepare(net,course,st)
  for(let i=0;i<1600&&!ctl.settled;i++)await new Promise(r=>setTimeout(r,25))
  assert.ok(ctl.settled,code+': complex settled')
  return ctl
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

/** Every stair (exit, platform, mezzanine) whose flight, walls included, stands on a floor of its foot level other than
 * its own way there (its landing, side passage, its exit's approach corridors and their joints, its platform's runs):
 * the flight then rises through that floor's corridor and out through its walls or doorway (p55: 銀座 B4 through the
 * passage doorway's corridor). Mouth corners under 0.5 m of rise are reported as `mouth`. */
function stairsInFloors(c,plan){
  const W=AREA.stairHalf+AREA.stairWallOff+AREA.wallThick,out=[]
  for(const r of plan.runs){
    if(r.kind!=='stair')continue
    const foot=r.a.y<r.b.y?r.a:r.b,top=foot===r.a?r.b:r.a
    const mine=q=>q.role&&r.role&&JSON.stringify(q.role)===JSON.stringify(r.role)
    const own=new Set([r.from,r.to,'L:'+r.from,'L:'+r.to,'M:'+r.from,'M:'+r.to,...plan.runs.filter(mine).flatMap(q=>[q.from,q.to])])
    const l=Math.hypot(top.x-foot.x,top.z-foot.z),ux=(top.x-foot.x)/l,uz=(top.z-foot.z)/l
    for(const s of plan.shapes){
      if(s.kind!=='floor'||s.slab||s.run===r.id||Math.abs(s.y0-foot.y)>.05)continue
      const o=s.run!==undefined?plan.runs[s.run]:undefined
      if(s.joint&&own.has(s.joint)||o&&(mine(o)||own.has(o.from)&&own.has(o.to)||own.has(o.from)&&o.kind==='landing'||own.has(o.to)&&o.kind==='landing'))continue
      let n=0,tmax=0
      for(let t=0;t<=l;t+=.1)for(let k=-6;k<=6;k++){const w=W*k/6;if(inside(s.poly,foot.x+ux*t-uz*w,foot.z+uz*t+ux*w)){n++;tmax=Math.max(tmax,t)}}
      if(!n)continue
      const label=q=>q?.role&&'exit' in q.role?'exit '+(c.exit(q.role.exit)?.label??q.role.exit):q?.role&&'platform' in q.role?'platform '+q.role.platform.join('/'):q?.role&&'portal' in q.role?'portal '+(plan.portals[q.role.portal]?.toLine??''):q?q.from+'->'+q.to:''
      out.push({stair:label(r),on:s.joint?'joint '+s.joint:label(o),rise:+((top.y-foot.y)*tmax/l).toFixed(2),m2:+(n*.1*W/6).toFixed(2)})
    }
  }
  return out
}
const builds=['G09','M16','H09']
const built=new Map()
/** 銀座 as the game builds it at a stop: the settled complex, and the area with the passage doorway off the line ridden. */
async function ginza(code){
  if(!built.has(code)){const ctl=await control(code),c=ctl.complex,line=ctl.originFace.line;built.set(code,{c,line,plan:buildArea(c,{passage:line})})}
  return built.get(code)
}

test('銀座 from a 銀座線, 丸ノ内線 and 日比谷線 train (passage doorway as the game lays it): no stair rises through another floor',{timeout:600000},async()=>{
  for(const code of builds){
    const {c,plan,line}=await ginza(code)
    assert.equal(plan.station,'銀座')
    assert.ok(plan.portals.some(p=>p.toLine==='passage'&&p.line===line),code+': the passage doorway off the '+line+' unpaid concourse')
    const found=stairsInFloors(c,plan)
    assert.deepEqual(found.filter(f=>f.rise>=.5),[],code+': '+JSON.stringify(found))
    // At most a mouth corner (under 0.5 m of rise, a few m²) on a floor beside it.
    for(const f of found)assert.ok(f.m2<4,code+' '+JSON.stringify(f))
    // And the older check (exit stairs on another exit's corridor), unchanged.
    assert.deepEqual(stairsOnOtherFloors(c,plan).filter(f=>f.m2>=4),[],code)
  }
})

test('銀座 B4 (p55): its stair foot is off the 丸ノ内線 passage doorway corridor, and the doorway keeps clear of every stair',{timeout:600000},async()=>{
  const {c,plan}=await ginza('M16'),b4=c.plan.exits.find(e=>e.label==='B4')
  const door=plan.portals.find(p=>p.toLine==='passage'),stub=plan.runs.find(r=>r.role&&'portal' in r.role&&r.role.portal===door.id)
  const W=AREA.stairHalf+AREA.stairWallOff+AREA.wallThick,corridor=plan.shapes.find(s=>s.run===stub.id)
  for(const r of plan.runs.filter(q=>q.kind==='stair'&&Math.min(q.a.y,q.b.y)<door.y+3&&Math.max(q.a.y,q.b.y)>door.y-3)){
    const l=Math.hypot(r.b.x-r.a.x,r.b.z-r.a.z),ux=(r.b.x-r.a.x)/l,uz=(r.b.z-r.a.z)/l
    for(let t=0;t<=l;t+=.1)for(let k=-6;k<=6;k++){const w=W*k/6
      assert.ok(!inside(corridor.poly,r.a.x+ux*t-uz*w,r.a.z+uz*t+ux*w),`stair ${r.from} in the passage doorway corridor`)}
  }
  assert.ok(plan.runs.some(r=>r.kind==='stair'&&r.role?.exit===b4.key),'B4 still has its stair')
})

/** Stair treads (corridor-build.ts flightBoxes, colour 0xb9b6ad) the eye sees, in a fan of rays, within `far` m. */
function treadsSeen(view,eye,yaw,{left=60,right=60,far=20}={}){
  view.scene.updateMatrixWorld(true)
  const ray=new T.Raycaster(),o=new T.Vector3(eye.x,eye.y+1.64,eye.z),out=[];ray.far=far
  for(let d=-left;d<=right;d+=2)for(let p=-24;p<=34;p+=2){
    const t=yaw-d*Math.PI/180,q=p*Math.PI/180
    ray.set(o,new T.Vector3(-Math.sin(t)*Math.cos(q),Math.sin(q),-Math.cos(t)*Math.cos(q)))
    const h=ray.intersectObjects(view.scene.children,true).find(h=>h.object.isMesh&&h.object.visible)
    if(h&&h.object.userData.color===0xb9b6ad)out.push({right:d,pitch:p,d:+h.distance.toFixed(1),at:[+h.point.x.toFixed(1),+h.point.y.toFixed(1),+h.point.z.toFixed(1)]})
  }
  return out
}
test('銀座, standing 2.3 m before each line\'s own gate on the paid side, facing it (the ginza-free-m / -h end pose): no stair treads in sight within 20 m',{timeout:600000},async()=>{
  // The QA saw B4's treads from the 丸ノ内線 gate pose at about 1 o'clock, 11 m off, through the passage doorway's wall.
  // A ray test on the area scene the game builds (AreaView, no render): geometry only, 未實測 in a browser.
  for(const code of builds){
    const {c,plan,line}=await ginza(code)
    const view=new AreaView(plan,c,{...ComplexControl.areaSigns(net,c),code:()=>'G'})
    try{
      const g=plan.gates.find(q=>q.line===line),lane=(AREA.pedestals[0]+AREA.pedestals[1])/2
      const eye={x:g.x-g.ux*2.3-g.uz*lane,y:g.y,z:g.z-g.uz*2.3+g.ux*lane},yaw=Math.atan2(-g.ux,-g.uz)
      assert.deepEqual(treadsSeen(view,eye,yaw),[],code+' '+line+' gate pose')
    }finally{view.dispose()}
  }
})
