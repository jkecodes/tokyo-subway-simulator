import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {gunzipSync} from 'node:zlib'

// Tunnel cover repair (docs/infrastructure/tunnel-cover.md): the generated table is current, it keeps
// speeds, and the repaired courses keep stacked, shared and through-service stations consistent.
globalThis.location??={search:'',href:'http://localhost/'}
globalThis.navigator??={languages:['ja'],language:'ja'}
const read=s=>readFileSync(new URL('../public'+s,import.meta.url))
const realFetch=globalThis.fetch
globalThis.fetch=async p=>new Response(read(p))
const {networkFrom}=await import('../src/lines.ts')
const {Course,loadTracks}=await import('../src/course.ts')
const {replaceCover,coverRepair}=await import('../src/infrastructure/tunnel-cover.ts')
const {Ground}=await import('../src/infrastructure/ground.ts')
const {proportions}=await import('../src/scene/way.ts')
const network=networkFrom(JSON.parse(read('/data/rail.json'))),tracks=await loadTracks()
globalThis.fetch=realFetch
const raw=JSON.parse(read('/data/courses.json'))
const dem=(()=>{const b=gunzipSync(read('/data/infrastructure/ground.bin'));return new Ground(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength))})()
const game=new Map(),rawCourse=new Map()
const course=(code,dir)=>{const k=code+dir;if(!game.has(k))game.set(k,new Course(network[code],dir,tracks));return game.get(k)}
const rawOf=(code,dir)=>{const k=code+dir;if(!rawCourse.has(k))rawCourse.set(k,new Course(network[code],dir,raw));return rawCourse.get(k)}
/** A course built without the repair (the table emptied for the call). */
const unrepaired=(code,dir)=>{const t=coverRepair.table;coverRepair.table={routes:{}};try{return new Course(network[code],dir,tracks)}finally{coverRepair.table=t}}
const rail=(c,code)=>{const st=c.stations.find(s=>s.stop.code===code);return st&&c.frame(st.d).y}

test('the table is what scripts/infrastructure/tunnel-cover.mjs writes',()=>{
  const r=spawnSync(process.execPath,['scripts/infrastructure/tunnel-cover.mjs','--check'],{cwd:new URL('..',import.meta.url),encoding:'utf8'})
  assert.equal(r.status,0,r.stdout.slice(-400)+r.stderr.slice(-400))
})

test('a cover window replaces tunnel/open only, every speed stays',()=>{
  const zones=[[0,1,60],[100,0,80],[300,1,80],[500,1,45]]
  const out=replaceCover(zones,{from:50,to:400,cover:[[50,0],[350,1]]})
  assert.deepEqual(out,[[0,1,60],[50,0,60],[100,0,80],[350,1,80],[500,1,45]])
  const speed=(z,d)=>z.filter(e=>e[0]<=d).at(-1)[2]
  for(const d of [0,60,120,320,420,600])assert.equal(speed(out,d),speed(zones,d),`speed at ${d}`)
})

test('every repaired course comes out of the table, and no other',()=>{
  const codes=Object.keys(coverRepair.table.routes).sort()
  assert.ok(codes.length>=15,codes.join(' '))
  for(const code of codes)assert.ok(network[code],code)
})

test('through courses carry the base line\'s rail at every shared station the repair touches',()=>{
  let n=0
  for(const [t,b] of [['NM','MG'],['IM','MG'],['FT','TQ'],['ZD','DT'],['TB','T']])for(const dir of [1,-1]){
    const tc=course(t,dir),railZ=coverRepair.table.routes[t]?.[dir>0?0:1]?.railZ??{}
    for(const st of tc.stations){
      if(!(st.stop.code in railZ))continue
      if(Math.abs(rail(unrepaired(t,dir),st.stop.code)-tc.frame(st.d).y)<.005)continue // kept its own rail
      const ys=[1,-1].map(d=>rail(course(b,d),st.stop.code)).filter(v=>v!==undefined)
      if(!ys.length)continue
      n++
      assert.ok(ys.some(y=>Math.abs(y-tc.frame(st.d).y)<.02),`${t}${dir} ${st.stop.code}: ${tc.frame(st.d).y.toFixed(2)} vs ${b} ${ys.map(y=>y.toFixed(2))}`)
    }
  }
  assert.ok(n>=40,`${n} shared stations checked`)
  // The listed through-course stations are among them.
  for(const [t,code] of [['NM','MG01'],['IM','MG03'],['NM','MG04'],['IM','MG13'],['FT','TQ13'],['FT','TQ20'],['ZD','DT03'],['ZD','DT06'],['TB','T15']])
    assert.ok(code in (coverRepair.table.routes[t][0].railZ??{}),`${t} ${code}`)
})

