import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {readRows,table,render,outFile} from '../scripts/stations/build-layouts.mjs'
import {wikiLayouts} from '../src/station-access/wiki-layouts.generated.ts'
import {THROUGH,pairs,directional,uniform,kept,throughSources,layoutStops} from '../src/station-access/platform-layouts.ts'
import {kandaFace} from '../src/station-realism/kanda.ts'
import {networkFrom} from '../src/lines.ts'
import {Course} from '../src/course.ts'

const read=x=>JSON.parse(readFileSync(new URL('../public/data/'+x,import.meta.url)))
const rail=read('rail.json'),tracks=read('courses.json'),net=networkFrom(rail)
const courses=Object.keys(tracks).flatMap(code=>[1,-1].map(dir=>new Course(net[code],dir,tracks)))
const routeOf=(code,stop)=>(THROUGH[code]?.map(p=>p[0])??[code]).find(r=>rail[r]?.stops.some(s=>s.code===stop.code&&s.name===stop.name))

test('the generated layout table matches docs/stations/layouts/*.csv (run node scripts/stations/build-layouts.mjs)',()=>{
  assert.equal(readFileSync(outFile,'utf8'),render(table()))
  const rows=readRows().filter(r=>r.layout)
  assert.equal(Object.keys(wikiLayouts).length,rows.length)
  for(const r of rows){
    const e=wikiLayouts[`${r.route}:${r.stop_code}:${r.station}`]
    assert.ok(e,`${r.route} ${r.stop_code}`)
    assert.equal(e.layout,r.layout);assert.equal(e.confidence,r.confidence)
  }
})

test('every survey row names a real game stop on its route, and hand tables only name surveyed stops',()=>{
  for(const r of readRows())assert.ok(rail[r.route]?.stops.some(s=>s.code===r.stop_code&&s.name===r.station),`${r.file}:${r.line}`)
  const surveyed=new Set(readRows().filter(r=>r.layout).map(r=>`${r.route}:${r.stop_code}`))
  for(const key of [...Object.keys(pairs),...Object.keys(directional),...Object.keys(uniform),...Object.keys(kept)])assert.ok(surveyed.has(key),key)
  for(const [key,toward] of Object.entries(directional))assert.ok(rail[key.split(':')[0]].stops.some(s=>s.code===toward),key)
})

test('through routes take each stop from the route they borrow it from, in both directions',()=>{
  for(const code of Object.keys(THROUGH))for(const index of [0,1]){
    const from=throughSources(tracks,code,index)
    assert.ok(from,`${code} ${index} lines up with THROUGH`)
    for(const [n,f] of from.entries()){
      const own=tracks[code][index].stops[n],a=rail[code].stops[own.i],b=rail[f.route].stops[f.stop.i]
      assert.equal(a.name,b.name,`${code} ${index} #${n}`)
      assert.equal(a.code,b.code,`${code} ${index} #${n}`)
    }
  }
  // The through route now agrees with its parts in both directions (the reverse used to be mirrored).
  for(const [code,parts] of Object.entries(THROUGH))for(const dir of [1,-1]){
    const c=courses.find(c=>c.line.code===code&&c.dir===dir)
    for(const st of c.stations){
      if(kandaFace(st.stop.code,dir))continue
      const route=routeOf(code,st.stop)
      for(const part of new Set(parts.map(p=>p[0])))if(part===route){
        const own=courses.find(c=>c.line.code===part&&c.dir===(dir*(parts.find(p=>p[0]===part)[1]===0?1:-1)))
        const twin=own.stations.find(s=>s.stop.code===st.stop.code&&s.stop.name===st.stop.name)
        if(twin)assert.deepEqual([st.side,st.layout],[twin.side,twin.layout],`${code} ${dir} ${st.stop.code}`)
      }
    }
  }
})

test('every high/medium island or side survey row is the platform form the game draws, both directions',()=>{
  let checked=0
  const rowFor=(code,stop)=>{const route=routeOf(code,stop);return route&&[route,wikiLayouts[`${route}:${stop.code}:${stop.name}`]]}
  for(const c of courses)for(const st of c.stations){
    const [route,row]=rowFor(c.line.code,st.stop)??[]
    if(!row||row.confidence==='low'||(row.layout!=='island'&&row.layout!=='side'))continue
    const key=`${route}:${st.stop.code}`,where=`${c.line.code} ${c.dir} ${key} ${st.stop.name}`
    if(key in kept||kandaFace(st.stop.code,c.dir))continue
    assert.notEqual(st.layout,'stacked',where)
    let want=row.layout==='side'?-1:1
    if(key in uniform)want=uniform[key]==='side'?-1:1
    else if(pairs[key])want=pairs[key]==='inner'?-1:1
    else if(row.layout==='island'&&(row.faces??1)>1){
      // Which faces a 2面4線 route uses is not in the note: a model default becomes the island,
      // the course's own (hand- or source-matched) choice is kept.
      const original=tracks[route]?.[0].stops.find(s=>rail[route].stops[s.i].code===st.stop.code)
      if(original&&original.src!==0)continue
    }
    assert.equal(st.side,want,where)
    checked++
  }
  assert.ok(checked>1100,`checked ${checked} directional stops`)
})

test('stacked survey rows are drawn stacked in both directions; directional rows differ by direction',()=>{
  for(const c of courses)for(const st of c.stations){
    const route=routeOf(c.line.code,st.stop),row=route&&wikiLayouts[`${route}:${st.stop.code}:${st.stop.name}`]
    if(row?.layout==='stacked'&&row.confidence!=='low')assert.equal(st.layout,'stacked',`${c.line.code} ${c.dir} ${st.stop.code}`)
  }
  const at=(code,dir,stop)=>courses.find(c=>c.line.code===code&&c.dir===dir).stations.find(s=>s.stop.code===stop)
  // 霞ケ関 (丸ノ内線): 池袋方面 side platform added in 1976, 荻窪方面 the old island face.
  assert.equal(at('M',1,'M15').side,-1);assert.equal(at('M',-1,'M15').side,1)
  // 神谷町 is 相対式2面2線, not stacked.
  for(const dir of [1,-1])assert.deepEqual([at('H',dir,'H05').side,at('H',dir,'H05').layout],[-1,'side'])
  // 表参道: Ginza on the inner pair (side faces), Hanzomon on the outer pair (island faces).
  for(const dir of [1,-1]){assert.equal(at('G',dir,'G02').side,-1);assert.equal(at('Z',dir,'Z02').side,1)}
})

test('generated reverse-direction stops are no longer mirrored islands where the survey is silent',()=>{
  for(const c of courses)for(const st of c.stations){
    const raw=tracks[c.line.code][c.dir>0?0:1].stops[st.index]
    if(raw.src!==0||THROUGH[c.line.code]||kandaFace(st.stop.code,c.dir))continue
    const fwd=tracks[c.line.code][0].stops.find(s=>s.i===raw.i)
    const other=courses.find(o=>o.line.code===c.line.code&&o.dir===-c.dir).stations.find(s=>s.i===st.i)
    if(`${c.line.code}:${st.stop.code}` in directional||`${c.line.code}:${st.stop.code}` in kept)continue
    if(fwd.src===0&&other&&st.layout!=='stacked')assert.equal(st.side,other.side,`${c.line.code} ${st.stop.code}`)
  }
})

test('layoutStops leaves a route without survey rows or through parts untouched apart from the mirror fix',()=>{
  const line=net.G,stops=tracks.G[0].stops
  const out=layoutStops(line,1,tracks,stops)
  assert.equal(out.length,stops.length)
  for(const [n,s] of out.entries())assert.equal(s.d,stops[n].d)
})
