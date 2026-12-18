import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {networkFrom} from '../src/lines.ts'
import {Course} from '../src/course.ts'
import {Simulation} from '../src/simulation.ts'
import {berthRelease,berthPose} from '../src/berth-release.ts'
test('release matches entry speed and acceleration and converges monotonically to the exact berth',()=>{
  const b=berthRelease(1.5,Math.sqrt(1.98),-.66),start=berthPose(b,0)
  assert(Math.abs(start.speed-Math.sqrt(1.98))<1e-9)
  assert(Math.abs(start.accel+.66)<1e-9)
  let a=start
  for(let i=1;i<=100;i++){const p=berthPose(b,b.duration*i/100);assert(p.remaining<=a.remaining&&p.speed<=a.speed&&p.speed>=0);a=p}
  assert.equal(a.remaining,0);assert.equal(a.speed,0);assert(Math.abs(a.accel)<1e-8)
  assert.equal(berthRelease(.1,20,-1),undefined)
})
const load=f=>JSON.parse(readFileSync(new URL('../public/data/'+f+'.json',import.meta.url),'utf8'))
const net=networkFrom(load('rail')),track=load('courses')
test('automatic service reaches exactly the same berth without snapping any of the final frames',()=>{
  for(const dt of [1/24,1/60,1/120])for(const dir of [-1,1]){
    const c=new Course(net.G,dir,track),s=new Simulation(c,{line:net.G,dir,start:8},'ride'),mark=s.target.d
    let finished=false
    while(s.elapsed<240){const v=s.speed,a=s.accel,p=s.position;s.step(dt)
      if(s.phase==='stopped'){assert(Math.abs(s.position-mark)<1e-8);assert(v<.004);assert(Math.abs(a)<.12);assert(s.position-p<.0005);finished=true;break}
    }
    assert(finished)
  }
})