test('赤坂見附 stays stacked (B1 over B2 by the same height on both lines); one level per lowered station',()=>{
  for(const code of ['M','G']){
    const b1=rail(course(code,1),code==='M'?'M13':'G05'),b2=rail(course(code,-1),code==='M'?'M13':'G05')
    const o1=rail(unrepaired(code,1),code==='M'?'M13':'G05'),o2=rail(unrepaired(code,-1),code==='M'?'M13':'G05')
    assert.ok(Math.abs((b1-b2)-2.40)<.02,`${code}: B1−B2 ${(b1-b2).toFixed(2)}`)
    assert.ok(b1<o1-1&&b2<o2-1,`${code}: lowered (${o1.toFixed(2)} → ${b1.toFixed(2)})`)
  }
  for(const [code,stop] of [['DT','DT15'],['TQ','TQ20'],['TQ','TQ21'],['MG','MG01'],['MG','MG04'],['MG','MG06'],['TQ','TQ13']]){
    const a=rail(course(code,1),stop),b=rail(course(code,-1),stop)
    assert.ok(Math.abs(a-b)<.02,`${stop}: ${a.toFixed(2)} / ${b.toFixed(2)}`)
  }
  // Shared platforms: 目黒 B4 (目黒線 = 南北線/三田線), 日吉 (東横線 = 目黒線), 大岡山 (目黒線 = 大井町線).
  assert.ok(Math.abs(rail(course('MG',1),'MG01')-rail(course('N',1),'N01'))<.02)
  assert.ok(Math.abs(rail(course('TQ',1),'TQ13')-rail(course('MG',1),'MG13'))<.02)
  assert.ok(Math.abs(rail(course('MG',1),'MG06')-rail(course('OM',1),'OM08'))<.02)
})

test('stations the layout table puts at ground level are open; underground ones are covered',()=>{
  for(const [code,stop] of [['J','J22'],['JS','JS24'],['JT','JT04'],['JH','JH30'],['JI','JI04'],['JI','JI03'],['M','M12']])for(const dir of [1,-1]){
    const c=course(code,dir),st=c.stations.find(s=>s.stop.code===stop)
    for(let d=st.d-st.half;d<=st.d+st.half;d+=2)assert.equal(c.tunnel(d),false,`${stop}${dir} covered at ${(d-st.d).toFixed(0)}`)
  }
  for(const [code,stop] of [['MG','MG01'],['TQ','TQ21'],['NM','MG01'],['FT','TQ21']])for(const dir of [1,-1]){
    const c=course(code,dir),st=c.stations.find(s=>s.stop.code===stop)
    assert.equal(c.tunnel(st.d),true,`${code}${dir} ${stop}`)
  }
})

test('四ツ谷 (丸ノ内線): the tunnels either side start where the roof has cover',()=>{
  for(const dir of [1,-1]){
    const c=course('M',dir),st=c.stations.find(s=>s.stop.code==='M12'),roof=proportions(c).roof
    for(let d=st.d-800;d<=st.d+800;d+=2){
      if(!c.tunnel(d))continue
      const f=c.frame(d),g=dem.at(f.x,f.z)
      assert.ok(f.y+roof+.3<=g,`M${dir} ${(d-st.d).toFixed(0)} m from 四ツ谷: roof ${(f.y+roof).toFixed(2)} ground ${g.toFixed(2)}`)
    }
  }
})

test('the game\'s loader and the raw course data agree inside the repair windows (rail where the window redraws it)',()=>{
  for(const [code,list] of Object.entries(coverRepair.table.routes))for(const [i,r] of list.entries()){
    if(!r||r.source==='routes')continue // fitted to the routes.json profile, which raw courses do not carry
    const dir=i?-1:1,a=course(code,dir),b=rawOf(code,dir)
    for(const w of r.windows)for(let d=Math.max(0,w.from)+2;d<Math.min(a.length,w.to)-2;d+=10){ // cover is stored every 2 m
      if(w.profile)assert.ok(Math.abs(a.frame(d).y-b.frame(d).y)<.01,`${code}${dir} rail at ${d}`)
      assert.equal(a.tunnel(d),b.tunnel(d),`${code}${dir} cover at ${d}`)
    }
  }
})
