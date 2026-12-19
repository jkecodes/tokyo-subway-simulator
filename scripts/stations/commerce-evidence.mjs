import {readFileSync} from 'node:fs'
const get=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)))
const {records}=get('../../public/data/station-commerce/verified.json')
const {rows}=get('../../docs/stations/commerce/discovery-ledger.json')
const batches=get('../../docs/stations/commerce/build-batches.json')
const n=process.argv[2]
if(!n){
 const ends=records.flatMap(r=>r.endpoints)
 const groups=new Set(rows.flatMap(r=>r.groupIds))
 console.log(JSON.stringify({surveyedNames:rows.length,atlasGroups:groups.size,verifiedCases:records.length,endpoints:ends.length,coveredGroups:new Set(ends.map(e=>e.groupId)).size,retainedLeads:rows.reduce((s,r)=>s+r.leads.length,0),modelsDeliveredByInventory:0,batches:batches.map(b=>[b.batch,b.recordIds.length])},null,2))
}else{
 const row=rows.find(r=>r.station===n)
 if(!row){console.error('No exact Tokyo N02 station name: '+n);process.exitCode=1}
 else console.log(JSON.stringify({station:row.station,groupIds:row.groupIds,verified:records.filter(r=>row.verifiedRecordIds.includes(r.id)),unverifiedLeads:row.leads},null,2))
}
