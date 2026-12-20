import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'

// Generic station complexes: real exits, surfacing, and transfers (docs/stations/exits-system.md).
// Built headless from the game's own data; no canvas pixels are read.
globalThis.location??={search:'',href:'http://localhost/'}
globalThis.navigator??={languages:['ja'],language:'ja'}
const context=()=>new Proxy({},{get(t,k){if(k in t)return t[k];if(k==='measureText')return s=>({width:String(s).length*10});return ()=>{}},set(t,k,v){t[k]=v;return true}})
globalThis.document??={createElement:()=>({width:256,height:256,style:{},getContext:context}),documentElement:{lang:'ja'}}
const {networkFrom}=await import('../src/lines.ts')
const {Course}=await import('../src/course.ts')
const {Ground}=await import('../src/infrastructure/ground.ts')
const {stationSurvey}=await import('../src/station-access/atlas.ts')
const {complexPlan,coursesAt,handBuilt,sourcedRoutes,lineOf}=await import('../src/station-access/complex-plan.ts')
const {Complex,ComplexWalk,staysBelow,unverified}=await import('../src/station-access/complex.ts')
const S=await import('../src/station-access/exit-street.ts')
const {ExitStreetView}=await import('../src/station-access/exit-street-view.ts')
const {GuidedView}=await import('../src/station-access/guided-view.ts')
const {ComplexTrip}=await import('../src/station-access/complex-trip.ts')
const {unpackCells}=await import('../src/shibuya/footways.ts')

const pub=p=>readFileSync(new URL('../public/data/'+p,import.meta.url))
const net=networkFrom(JSON.parse(pub('rail.json'))),tracks=JSON.parse(pub('courses.json'))
const dem=(()=>{const b=gunzipSync(pub('infrastructure/ground.bin'));return new Ground(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength))})()
const atlas=JSON.parse(pub('stations/passenger-atlas.json'))
const cityRaw=(()=>{const b=gunzipSync(pub('city13.bin'));return new Int16Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength))})()
const urbanIndex=JSON.parse(pub('urban/index.json')),packCache=new Map()
const pack=id=>{if(!packCache.has(id))packCache.set(id,JSON.parse(gunzipSync(pub('urban/'+id+'.bin'))));return packCache.get(id)}
const courses=Object.keys(tracks).flatMap(code=>[1,-1].map(dir=>new Course(net[code],dir,tracks)))
const byKey=new Map(courses.map(c=>[c.line.code+c.dir,c]))
const ground=S.groundOf((x,z)=>dem.at(x,z),0)
const tracksIndex=new S.TrackIndex(courses)
const names=[...new Set(Object.values(net).flatMap(l=>l.stops.map(s=>s.name)))].filter(n=>!handBuilt.has(n))
function complexAt(name){
  const stop=Object.values(net).flatMap(l=>l.stops).find(s=>s.name===name),centre={x:stop.x,y:stop.y}
  const list=coursesAt(net,name,centre,(c,d)=>byKey.get(c+d))
  if(!list.length)return
  const plan=complexPlan({name,centre,courses:list,origin:list[0],survey:stationSurvey({name,x:centre.x,y:centre.y},atlas),ground:(x,z)=>dem.at(x,z)})
  return new Complex(plan)
}
const complexes=names.map(complexAt).filter(Boolean)
const walkAll=w=>{let taps=0;for(let i=0;i<30&&!w.end;i++){w.move(99999);if(!w.end&&w.atReader!==undefined){assert.equal(w.tap(),true);taps++}}return taps}
const close=(a,b,tol=1e-6)=>Math.abs(a-b)<=tol

test('every station with a course has a complex, and most have real exits',()=>{
  assert.ok(complexes.length>=400,`${complexes.length} complexes`)
  const withExits=complexes.filter(c=>c.plan.exits.length)
  assert.ok(withExits.length>=250,`${withExits.length} complexes with mapped exits`)
  for(const c of complexes)for(const [a,b] of c.net.edges){
    const p=c.net.nodes[a],q=c.net.nodes[b]
    assert.ok(Math.hypot(p[0]-q[0],p[1]-q[1],(p[2]-q[2])*4)>=.3,`${c.plan.station} ${a}–${b} has no length`)
  }
})

