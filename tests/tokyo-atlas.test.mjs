import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {decodePath,pathLayer,project} from '../src/rail-atlas/geometry.ts'
const at=file=>new URL('../public/data/rail-atlas/'+file,import.meta.url)
const atlas=JSON.parse(gunzipSync(readFileSync(at('network.bin'))))
const inv=JSON.parse(readFileSync(at('inventory.json')))
const line=(op,name)=>atlas.lines.find(l=>l.operator===op&&l.name===name)

test('Tokyo N02 snapshot includes legal lines, light rail and across-border station sections',()=>{
  assert.deepEqual(atlas.totals,{operators:20,legalLineRecords:76,tokyoStationRecords:892,tokyoStationGroups:657,
    fullStationRecords:1600,fullPathParts:3542,tokyoPathParts:1912})
  const all=atlas.lines.flatMap(l=>l.stations),local=all.filter(s=>s[5])
  assert.equal(all.length,atlas.totals.fullStationRecords)
  assert.equal(local.length,atlas.totals.tokyoStationRecords)
  assert.equal(new Set(local.map(s=>s[1])).size,atlas.totals.tokyoStationGroups)
  assert.deepEqual(atlas.unmatchedLocalStations,[])
  assert.equal(line('東京都','12号線大江戸線').stations.length,38)
  assert.equal(line('東京都','荒川線').stations.length,30)
  assert.equal(line('多摩都市モノレール','多摩都市モノレール線').stations.length,19)
  assert.equal(line('高尾登山電鉄','高尾鋼索線').stations.length,2)
  assert.ok(line('京王電鉄','相模原線').stations.some(s=>s[2]==='橋本'&&!s[5]))
  assert.ok(line('東京モノレール','東京モノレール羽田空港線').stations.some(s=>s[2]==='大井競馬場前'&&s[5]))
  assert.ok(line('東日本旅客鉄道','東北新幹線').stations.some(s=>s[2]==='新青森'&&!s[5]))
})
test('Map reference is independent of selectable services and local parts actually exist',()=>{
  assert.deepEqual(inv.totals,atlas.totals)
  const playable=JSON.parse(readFileSync(new URL('../public/data/rail.json',import.meta.url)))
  let vertices=0
  atlas.lines.forEach((r,i)=>{
    assert.equal(inv.lines[i].name,r.name)
    for(const c of inv.lines[i].simulatorRelatedServiceCodes)assert.ok(Object.hasOwn(playable,c))
    assert.ok(r.tokyo.length>0)
    for(const part of [...r.paths,...r.tokyo]){
      if(typeof part==='number'){assert.ok(Number.isInteger(part)&&part>=0&&part<r.paths.length);continue}
      assert.ok(part.length>=4&&part.length%2===0&&part.every(Number.isInteger))
      const pts=decodePath(part,atlas.scale);assert.ok(pts.every(pt=>pt.every(Number.isFinite)))
      vertices+=pts.length
    }
  })
  assert.ok(vertices>30000)
  const crosswalk=JSON.parse(readFileSync(new URL('../scripts/lines/atlas-crosswalk.json',import.meta.url)))
  for(const r of inv.lines)assert.deepEqual(r.simulatorRelatedServiceCodes,crosswalk[r.operator]?.[r.name]??[])
  assert.equal(inv.lines.filter(r=>r.simulatorRelatedServiceCodes.length).length,44) // p61: +小田原線 OH, 京王線 KO, 京成本線 KS (was 41)
  assert.equal(inv.lines.filter(r=>!r.simulatorRelatedServiceCodes.length).length,32)
  assert.ok(inv.lines.some(l=>l.operator==='京王電鉄'&&!l.simulatorRelatedServiceCodes.length))
})
test('Unrelated geographic parts start independent subpaths, with correct local metre axes',()=>{
  const ops=[]
  const original=globalThis.Path2D
  globalThis.Path2D=class{moveTo(x,y){ops.push(['M',x,y])}lineTo(x,y){ops.push(['L',x,y])}}
  try{
    pathLayer([[[1,2],[3,4]],[[8,9],[7,6]]])
    assert.deepEqual(ops,[['M',1,2],['L',3,4],['M',8,9],['L',7,6]])
    assert.ok(project(139.76,35.68)[0]>900&&project(139.76,35.68)[0]<910)
    assert.ok(project(139.75,35.69)[1]<-1000)
    assert.deepEqual(decodePath([139750000,35680000,10000,0],1e6),[project(139.75,35.68),project(139.76,35.68)])
  }finally{if(original)globalThis.Path2D=original;else delete globalThis.Path2D}
})
