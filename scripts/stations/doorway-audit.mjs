// Headless audit of every doorway of every free-walk station area (p58; area/vestibule.ts, p57).
//
// Builds the area the game builds at every generic complex, from every arrival the game can produce (each course that
// stops there, both directions: the complex is ComplexControl's, its exits turned to their street data, and the area
// gets its public-passage doorway where the world gives one), then records for each doorway what it shows beyond its
// door line (a lit vestibule with its depth and turn, a 1.2 m recess, or closed stainless leaves), what stopped the
// fuller treatment, and what rays from the walker's eye through the opening meet: a near-black surface (the pre-p57
// door panel 0x242a30, or relative luminance below DARK) or nothing at all (the void) within reach.
// Geometry and colours only, no renderer: nothing here is a claim about rendered pixels (未實測 in a browser).
//
//   node scripts/stations/doorway-audit.mjs                 all builds, writes docs/qa/doorway-audit.{json,md}
//   node scripts/stations/doorway-audit.mjs --shard 0/2 --out /tmp/a0.json    one shard of the builds (JSON only)
//   node scripts/stations/doorway-audit.mjs --merge /tmp/a0.json /tmp/a1.json  merge shards, write the docs
//   --filter 銀座,大手町    only these stations;  --limit N   only the first N builds
// Run with --expose-gc to collect between builds (memory stays flat; it is also fine without).
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'

const arg=(k,d)=>{const i=process.argv.indexOf(k);return i<0?d:process.argv[i+1]}
const root=new URL('../../',import.meta.url)
const DOC=new URL('docs/qa/doorway-audit.md',root),JSON_OUT=new URL('docs/qa/doorway-audit.json',root)
if(process.argv.includes('--merge')){
  const files=process.argv.slice(process.argv.indexOf('--merge')+1).filter(f=>!f.startsWith('--'))
  const parts=files.map(f=>JSON.parse(readFileSync(f,'utf8')))
  await import('./clearance-lib.mjs')
  write(merge(parts,await inPlay()))
  process.exit(0)
}

const L=await import('./clearance-lib.mjs')
const {DARK,RAYS,pieces,through}=await import('./doorway-audit-lib.mjs')
globalThis.fetch=async p=>{try{return new Response(readFileSync(new URL('public'+p,root)))}catch{return new Response('',{status:404})}}
const {ComplexControl}=await import('../../src/station-access/complex-control.ts')
const {handBuilt}=await import('../../src/station-access/complex-plan.ts')
const {buildArea}=await import('../../src/station-access/area/plan.ts')
const {AreaView}=await import('../../src/station-access/area/view.ts')
const {passageStart}=await import('../../src/station-access/walker.ts')
const {areaCommerceStations}=await import('../../src/commerce/registry.ts')
const {shopEntrance}=await import('../../src/station-access/complex-control.ts')
const {baseCode}=await import('../../src/through.ts')
// three.js warns once per material built without a map (the headless canvas has none): not a finding.
const warn=console.warn;console.warn=(...a)=>{if(!String(a[0]).startsWith('THREE.Material'))warn(...a)}
const net=L.network

/** Every arrival the game can produce at a generic complex: each course stopping there, by station. */
const builds=[]
{
  const seen=new Set(),only=arg('--filter')?.split(',')
  for(const course of L.courses)for(const st of course.stations){
    const name=st.stop.name;if(handBuilt.has(name)||only&&!only.includes(name))continue
    const k=name+'|'+course.line.code+'|'+course.dir;if(seen.has(k))continue;seen.add(k)
    builds.push({station:name,stop:st.stop.code,line:course.line.code,dir:course.dir,course,st})
  }
  builds.sort((a,b)=>a.station.localeCompare(b.station,'ja')||a.line.localeCompare(b.line)||b.dir-a.dir)
}
const [si,sn]=(arg('--shard','0/1')).split('/').map(Number)
const mine=builds.filter((_,i)=>i%sn===si).slice(0,Number(arg('--limit',Infinity)))