test('every exit route ends exactly at its real exit position, from the concourse (no gate) and from a platform (one gate)',()=>{
  let n=0
  for(const c of complexes)for(const f of c.plan.faces)for(const e of c.plan.exits){
    for(const from of ['U:'+f.line,'P:'+f.id]){
      const w=new ComplexWalk(c,from,'E:'+e.key),crossed=[];w.onCross=x=>crossed.push(x)
      const taps=walkAll(w)
      assert.ok(w.end,`${c.plan.station} ${from}→${e.label}`)
      const p=w.sample()
      assert.ok(close(p.x,e.x)&&close(p.z,e.z),`${c.plan.station} ${e.label} ends at (${p.x.toFixed(2)},${p.z.toFixed(2)}) not (${e.x.toFixed(2)},${e.z.toFixed(2)})`)
      // A street exit comes up to street level. One that stays below (underground mall, another
      // station's concourse) ends on the concourse its corridor leaves from: the nearest line's,
      // which is not necessarily the line the walk started on (新橋: JR → the Ginza line's B1 mall).
      assert.equal(p.y,staysBelow(e)?c.concourse.get(c.exitLine.get(e.key))*4:0,'street exits come up to street level')
      if(e.connects==='underground_mall'&&[...c.concourse.values()].some(v=>v<0))assert.ok(p.y<0,`${c.plan.station} ${e.label} underground mall below ground`)
      assert.equal(w.paid,false)
      assert.equal(taps,from.startsWith('P:')?1:0);assert.deepEqual(crossed,from.startsWith('P:')?[false]:[])
      n++
    }
  }
  assert.ok(n>4000,`${n} exit routes`)
})

