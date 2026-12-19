import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
const read = file => readFileSync(new URL('../public/data/'+file,import.meta.url))
const {records}=JSON.parse(read('station-commerce/verified.json'))
const lines=JSON.parse(gunzipSync(read('rail-atlas/network.bin'))).lines
const byGroup=new Map(lines.flatMap(l=>l.stations.filter(s=>s[5]).map(s=>[s[1],s[2]])))
const rail=Object.values(JSON.parse(read('rail.json'))).flatMap(l=>l.stops)
const norm=n=>n.normalize('NFKC').replace(/[ケヶ]/g,'ヶ')
test('commerce links preserve exact atlas provenance, ride capability, fare-side and evidence boundaries',()=>{
 assert.equal(byGroup.size,657); assert.equal(new Set(records.map(x=>x.id)).size,records.length)
 for(const r of records){
   assert.ok(r.endpoints.length && r.sources.length && r.sources.every(u=>new URL(u).protocol==='https:'),r.id)
   assert.ok(['public-through','public-passage-spur','direct-endpoints','street-approach','station-facility'].includes(r.relationship),r.id)
   assert.equal(r.implementation,'evidence-only');assert.ok(r.note?.length>10,r.id)
   if(r.relationship==='public-through') assert.ok(new Set(r.endpoints.map(e=>e.groupId)).size>=2,r.id)
   for(const e of r.endpoints){
    assert.equal(byGroup.get(e.groupId),e.station,r.id)
    if(e.rideCode!==null)assert.ok(rail.some(s=>s.code===e.rideCode && norm(s.name)===norm(e.station)),r.id+' '+e.rideCode)
    assert.ok(['inside','outside',null].includes(e.fareSide),r.id)
   }
 }
})
test('commercial public access is not an inferred paid transfer or a continuous 24-hour link',()=>{
 const get=id=>records.find(r=>r.id===id)
 assert.equal(get('sunshine-higashi').publicHours.close,'23:00')
 assert.equal(get('sunshine-ikebukuro').relationship,'street-approach')
 assert.equal(get('shinjuku-subnade').endpoints.find(e=>e.station==='西武新宿').rideCode,null)
 assert.equal(get('solamachi').endpoints.find(e=>e.station==='とうきょうスカイツリー').rideCode,null)
 assert.equal(get('coredo-muromachi-1').endpoints[1].publicCode,'JO20')
 assert.equal(get('coredo-muromachi-1').endpoints[1].rideCode,'JF20')
})

const loadDoc=name=>JSON.parse(readFileSync(new URL('../docs/stations/commerce/'+name+'.json',import.meta.url)))
test('discovery covers all Tokyo atlas group IDs without promoting URL leads',()=>{
 const {rows}=loadDoc('discovery-ledger')
 assert.equal(rows.length,652)
 assert.deepEqual(new Set(rows.map(r=>r.station)),new Set(byGroup.values()))
 const visited=new Set()
 for(const r of rows){
   assert.equal(r.lookup,'searched'); assert.ok(r.leads.length<=2)
   for(const u of r.leads)assert.equal(new URL(u).protocol,'https:')
   for(const g of r.groupIds){assert.equal(byGroup.get(g),r.station);assert.ok(!visited.has(g));visited.add(g)}
   assert.deepEqual([...r.verifiedRecordIds].sort(),records.filter(x=>x.endpoints.some(e=>e.station===r.station)).map(x=>x.id).sort())
 }
 assert.deepEqual(visited,new Set(byGroup.keys()))
})
test('explicit endpoint status and separate mode/gates survive compound stations',()=>{
 for(const e of records.flatMap(r=>r.endpoints)){
   const sameName=rail.some(s=>norm(s.name)===norm(e.station))
   assert.equal(e.rideStatus,e.rideCode?'verified-stop':sameName?'same-name-service-unresolved':'atlas-only-at-baseline')
 }
 const byId=new Map(records.map(r=>[r.id,r]))
 assert.equal(byId.get('forum-tokyo').endpoints.find(e=>e.station==='東京').groupId,'003785')
 assert.equal(byId.get('marunouchi-oazo').endpoints.find(e=>e.station==='東京').groupId,'003766')
 assert.deepEqual(new Set(byId.get('ecute-ueno').endpoints.map(e=>e.fareSide)),new Set(['inside','outside']))
 assert.equal(byId.get('equia-ikebukuro').endpoints[0].rideCode,null)
 assert.equal(byId.get('echika-ikebukuro').endpoints[0].groupId,'003379')
})
test('all evidence rows assigned once; exclusions never manufacture a playable link',()=>{
 const batches=loadDoc('build-batches');const ids=batches.flatMap(x=>x.recordIds)
 assert.equal(ids.length,new Set(ids).size);assert.deepEqual(new Set(ids),new Set(records.map(x=>x.id)))
 const excluded=loadDoc('exclusions')
 for(const row of excluded){assert.ok(!ids.includes(row.id));assert.ok(row.sources?.length);assert.ok(row.status)}
 assert.equal(excluded.find(x=>x.id==='coredo-nihonbashi-closed').status,'temporarily-closed')
})
