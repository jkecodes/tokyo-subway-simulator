// Tunnel cover repair (docs/infrastructure/tunnel-cover.md): writes src/infrastructure/tunnel-cover.json.
// Deterministic: reads the course data as the game loads it (without the repair), the DEM, and the
// station layout table (docs/stations/layouts/*.csv), and computes replacement profile points and
// cover (tunnel/open) inside short windows around the stations listed in PLAN.
//   node scripts/infrastructure/tunnel-cover.mjs [--dry | --check]
// --check: exit 1 if src/infrastructure/tunnel-cover.json is not what this script writes.
import {readFileSync,writeFileSync} from 'node:fs'
const root=new URL('../../',import.meta.url)
const TC=await import(new URL('src/infrastructure/tunnel-cover.ts',root).href)
TC.coverRepair.table={routes:{}} // read the unrepaired courses
const silence=console.warn;console.warn=()=>{}
const L=await import('../stations/clearance-lib.mjs')
console.warn=silence
const {elevation}=await import(new URL('src/course.ts',root).href)
const G0=await import(new URL('src/infrastructure/ground.ts',root).href)
const {proportions,gapAt}=await import(new URL('src/scene/way.ts',root).href)
const {MOUTH}=await import(new URL('src/infrastructure/portals.ts',root).href)
const dem=G0.terrain

/** Steepest grade a lowered stretch may take: 29 ‰ drawn, which the profile's eased interpolation
 * steepens to at most 34 ‰ (under the 35 ‰ subway limit). */
const GRADE=.029
/** Earth kept over a tunnel roof or a station box roof (m). */
const COVER=1
/** Extra margin for the profile's eased interpolation between the emitted points (m). */
const SLACK=.15
/** Sampling step along the track (m). */
const STEP=2
/** Largest gap (m) between the redrawn rail and the straight segments emitted for it. */
const TOLERANCE=.05
/** Typical rail depth under the DEM at the platform for a platform level: the 25th percentile of
 * the underground stops whose layout row gives that level (B1 32 stops, B2 102, B3 90, B4 48);
 * B5 (26 stops, several of them the shallow Shibuya B5 estimate) takes its median. */
const DEPTH={B1:9,B2:11,B3:17,B4:23,B5:24}

/** Stations whose box or nearby running tunnel stands above the DEM, and what is wrong at each.
 * Actions: lower = underground (or covered cutting) box, rail goes down to cover / platform depth;
 * open = the layout row says 地上 but a short station-only tunnel zone covers it: open that zone
 * (companion: at-grade line at the same station whose rail level it takes); portals = open station,
 * move the neighbouring portals into the tunnel until the cover is there; close = underground
 * station sitting in an open zone: tunnel over it up to the natural portal (shared: rail of the
 * physically shared platform). group: one level for all; stacked: one change of level for all. */
const PLAN=[
  {codes:['M12'],action:'portals',why:'丸ノ内線 crosses the moat valley open (高架); portals next to it had the roof above ground'},
  {codes:['M13','G05'],action:'lower',stacked:true,why:'stacked B1/B2 box under the Benkei-bori lowland; DEM drops past the station'},
  {codes:['J22'],action:'open',why:'山手線 目黒 is 地上 (in a cutting); a 264 m tunnel zone covered the platform'},
  {codes:['MG01'],action:'close',shared:'N01',why:'目黒線 目黒 is the B4 platform shared with 南北線/三田線; the model put it open at +24 m (6 m above the street on the through courses)'},
  {codes:['DT15'],action:'lower',why:'たまプラーザ: 掘割 under an artificial deck (covered), B1'},
  {codes:['JH30'],action:'open',why:'八王子みなみ野 is 地上; a 72 m tunnel zone covered the platform'},
  {codes:['JS24'],action:'open',companion:'JK47',why:'大宮 湘南新宿ライン platform is 地上 beside 京浜東北線; a tunnel zone and a tunnel-depth rail put it 6 m under the street'},
  {codes:['JT04'],action:'open',companion:'JN01',why:'川崎 東海道線 platform is 地上 (橋上駅舎); the station building was read as a tunnel'},
  {codes:['MG05'],action:'lower',why:'洗足: 地下 (about 7 m deep)'},
  {codes:['MG06','OM08'],action:'lower',group:true,why:'大岡山: 地下, one island pair shared by 目黒線 and 大井町線'},
  {codes:['TQ20'],action:'lower',why:'反町: 地下 B4 (NATM)'},
  {codes:['TQ13','MG13','SH03'],action:'lower',group:true,why:'日吉: 掘割 under the station deck, islands shared by 東横線, 目黒線 and 新横浜線'},
  {codes:['SH02'],action:'lower',why:'新綱島: 地下 B5 (platform about 35 m down, under the 鶴見川 lowland); the model had it 9 m under the street, so the tunnel toward 日吉 broke the surface'},
  {codes:['DT06'],action:'lower',why:'用賀: 地下'},
  {codes:['DT03'],action:'lower',why:'三軒茶屋: 地下'},
  {codes:['MG04'],action:'lower',why:'西小山: 地下 B2'},
  {codes:['MG03'],action:'lower',why:'武蔵小山: 地下'},
  {codes:['T15'],action:'lower',why:'南砂町: 地下 (the TB through course had its own shallower placeholder)'},
  {codes:['JI04'],action:'open',why:'洋光台 is 地上; an 84 m tunnel zone covered the platform'},
  // Next to the listed stations, the same faults (they show once the window carries the game's cover):
  {codes:['JI03'],action:'open',why:'港南台 is 地上; a 168 m tunnel zone at grade (the station deck) covered the platform end, its roof 5 m over the street by the exits'},
  {codes:['TQ21'],action:'close',why:'横浜 東横線 is 地下 B5 (shared with みなとみらい線); the course end left the platform in a 24 m open zone with a portal mouth by the exits'}
]
/** Through courses and their base line: a station they share takes the base line's rail. */
const THROUGH=[['NM','MG'],['IM','MG'],['FT','TQ'],['ZD','DT'],['TB','T']]

// ---- layout table ------------------------------------------------------------------------------
const layout={}
for(const f of ['jr1','jr2','metro','private','toei']){
  const rows=readFileSync(new URL(`docs/stations/layouts/${f}.csv`,root),'utf8').trim().split(/\r?\n/)
  const head=rows[0].split(',')
  for(const r of rows.slice(1)){const v=r.split(',');layout[v[0]]=Object.fromEntries(head.map((k,i)=>[k,v[i]]))}
}

