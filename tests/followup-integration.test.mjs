import {readFileSync} from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Course} from '../src/course.ts'
import {networkFrom} from '../src/lines.ts'
import {faces,faceAt,landingD,KandaWalk} from '../src/kanda/walk.ts'
import {kandaFace} from '../src/station-realism/kanda.ts'
import {reviewedLevels} from '../src/station-realism/levels.ts'
const data=name=>JSON.parse(readFileSync(new URL('../public/data/'+name,import.meta.url)))
test('all eight Kanda transfer endpoints agree with the rendered platform number, travel direction and public floor directory',()=>{
 const net=networkFrom(data('rail.json')),tracks=data('courses.json')
 for(const {id,code,dir} of faces){
  const course=new Course(net[code],dir,tracks),st=course.stations.find(p=>p.stop.name==='神田')
  assert(st)
  const n=kandaFace(st.stop.code,dir)
  assert.equal(id,(n.jr?'R':'M')+n.n)
  assert.equal(String(n.n),st.platform)
  assert.equal(faceAt(st.stop.name,code,dir),id)
  const d=landingD(course,st,id)
  assert(d>st.d-st.half&&d<st.d+st.half)
  const w=new KandaWalk(id,id==='M1'?'R1':'M1')
  const floor=f=>f.replace(/^(B\d+)F$/,'$1')
  assert.equal(w.floor,floor(reviewedLevels(st.stop.code).platform))
  const other=faces.find(p=>p.id===w.to),dest=new Course(net[other.code],other.dir,tracks).stations.find(p=>p.stop.name==='神田')
  w.distance=w.length
  assert.equal(w.floor,floor(reviewedLevels(dest.stop.code).platform))
 }
})