test('every transfer joins two platforms end to end, crossing readers exactly as paid/unpaid requires',()=>{
  let pairs=0,paid=0
  for(const c of complexes)for(const a of c.plan.faces)for(const b of c.plan.faces){
    if(a.line===b.line)continue
    const w=new ComplexWalk(c,'P:'+a.id,'P:'+b.id),crossed=[];w.onCross=x=>crossed.push(x)
    assert.equal(w.path[0],'P:'+a.id);assert.equal(w.path.at(-1),'P:'+b.id)
    for(let i=1;i<w.path.length;i++)assert.ok(c.graph.get(w.path[i-1]).some(e=>e.to===w.path[i]),`${c.plan.station} ${w.path[i-1]}→${w.path[i]}`)
    // No reader is passed without a tap: walking up to it stops there.
    w.move(99999);if(w.readers.length){assert.ok(close(w.distance,w.readers[0],.1));w.move(5);assert.ok(w.distance<w.readers[0])}
    const taps=walkAll(w)
    assert.ok(w.end&&w.paid,`${c.plan.station} ${a.id}→${b.id} ends inside the gates`)
    const link=c.linkFor(a.id,b.id)
    if(link?.paid){assert.equal(w.readers.length,0,`${c.plan.station} ${a.id}→${b.id} is a paid connection`);paid++}
    else{assert.equal(w.readers.length,2);assert.deepEqual(crossed,[false,true],'out through one gate, in through the other');assert.equal(taps,2)
      assert.ok(w.path.includes('G:'+a.line)&&w.path.includes('G:'+b.line),'each line’s own gate')}
    const end=w.sample(),f=c.face(b.id);assert.ok(close(end.x,f.x)&&close(end.z,f.z)&&end.y===f.floor*4)
    pairs++
  }
  assert.ok(pairs>=300,`${pairs} transfers`);assert.ok(paid>=10,`${paid} paid`)
})
test('sourced complexes: cross-platform at Omotesando, stacked levels at Akasaka-mitsuke, the shared island at Kudanshita',()=>{
  const get=n=>complexes.find(c=>c.plan.station===n)
  const om=get('表参道'),ak=get('赤坂見附'),ku=get('九段下')
  for(const [c,a,b] of [[om,'G-','Z-'],[om,'G+','Z+'],[ak,'G-','M-'],[ak,'G+','M+'],[ku,'Z+','S-']]){
    const w=new ComplexWalk(c,'P:'+a,'P:'+b)
    assert.deepEqual(w.path,['P:'+a,'P:'+b],`${c.plan.station} ${a}→${b} straight across the platform`)
    assert.equal(w.readers.length,0);assert.ok(w.length<20,`${c.plan.station} ${a}→${b} ${w.length.toFixed(1)} m`)
    assert.equal(c.linkFor(a,b).kind,'cross');assert.equal(c.linkFor(a,b).schematic,false)
  }
  // Opposite directions at Akasaka-mitsuke: B1 ↔ B2 by stairs, still inside the gates.
  const down=new ComplexWalk(ak,'P:G-','P:M+')
  assert.equal(down.readers.length,0);assert.equal(ak.face('G-').floor-ak.face('M+').floor,1)
  assert.ok(down.path.some(n=>n.startsWith('Y:')),'via the stairs between levels')
  // Omotesando: the other island is reached through the shared paid concourse, not a gate.
  assert.equal(new ComplexWalk(om,'P:G-','P:Z+').readers.length,0)
  // The other pairs come from the transfer survey (transfers.csv), not from the layout routes:
  // 表参道 G↔C is a Metro in-gate change; 九段下 has one 3-line common gate since 2020-03-14,
  // so Z↔S in the other directions is paid too. Both are surveyed, not schematic.
  for(const [c,a,b] of [[om,'G-','C+'],[ku,'Z+','S+'],[ku,'T+','Z-']]){
    const l=c.linkFor(a,b);assert.ok(l&&l.paid&&!l.schematic&&l.kind==='concourse',`${c.plan.station} ${a}→${b} surveyed paid`)
    assert.equal(new ComplexWalk(c,'P:'+a,'P:'+b).readers.length,0)
  }
  // The survey refines the sourced routes and does not contradict them (a contradiction would show as low confidence).
  for(const [name,r] of Object.entries(sourcedRoutes))for(const p of r.pairs){
    const l=get(name).linkFor(p.a,p.b);assert.equal(l.confidence,r.confidence,`${name} ${p.a}–${p.b}`);assert.ok(!/transfers\.csv says/.test(l.summary))
  }
  for(const [name,r] of Object.entries(sourcedRoutes)){
    const c=get(name)
    for(const p of r.pairs)assert.ok(c.face(p.a)&&c.face(p.b),`${name} serves ${p.a} and ${p.b}`)
  }
})

test('the transfer survey decides paid/unpaid over the schematic default, and low-confidence rows are labelled',()=>{
  const get=n=>complexes.find(c=>c.plan.station===n)
  // 新橋 銀座線↔浅草線: Metro↔Toei out-of-gate (Tokyo Metro's IC list, high): two gates, but not schematic.
  const sb=get('新橋'),ga=sb.linkFor('G-','A+')
  assert.ok(ga&&ga.paid===false&&ga.schematic===false&&ga.confidence==='high')
  const w=new ComplexWalk(sb,'P:G-','P:A+');assert.equal(w.readers.length,2);assert.ok(w.path.includes('G:G')&&w.path.includes('G:A'))
  // JR lines share one paid area (rule row, medium): 山手線 ↔ 京浜東北線 stays inside the gates.
  const jr=sb.linkFor('J+','JK+')??sb.linkFor('J+','JK-');assert.ok(jr?.paid,'JR↔JR paid')
  // Every face pair the survey covers gets the survey's call; low-confidence ones are flagged for the HUD.
  let surveyed=0,low=0
  for(const c of complexes)for(const l of c.plan.links){if(!l.source.includes('docs/stations/layouts'))surveyed++;if(unverified(l))low++}
  assert.ok(surveyed>=150,`${surveyed} surveyed links`);assert.ok(low>0)
  // 神保町 三田線↔新宿線 is the same-operator rule (assumed, low): paid, but flagged unverified.
  const jb=get('神保町').plan.links.find(l=>l.a[0]!==l.b[0]&&/^[IS][+-]$/.test(l.a)&&/^[IS][+-]$/.test(l.b))
  assert.ok(jb&&jb.paid&&jb.confidence==='low'&&unverified(jb))
})