// ---- sampled courses ---------------------------------------------------------------------------
const key=c=>c.line.code+(c.dir>0?'+':'-')
const course=new Map(L.courses.map(c=>[key(c),c]))
const through=new Set(THROUGH.map(t=>t[0]))
const planOf=new Map(PLAN.flatMap(p=>p.codes.map(code=>[code,p])))
const box=new Map() // station → {roof, laterals}
function boxOf(c,st){
  const k=key(c)+st.stop.code
  if(!box.has(k)){console.warn=()=>{};try{const m=L.capture(c,st);box.set(k,{roof:m.ceiling+.24,lat:[m.wall,(m.wall+m.farWall)/2,m.farWall],a:m.a,z:m.z})}finally{console.warn=silence}}
  return box.get(k)
}
function sampled(c){
  const n=Math.floor(c.length/STEP)+1,s={c,n,d:new Float64Array(n),y0:new Float64Array(n),tun:new Uint8Array(n),f:[]}
  for(let i=0;i<n;i++){const d=i*STEP,f=c.frame(d);s.d[i]=d;s.y0[i]=elevation(c.track.profile,d);s.tun[i]=c.tunnel(d)?1:0;s.f.push(f)}
  return s
}
const ix=(s,d)=>Math.max(0,Math.min(s.n-1,Math.round(d/STEP)))
const halfOf=(c,st)=>c.track.profile.find(p=>Math.abs(p[0]-st.d)<.01)?.[2]??0
const groundAt=(f,x)=>dem.at(f.x-f.dz*x,f.z+f.dx*x)

/** Highest rail at sample i that keeps COVER over the roof (Infinity on open track or exempt mouths). */
function caps(s,a,b,exempt,runs,seg){
  const c=s.c,roof=proportions(c).roof,cap=new Float64Array(s.n).fill(Infinity)
  const boxes=c.stations.filter(st=>s.tun[ix(s,st.d)]).map(st=>({st,...boxOf(c,st)}))
  for(let i=a;i<=b;i++){
    if(!s.tun[i]||!(runs[i]||seg?.[i]))continue
    const d=s.d[i],f=s.f[i],bx=boxes.find(q=>d>=q.a&&d<=q.z)
    if(exempt[i]&&!bx)continue // a station box is never part of a portal mouth
    const top=bx?bx.roof:roof,lat=bx?bx.lat:[0,gapAt(c,d)]
    let g=Infinity;for(const x of lat){const v=groundAt(f,x);if(v!==null)g=Math.min(g,v)}
    if(g<Infinity)cap[i]=g-top-COVER-SLACK
  }
  return cap
}
/** Portals (changes of cover) on the sampled course: index of the first sample of the new cover. */
function portals(s){const out=[];for(let i=1;i<s.n;i++)if(s.tun[i]!==s.tun[i-1])out.push({i,open:s.tun[i]?-1:1});return out}
/** Tunnel samples within MOUTH of a portal: the drawn covered mouth, where the rail meets the
 * surface by construction. Portals flagged strict (next to a 'portals' station, or moved here) get none. */
function mouths(s,strict){
  const ex=new Uint8Array(s.n),reach=Math.round(MOUTH/STEP)
  for(const p of portals(s)){
    if(strict.some(q=>Math.abs(q-p.i)<=2))continue
    for(let k=0;k<reach;k++){const i=p.i-(p.open>0?1:0)-p.open*k;if(i>=0&&i<s.n&&s.tun[i])ex[i]=1}
  }
  return ex
}

/** Tunnel samples of the runs that hold a target station's box, or that end next to an open
 * 'portals' station: the cover rule applies there and nowhere else in a window. */
function targetRuns(s,targets){
  const on=new Uint8Array(s.n)
  const mark=i=>{if(i<0||i>=s.n||!s.tun[i]||on[i])return;let i0=i,i1=i;while(i0>0&&s.tun[i0-1])i0--;while(i1+1<s.n&&s.tun[i1+1])i1++;for(let k=i0;k<=i1;k++)on[k]=1}
  for(const st of targets){
    const p=planOf.get(st.stop.code),b=boxOf(s.c,st)
    if(p.action==='portals'){for(const q of portals(s))if(Math.abs(s.d[q.i]-st.d)<=st.half+320)mark(q.open>0?q.i-1:q.i)}
    else if(p.action!=='open')for(let i=ix(s,b.a);i<=ix(s,b.z);i++)mark(i)
  }
  return on
}
// ---- per course envelope -----------------------------------------------------------------------
/** Lower the profile inside [a,b] (sample indices) so every capped sample keeps its cover, with
 * grades ≤ GRADE, stations level over their profile half-length. `level` holds each station's
 * rail; fixed stations do not move. Returns the new rail per sample and the infeasible fixed stations. */
/** Level region of a station (profile half-length), as sample indices clamped to [a,b]. */
const regionOf=(s,a,b,st)=>{const h=halfOf(s.c,st);return [Math.max(a,ix(s,st.d-h)),Math.min(b,ix(s,st.d+h))]}
/** Stretches between two consecutive stations' level regions where either station changes level:
 * the profile there is redrawn (one even grade), and every tunnel sample in it is capped. */
function changedSegments(s,a,b,stations,level,redraw){
  const seg=new Uint8Array(s.n),list=[...stations].sort((p,q)=>p.d-q.d)
  const moved=st=>Math.abs(level.get(st)-s.y0[ix(s,st.d)])>.005
  for(let k=0;k+1<list.length;k++){
    if(!moved(list[k])&&!moved(list[k+1])&&!redraw?.has(list[k]))continue
    const [,e0]=regionOf(s,a,b,list[k]),[e1]=regionOf(s,a,b,list[k+1])
    for(let i=e0;i<=e1;i++)seg[i]=1
  }
  return seg
}
function envelope(s,a,b,stations,level,fixed,cap,redraw){
  const y=new Float64Array(s.n),list=[...stations].sort((p,q)=>p.d-q.d)
  const region=st=>regionOf(s,a,b,st)
  // y1: the original profile; between two stations of which one changes level, one even grade
  // from level region to level region (the model's intermediate points were estimates).
  const moved=st=>Math.abs(level.get(st)-s.y0[ix(s,st.d)])>.005
  for(let i=a;i<=b;i++)y[i]=s.y0[i]
  const first=list[0],last=list.at(-1)
  if(first&&moved(first)){const [e]=region(first),dy=level.get(first)-s.y0[ix(s,first.d)];for(let i=a;i<e;i++)y[i]=s.y0[i]+dy}
  if(last&&moved(last)){const [,e]=region(last),dy=level.get(last)-s.y0[ix(s,last.d)];for(let i=e+1;i<=b;i++)y[i]=s.y0[i]+dy}
  for(let k=0;k+1<list.length;k++){
    const p=list[k],q=list[k+1];if(!moved(p)&&!moved(q)&&!redraw?.has(p))continue
    const [,e0]=region(p),[e1]=region(q),y0=level.get(p),y1=level.get(q)
    for(let i=e0;i<=e1;i++)y[i]=e1>e0?y0+(y1-y0)*(i-e0)/(e1-e0):y0
  }
  // Level regions keep the station's level exactly.
  for(const st of list){const [i0,i1]=region(st);for(let i=i0;i<=i1;i++)y[i]=level.get(st)}
  // Cone under the caps: the lowest rail reachable from each cap at GRADE.
  const cone=new Float64Array(s.n).fill(Infinity),g=GRADE*STEP
  for(let i=a;i<=b;i++)cone[i]=Math.min(cap[i],i>a?cone[i-1]+g:Infinity)
  for(let i=b;i>=a;i--)cone[i]=Math.min(cone[i],i<b?cone[i+1]+g:Infinity)
  const bad=[];let changed=false
  for(const st of stations){
    const [i0,i1]=region(st);let m=Infinity;for(let i=i0;i<=i1;i++)m=Math.min(m,cone[i])
    if(m<level.get(st)-.005){if(fixed.has(st))bad.push({st,low:m});else{level.set(st,m);changed=true}}
  }
  for(let i=a;i<=b;i++)y[i]=Math.min(y[i],cone[i])
  // A stretch the cone cut into is redrawn as one even grade (then cut again) on the next pass, so no
  // piece of the model's own steeper shape is left next to the new grade.
  for(let k=0;k+1<list.length;k++){
    const p=list[k],q=list[k+1];if(redraw?.has(p))continue
    const [,e0]=region(p),[e1]=region(q)
    for(let i=e0;i<=e1;i++)if(Math.abs(y[i]-s.y0[i])>.02){redraw?.add(p);changed=true;break}
  }
  return {y,bad,region,changed}
}

