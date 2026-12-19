// Network-wide measure (docs/infrastructure/tunnel-cover.md, "Network pass"): tunnel track whose roof
// + 0.3 m stands above the DEM, on the courses as the game loads them (routes.json profiles, every
// cover step and the cover repair). Lists the runs, longest first.
//   node scripts/infrastructure/tunnel-over-ground.mjs [--json]
const silence=console.warn;console.warn=()=>{}
const L=await import('../stations/clearance-lib.mjs')
console.warn=silence
const root=new URL('../../',import.meta.url)
const {overGround,allowed}=await import('./over-ground.mjs')
const G0=await import(new URL('src/infrastructure/ground.ts',root).href)
const {proportions}=await import(new URL('src/scene/way.ts',root).href)
const runs=overGround(L.courses,G0.terrain,c=>proportions(c).roof)
const km=runs.reduce((a,r)=>a+r.length,0)/1000
if(process.argv.includes('--json'))console.log(JSON.stringify(runs))
else{
  console.log(`tunnel track with roof + 0.3 m above the DEM: ${km.toFixed(2)} km in ${runs.length} runs`)
  for(const r of [...runs].sort((p,q)=>q.length-p.length))console.log(`  ${r.course} ${r.from}-${r.to} ${r.length} m max ${r.max.toFixed(1)} m ${r.near}${allowed(r)?' (allowed)':''}`)
}
