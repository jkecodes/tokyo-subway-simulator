import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {networkFrom} from '../src/lines.ts'
import {privateCoverZones} from '../src/private-rail/cover.ts'
import {isKamataWalk,stationGraph} from '../src/station-picker/stations.ts'
import {sharedAreas,transferEdges} from '../src/station-picker/transfer-evidence.ts'
// p61b: tunnel data and station-picker transfers of the Odakyu Odawara, Keio and Keisei main lines (OH/KO/KS).
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),'utf8'))
const net=networkFrom(read('../public/data/rail.json')),cover=read('../src/private-rail/cover.json')
const zoneAt=(zones,d)=>zones.findLast(z=>z[0]<=d)[1]
test('OH/KO/KS are sampled from a recorded later extract; the first six routes keep their original runs',()=>{
  assert.deepEqual(read('../public/data/track-structures.json').privateRailOverlay.unsampled,[])
  const six=Object.fromEntries(['IN','SW','KA','OT','KM','AP'].map(c=>[c,cover.routes[c]]))
  assert.equal(createHash('sha256').update(JSON.stringify(six)).digest('hex'),'1f1304e6d90973ea33adf3b8919d4142963cf37105797da810c876885616797d')
  assert.deepEqual(cover.reviewed.map(r=>[r.route,r.from,r.to,r.kind]),[['OH',0,60,'tunnel'],['OH',82416,null,'unknown']])
  assert.equal(cover.sha256,'f60c054e175b667128994eea8f0b80d319cd36150d5b5a4610d77062c5a51f8c')
  assert.deepEqual(cover.later.map(x=>x.routes),[['OH','KO','KS']]);assert.match(cover.later[0].sha256,/^[0-9a-f]{64}$/)
})
test('underground platforms are covered and surface ones are not, in both directions',()=>{
  for(const [code,name,want] of [['KO','新宿',1],['OH','新宿',1],['OH','小田原',0],['KS','京成上野',1],['OH','下北沢',1],['KO','調布',1],['KO','京王八王子',1],['KS','成田空港',1],
    ['OH','登戸',0],['KO','府中',0],['KS','町屋',0],['KS','日暮里',0]]){
    const l=net[code],s=l.stops.find(s=>s.name===name)
    // 20 m inside the line at a terminus, where the platform is.
    const d=Math.min(l.length-20,Math.max(20,s.d))
    assert.equal(zoneAt(privateCoverZones(code,l.length,1,[[0,0,80]]),d),want,code+' '+name)
    assert.equal(zoneAt(privateCoverZones(code,l.length,-1,[[0,0,80]]),l.length-d),want,code+' '+name+' reverse')
  }
})
test('main-line transfers follow the operator diagrams',()=>{
  const g=stationGraph(net),kind=(a,an,b,bn=an)=>{const x=g.at(a,an),y=g.at(b,bn);assert.ok(x&&y,a+an+b+bn)
    return x===y?'paid':g.linksAt(x).filter(e=>e.a===y||e.b===y).map(e=>e.kind).join()}
  for(const [a,n,b] of [['C','代々木上原','OH'],['OH','新百合ヶ丘','OT'],['KO','明大前','IN'],['KO','新宿','S']])assert.equal(kind(a,n,b),'paid',n)
  for(const [a,n,b] of [['OH','下北沢','IN'],['KM','京成高砂','KS'],['OH','新宿','KO'],['OH','新宿','J'],['KO','新宿','E'],['OH','厚木','JG'],['KO','分倍河原','JN'],['KS','日暮里','JK'],['KS','成田空港','JF']])
    assert.equal(kind(a,n,b),'exit-gates',n)
  for(const [a,n,b,m] of [['KS','京成上野','JU','上野'],['KS','京成八幡','S','本八幡'],['KS','京成船橋','JB','船橋'],['KO','京王八王子','JC','八王子']])assert.equal(kind(a,n,b,m),'public-street',n)
  // Only 蒲田 ↔ 京急蒲田 has a measured street path and time; the others must not borrow its text or its map line.
  const walks=g.links.filter(e=>e.kind==='public-street');assert.ok(walks.length>8)
  assert.deepEqual(walks.filter(isKamataWalk),g.linksAt(g.at('AP','京急蒲田')).filter(e=>e.kind==='public-street'))
  assert.equal(walks.filter(isKamataWalk).length,1)
  // Keisei's own page warns that JR 津田沼 is about 20 minutes away on foot.
  assert.equal(kind('KS','京成津田沼','JB','津田沼'),'')
  // No boarding area may sit in two shared areas: the graph would keep only the last one.
  const all=sharedAreas.flatMap(a=>a.stops);assert.equal(new Set(all).size,all.length)
  assert.ok(transferEdges.every(e=>e.source.startsWith('https://')))
})