const notes=[]

function windowsOf(c,targets){
  const idx=[...new Set(targets.map(st=>st.index))].sort((p,q)=>p-q),out=[]
  for(const i of idx){
    const lo=Math.max(0,i-1),hi=Math.min(c.stations.length-1,i+1),last=out.at(-1)
    if(last&&lo<=last.hi)last.hi=Math.max(last.hi,hi);else out.push({lo,hi})
  }
  return out
}

/** One pass over a base course. `forced` (code → level) fixes decided group levels. */
function solveBase(c,forced){
  const s=sampled(c),targets=c.stations.filter(st=>planOf.has(st.stop.code))
  if(!targets.length)return null
  const strict=[],tunMods=[]
  const level=new Map(),fixed=new Set()
  for(const st of c.stations)level.set(st,s.y0[ix(s,st.d)])
  const openRun=st=>{
    // Every tunnel run reaching into the station box.
    const b=boxOf(c,st);for(let i=ix(s,b.a);i<=ix(s,b.z);i++)if(s.tun[i])openFrom(st,i)
  }
  const openFrom=(st,i)=>{
    let i0=i,i1=i;while(i0>0&&s.tun[i0-1])i0--;while(i1+1<s.n&&s.tun[i1+1])i1++
    if((i1-i0)*STEP>700||i0===0&&i1===s.n-1){notes.push(`${key(c)} ${st.stop.code}: tunnel run ${((i1-i0)*STEP)} m is not station-only; opened the station box only`);const b=boxOf(c,st);i0=ix(s,b.a);i1=ix(s,b.z)}
    for(let k=i0;k<=i1;k++)s.tun[k]=0
    // At a course end the opened run reaches past it (the track data runs on beyond the last stop).
    tunMods.push([i0===0?-1000:s.d[i0],i1===s.n-1?c.length+1000:s.d[i1]+STEP,0])
  }
  for(const st of targets){
    const p=planOf.get(st.stop.code),row=layout[st.stop.code]??{}
    if(p.action==='open'){
      openRun(st);fixed.add(st)
      if(p.companion){const q=[...course.values()].flatMap(o=>o.stations.map(t=>({o,t}))).find(e=>e.t.stop.code===p.companion);level.set(st,q.o.frame(q.t.d).y)}
    }else if(p.action==='portals'){
      fixed.add(st)
      // An open station is open over its whole box.
      const b=boxOf(c,st),i0=ix(s,b.a),i1=ix(s,b.z)
      if(s.tun.subarray(i0,i1+1).some(v=>v)){for(let k=i0;k<=i1;k++)s.tun[k]=0;tunMods.push([s.d[i0],s.d[i1]+STEP,0])}
      for(const q of portals(s))if(Math.abs(s.d[q.i]-st.d)<=st.half+320)strict.push(q.i)
    }else if(p.action==='close'){
      if(p.shared){const q=[...course.values()].flatMap(o=>o.stations.map(t=>({o,t}))).find(e=>e.t.stop.code===p.shared);level.set(st,q.o.frame(q.t.d).y);fixed.add(st)}
      else{const lv=/^B\d$/.test(row.platform_level)?row.platform_level:null,f=c.frame(st.d),gr=dem.at(f.x,f.z);if(lv&&DEPTH[lv]&&gr!==null)level.set(st,Math.min(level.get(st),gr-DEPTH[lv]))}
      const b=boxOf(c,st),i0=ix(s,b.a),i1=ix(s,b.z);for(let k=i0;k<=i1;k++)s.tun[k]=1
      tunMods.push([b.a-(st.index===0?1000:0),b.z+(st.index===c.stations.length-1?1000:0),1])
    }else{
      let v=level.get(st)
      const lv=/^B\d$/.test(row.platform_level)?row.platform_level:null
      if(lv&&DEPTH[lv]&&!p.stacked){const f=c.frame(st.d),gr=dem.at(f.x,f.z);if(gr!==null)v=Math.min(v,gr-DEPTH[lv])}
      level.set(st,v)
    }
  }
  for(const st of c.stations)if(forced.has(key(c)+st.stop.code)){level.set(st,forced.get(key(c)+st.stop.code));fixed.add(st)}
  const wins=windowsOf(c,targets).map(w=>({...w,a:ix(s,c.stations[w.lo].d),b:ix(s,c.stations[w.hi].d)}))
  // Window ends at the course ends reach past the last station.
  for(const w of wins){if(w.lo===0&&planOf.has(c.stations[0].stop.code)){w.a=0;w.head=true}if(w.hi===c.stations.length-1&&planOf.has(c.stations[w.hi].stop.code)){w.b=s.n-1;w.tail=true}}
  const out=[]
  for(const w of wins){
    const st=c.stations.slice(w.lo,w.hi+1)
    // Window ends that are not targets keep their level (unless the cone needs them: then they join).
    for(const e of [c.stations[w.lo],c.stations[w.hi]])if(!planOf.has(e.stop.code))fixed.add(e)
    for(const t of st)if(!planOf.has(t.stop.code)&&!s.tun[ix(s,t.d)])fixed.add(t) // open stations stay
    const opened=new Set() // samples opened here: a closing walk never covers them again
    const redraw=new Set() // stations whose stretch to the next station is redrawn
    const settle=()=>{
      let r
      for(let pass=0;pass<40;pass++){
        const cap=caps(s,w.a,w.b,mouths(s,strict),targetRuns(s,targets),changedSegments(s,w.a,w.b,st,level,redraw))
        r=envelope(s,w.a,w.b,st,level,fixed,cap,redraw)
        if(r.changed&&!r.bad.length)continue // a station went down: its stretches are capped next pass
        if(!r.bad.length)break
        let moved=false
        for(const {st:f,low} of r.bad){
          const lv=level.get(f),[i0,i1]=r.region(f)
          // Which capped samples pull this fixed station down?
          const pull=[];for(let i=w.a;i<=w.b;i++)if(cap[i]<Infinity&&cap[i]+GRADE*STEP*Math.max(0,i0-i,i-i1)<lv-.005)pull.push(i)
          const open=!s.tun[ix(s,f.d)]
          if(open){
            // Move the portal(s) next to the open station into the tunnel past the pulling samples.
            for(const side of [-1,1]){
              const near=pull.filter(i=>side<0?i<i0:i>i1);if(!near.length)continue
              const far=side<0?Math.min(...near):Math.max(...near)
              let k=side<0?i0-1:i1+1;while(k>=0&&k<s.n&&!s.tun[k])k+=side
              const from=k
              for(let j=from;side<0?j>=far:j<=far;j+=side){if(!s.tun[j])break;s.tun[j]=0;opened.add(j)}
              const lo=Math.min(from,far),hi=Math.max(from,far)
              tunMods.push([s.d[lo],s.d[hi]+STEP,0]);strict.push(side<0?lo:hi+1);moved=true
              notes.push(`${key(c)} ${f.stop.code}: portal moved ${((hi-lo+1)*STEP)} m into the tunnel (${side<0?'before':'after'} the station)`)
            }
          }else if(f===c.stations[w.lo]||f===c.stations[w.hi]){
            // An underground window end that has to go down too: widen the window by one station.
            fixed.delete(f);moved=true;notes.push(`${key(c)} ${f.stop.code}: lowered as well (window end)`)
            if(f===c.stations[w.lo]&&w.lo>0){w.lo--;w.a=ix(s,c.stations[w.lo].d);st.unshift(c.stations[w.lo]);fixed.add(c.stations[w.lo])}
            if(f===c.stations[w.hi]&&w.hi<c.stations.length-1){w.hi++;w.b=ix(s,c.stations[w.hi].d);st.push(c.stations[w.hi]);fixed.add(c.stations[w.hi])}
          }else{
            fixed.delete(f);moved=true;notes.push(`${key(c)} ${f.stop.code}: fixed level ${lv.toFixed(2)} not reachable (${low.toFixed(2)}); freed`)
          }
        }
        if(!moved)break
      }
      for(const {st:f,low} of r.bad)notes.push(`${key(c)} ${f.stop.code}: level ${level.get(f).toFixed(2)} kept although the cover wants ${low.toFixed(2)}`)
      return r
    }
    let r=settle()
    // close: tunnel on from the box, through any tunnel already there, over open track that keeps its
    // cover, up to the natural portal (where the roof would lose its cover); then settle again.
    let closed=false
    for(const t of st){
      if(planOf.get(t.stop.code)?.action!=='close')continue
      const b=boxOf(c,t),roof=proportions(c).roof
      for(const side of [-1,1]){
        let k=side<0?ix(s,b.a)-1:ix(s,b.z)+1
        while(k>=w.a&&k<=w.b&&s.tun[k])k+=side
        const from=k
        while(k>=w.a&&k<=w.b&&!s.tun[k]&&!opened.has(k)){const g=dem.at(s.f[k].x,s.f[k].z);if(g===null||r.y[k]+roof+COVER>g)break;s.tun[k]=1;k+=side}
        if(k!==from){tunMods.push([s.d[Math.min(from,k)],s.d[Math.max(from,k)],1]);closed=true}
      }
    }
    if(closed)r=settle()
    out.push({w,st,y:r.y})
  }
  return {c,s,wins:out,level,tunMods,forced}
}

