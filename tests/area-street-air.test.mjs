import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'

// p60 (QA p59, 上野 B1 改札外): dark slabs cut across the 「大環状線 改札方面」 sign and the corridors' ceilings. They were
// the street's: an exit's real street is drawn at its ground, the ground at 上野 falls several metres away from the
// exits on the hill, and there the sidewalks, roads and buildings came down into the B1 corridors (over 10,000 of the
// points below). Nothing of a street is drawn inside the station now (area/station-air.ts).
// Headless: rays through the meshes the area scene draws; no pixels.
const L=await import('../scripts/stations/clearance-lib.mjs')
globalThis.fetch=async p=>{try{return new Response(readFileSync(new URL('../public'+p,import.meta.url)))}catch{return new Response('',{status:404})}}
const G=await import('../src/infrastructure/ground.ts');await G.loadInfrastructure()
const {ComplexControl}=await import('../src/station-access/complex-control.ts')
const {StationArea}=await import('../src/station-access/area/control.ts')
const {buildArea}=await import('../src/station-access/area/plan.ts')
const {outsideBands}=await import('../src/station-access/area/station-air.ts')
const net=L.network

async function station(code){
  const line=Object.values(net).find(l=>l.stops.some(s=>s.code===code))
  const course=L.courses.find(q=>q.line.code===line.code&&q.dir===1),st=course.stations.find(q=>q.stop.code===code)
  const ctl=new ComplexControl();await ctl.prepare(net,course,st)
  for(let i=0;i<1600&&!ctl.settled;i++)await new Promise(r=>setTimeout(r,25))
  assert.ok(ctl.settled,code+' settled')
  const c=ctl.complex,plan=buildArea(c,{passage:ctl.originFace.line}),none={ja:'',en:'',zh:''};let last=0
  const ground=(x,z)=>{const y=G.terrain.at(x,z);if(y!=null)last=y;return y??last}
  const area=new StationArea(c,{signs:{...ComplexControl.areaSigns(net,c),code:()=>'G'},light:'day',ground,cross:()=>true,station:none,line:()=>none,
    street:e=>ctl.streetModel(e,c,q=>{const t=plan.exitTops[q.key];return t?[t.ux,t.uz]:c.inward.get(q.key)??[1,0]})},{face:Object.keys(plan.stairTops)[0]},{plan})
  return {c,area,ground}
}

test('outsideBands: what is left of a wall outside the station floors it passes',()=>{
  assert.deepEqual(outsideBands(-5,20,[]),[[-5,20]])
  assert.deepEqual(outsideBands(-5,20,[[-4.3,-.7]]),[[-5,-4.3],[-.7,20]])
  assert.deepEqual(outsideBands(-4.5,20,[[-4.3,-.7],[3.7,7.3]]),[[-.7,3.7],[7.3,20]])
  assert.deepEqual(outsideBands(4,7,[[3.7,7.3]]),[])
})

for(const [code,name,falls] of [['G16','上野',true],['H09','銀座',false]])test(`${name} ${code}: no street over an exit comes down into the station's corridors`,async()=>{
  const {c,area,ground}=await station(code),plan=area.plan,pts=[]
  for(const r of plan.runs)if(r.kind==='corridor'||r.kind==='landing'){
    const l=Math.hypot(r.b.x-r.a.x,r.b.z-r.a.z),ux=(r.b.x-r.a.x)/l,uz=(r.b.z-r.a.z)/l
    for(let d=.5;d<l;d+=2)for(const v of [.4-r.half,r.half-.4])pts.push([r.a.x+ux*d-uz*v,r.a.y,r.a.z+uz*d+ux*v])}
  // Up each exit stair to 3 m past its top: no other exit's ground across it (上野 5b: exit 4's pavement 1 m over its mouth).
  const mouths=[...area.view.climbs].flatMap(([key,q])=>{const l=Math.hypot(q.a.x-q.b.x,q.a.z-q.b.z);return l<1?[]:[-3,-1.5,0,1.5,3].map(d=>({key,x:q.b.x+(q.a.x-q.b.x)*d/l,z:q.b.z+(q.a.z-q.b.z)*d/l,y:q.b.y+(d>0?(q.a.y-q.b.y)*d/l:0)}))})
  const ray=new T.Raycaster(),up=new T.Vector3(0,1,0),hits=[];let streets=0,sunk=0
  for(const key of area.view.climbs.keys()){
    const e=c.exit(key);if(e.connects!=='street'||!await area.model(e))continue
    const top=area.view.tops.get(key);if(!top.full)continue
    streets++;top.group.updateMatrixWorld(true)
    const meshes=[],drawn=new Set();top.group.traverse(o=>{if(o.isMesh){for(const m of [o.material].flat())m.side=T.DoubleSide;meshes.push({o,box:new T.Box3().setFromObject(o)});drawn.add(o.material.name)}})
    assert.ok(drawn.has('street-paving'),`exit ${e.label}: the street round it is still drawn`)
    const paved=meshes.filter(m=>/^street-(paving|paver|asphalt)$/.test(m.o.material.name)).map(m=>m.o)
    for(const m of mouths){
      if(m.key===key||Math.hypot(m.x-e.x,m.z-e.z)>70||[...area.view.climbs].some(([k,q])=>k!==m.key&&Math.hypot(q.b.x-m.x,q.b.z-m.z)<Math.hypot(area.view.climbs.get(m.key).b.x-m.x,area.view.climbs.get(m.key).b.z-m.z)))continue
      ray.set(new T.Vector3(m.x,m.y+.15,m.z),up);ray.far=6
      const h=ray.intersectObjects(paved,false)[0];if(h)hits.push(`exit ${e.label}'s ${h.object.material.name} ${h.distance.toFixed(1)} m over exit ${c.exit(m.key).label}'s stair mouth`)
    }
    for(const [x,y,z] of pts){
      if(Math.hypot(x-e.x,z-e.z)>110)continue
      const g=ground(x,z)-ground(e.x,e.z);if(g>y&&g<y+3.1)sunk++
      ray.set(new T.Vector3(x,y+.05,z),up);ray.far=3.05
      const h=ray.intersectObjects(meshes.filter(m=>x>=m.box.min.x&&x<=m.box.max.x&&z>=m.box.min.z&&z<=m.box.max.z&&y+3.1>=m.box.min.y&&y<=m.box.max.y).map(m=>m.o),false)[0];if(h)hits.push(`exit ${e.label}: ${h.object.material.name||'part '+h.object.geometry.type} at ${x.toFixed(1)}, ${(y+h.distance).toFixed(1)}, ${z.toFixed(1)}`)
    }
  }
  area.dispose()
  assert.ok(streets>5,'streets loaded')
  if(falls)assert.ok(sunk>300,'the ground does fall into the corridors here (else this checks nothing): '+sunk)
  assert.deepEqual(hits.slice(0,5),[],hits.length+' hits')
})
