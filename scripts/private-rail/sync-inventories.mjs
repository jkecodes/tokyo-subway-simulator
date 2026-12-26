// Re-index the existing, source-attributed OSM/MLIT assets after adding private
// services. No new survey, no inferred interchanges, and no new source imagery.
// From repository root: node scripts/private-rail/sync-inventories.mjs
import fs from 'node:fs'
import {stationSurvey} from '../../src/station-access/atlas.ts'
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),write=(p,v,n)=>fs.writeFileSync(p,JSON.stringify(v,null,n)+'\n')
const spec=read('scripts/private-rail/routes.json'),rail=read('public/data/rail.json'),courses=read('public/data/courses.json')
const inventory='public/data/rail-atlas/inventory.json',inv=read(inventory),cross='scripts/lines/atlas-crosswalk.json',cw=read(cross)
const stations=read('public/data/stations/passenger-atlas.json'),cov='docs/stations/coverage.csv'
const rows=fs.readFileSync(cov,'utf8').trimEnd().split('\n').filter(s=>!Object.hasOwn(spec,s.split(',')[0]))
const structures='public/data/track-structures.json',structuresDB=read(structures),cover=read('src/private-rail/cover.json')
for(const [code,v] of Object.entries(spec)){
 const matches=inv.lines.filter(l=>l.operator===v.operator&&l.name===v.line)
 if(matches.length!==1)throw Error('Non-unique formal line: '+code)
 const mapped=cw[v.operator]??={};mapped[v.line]=[...new Set([...(mapped[v.line]??[]),code])]
 matches[0].simulatorRelatedServiceCodes=mapped[v.line]
 const [fw,bw]=courses[code].map(c=>new Map(c.stops.map(s=>[s.i,s])))
 rail[code].stops.forEach((s,i)=>{
   const a=fw.get(i),b=bw.get(i),survey=stationSurvey(s,stations),ne=survey?.exits.length??0,np=survey?.platforms.length??0
   rows.push([code,i,s.code,s.name,ne,np,a.layout,b.layout,a.src,b.src,ne||np?'partial':'unresolved'].join(','))
 })
 // A route import-cover.py has not sampled yet is one explicit unknown run, never an open-surface claim.
 const end=courses[code][0].stops.at(-1).d,forward=cover.routes[code]??[[0,'unknown']]
 if(courses[code][1].stops.at(-1).d!==end||forward[0][0]!==0||forward.at(-1)[0]>=end)throw Error('Asymmetric private route or invalid span '+code)
 const reverse=forward.map(([,kind],i)=>[Math.round((end-(forward[i+1]?.[0]??end))*100)/100,kind]).reverse()
 structuresDB.routes[code]=[forward,reverse]
}
structuresDB.privateRailOverlay={routes:Object.keys(spec),unsampled:Object.keys(spec).filter(c=>!cover.routes[c]),source:cover.source,license:cover.license,sha256:cover.sha256,...(cover.later?{later:cover.later}:{}),...(cover.reviewed?{reviewed:cover.reviewed}:{}),note:'Same source centreline both directions, mirrored segment order. No identity with GSI or independently surveyed reverse tracks.'}
write(inventory,inv,2);write(structures,structuresDB);fs.writeFileSync(cov,rows.join('\n')+'\n')
// Preserve the compact, one-operator-per-row format.
fs.writeFileSync(cross,'{\n'+Object.entries(cw).map(([k,v])=>'  '+JSON.stringify(k)+':'+JSON.stringify(v)).join(',\n')+'\n}\n')
console.log('Formal records with a related ride:',inv.lines.filter(l=>l.simulatorRelatedServiceCodes.length).length,'/',inv.lines.length,'; route-stop rows',rows.length-1)
