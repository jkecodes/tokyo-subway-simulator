// Inventory only: an N02 same-name/proximity group is NOT proof of a shared paid zone.
// Feed changes and unclassified pairs remain visible with source links. Never mutates the network.
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {networkFrom} from '../../src/lines.ts'
import {stationGraph} from '../../src/station-picker/stations.ts'
import {sharedAreas,transferEdges} from '../../src/station-picker/transfer-evidence.ts'
import {throughRoutes} from '../../src/through.ts'
const read=p=>readFileSync(new URL('../../'+p,import.meta.url))
const net=networkFrom(JSON.parse(read('public/data/rail.json')))
const atlas=JSON.parse(gunzipSync(read('public/data/rail-atlas/network.bin')))
const cw=JSON.parse(read('scripts/lines/atlas-crosswalk.json')),graph=stationGraph(net)
const group=new Map(),byName=new Map(),byAtlas=new Map(),pairs=new Map()
const key=(a,b)=>[a,b].sort().join('|')
const push=(m,k,v)=>{if(!m.has(k))m.set(k,new Set());m.get(k).add(v)}
const norm=s=>s.normalize('NFKC').replace(/[ヶケ]/g,'が')
for(const l of atlas.lines){
 for(const code of cw[l.operator]?.[l.name]??[])for(const [,g,name] of l.stations)push(group,code+'/'+norm(name),g)
}
let baseCount=0,occ=0
for(const l of Object.values(net)){
 if(throughRoutes[l.code])continue
 baseCount++
 for(const s of l.stops){
   occ++
   const id=l.code+'/'+s.name
   push(byName,norm(s.name),id);for(const g of group.get(l.code+'/'+norm(s.name))??[])push(byAtlas,g,id)
 }
}
for(const [label,m] of [['spelling',byName],['N02',byAtlas]])for(const members of m.values()){
 const rows=[...members].sort()
 for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++)push(pairs,key(rows[i],rows[j]),label)
}
// Include the reviewed differently named/gated endpoints even when N02 does not group them.
for(const e of transferEdges)push(pairs,key(e.a,e.b),'reviewed-link')
const results=[],counts={}
for(const [pair,signals] of [...pairs].sort(([a],[b])=>a.localeCompare(b,'en'))){
 const [a,b]=pair.split('|'),[ac,an]=a.split('/'),[bc,bn]=b.split('/'),ag=graph.at(ac,an),bg=graph.at(bc,bn)
 const source=sharedAreas.find(g=>g.stops.includes(a)&&g.stops.includes(b))?.source
 const link=graph.linksAt(ag).filter(v=>v.a===bg||v.b===bg)
 const status=ag===bg?'verified-shared':link.some(v=>v.kind==='exit-gates')?'verified-gates':link.length?'verified-public-walk':'unconfirmed / retain separate'
 counts[status]=(counts[status]??0)+1
 const ids=[...(group.get(ac+'/'+norm(an))??[])].filter(i=>group.get(bc+'/'+norm(bn))?.has(i))
 results.push([a,b,[...signals].join('+'),ids.join(';'),status,source??[...new Set(link.map(v=>v.source))].join(';')])
}
const csv=[['stop_a','stop_b','candidate_basis','shared_N02_groups','map_decision','operator_or_passage_source'],...results].map(row=>row.map(cell=>'"'+cell.replaceAll('"','""')+'"').join(',')).join('\n')+'\n'
const path=new URL('../../docs/stations/boarding-area-audit.csv',import.meta.url)
if(process.argv.includes('--check')){
 if(readFileSync(path,'utf8')!==csv)throw Error('Boarding-area audit CSV stale; regenerate with this script.')
}else writeFileSync(path,csv)
console.log(JSON.stringify({journeys:Object.keys(net).length,baseLines:baseCount,baseOccurrences:occ,allOccurrences:Object.values(net).reduce((s,l)=>s+l.stops.length,0),repeatNames:[...byName.values()].filter(s=>s.size>1).length,pairs:results.length,counts},null,2))
