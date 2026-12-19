// Station clearance audit report (docs/stations/clearance-audit.md). Headless and geometric:
// furniture against stairs, landings, platform edges, walls, each other and the walkway; station
// structure against the train envelope and the terrain; guided walks and the in-station walker
// against the boxes drawn in their way. No renderer, no pixels.
//   node scripts/stations/audit-clearance.mjs [--all] [--json out.json] [--tracks] [--only platforms,walks,access]
import {writeFileSync} from 'node:fs'
const L=await import('./clearance-lib.mjs')
const args=process.argv.slice(2),flag=k=>args.includes(k),value=k=>{const i=args.indexOf(k);return i>=0?args[i+1]:undefined}
const only=new Set((value('--only')??'platforms,walks,access').split(','))
const silence=console.warn;console.warn=()=>{} // three.js material warnings from headless textures
const t0=Date.now(),out={limits:L.LIMITS,findings:[]},counts={}
if(only.has('platforms')){const r=L.auditPlatforms({tracks:flag('--tracks')});out.platforms=r.runs;out.solids=r.solids;out.findings.push(...r.findings)}
if(only.has('walks')){const r=await L.auditWalks();out.complexes=r.complexes;out.walks=r.walks;out.findings.push(...r.findings)}
if(only.has('access')){const r=await L.auditAccess();out.access=r.runs;out.findings.push(...r.findings)}
console.warn=silence
for(const f of out.findings){const k=L.known(f);if(k)f.known=k.reason;const c=(k?'known ':'')+f.category;counts[c]=(counts[c]??0)+1}
console.log(`Station clearance audit — ${out.platforms??0} platform faces (${out.solids??0} solids), ${out.walks??0} guided walks in ${out.complexes??0} complexes + Shibuya + Kanda, ${out.access??0} walker concourses; ${((Date.now()-t0)/1000).toFixed(1)} s`)
console.log('Thresholds (m):',Object.entries(L.LIMITS).map(([k,v])=>k+' '+v).join(', '))
console.log('Findings by category:',Object.keys(counts).length?JSON.stringify(counts):'none')
const open=out.findings.filter(f=>!f.known),shown=flag('--all')?out.findings:[...open,...out.findings.filter(f=>f.known)].slice(0,60)
const pad=(s,n)=>String(s).padEnd(n)
if(shown.length){
  console.log('\n'+pad('station',30)+pad('category',13)+pad('object',34)+pad('blocks',36)+'overlap m')
  for(const f of shown)console.log(pad(f.station,30)+pad(f.category,13)+pad(f.object,34)+pad(f.blocks,36)+f.overlap+(f.known?'  [known: '+f.known.split(';')[0].slice(0,70)+']':''))
  if(shown.length<out.findings.length)console.log(`… ${out.findings.length-shown.length} more (--all)`)
}
if(value('--json'))writeFileSync(value('--json'),JSON.stringify(out,null,1))
process.exitCode=open.length?1:0
