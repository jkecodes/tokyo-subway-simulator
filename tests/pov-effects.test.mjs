import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PerspectiveCamera} from 'three'
import {Course} from '../src/course.ts'
import {networkFrom} from '../src/lines.ts'
import {currentMap,project} from '../src/pov/location.ts'
import {MotionSample} from '../src/pov/motion.ts'
import {readPreferences} from '../src/ui.ts'
const a={x:0,y:0,z:0,dx:0,dy:0,dz:-1},zero={x:0,y:0,radial:0}
test('no blur when static, switching view, reduced/disabled, re-entering or after a cut',()=>{
  const s=new MotionSample()
  assert.deepEqual(s.update(0,'front',a,true),zero)
  assert.deepEqual(s.update(20,'front',a,true),zero)
  assert.ok(s.update(40,'front',{...a,z:-1},true).radial>0)
  assert.deepEqual(s.update(60,'front',{...a,z:-1},true),zero)
  for(const view of ['exterior'])for(let i=0;i<2;i++)
    assert.deepEqual(s.update(90+i*20,view,{...a,x:i},true),zero)
  s.update(180,'cab',a,true)
  assert.deepEqual(s.update(200,'cab',{...a,x:1},false),zero)
  assert.deepEqual(s.update(220,'cab',{...a,x:22},true),zero)
  assert.deepEqual(s.update(800,'cab',a,true),zero)
})
test('timestamp-normalized, signed, bounded panning and camera rotation across north',()=>{
  const v=(t,x)=>{const s=new MotionSample();s.update(0,'platform',a,true);return s.update(t,'platform',{...a,x},true).x}
  assert.equal(v(30,.18),v(15,.09));assert.ok(v(20,-.6)<0);assert.ok(v(20,10)<=2.2)
  const s=new MotionSample(),dir=n=>({...a,dx:Math.sin(n),dz:-Math.cos(n)})
  s.update(0,'platform',dir(Math.PI-.01),true);assert.ok(s.update(20,'platform',dir(-Math.PI+.01),true).x>0)
  assert.equal(readPreferences('{"povMap":false,"povBlur":false}').povBlur,false)
})
const json=f=>JSON.parse(readFileSync(new URL('../public/data/'+f+'.json',import.meta.url),'utf8'))
const line=networkFrom(json('rail')).G,tracks=json('courses')
test('both directions use the actual curved track and camera position, not a station interpolation',()=>{
 for(const dir of [1,-1]){
  const course=new Course(line,dir,tracks),viewDistance=course.length*.4,camera=new PerspectiveCamera()
  const q=course.place(viewDistance,6,1.6);camera.position.set(q.x,q.y,q.z);camera.rotation.y=-Math.PI/2
  const result=currentMap({course,viewDistance,mode:'cab',camera})
  assert.deepEqual(result.center,{x:q.x,z:q.z});assert.ok(Math.abs(result.angle-Math.PI/2)<1e-6)
  assert.ok(result.path.length>60);assert.equal(result.path[0].x,course.frame(viewDistance-result.span).x)
  assert.ok(result.marks.length);assert.equal(result.key,'AY')
  assert.deepEqual(project(q,q,1,160,80),{x:80,y:40});assert.ok(project({x:q.x+3,z:q.z-1},q,1,160,80).y<40)
 }
})
test('foot coordinates do not ride a departing train; street uses its own camera and authored path',()=>{
 const course=new Course(line,1,tracks),camera=new PerspectiveCamera(),footStation=course.stations[2]
 camera.position.set(-5,2,9)
 const s={course,viewDistance:footStation.d,mode:'platform',camera,footStation,
  walker:{d:123,x:2,upper:false,paid:true,accessEnabled:true,positionName:'platform',stair:{d:footStation.d+30,x:4,rise:4}}}
 const m=currentMap(s)
 assert.deepEqual(m.center,{x:-5,z:9});assert.ok(m.marks[0].name)
 assert.deepEqual(currentMap({...s,walker:{...s.walker,accessEnabled:false}}).marks,[])
 const streetCamera=new PerspectiveCamera();streetCamera.position.set(21,1.6,-40)
 const street=currentMap({...s,surface:{camera:streetCamera,walk:{pts:[[0,0],[20,-40],[25,-60]],start:'A4',length:70,distance:50}}})
 assert.deepEqual(street.center,{x:21,z:-40});assert.equal(street.path.length,3);assert.match(street.caption,/A4 → A6/)
})

test('cutaway level uses the facility camera and never suggests a geographic heading',()=>{
 const course=new Course(line,1,tracks),camera=new PerspectiveCamera(),lift=new PerspectiveCamera()
 lift.position.set(.5,4,-.7)
 const active={id:'A5-lift',floor:0,car:.4,phase:'moving',aboard:true,s:1,level:1.36}
 const loc=currentMap({mode:'platform',course,viewDistance:0,camera,facilities:{active,view:{camera:lift}}})
 assert.equal(loc.geographic,false);assert.deepEqual(loc.center,{x:.5,z:-.7});assert.match(loc.caption,/A5 · B1 ↔ 1F/)
})

test('Azabudai gallery inset follows the local camera and never puts an unsurveyed path on the geographic map',()=>{
 const course=new Course(line,1,tracks),camera=new PerspectiveCamera(),local=new PerspectiveCamera()
 local.position.set(127,1.62,-32)
 const m=currentMap({mode:'platform',course,viewDistance:0,camera,azabudai:{camera:local,walk:{distance:275,along:425}}})
 assert.equal(m.geographic,false);assert.deepEqual(m.center,{x:127,z:-32});assert.equal(m.path.length,141);assert.match(m.caption,/Market · 275 \/ 700 m/);assert.equal(m.marks.length,2)
})
test('caption follows the selected service rather than naming a pass-through as the next stop',()=>{
 const course=new Course(line,1,tracks), camera=new PerspectiveCamera(), st=course.stations
 const viewDistance=(st[1].d+st[2].d)/2
 const m=currentMap({course,mode:'cab',viewDistance,camera,sim:{calls:[st[0],st[3]]}})
 assert.ok(m.caption.includes(st[3].stop.en)||m.caption.includes(st[3].stop.name));assert.ok(!m.caption.includes(st[2].stop.name))
})