function streetFor(c,e){
  const keys=S.cellsNear(e.x,e.z,260),packs=new Set()
  for(const k of keys)for(const [id,list] of Object.entries(urbanIndex.packs))if(list.includes(k))packs.add(id)
  let ways=[],buildings=[],data='none'
  if(packs.size){const cells=Object.assign({},...[...packs].map(pack));({ways,buildings}=unpackCells(cells,keys));if(ways.length)data='urban'}
  if(!ways.length){ways=S.cityStreets(cityRaw,e.x,e.z,260);data=ways.length?'basemap':'none'}
  const rises=q=>!staysBelow(q)&&(c.net.nodes['F:'+q.key]?.[2]??0)<0
  return S.exitStreet({exit:e,others:c.plan.exits,ways,buildings,data,tracks:tracksIndex,ground,inward:q=>c.inward.get(q.key),rises})
}
/** Independent of placeHeadhouse: every course sample within reach, against the outline. */
function envelopeHits(ring,bottom,top){
  if(!ring.length)return []
  const cx=ring.reduce((s,p)=>s+p[0],0)/ring.length,cz=ring.reduce((s,p)=>s+p[1],0)/ring.length,hits=[]
  for(const c of courses){
    const half=c.line.train.width/2+.3,h=c.line.train.height
    for(const st of c.stations){
      if(Math.hypot(st.stop.x-cx,st.stop.y-cz)>3000)continue
      for(let d=Math.max(0,st.d-1600);d<=Math.min(c.length,st.d+1600);d+=1){
        const f=c.frame(d);if(Math.hypot(f.x-cx,f.z-cz)>30)continue
        if(f.y+h<bottom||f.y>top)continue
        if(S.ringDistance([f.x,f.z],ring)<half)hits.push(`${c.line.code}${c.dir} d=${d}`)
      }
      break
    }
  }
  return hits
}
test('no exit headhouse stands in a train envelope, at any station',()=>{
  const bad=[],kinds={}
  for(const c of complexes)for(const e of c.plan.exits){
    if(staysBelow(e))continue
    const rises=!staysBelow(e)&&c.net.nodes['F:'+e.key][2]<0
    const h=S.placeHeadhouse(e,c.inward.get(e.key),rises,[],tracksIndex,ground)
    kinds[h.kind]=(kinds[h.kind]??0)+1
    if(h.kind==='none')continue
    assert.ok(h.bottom<h.top);assert.ok(Math.abs(h.ux*h.ux+h.uz*h.uz-1)<1e-9)
    const hits=envelopeHits(h.ring,h.bottom,h.top)
    if(hits.length)bad.push(`${c.plan.station} ${e.label}: ${hits.slice(0,2).join(', ')}`)
  }
  assert.deepEqual(bad.slice(0,10),[],`${bad.length} headhouses in an envelope`)
  assert.ok((kinds.procedural??0)>1500,JSON.stringify(kinds))
})