// ---- solve: base courses, then groups, then again with the group levels fixed -------------------
const bases=[...course.values()].filter(c=>!through.has(c.line.code)&&c.stations.some(st=>planOf.has(st.stop.code)))
let solved=new Map(bases.map(c=>[key(c),solveBase(c,new Map())]))
const forced=new Map()
for(const p of PLAN){
  const faces=[...solved.values()].flatMap(r=>r.c.stations.filter(st=>p.codes.includes(st.stop.code)).map(st=>({r,st})))
  if(!faces.length)continue
  if(p.stacked){
    const dy=Math.min(...faces.map(({r,st})=>r.level.get(st)-r.s.y0[ix(r.s,st.d)]))
    for(const {r,st} of faces)forced.set(key(r.c)+st.stop.code,r.s.y0[ix(r.s,st.d)]+dy)
  }else if(p.action==='lower'||p.action==='close'&&!p.shared){
    const v=Math.min(...faces.map(({r,st})=>r.level.get(st)))
    for(const {r,st} of faces)forced.set(key(r.c)+st.stop.code,v)
  }
}

// ---- emit ----------------------------------------------------------------------------------------
const r2=v=>Math.round(v*100)/100
/** Douglas–Peucker over samples e0…e1 of y: the indices kept (ends included). */
function simplify(y,e0,e1){
  const keep=new Set([e0,e1]),stack=[[e0,e1]]
  while(stack.length){
    const [a,b]=stack.pop();let worst=0,at=-1
    for(let i=a+1;i<b;i++){const v=Math.abs(y[i]-(y[a]+(y[b]-y[a])*(i-a)/(b-a)));if(v>worst){worst=v;at=i}}
    if(worst>TOLERANCE){keep.add(at);stack.push([a,at],[at,b])}
  }
  return [...keep].sort((p,q)=>p-q)
}
function profileFor(r,win){
  const {c,s}=r,{w,st,y}=win,pts=[]
  // Windows run from station centre to station centre (exactly), or past a course end.
  const from=w.head?-1000:c.stations[w.lo].d,to=w.tail?c.length+1000:c.stations[w.hi].d
  const orig=c.track.profile.filter(p=>p[0]>=from-.01&&p[0]<=to+.01)
  const stations=[...st].sort((p,q)=>p.d-q.d)
  // Each segment between consecutive stations: keep the original points if nothing changed.
  const changedAt=i=>Math.abs(y[i]-s.y0[i])>.02
  for(let k=0;k<stations.length;k++){
    const t=stations[k],h=halfOf(c,t),lv=r.level.get(t)
    const op=c.track.profile.find(p=>Math.abs(p[0]-t.d)<.01)
    pts.push([r2(t.d),r2(lv),op?op[2]:0])
    const u=stations[k+1];if(!u)break
    const hu=halfOf(c,u),i0=ix(s,t.d),i1=ix(s,u.d)
    let changed=false;for(let i=i0;i<=i1;i++)if(changedAt(i)){changed=true;break}
    if(!changed){for(const p of orig)if(p[0]>t.d+.01&&p[0]<u.d-.01)pts.push(p);continue}
    // The original points stay (with the new rail where it changed), so a stretch the repair did not
    // touch keeps its exact shape; inside a changed stretch, Douglas–Peucker vertices of the new rail
    // are added, as few as keep it within TOLERANCE.
    const inner=orig.filter(p=>p[0]>t.d+h+1&&p[0]<u.d-hu-1)
    const bounds=[{d:t.d+h},...inner.map(p=>({d:p[0],p})),{d:u.d-hu}]
    for(let k=0;k+1<bounds.length;k++){
      const A=bounds[k],B=bounds[k+1],iA=ix(s,A.d),iB=ix(s,B.d)
      let sub=false;for(let i=iA;i<=iB;i++)if(changedAt(i)){sub=true;break}
      if(sub)for(const i of simplify(y,iA,iB))if(i>iA&&i<iB)pts.push([r2(s.d[i]),r2(y[i]),0])
      if(B.p)pts.push(changedAt(iB)?[B.p[0],r2(y[iB]),B.p[2]]:B.p)
    }
  }
  // Original points outside the first/last station but inside the window (course ends).
  for(const p of orig)if(p[0]<stations[0].d-.01||p[0]>stations.at(-1).d+.01)pts.push(p)
  return {from,to,profile:pts.sort((p,q)=>p[0]-q[0])}
}
/** Cover list for [from,to) from the course zones with the modifications applied. */
function coverFor(zones,mods,from,to){
  let z=zones.map(e=>[...e])
  for(const [a,b,t] of mods)z=TC.replaceCover(z,{from:a,to:b,cover:[[a,t]]})
  const out=[[from,coverAtZ(z,from)]]
  for(const e of z)if(e[0]>from&&e[0]<to&&e[1]!==out.at(-1)[1]){
    // A sliver under a metre between a modification and an old boundary is no cover change.
    if(out.length>1&&e[0]-out.at(-1)[0]<1){out.pop();if(out.at(-1)[1]===e[1])continue}
    out.push([r2(e[0]),e[1]])
  }
  return out
}
const coverAtZ=(z,d)=>{let c=z[0][1];for(const e of z){if(e[0]<=d)c=e[1];else break}return c}