const ctl=new ComplexControl(),plans=new Map(),rows=[],failed=[],t0=performance.now()
let peak=0,views=0
for(const [i,b] of mine.entries()){
  const t1=performance.now()
  let row
  try{
    await ctl.prepare(net,b.course,b.st)
    for(let k=0;k<2400&&!ctl.settled;k++)await new Promise(r=>setTimeout(r,25))
    if(!ctl.settled)throw Error('complex did not settle')
    const c=ctl.complex,face=ctl.originFace
    // The world's call (RailWorld.areaFor): the public-passage doorway off the arriving line's unpaid concourse where
    // its platform walk starts from a public passage hub (walker.ts passageStart).
    // p69: and at 新宿 (areaCommerceStations) a doorway into its commerce site off each commerce line's unpaid concourse,
    // whichever line arrives (RailWorld.areaShops).
    const passage=passageStart(b.station,baseCode(b.line))?face?.line:undefined
    const shops=!passage&&areaCommerceStations.has(b.station)?[...new Set(c.plan.faces.map(f=>f.line))].filter(l=>shopEntrance(net,c,l)):[]
    const plan=buildArea(c,{passage,shops})
    const slabs=plan.runs.filter(r=>r.kind==='platform').map(r=>{const f=c.face(r.role.platform[0]);return f&&[f.ax,f.az,f.side]})
    const key=createHash('sha1').update(JSON.stringify([plan,slabs])).digest('hex').slice(0,12)
    row={station:b.station,stop:b.stop,line:b.line,dir:b.dir,face:face?.id,plan:key}
    if(!plans.has(key)){
      const signs={...ComplexControl.areaSigns(net,c),code:()=>'G'},view=new AreaView(plan,c,signs);views++
      try{
        const all=pieces(view.scene)
        let panels=0;view.scene.traverse(o=>{if(o.userData?.color===0x242a30)panels++})
        const top=face&&plan.stairTops[face.id]
        const doors=plan.portals.map(p=>{
          const v=view.vestibules[p.id],r=through(all,p)
          return {id:p.id,zone:p.zone,from:p.line,to:p.toLine,pair:p.to,x:+p.x.toFixed(1),y:+p.y.toFixed(1),z:+p.z.toFixed(1),
            kind:v.kind,depth:v.depth,turn:v.turn,half:v.half,...v.limit?{limit:v.limit}:{},
            fromStair:top?Math.round(Math.hypot(p.x-top.x,p.z-top.z)):undefined,
            ...r.dark?{dark:r.dark}:{},...r.void?{void:r.void}:{},min:r.min,minWhat:r.minWhat,...r.worst?{worst:r.worst}:{}}
        })
        plans.set(key,{station:b.station,first:b.stop+' '+b.line+(b.dir>0?'+':'-'),panels,vestibules:view.vestibules.length,doors})
      }finally{view.dispose()}
    }
  }catch(e){failed.push({station:b.station,stop:b.stop,line:b.line,dir:b.dir,error:String(e.message??e).slice(0,200)})}
  if(row)rows.push(row)
  globalThis.gc?.()
  const rss=process.memoryUsage().rss/1e6;peak=Math.max(peak,rss)
  if(i%25===0||i===mine.length-1)console.error(`[${si}/${sn}] ${i+1}/${mine.length} ${b.station} ${b.line}${b.dir>0?'+':'-'} ${((performance.now()-t1)/1000).toFixed(1)} s; ${views} views, rss ${rss|0} MB, ${((performance.now()-t0)/60000).toFixed(1)} min`)
}
ctl.dispose()
const part={shard:`${si}/${sn}`,dark:DARK,rays:RAYS,builds:rows,plans:Object.fromEntries(plans),failed,seconds:Math.round((performance.now()-t0)/1000),peakMB:Math.round(peak),views}
if(arg('--out')){writeFileSync(arg('--out'),JSON.stringify(part));console.error('wrote '+arg('--out'))}
else write(merge([part],await inPlay()))

/** Does the world open the free-walk area on this arrival (RailWorld.areaReady's per-stop tests)? Not where the platform
 * leads to a commerce site, a street portal, the 虎ノ門ヒルズ or 麻布台 walk, or 蔵前 E11's mapped street walk. */
async function inPlay(){
  const {entrance,areaCommerceStations}=await import('../../src/commerce/registry.ts'),{endAt}=await import('../../src/toranomon/walk.ts')
  const {publicEnd}=await import('../../src/azabudai/walk.ts'),{portalAt}=await import('../../src/surface-transfer/corridor.ts')
  return b=>!(portalAt(b.stop,b.dir)||endAt(b.stop,b.line)||publicEnd(b.stop)||entrance(b.stop)&&!areaCommerceStations.has(b.station)||b.stop==='E11'&&b.station==='蔵前')
}