test('surfacing: the player stands on the drawn terrain just outside the exit, facing out, at sampled stations',()=>{
  const sample=['表参道','赤坂見附','九段下','蔵前','銀座','大手町','新宿','池袋','上野','押上','中野','二子玉川']
  let n=0,urban=0,mapped=0
  for(const name of sample){
    const c=complexes.find(x=>x.plan.station===name);if(!c)continue
    for(const e of c.plan.exits.filter(e=>!staysBelow(e)).slice(0,4)){
      const m=streetFor(c,e),view=new ExitStreetView(m,ground,q=>({title:q.label,sub:name}))
      const eye=view.eye(0),mesh=S.meshHeight(view.grid,eye.x,eye.z)
      assert.ok(mesh!==null,`${name} ${e.label}: terrain under the spawn`)
      assert.ok(Math.abs(eye.y-1.64-mesh)<.03,`${name} ${e.label}: eye ${eye.y.toFixed(2)} over mesh ${mesh.toFixed(2)} (not under, not floating)`)
      assert.ok(Math.abs(eye.y-1.64-dem.at(eye.x,eye.z))<.03,'on the GSI DEM')
      assert.ok(close(Math.hypot(eye.x-e.x,eye.z-e.z),S.SPAWN_OUT,1e-6),'just outside the real exit')
      // Facing out: the first stretch of the walk leads away from the exit, opposite the stair.
      const a=view.walk.sample(0),b=view.walk.sample(1)
      assert.ok(((b.x-a.x)*-m.house.ux+(b.z-a.z)*-m.house.uz)>.99,`${name} ${e.label} faces out`)
      if(m.house.ring.length)assert.ok(!S.inside([eye.x,eye.z],m.house.ring),'not inside the headhouse walls')
      if(m.target){const end=view.walk.sample(view.walk.length);assert.ok(close(end.x,m.target.spawn[0],1e-6)&&close(end.z,m.target.spawn[1],1e-6));assert.ok(S.meshHeight(view.grid,end.x,end.z)!==null)}
      urban+=m.data==='urban';mapped+=m.mapped;n++
      view.dispose()
    }
  }
  assert.ok(n>=30,`${n} exits surfaced`);assert.ok(mapped>=n*.6,`${mapped}/${n} on mapped footways`);assert.ok(urban>=1,'some on urban packs')
})

test('a full exit trip: concourse → exit → street → another exit → back to the concourse',()=>{
  const c=complexes.find(x=>x.plan.station==='表参道'),f=c.plan.faces[0]
  const sign={ja:'',en:'',accent:'#888'}
  const ctx={onCross(){},label:()=>sign,gate:()=>sign,exitLabel:e=>({title:e.label,sub:''}),ground}
  let trip
  for(const e of c.plan.exits.filter(e=>e.connects==='street')){
    trip=new ComplexTrip(c,'U:'+f.line,{kind:'exit',exit:e.key},ctx);trip.model=streetFor(c,e)
    if(trip.model.target)break
    trip.dispose()
  }
  assert.ok(trip.model.target,'some Omotesando exit reaches another by mapped footway')
  assert.equal(trip.toStreet(),false,'not before the top of the exit')
  walkAll(trip.inside.walk);assert.equal(trip.toStreet(),true);assert.equal(trip.phase,'street')
  trip.move(99999);assert.equal(trip.reenter(),true);assert.equal(trip.phase,'return')
  assert.equal(trip.back.walk.path.at(-1),'U:'+f.line)
  walkAll(trip.back.walk);assert.ok(trip.home,'back at the unpaid concourse, unpaid')
  assert.ok(trip.inside instanceof GuidedView)
  trip.dispose()
})

test('Musashi-Kosugi east JR access descends to 1F and preserves the JR/Tokyu paid boundary',async()=>{
  const {stationStairSpec}=await import('../src/station-access/geometry.ts')
  const c=complexAt('武蔵小杉')
  const e=c.plan.exits.find(e=>e.osm===9903823696)
  assert.ok(e?.label.startsWith('New South Gate')&&e.connects==='street')
  for(const f of c.plan.faces){
    if(f.line==='JN')assert.deepEqual([f.floor,f.concourse],[0,1])
    if(['TQ','MG'].includes(f.line))assert.deepEqual([f.floor,f.concourse],[1,0])
  }
  for(const code of ['JS','JO'])for(const dir of [1,-1]){
    const course=byKey.get(code+dir),st=course.stations.find(p=>p.stop.name==='武蔵小杉')
    const stair=stationStairSpec(course,st)
    assert.ok(stair.rise<0&&stair.stepRise<0&&stair.run>0)
    const face=c.plan.faces.find(p=>p.code===code&&p.dir===dir)
    assert.equal(face.floor,1);assert.equal(face.concourse,0)
    assert.equal(new ComplexWalk(c,'U:'+code,'E:'+e.key).readers.length,0)
    for(const [line,count] of [['JN',0],['TQ',2],['MG',2]])for(const dest of c.plan.faces.filter(p=>p.line===line)){
      const w=new ComplexWalk(c,'K:'+code,'P:'+dest.id),crosses=[];w.onCross=enter=>crosses.push(enter)
      assert.equal(w.paid,true)
      assert.equal(w.readers.length,count)
      assert.equal(walkAll(w),count)
      assert.deepEqual(crosses,count?[false,true]:[])
      assert.ok(w.end&&w.paid)
    }
  }
})