const table={routes:{}}
const report=[]
function emit(results){
for(const r of results){
  if(!r)continue
  const {c}=r,windows=[],railZ={}
  for(const win of r.wins){
    const changedLevel=win.st.some(t=>Math.abs(r.level.get(t)-r.s.y0[ix(r.s,t.d)])>.005)
    const changedRail=win.y.some((v,i)=>i>=win.w.a&&i<=win.w.b&&Math.abs(v-r.s.y0[i])>.02)
    const mods=r.tunMods.filter(([a,b])=>b>=r.s.d[win.w.a]-1000&&a<=r.s.d[win.w.b]+1000)
    if(!changedLevel&&!changedRail&&!mods.length)continue
    const p=profileFor(r,win)
    // A window that only changes the cover (an opened station) leaves the profile to its source.
    windows.push({from:p.from,to:p.to,...(changedLevel||changedRail?{profile:p.profile}:{}),cover:coverFor(c.track.zones,r.tunMods,p.from,p.to)})
    for(const t of win.st){
      const old=r.s.y0[ix(r.s,t.d)],v=r.level.get(t)
      if(changedLevel||changedRail)railZ[t.stop.code]=r2(v) // every station the window's profile passes
      if(Math.abs(v-old)>.005)report.push(`${key(c)} ${t.stop.code} ${t.stop.name}: rail ${old.toFixed(2)} → ${v.toFixed(2)}`)
    }
  }
  if(!windows.length)continue
  // A line whose game profile comes from infrastructure/routes.json: the windows fit that profile only.
  const routes=c.track.infra?.profile?{source:'routes'}:{}
  ;(table.routes[c.line.code]??=[null,null])[c.dir>0?0:1]={...routes,windows,...(Object.keys(railZ).length?{railZ}:{})}
}
}

// ---- through courses: every station they share with the base line, inside their own windows, takes
// the base line's repaired rail (one level per platform); then the same cover rules on their own track.
// Where a through course's own track needs a station lower still, the base line follows and both
// are solved again (a few centimetres where the two tracks' plans differ).
const {Course}=await import(new URL('src/course.ts',root).href)
const rebuilt=code=>[1,-1].map(dir=>new Course(L.network[code],dir,L.tracks))
for(let round=0;;round++){
  notes.length=0;report.length=0;table.routes={}
  // Members of a group that are not themselves lowered elsewhere (大岡山 OM08) are solved with the rest.
  solved=new Map(bases.map(c=>[key(c),solveBase(c,forced)]))
  emit(solved.values())
  TC.coverRepair.table=table
  const throughSolved=[],lower=new Map()
  for(const [tc,bc] of THROUGH){
    const bases=rebuilt(bc)
    for(const dir of [1,-1]){
      const t=course.get(tc+(dir>0?'+':'-'))
      // Base direction whose shared stops run in the same order.
      let b
      for(const q of bases){
        const map=t.stations.filter(s=>q.stations.some(o=>o.stop.code===s.stop.code)).map(s=>q.stations.find(o=>o.stop.code===s.stop.code).d)
        if(map.length>=2&&map.every((m,i)=>!i||m>map[i-1]))b=q
      }
      if(!b)continue
      // Inside each window (the window's end stations keep their own rail unless listed themselves,
      // so the stretch beyond a window is not pulled to a far different level).
      // A window's end station takes the base rail too where the stretch beyond it (to the through
      // course's own next station) stays under 25 ‰; otherwise it keeps its own.
      const forcedT=new Map(),baseRail=st=>{const q=b.stations.find(o=>o.stop.code===st.stop.code);return q&&b.frame(q.d).y}
      const own=st=>t.frame(st.d).y,halfT=st=>halfOf(t,st)
      for(const w of windowsOf(t,t.stations.filter(st=>planOf.has(st.stop.code))))for(let i=w.lo;i<=w.hi;i++){
        const st=t.stations[i],v=baseRail(st);if(v===undefined)continue
        if(!(i>w.lo&&i<w.hi)&&!planOf.has(st.stop.code)){
          const n=t.stations[i===w.lo?i-1:i+1]
          if(n&&Math.abs(v-own(n))/Math.max(1,Math.abs(n.d-st.d)-halfT(n)-halfT(st))>.025)continue
        }
        forcedT.set(key(t)+st.stop.code,v)
      }
      const r=solveBase(t,forcedT);if(r)throughSolved.push(r)
    }
  }
  for(const r of throughSolved)for(const st of r.c.stations){
    const want=r.level.get(st),k=key(r.c)+st.stop.code
    if(r.forced.has(k)&&want<r.forced.get(k)-.005)lower.set(st.stop.code,Math.min(lower.get(st.stop.code)??Infinity,want))
  }
  if(!lower.size||round>=3){emit(throughSolved);break}
  for(const [code,v] of lower)for(const c of bases)if(c.stations.some(st=>st.stop.code===code))forced.set(key(c)+code,Math.min(forced.get(key(c)+code)??Infinity,v))
}
TC.coverRepair.table=table

// ---- network pass (docs/infrastructure/tunnel-cover.md, "Network pass") ------------------------
// On every course as the game builds it with the station repair above, the tunnel track whose roof
// (+0.3 m) stands above the DEM is fixed by category:
//  N1 re-profile: lines whose routes.json profile floats tens of metres over the valley (REPROFILE):
//     stations back at the surface, one even grade between them, tunnels kept under cover; open
//     track left deep in the hillside there (DEEP) is a tunnel.
//  N2 portals: over-ground tunnel track that runs into a portal is open track (a cutting, a road
//     overbridge, a station deck): the portal moves into the tunnel until the roof is under the DEM.
//  N3 interior: what is left inside a tunnel goes down (cover COVER, at most GRADE), stations stay.
/** Mountain sections whose profile is wrong (stations 26-128 m over the DEM): stations `from`
 * (kept) … `to` (re-levelled at the surface). Checked on ja.wikipedia: every station there is 地上. */
