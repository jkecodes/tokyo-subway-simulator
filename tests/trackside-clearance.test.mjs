import test from 'node:test'
import assert from 'node:assert/strict'
import {course,kit,parts,network,tracks} from './trackside-env.mjs'
const {tracksideSection,formationAt,sideTracks,SECTION}=await import('../src/scene/trackside.ts')
const {gapAt}=await import('../src/scene/way.ts')
const {sitesFor}=await import('../src/crossings.ts')

// Line-side scenery is built headless and every instance / triangle is put in
// track-local coordinates. Nothing may enter a running train's swept envelope
// (ridden track, opposite track, mapped neighbouring ways at the same level),
// stand in a tunnel, on a platform, on a bridge deck or on a crossing roadway.
// Envelope: half body width + 0.15 m (curve overhang allowance), 0.45 m above
// the railhead (fastenings and troughs lie lower) up to the roof + 0.05 m.
// Lines: Tōzai (T, long viaduct), Yamanote (J) and Musashino (JW, at grade, JR),
// Chūō rapid/Sōbu local (JC/JB), Den-en-toshi/Ōimachi (DT/OM) mapped multi-track
// ways, Tōbu (TB), Saikyō (JS, a course-data hairpin), Chūō east (JV, the
// Okusawa trestle) and Marunouchi (M, third rail).
// TRACKSIDE_FULL=1 audits every open section of every line and direction (about 2 minutes).
const FULL=process.env.TRACKSIDE_FULL==='1'
const LINES=FULL?Object.keys(tracks).filter(k=>network[k]):['T','J','JW','JC','JB','DT','OM','TB','JS','JV','M']
const PER_LINE=FULL?Infinity:30

async function sampleSections(c){
  // Sections spread over the open stretches of the whole course.
  const open=[];for(let a=Math.floor(-200/SECTION)*SECTION;a<c.length+200;a+=SECTION)
    if([0,40,80,119].some(k=>!c.tunnel(a+k)))open.push(a)
  const step=Math.max(1,Math.floor(open.length/PER_LINE))
  return open.filter((_,i)=>i%step===0).slice(0,PER_LINE)
}

for(const code of LINES)for(const dir of [1,-1])test(`trackside clears every envelope, tunnel, platform, bridge and crossing: ${code}${dir>0?'↑':'↓'}`,async()=>{
  const c=await course(code,dir),train=c.line.train,w=train.width/2+.15,bad=[]
  let checked=0
  for(const a of await sampleSections(c)){
    const z=a+SECTION,{main,detail}=tracksideSection(c,kit(),a,z,2)
    for(const g of [main.group,detail?.group])if(g)for(const p of parts(c,g,a,z)){
      checked++
      const dm=(p.d0+p.d1)/2,wire=p.label==='ts-wire'||p.y0>=train.wire-.05
      const where=`${code}${dir>0?'↑':'↓'} ${p.label} d${p.d0.toFixed(1)}..${p.d1.toFixed(1)} x${p.x0.toFixed(2)}..${p.x1.toFixed(2)} y${p.y0.toFixed(2)}..${p.y1.toFixed(2)}`
      const inside=(lo,hi)=>hi>.45&&lo<train.height+.05
      if(inside(p.y0,p.y1))for(const t of [0,gapAt(c,dm)])if(p.x1>t-w&&p.x0<t+w)bad.push(where+(t?' (opposite)':' (ridden)'))
      // A mapped way's envelope stands on its own (visual) railhead height.
      // Long diagonal wire spans are checked piecewise along their length, not by their bounds.
      const pieces=p.label==='ts-wire'?[0,.25,.5,.75,1].map(f=>{const [a,b]=p.ends,x=a.x+(b.x-a.x)*f;return {d:a.d+(b.d-a.d)*f,x0:x-.02,x1:x+.02,y0:a.y+(b.y-a.y)*f-.02,y1:a.y+(b.y-a.y)*f+.02}}):[{d:dm,...p}]
      for(const q of pieces){
        const y=c.frame(q.d).y
        for(const n of sideTracks(c,q.d))if(n.drawn&&n.service!=='switch'&&inside(q.y0+y-n.y,q.y1+y-n.y)&&q.x1>n.x-w&&q.x0<n.x+w)bad.push(where+' (mapped way '+n.x.toFixed(1)+')')
      }
      // Overhead wires continue through stations like the rails' own; everything else stays out.
      if(wire)continue
      for(const d of [p.d0,dm,p.d1]){
        const f=formationAt(c,d),st=c.nearest(d)
        if(c.tunnel(d))bad.push(where+' in a tunnel')
        if(Math.abs(st.d-d)<st.half+3)bad.push(where+' on a platform')
        if(f==='bridge')bad.push(where+' on a bridge deck')
        if(sitesFor(c).some(s=>Math.abs(d-s.d)<s.cut))bad.push(where+' on a level crossing')
      }
    }
    main.dispose();detail?.dispose()
  }
  let open=0;for(let d=0;d<c.length;d+=10)if(!c.tunnel(d))open+=10
  if(open>3000)assert.ok(checked>0,'nothing was drawn along '+open+' m of open track')
  assert.deepEqual([...new Set(bad)].slice(0,10),[],`${bad.length} placements`)
})