test('each line offers only exits near its own concourse (no 600 m schematic corridors), never none',async()=>{
 const {EXIT_REACH}=await import('../src/station-access/complex.ts')
 let before=0,after=0,far=0,worst=0
 for(const name of ['新宿','東京','池袋','大手町','上野','秋葉原','新橋','飯田橋']){
  const c=complexAt(name);if(!c)continue
  for(const line of c.lines){
   const u=c.net.nodes['U:'+line],list=c.exitsFor(line)
   assert(list.length>0,name+' '+line+' has an exit')
   before+=c.plan.exits.length;after+=list.length
   const d=Math.max(...list.map(e=>Math.hypot(e.x-u[0],e.z-u[1])))
   if(list.length>3)assert(d<=EXIT_REACH+1e-6,name+' '+line+' offers an exit '+d.toFixed(0)+' m away')
   else if(d>EXIT_REACH)far++
   worst=Math.max(worst,list.length>3?d:0)
  }
 }
 assert(after<before*.8,'offers far fewer exits: '+after+' of '+before)
 console.log('# line-exit pairs offered',after,'of',before,'; lines falling back to 3 nearest',far,'; worst within reach',worst.toFixed(0),'m')
})

test('秋葉原 uses its surveyed gates and walks Hibiya-line exits along the surveyed underground walkways',async()=>{
 const {concourseSurveys}=await import('../src/station-access/concourse-surveys.generated.ts')
 const c=complexAt('秋葉原'),s=concourseSurveys['秋葉原']
 assert.ok(c&&s)
 for(const line of ['J','JK','JB','H']){
  if(!c.lines.includes(line))continue
  const g=c.net.nodes['G:'+line],real=s.gates[line]
  assert.ok(Math.hypot(g[0]-real.x,g[1]-real.z)<.01,line+' gate at '+real.name)
  assert.equal(c.realGate.get(line),real.name)
 }
 const routed=[...c.realRoute]
 assert.ok(routed.length>0,'at least one exit follows the MLIT walkways')
 for(const key of routed){
  assert.equal(c.exitLine.get(key),'H','only the underground line uses the underground network')
  const w=new ComplexWalk(c,'U:H','E:'+key);walkAll(w);assert.ok(w.end,key+' reachable')
 }
 console.log('# 秋葉原 exits routed along MLIT walkways:',routed.length,'of',c.plan.exits.filter(e=>c.exitLine.get(e.key)==='H').length,'H exits')
})

test('山手線 faces are marked as a loop, so the two directions are not both labelled 東京方面',()=>{
 const c=complexAt('秋葉原'),j=c.plan.faces.filter(f=>f.line==='J')
 assert.equal(j.length,2);assert.ok(j.every(f=>f.loop));assert.notEqual(j[0].heading,j[1].heading)
 assert.ok(c.plan.faces.filter(f=>f.line==='H').every(f=>!f.loop))
 const panel=readFileSync(new URL('../src/station-access/complex-panel.ts',import.meta.url),'utf8')
 assert.match(panel,/f\.loop\)return/);assert.match(panel,/l\.summary&&isEnglish\(\)/)
})