const REPROFILE=[
  {line:'JV',keep:'JV67',to:'JV74',why:'青梅線 御嶽–奥多摩: the 43 ‰ envelope of profiles.py lifted the rail over the hillside tunnels (奥多摩 +126 m over the DEM; real 343 m); 沢井 +5.8 m'},
  {line:'JZ',keep:'JZ12',to:'JZ19',why:'内房線 君津–保田: the same envelope over the 鋸山 tunnels (浜金谷 +65 m, 保田 +48 m; both at about 5 m)'}
]
/** Rail over the DEM at a surface station (profiles.py: 'surface' +0.45 m). */
const SURFACE=.45
/** Open track this far under the DEM over 60 m or more in a re-profiled section is in a tunnel. */
const DEEP=15
/** Over-ground samples closer than this to each other count as one stretch toward a portal (m). */
const JOIN=8
const MARGIN=.3
const {profiled}=await import(new URL('src/infrastructure/portals.ts',root).href)

const netNotes=[],netReport=[]
const rawTracks=JSON.parse(readFileSync(new URL('public/data/courses.json',root),'utf8'))
const structureDark=k=>k==='unknown'||k==='tunnel'||k==='underground'
/** One level per re-profiled station (both directions). */
const reLevel=new Map()
for(const rp of REPROFILE)for(const c of rebuilt(rp.line)){
  const st=[...c.stations].sort((p,q)=>p.d-q.d),a=st.findIndex(t=>t.stop.code===rp.keep),b=st.findIndex(t=>t.stop.code===rp.to)
  for(let k=Math.min(a,b);k<=Math.max(a,b);k++){
    const t=st[k];if(t.stop.code===rp.keep)continue
    const f=c.frame(t.d),g=dem.at(f.x,f.z);if(g===null)continue
    const e=reLevel.get(t.stop.code)??[];e.push(g+SURFACE);reLevel.set(t.stop.code,e)
  }
}
for(const [k,v] of reLevel)reLevel.set(k,r2(v.reduce((a,b)=>a+b,0)/v.length))

function networkPass(c,round=0){
  if(!profiled(c))return null
  const s=sampled(c),roof=proportions(c).roof,n=s.n,k=key(c)
  const ground=new Float64Array(n);for(let i=0;i<n;i++)ground[i]=dem.at(s.f[i].x,s.f[i].z)??NaN
  const y=Float64Array.from(s.y0),tun=Uint8Array.from(s.tun),mods=[],coneAll=new Float64Array(n).fill(Infinity)
  const list=[...c.stations].sort((p,q)=>p.d-q.d)
  const level=new Map(list.map(st=>[st,s.y0[ix(s,st.d)]]))
  const region=st=>{const h=halfOf(c,st);return [Math.max(0,ix(s,st.d-h)),Math.min(n-1,ix(s,st.d+h))]}
  const inStation=i=>list.find(st=>{const [a,b]=region(st);return i>=a&&i<=b})
  /** A station whose platform N2 does not open: underground (or no layout row), a covered cutting
   * of the station repair, or one whose centre is in the tunnel (it is built as an underground box). */
  const covered=st=>{
    const kind=layout[st.stop.code]?.structure,p=planOf.get(st.stop.code)
    return !['地上','高架','掘割'].includes(kind)||p&&(p.action==='lower'||p.action==='close')||!!s.tun[ix(s,st.d)]
  }
  /** Lower y under caps (rail ≤ cap) at GRADE; a cap that would take a station below its level is
   * raised to what the station allows (the rest stays over ground and is reported). */
  const lower=(cap,a,b)=>{
    const g=GRADE*STEP
    for(const st of list){const [r0,r1]=region(st),lv=level.get(st);for(let i=a;i<=b;i++)if(cap[i]<Infinity){const dist=Math.max(0,r0-i,i-r1);if(cap[i]<lv-g*dist)cap[i]=lv-g*dist}}
    const cone=new Float64Array(n).fill(Infinity)
    for(let i=a;i<=b;i++)cone[i]=Math.min(cap[i],i>a?cone[i-1]+g:Infinity)
    for(let i=b;i>=a;i--)cone[i]=Math.min(cone[i],i<b?cone[i+1]+g:Infinity)
    for(let i=a;i<=b;i++){if(cone[i]<y[i])y[i]=cone[i];if(cone[i]<coneAll[i])coneAll[i]=cone[i]}
  }
  // N1: re-profile.
  const rp=round?null:REPROFILE.find(r=>r.line===c.line.code)
  if(rp){
    const a=list.findIndex(t=>t.stop.code===rp.keep),b=list.findIndex(t=>t.stop.code===rp.to),lo=Math.min(a,b),hi=Math.max(a,b)
    for(let q=lo;q<=hi;q++)if(reLevel.has(list[q].stop.code))level.set(list[q],reLevel.get(list[q].stop.code))
    const i0=lo===0?0:ix(s,list[lo].d),i1=hi===list.length-1?n-1:ix(s,list[hi].d)
    if(lo===0){const [r0]=region(list[0]);for(let i=0;i<r0;i++)y[i]=level.get(list[0])}
    if(hi===list.length-1){const [,r1]=region(list[hi]);for(let i=r1+1;i<n;i++)y[i]=level.get(list[hi])}
    for(let q=lo;q<hi;q++){
      const [,e0]=region(list[q]),[e1]=region(list[q+1]),y0=level.get(list[q]),y1=level.get(list[q+1])
      for(let i=e0;i<=e1;i++)y[i]=e1>e0?y0+(y1-y0)*(i-e0)/(e1-e0):y0
    }
    for(let q=lo;q<=hi;q++){const [r0,r1]=region(list[q]);for(let i=r0;i<=r1;i++)y[i]=level.get(list[q])}
    // Open track deep in the hillside (structure unknown or tunnel) is a tunnel.
    let run=-1
    const close=(u,v)=>{if((v-u)*STEP>=60){for(let i=u;i<=v;i++)tun[i]=1;mods.push([s.d[u],s.d[v]+STEP,1]);netNotes.push(`${k}: ${s.d[u]}-${s.d[v]} open track ${DEEP}+ m under the DEM closed`)}}
    for(let i=i0;i<=i1+1;i++){
      const deep=i<=i1&&!tun[i]&&!inStation(i)&&ground[i]-y[i]>DEEP&&structureDark(c.structure(s.d[i]))
      if(deep&&run<0)run=i
      if(!deep&&run>=0){close(run,i-1);run=-1}
    }
    // Cover over every tunnel sample outside the portal mouths.
    const mouth=mouths({...s,tun},[]),cap=new Float64Array(n).fill(Infinity)
    for(let i=i0;i<=i1;i++)if(tun[i]&&!mouth[i]&&!Number.isNaN(ground[i]))cap[i]=ground[i]-roof-COVER-SLACK
    lower(cap,i0,i1)
  }
  const over=i=>tun[i]&&!Number.isNaN(ground[i])&&y[i]+roof+MARGIN>ground[i]
  // N2: portals. A side at a course end is no portal.
  for(let i=0;i<n;){
    if(!tun[i]){i++;continue}
    let t1=i;while(t1+1<n&&tun[t1+1])t1++
    const t0=i;i=t1+1
    for(const side of [1,-1]){
      const start=side>0?t0:t1;if(side>0?t0===0:t1===n-1)continue
      let last=start-side
      for(let j=start;side>0?j<=t1:j>=t0;j+=side){
        if(!tun[j])break
        const at=inStation(j);if(at&&covered(at))break
        if(over(j))last=j;else if(Math.abs(j-last)*STEP>JOIN)break
      }
      if(last===start-side)continue
      const u=Math.min(start,last),v=Math.max(start,last)
      for(let j=u;j<=v;j++)tun[j]=0
      mods.push([s.d[u],s.d[v]+STEP,0])
    }
  }
  // N3: interior.
  const cap=new Float64Array(n).fill(Infinity)
  for(let i=0;i<n;i++)if(over(i))cap[i]=ground[i]-roof-COVER-SLACK
  lower(cap,0,n-1)
  // Report: opened/closed stretches and lowered rail, with the nearest station.
  const near=d=>{const t=c.nearest(d);return t.stop.code+' '+t.stop.name}
  const runsOf=f=>{const o=[];let a=-1;for(let i=0;i<=n;i++){const v=i<n&&f(i);if(v&&a<0)a=i;if(!v&&a>=0){o.push([a,i-1]);a=-1}}return o}
  for(const [a,b] of runsOf(i=>s.tun[i]&&!tun[i]))netNotes.push(`net ${k} open ${s.d[a]}-${s.d[b]+STEP} (${(b-a+1)*STEP} m) near ${near(s.d[a])}`)
  for(const [a,b] of runsOf(i=>!s.tun[i]&&tun[i]))netNotes.push(`net ${k} close ${s.d[a]}-${s.d[b]+STEP} (${(b-a+1)*STEP} m) near ${near(s.d[a])}`)
  if(!rp)for(const [a,b] of runsOf(i=>y[i]<s.y0[i]-.02)){let m=0;for(let i=a;i<=b;i++)m=Math.max(m,s.y0[i]-y[i]);netNotes.push(`net ${k} lower ${s.d[a]}-${s.d[b]} by up to ${m.toFixed(2)} m near ${near(s.d[a])}`)}
  return {c,s,y,tun,mods,level,list,region,ground,roof,cone:coneAll}
}

