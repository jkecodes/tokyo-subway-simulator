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