/** Shards into one audit: builds, distinct plans, totals. */
function merge(parts,play){
  const plans={},builds=[],failed=[]
  for(const p of parts){Object.assign(plans,p.plans);builds.push(...p.builds.map(b=>({...b,play:play(b)})));failed.push(...p.failed)}
  builds.sort((a,b)=>a.station.localeCompare(b.station,'ja')||a.line.localeCompare(b.line)||b.dir-a.dir)
  return {dark:parts[0].dark,rays:parts[0].rays,builds,plans,failed,run:{shards:parts.length,seconds:Math.max(...parts.map(p=>p.seconds)),cpuSeconds:parts.reduce((s,p)=>s+p.seconds,0),peakMB:Math.max(...parts.map(p=>p.peakMB)),views:parts.reduce((s,p)=>s+p.views,0)}}
}

/** The JSON (rounded, one row per distinct area plan) and the Markdown summary for QA. */
function write(a){
  // Doorways as rows under one header (about half the size of objects); rays met nothing dark or void unless noted.
  const COLS=['id','zone','from','to','pair','x','y','z','kind','depth','turn','half','limit','fromStair','min','minWhat','dark','void','worst']
  const plans=Object.fromEntries(Object.entries(a.plans).map(([k,p])=>[k,{...p,doors:p.doors.map(d=>COLS.map(c=>c==='limit'?d.limit?d.limit.short+':'+d.limit.by.join('+'):null:c==='dark'||c==='void'?d[c]||0:d[c]??null))}]))
  const body={about:'p58 doorway audit (scripts/stations/doorway-audit.mjs): every doorway of every free-walk station area, per distinct area plan (plans: doors as rows of doorColumns; limit = what stopped the fuller treatment, "depth:" or "turn:" then what stood there); builds lists every arrival and the plan it builds. Headless geometry and colours, 未實測 in a browser.',
    dark:a.dark,rays:a.rays,run:a.run,failed:a.failed,doorColumns:COLS,builds:a.builds.map(b=>[b.station,b.stop,b.line,b.dir,b.face,b.plan,b.play]),buildColumns:['station','stop','line','dir','face','plan','freeWalkInPlay'],plans}
  writeFileSync(JSON_OUT,JSON.stringify(body).replace(/\],\[/g,'],\n['))
  writeFileSync(DOC,report(a))
  console.error(`wrote ${JSON_OUT.pathname} and ${DOC.pathname}`)
}
function report(a){
  const P=a.plans,RAYS=a.rays,DARK=a.dark,keys=Object.keys(P)
  /** A doorway's far side: a line, the public passage, or a way round to an exit (its key is an OSM id: just 'exit'). */
  const to=d=>String(d.to).startsWith('exit:')?'exit':d.to
  const kinds=o=>{const n={passage:0,recess:0,door:0};for(const d of o)n[d.kind]++;return n}
  // Per build (what a player meets on one arrival) and per distinct plan.
  const perBuild={passage:0,recess:0,door:0,all:0},perPlan={passage:0,recess:0,door:0,all:0}
  for(const b of a.builds){const k=kinds(P[b.plan].doors);for(const x in k){perBuild[x]+=k[x];perBuild.all+=k[x]}}
  for(const k of keys){const n=kinds(P[k].doors);for(const x in n){perPlan[x]+=n[x];perPlan.all+=n[x]}}
  // One arrival per station (the first of its list): comparable with p57's count of 1,134 doorways (one area per station).
  const perStation={passage:0,recess:0,door:0,all:0},once=new Set()
  for(const b of a.builds){if(once.has(b.station))continue;once.add(b.station);const k=kinds(P[b.plan].doors);for(const x in k){perStation[x]+=k[x];perStation.all+=k[x]}}
  const bad=[],panels=keys.filter(k=>P[k].panels).map(k=>P[k].station+' '+P[k].first+': '+P[k].panels)
  for(const k of keys)for(const d of P[k].doors)if(d.dark||d.void)bad.push(`${P[k].station} (${P[k].first}) doorway ${d.id} ${d.zone} ${d.from}→${to(d)} ${d.kind}: ${d.worst}`)
  const depthHist={},turnN={left:0,right:0,straight:0},narrow={n:0},why={}
  for(const k of keys)for(const d of P[k].doors){
    if(d.kind!=='door'){depthHist[d.depth]=(depthHist[d.depth]??0)+1;turnN[d.turn>0?'right':d.turn<0?'left':'straight']++;if(d.half<1.6)narrow.n++}
    if(d.limit){const t=`${d.kind==='door'?'closed leaves':d.kind==='recess'?'recess':d.limit.short==='turn'?'straight vestibule (no turn)':'shallower vestibule'} ← ${d.limit.by.join(' + ')}`;why[t]=(why[t]??0)+1}
  }
  // Per station: across every build, its distinct plans' doorways.
  const st=new Map()
  for(const b of a.builds){let s=st.get(b.station);if(!s)st.set(b.station,s={builds:0,plans:new Set(),arrivals:[]});s.builds++;s.plans.add(b.plan);s.arrivals.push(b)}
  const live=new Set(a.builds.filter(b=>b.play).map(b=>b.plan))
  const station=[...st].map(([name,s])=>{
    const ds=[...s.plans].flatMap(k=>P[k].doors.map(d=>({...d,plan:k,play:live.has(k)}))),n=kinds(ds)
    const perArrival=s.arrivals.map(b=>kinds(P[b.plan].doors))
    return {name,builds:s.builds,plans:s.plans.size,doors:ds.length,...n,
      range:[Math.min(...perArrival.map(k=>k.passage+k.recess+k.door)),Math.max(...perArrival.map(k=>k.passage+k.recess+k.door))],
      fall:n.recess+n.door,arrivals:s.arrivals,ds}
  })
  const fb=station.filter(s=>s.fall).sort((x,y)=>y.fall-x.fall||x.name.localeCompare(y.name,'ja'))
  const SPAWNS={'銀座':'area spawns `ginza-free-paid` (paid side), `ginza-free-concourse` (unpaid side)','大手町':'area spawn `otemachi-free-concourse` (I09 +1, unpaid side)'}
  /** A walking hint: the arrival that shows this doorway, and how far it is (straight line) from that line's stair top. */
  const hint=(s,d)=>{
    const b=s.arrivals.find(x=>x.plan===d.plan&&x.play)
    return `ride ${b.line} ${b.stop} dir ${b.dir>0?'+1':'−1'} → alight → W up the stair into the area; doorway ${d.id} (${d.zone==='paid'?'inside':'outside'} the gates, ${d.from}→${to(d)})${d.fromStair!==undefined?` ≈ ${d.fromStair} m from the stair top (straight line)`:''}`
  }
  const lines=[]
  const W=s=>lines.push(s)
  W('# Doorway audit of the free-walk station areas (p58)')
  W('')
  W('Generated by `node scripts/stations/doorway-audit.mjs` (headless: the area scene the game builds, geometry and colours only, no renderer). Every row here is **未實測** in a browser: what the screen shows was not looked at.')
  W('')
  W('What it covers: every generic complex (every station but the hand-built 渋谷 and 神田), from every arrival the game can produce there (each course that stops at it, both directions), as `ComplexControl` builds it (other lines\' courses in, exits turned to their street data) with the public-passage doorway the world adds where the platform walk starts from a passage hub. Each distinct area plan is built once (`AreaView`) and its doorways recorded; arrivals that build the same plan share its rows (`docs/qa/doorway-audit.json`: `builds` → `plans`). A few complexes the game never opens as a free-walk area (commerce entrances, 蔵前 E11, the 虎ノ門ヒルズ / 麻布台 ends; `RailWorld.areaReady`) are audited too.')
  W('')
  const off=a.builds.filter(b=>!b.play)
  W(`Of the arrivals, ${a.builds.length-off.length} open the free-walk area in play; ${off.length} (at ${new Set(off.map(b=>b.station)).size} stations) lead from the platform to a commerce site, a street portal or another mapped walk instead (\`freeWalkInPlay\` false in the JSON): their areas are audited, but no player meets them from that arrival, and the spot-check picks below avoid them.`)
  W('')
  W(`Run: ${a.builds.length} arrivals at ${st.size} stations, ${keys.length} distinct area plans built; ${a.failed.length} arrivals failed to build${a.failed.length?': '+a.failed.map(f=>`${f.station} ${f.line}${f.dir>0?'+':'-'} (${f.error})`).join('; '):''}. ${a.run.shards} process(es), ${(a.run.seconds/60).toFixed(0)} min wall (${(a.run.cpuSeconds/60).toFixed(0)} min summed), peak RSS ${a.run.peakMB} MB per process.`)
  W('')
  W('## Near-black and void')
  W('')
  W(`- Dark door panel (0x242a30, the pre-p57 closed door) in any scene: **${panels.length}**${panels.length?' — '+panels.join('; '):''}.`)
  W(`- Rays through every opening (from ${RAYS.backs.map(b=>b[0]+' m').join(' and ')} before the door line at eye height ${RAYS.eye} m, ${RAYS.across.length} × ${RAYS.up.length} each, ${RAYS.backs.length*RAYS.across.length*RAYS.up.length} per doorway) that meet a near-black surface (relative luminance < ${DARK}) or nothing within ${RAYS.backs.map(b=>b[1]+' m').join(' / ')}: **${bad.length} doorways**${bad.length?':':'.'}`)
  for(const b of bad.slice(0,60))W('  - '+b)
  if(bad.length>60)W(`  - … ${bad.length-60} more in the JSON`)
  if(!bad.length&&!panels.length)W('- So, headlessly: **no doorway of any free-walk area is drawn as a near-black closed panel, and no opening shows the void**, from any arrival. (A textured finish counts by its average colour, a sign plaque as lit; the lighting of the rendered scene is not modelled.)')
  W('')
  W('## Totals per treatment')
  W('')
  const pc=(n,all)=>`${n} (${(100*n/all).toFixed(0)} %)`
  W('| treatment | one arrival per station | every arrival (summed) | per distinct plan |')
  W('|---|---:|---:|---:|')
  W(`| lit vestibule (\`passage\`, 2.2–6 m deep) | ${pc(perStation.passage,perStation.all)} | ${pc(perBuild.passage,perBuild.all)} | ${perPlan.passage} |`)
  W(`| recess (1.2 m, with its sign) | ${pc(perStation.recess,perStation.all)} | ${pc(perBuild.recess,perBuild.all)} | ${perPlan.recess} |`)
  W(`| closed stainless leaves (\`door\`) | ${pc(perStation.door,perStation.all)} | ${pc(perBuild.door,perBuild.all)} | ${perPlan.door} |`)
  W(`| all doorways | ${perStation.all} | ${perBuild.all} | ${perPlan.all} |`)
  W('')
  W(`*One arrival per station* is the first arrival of each station's list (by line code, direction +1 first), one area per station as p57 counted (p57: 1,134 doorways over every generic area as \`complexAt\` builds it, without the street-turned exits or the passage doorway; this run builds the areas as \`ComplexControl\` does in play). Since p66 the complex is laid out in network order whatever line arrives, so arrivals at one station mostly share a plan (${keys.length} plans for ${a.builds.length} arrivals); plans still differ where the arriving course ends at the station (its face is kept) or the world adds a public-passage doorway off the arriving line.`)
  W('')
  W(`Vestibule depths (per distinct plan, recess included): ${Object.entries(depthHist).sort((x,y)=>y[0]-x[0]).map(([d,n])=>`${d} m: ${n}`).join(', ')}. Turns: ${turnN.left} left, ${turnN.right} right, ${turnN.straight} straight; ${narrow.n} at the narrower inside width (1.3 m half-width, walls at the jamb posts).`)
  W('')
  W('Why the fuller treatment did not fit (per distinct plan; `area/vestibule.ts` `limit`): *floor* = another floor of the area in the vestibule\'s height band right behind the door wall, *stair* = a stair or slope there, *slab* = a platform slab with its track beds, *vestibule* = a vestibule laid before this one.')
  W('')
  W('| fallback ← what stood there | doorways |')
  W('|---|---:|')
  for(const [k,n] of Object.entries(why).sort((x,y)=>y[1]-x[1]))W(`| ${k} | ${n} |`)
  W('')
  W(`## Stations with fallbacks (${fb.length} of ${st.size})`)
  W('')
  W('Counted over the station\'s distinct plans (an arrival that builds another plan can move a doorway or change its treatment). `doors/arrival` is the range of doorways one arrival meets.')
  W('')
  W('| station | arrivals | plans | doors/arrival | vestibule | recess | closed | main reason |')
  W('|---|---:|---:|---:|---:|---:|---:|---|')
  for(const s of fb){
    const r={};for(const d of s.ds)if(d.kind!=='passage'&&d.limit)for(const x of d.limit.by)r[x]=(r[x]??0)+1
    W(`| ${s.name} | ${s.builds} | ${s.plans} | ${s.range[0]===s.range[1]?s.range[0]:s.range.join('–')} | ${s.passage} | ${s.recess} | ${s.door} | ${Object.entries(r).sort((x,y)=>y[1]-x[1]).map(([k,n])=>k+' '+n).join(', ')} |`)
  }
  W('')
  W(`Stations whose every doorway is a lit vestibule: ${station.filter(s=>!s.fall&&s.doors).length}; stations with no doorway at all: ${station.filter(s=>!s.doors).length}.`)
  W('')
  W('## Where QA can spot-check (picked from this audit)')
  W('')
  const pick=[],used=new Set(),usedSt=new Set()
  const add=(s,d,why)=>{if(!d||!d.play||used.has(s.name+':'+d.id))return false;used.add(s.name+':'+d.id);usedSt.add(s.name);pick.push({s,d,why});return true}
  for(const s of fb.slice(0,5))add(s,s.ds.find(d=>d.play&&d.kind==='door')??s.ds.find(d=>d.play&&d.kind==='recess'),`most fallbacks (${s.fall} over its ${s.builds} arrivals)`)
  // 銀座 has area spawns: its recess and a closed doorway from the G09 +1 arrival (ginza-free-paid's).
  {const g=station.find(s=>s.name==='銀座'),b=g?.arrivals.find(x=>x.line==='G'&&x.dir>0)
   if(b)for(const k of ['recess','door']){const d=g.ds.find(d=>d.play&&d.plan===b.plan&&d.kind===k);if(d)add(g,d,k==='recess'?'recess at a station with spawns':'closed at a station with spawns')}}
  /** n doorways of a kind, each at another station not picked yet, the stations with the most doorways first. */
  const by=(f,n,why)=>{let k=0;for(const s of [...station].sort((x,y)=>y.doors-x.doors)){if(k>=n)break;if(usedSt.has(s.name))continue;const d=s.ds.find(d=>d.play&&f(d));if(d&&add(s,d,why))k++}}
  by(d=>d.kind==='door'&&d.limit?.by.includes('slab'),2,'closed: platform slab behind')
  by(d=>d.kind==='door'&&d.limit?.by.includes('stair'),2,'closed: stair behind')
  by(d=>d.kind==='door'&&d.limit?.by.includes('vestibule'),2,'closed: another vestibule behind')
  by(d=>d.kind==='recess',3,'recess')
  by(d=>d.kind==='passage'&&d.depth<4.5,2,'shallow vestibule (2.2–3.2 m)')
  by(d=>d.kind==='passage'&&d.turn===0&&d.depth>=4,2,'straight vestibule (no room to turn)')
  by(d=>d.kind==='passage'&&d.turn!==0&&d.depth===6,2,'full vestibule with its turn (reference)')
  W('| station | doorway | treatment | why picked | spawn / walking hint |')
  W('|---|---|---|---|---|')
  for(const {s,d,why} of pick)W(`| ${s.name} | ${d.id} (${d.zone} ${d.from}→${to(d)}) | ${d.kind==='passage'?`vestibule ${d.depth} m, ${d.turn>0?'turns right':d.turn<0?'turns left':'straight'}`:d.kind==='recess'?'recess 1.2 m':'closed leaves'}${d.limit?` (${d.limit.by.join('+')})`:''} | ${why} | ${SPAWNS[s.name]?SPAWNS[s.name]+'; or ':''}${hint(s,d)} |`)
  W('')
  W('The walking hint is a route, not a dev spawn: only 銀座 and 大手町 have area spawns (`docs/qa/dev-spawn.md`). The distance is straight-line in plan from the arriving line\'s platform stair top; the walk itself follows the corridors (and may pass a gate: a doorway outside the gates needs a tap out). Doorways pair up: walking into one arrives at the other, 1.5 m inside it.')
  W('')
  return lines.join('\n')
}