/** Windows of one course's network pass: consecutive station-to-station stretches that change. */
function netWindows(r){
  const {c,s,y,tun,mods,level,list,region}=r,n=s.n,len=list.length
  const changedY=(a,b)=>{for(let i=a;i<=b;i++)if(Math.abs(y[i]-s.y0[i])>.02)return true;return false}
  const changedT=(a,b)=>{for(let i=a;i<=b;i++)if(tun[i]!==s.tun[i])return true;return false}
  const moved=st=>Math.abs(level.get(st)-s.y0[ix(s,st.d)])>.005
  // Stretch q: 0 = before the first station, len = after the last, else list[q-1] … list[q].
  const cuts=[0,...list.map(st=>ix(s,st.d)),n-1]
  const stretch=cuts.slice(0,-1).map((a,q)=>{
    const b=cuts[q+1],ends=[list[q-1],list[q]].filter(Boolean)
    return {a,b,y:changedY(a,b)||ends.some(moved),t:changedT(a,b)}
  })
  const windows=[]
  for(let q=0;q<stretch.length;){
    if(!stretch[q].y&&!stretch[q].t){q++;continue}
    let e=q;while(e+1<stretch.length&&(stretch[e+1].y||stretch[e+1].t))e++
    const q0=q,q1=e;q=e+1
    const from=q0===0?-1000:list[q0-1].d,to=q1===len?c.length+1000:list[q1].d
    const st=list.slice(Math.max(0,q0-1),Math.min(len,q1+1))
    const w={from:r2(from),to:r2(to)}
    if(stretch.slice(q0,q1+1).some(t=>t.y)){
      const pts=[],orig=c.track.profile
      const changedAt=i=>Math.abs(y[i]-s.y0[i])>.02
      /** Points strictly between A and B (level-region edges): the original ones, plus new vertices. */
      // The eased profile is level at every knot, so a knot added on a slope steepens the slope
      // beside it by up to 17 %. Where the original knots stay, a changed sub-segment therefore
      // follows the original chord (not the eased curve) down to the lowered rail; a re-profiled
      // stretch (keep false) drops the original knots.
      const between=(A,B,origAll,keep=true)=>{
        const inner=keep?origAll.filter(p=>p[0]>A+1&&p[0]<B-1):[],o=[]
        const bounds=[{a:A,b:A},...inner.map(p=>({a:p[0]-p[2],b:p[0]+p[2],p})),{a:B,b:B}]
        for(let k=0;k+1<bounds.length;k++){
          const P=bounds[k],Q=bounds[k+1],iA=ix(s,P.b),iB=ix(s,Q.a)
          let sub=false;for(let i=iA;i<=iB;i++)if(changedAt(i)){sub=true;break}
          if(sub){
            // The original chord, cut by the cover cone (both continuous; the cone keeps the cover).
            const v=Float64Array.from(y)
            if(keep)for(let i=iA;i<=iB;i++){const ch=s.y0[iA]+(s.y0[iB]-s.y0[iA])*(i-iA)/Math.max(1,iB-iA);v[i]=Math.min(ch,r.cone[i])}
            for(const i of simplify(v,iA,iB))if(i>iA&&i<iB)o.push([r2(s.d[i]),r2(v[i]),0])
          }
          if(Q.p)o.push(changedAt(iB)?[Q.p[0],r2(y[iB]),Q.p[2]]:Q.p)
        }
        return o
      }
      for(let m=0;m<st.length;m++){
        const t=st[m],op=orig.find(p=>Math.abs(p[0]-t.d)<.01)
        pts.push(moved(t)||!op?[r2(t.d),r2(level.get(t)),op?op[2]:0]:op)
        const u=st[m+1];if(!u)break
        if(!changedY(ix(s,t.d),ix(s,u.d))&&!moved(t)&&!moved(u)){for(const p of orig)if(p[0]>t.d+.01&&p[0]<u.d-.01)pts.push(p);continue}
        // As profileFor: the original points stay (with the new rail where it changed), and a
        // sub-segment with a change gets Douglas–Peucker vertices of the new rail.
        pts.push(...between(t.d+halfOf(c,t),u.d-halfOf(c,u),orig,!moved(t)&&!moved(u)))
      }
      // Course ends: the original points where nothing changed, else the new rail to the course end
      // (the profile stays flat beyond its last point).
      const first=st[0],last=st.at(-1)
      if(q0===0){
        const [r0]=region(first)
        if(!stretch[0].y){for(const p of orig)if(p[0]<first.d-.01)pts.push(p)}
        else if(first.d-halfOf(c,first)>STEP){const inner=orig.filter(p=>p[0]>0&&p[0]<first.d-halfOf(c,first)-1);pts.push([0,r2(y[0]),0],...between(0,first.d-halfOf(c,first),inner,!moved(first)))}
      }
      if(q1===len){
        const [,r1]=region(last)
        if(!stretch[len].y){for(const p of orig)if(p[0]>last.d+.01)pts.push(p)}
        else if(s.d[n-1]-last.d-halfOf(c,last)>STEP){const inner=orig.filter(p=>p[0]>last.d+halfOf(c,last)+1&&p[0]<s.d[n-1]);pts.push(...between(last.d+halfOf(c,last),s.d[n-1],inner,!moved(last)),[r2(s.d[n-1]),r2(y[n-1]),0])}
      }
      w.profile=pts.sort((p,q)=>p[0]-q[0])
    }
    w.cover=coverFor(c.track.zones,mods,w.from,w.to)
    windows.push(w)
    for(const t of st)if(moved(t))netReport.push(`${key(c)} ${t.stop.code} ${t.stop.name}: rail ${s.y0[ix(s,t.d)].toFixed(2)} → ${level.get(t).toFixed(2)}`)
  }
  return windows
}

// Two rounds: the second picks up the few centimetres the emitted (eased) profile leaves over.
for(let round=0;round<2;round++){
const netResults=[]
for(const code of Object.keys(L.tracks).sort())for(const c of rebuilt(code)){
  const r=networkPass(c,round);if(!r)continue
  const windows=netWindows(r);if(!windows.length)continue
  // A window whose rail differs between the game's courses and courses.json (the routes.json
  // profile, the Shibuya levels) only applies to the game's.
  const raw=new Course(L.network[code],c.dir,rawTracks)
  for(const w of windows){
    if(!w.profile||c.track.infra?.profile)continue
    for(let d=Math.max(0,w.from);d<=Math.min(c.length,w.to);d+=STEP)if(Math.abs(raw.frame(d).y-r.s.y0[ix(r.s,d)])>.01){w.game=true;break}
  }
  netResults.push({c,windows})
}
for(const {c,windows} of netResults){
  const slot=(table.routes[c.line.code]??=[null,null]),i=c.dir>0?0:1
  if(!slot[i])slot[i]={...(c.track.infra?.profile?{source:'routes'}:{}),windows:[]}
  slot[i].windows.push(...windows)
  const railZ=Object.fromEntries(c.stations.filter(st=>reLevel.has(st.stop.code)&&REPROFILE.some(r=>r.line===c.line.code)).map(st=>[st.stop.code,reLevel.get(st.stop.code)]))
  if(Object.keys(railZ).length)slot[i].railZ={...(slot[i].railZ??{}),...railZ}
}
TC.coverRepair.table=table
}

// ---- check: rebuild every repaired course and list what still stands above the terrain ----------
const residual=[]
for(const code of Object.keys(table.routes))for(const c of rebuilt(code)){
  const roof=proportions(c).roof,r=table.routes[code][c.dir>0?0:1];if(!r)continue
  const s=sampled(c),on=new Uint8Array(s.n),mouth=mouths(s,[])
  for(const st of c.stations)if(planOf.has(st.stop.code)&&s.tun[ix(s,st.d)]){let i0=ix(s,st.d),i1=i0;while(i0>0&&s.tun[i0-1])i0--;while(i1+1<s.n&&s.tun[i1+1])i1++;for(let k=i0;k<=i1;k++)on[k]=1}
  for(const w of r.windows)for(let i=ix(s,Math.max(0,w.from));i<=ix(s,Math.min(c.length,w.to));i++){
    if(!on[i])continue
    const f=s.f[i],g=dem.at(f.x,f.z);if(g===null)continue
    if(f.y+roof+.3>g)residual.push({k:key(c),d:s.d[i],over:f.y+roof+.3-g,mouth:!!mouth[i]})
  }
}
const runs=[];for(const q of residual){const l=runs.at(-1);if(l&&l.k===q.k&&q.d-l.d1<=STEP)l.d1=q.d,l.max=Math.max(l.max,q.over),l.mouth=l.mouth&&q.mouth;else runs.push({k:q.k,d0:q.d,d1:q.d,max:q.over,mouth:q.mouth})}

// Steepest grade inside each window, before and after (the eased profile interpolation steepens a
// short segment's middle by up to 17 %; GRADE leaves room for that).
const grades=[]
for(const code of Object.keys(table.routes))for(const c of rebuilt(code)){
  const r=table.routes[code][c.dir>0?0:1];if(!r)continue
  const was=course.get(key(c))
  for(const w of r.windows){
    // Steepest new grade against the steepest old grade within 150 m of it (the eased profile has
    // level points at its knots, so a knot added on an old steep slope steepens it).
    const d0=Math.max(1,w.from),d1=Math.min(c.length-1,w.to),ga=[],gb=[]
    for(let d=d0;d<d1;d+=1){ga.push(Math.abs(c.frame(d+1).y-c.frame(d-1).y)/2);gb.push(Math.abs(was.frame(d+1).y-was.frame(d-1).y)/2)}
    let a=0,b=0,at=0
    for(let i=0;i<ga.length;i++){
      let m=0;for(let j=Math.max(0,i-150);j<Math.min(gb.length,i+151);j++)m=Math.max(m,gb[j])
      if(ga[i]-Math.max(.035,m)>a-Math.max(.035,b)){a=ga[i];b=m;at=d0+i}
    }
    grades.push({k:key(c),from:w.from,after:a,before:b,at})
  }
}
console.log(report.join('\n'))
for(const g of grades)if(g.after>Math.max(.035,g.before)+.0005)console.log(`grade: ${g.k} window ${Math.round(g.from)}: steepest ${(g.after*1000).toFixed(1)}‰ at ${g.at} (was ${(g.before*1000).toFixed(1)}‰)`)
console.log([...new Set(notes)].map(n=>'note: '+n).join('\n'))
console.log(netReport.join('\n'))
console.log(netNotes.join('\n'))
console.log(`tunnel samples in runs holding a listed station, roof+0.3 m above the DEM: ${residual.filter(q=>!q.mouth).length} outside portal mouths, ${residual.filter(q=>q.mouth).length} in mouths (${runs.length} runs)`)
for(const q of [...runs.filter(q=>!q.mouth).sort((p,q)=>q.max-p.max),...runs.filter(q=>q.mouth).sort((p,q)=>q.max-p.max).slice(0,12)])console.log(`  ${q.k} ${q.d0}-${q.d1} max ${q.max.toFixed(2)}${q.mouth?' (portal mouth)':''}`)
const file=new URL('src/infrastructure/tunnel-cover.json',root),text=JSON.stringify(table)+'\n'
if(process.argv.includes('--check')){const same=readFileSync(file,'utf8')===text;console.log(same?'tunnel-cover.json is up to date':'tunnel-cover.json differs from the generator output');process.exitCode=same?0:1}
else if(!process.argv.includes('--dry'))writeFileSync(file,text)
