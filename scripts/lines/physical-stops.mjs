// Make each route's stop list its physical platforms, so 駅名標 name the adjacent station.
// Run once: node scripts/lines/physical-stops.mjs  (idempotent; rewrites rail.json, courses.json,
// infrastructure/routes.json, track-structures.json, docs/stations/coverage.csv). Sources and reasons: docs/next-stop-signs.md.
//
// A missing stop is copied from a line that already stops there on the same tracks (its
// coordinates are projected onto this route). A removed stop is a platform the route's tracks
// do not have. Service patterns that pass a platform live in src/services.ts, not here.
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const root=new URL('../../public/data/',import.meta.url)
const read=name=>JSON.parse(readFileSync(new URL(name,root)))
const rail=read('rail.json'),courses=read('courses.json'),infra=read('infrastructure/routes.json')
const structures=read('track-structures.json')

// [route, station where the tracks part, station after which they meet again, donor route]: the
// route runs on the donor's tracks between the two. Its geometry there (path, both courses' profile,
// water and stop elevations, the DEM profile and structure types) is replaced by the donor's and
// everything after it moves by the change in length. Runs before `additions`, which then adds the
// donor's platforms on the new track.
export const realignments=[
  // 湘南新宿ライン: "鶴見駅 - 戸塚駅間は東海道本線の旧貨物線(現在は横須賀線専用線)を走行する"; the route was
  // drawn on the 東海道線 passenger tracks from 横浜 to 戸塚 (docs/next-stop-signs.md).
  ['JS','横浜','戸塚','JO'],
]

// [route, station, station, OSM polyline file]: the stretch between the two stations is drawn from OSM instead (the game's
// own path was a chord). The OSM line (lon/lat, from the first station to the second) joins the two platforms by a smooth
// curve over BLEND metres at each end, so both stops stay where they are on a straight run. Every distance-keyed record in between (both courses'
// profile, water, the DEM profile, structure types) is stretched by the change in length and the rest of the route moves
// along, as a realignment does. 三河島 and 南千住 are then added by `missing` below.
export const reroutes=[
  // [route, first station, last station, OSM files in order, station between them that moves onto the OSM line, [curve length at the first, at the last] (m)]
  ['JJ','上野','北千住',['docs/stations/osm-jj-ueno-nippori.json','docs/stations/osm-jj-nippori-kitasenju.json'],[['日暮里']],[500,900]],
  ['J','上野','田端',['docs/stations/osm-j-ueno-tabata.json'],[['鶯谷',139.7779166,35.7217035],['日暮里',139.7706579,35.7281495],['西日暮里',139.7666684,35.7322021]],[500,500]],
  ['JK','田端','上野',['docs/stations/osm-jk-tabata-ueno.json'],[['西日暮里',139.7666684,35.7322021],['日暮里',139.7706579,35.7281495],['鶯谷',139.7779166,35.7217035]],[500,500]],
  // 宇都宮線・高崎線 上野–尾久 (東北本線 列車線): same OSM line for both; 尾久 stays at its game platform, which is within 5 m of the OSM station
  ['JU','上野','尾久',['docs/stations/osm-ju-ueno-oku.json'],[],[500,300]],
  ['JP','上野','尾久',['docs/stations/osm-ju-ueno-oku.json'],[],[500,300]],
  // 千代田線 千駄木–町屋: the route's centre line and the nominal 西日暮里 stop move onto the OSM station (the course platform already stands there)
  ['C','千駄木','町屋',['docs/stations/osm-c-sendagi-machiya.json'],[['西日暮里',139.7672174,35.7325849]],[500,500],{lineOnly:true}],
]

// [route, station, donor route, code on this route, previous stop, next stop]
export const additions=[
  ['JS','西大井','JO','JS16','大崎','武蔵小杉'],
  ['JS','新川崎','JO','JS14','武蔵小杉','横浜'],
  ['JS','東戸塚','JO','JS11','横浜','戸塚'],
  ['JS','保土ケ谷','JO','JS12','横浜','東戸塚'],
  ['JJ','新橋','JT','JT02','品川','東京'],
  ['JF','稲毛','JB','JF27','津田沼','千葉'],
  ['JF','都賀','JW','JF30','千葉','佐倉'],
  ['JF','四街道','JW','JF31','都賀','佐倉'],
  ['JF','物井','JW','JF32','四街道','佐倉'],
]
// [route, station, previous stop, next stop]. The 中央線快速 runs on the 急行線 past 信濃町 and 代々木,
// which have platforms on the 緩行線 only (中央線快速, 代々木駅: "急行線を走行する中央線快速…は停車しない").
export const removals=[
  ['JC','信濃町','四ツ谷','代々木'],
  ['JC','代々木','四ツ谷','新宿'],
]
// Stations that exist in reality but not in the game's route data, found in OSM (railway=station) and ja.wikipedia
// (駅構造, 駅ナンバリング): docs/stations/missing-stations.json, with source links, coordinates and the platform form.
// Each is projected onto the route's own track (at most MAX_OFF metres from it) and levelled like every other stop.
const missing=JSON.parse(readFileSync(new URL('../../docs/stations/missing-stations.json',import.meta.url))).stations
const MAX_OFF=200

// [route, station, new code]. Where JR East numbers the line, the number is the official one (ja.wikipedia 駅ナンバリング;
// the 上野東京ライン platforms at 東京 and 品川 carry the 東海道線 numbers JT01 / JT03, as 新橋 carries JT02). JR East gives no
// numbers on 宇都宮線 and 高崎線 north of 大宮, 総武本線 beyond 佐倉, 外房線, 内房線 or 八高線 (and none to 蘇我 on 京葉線): the game's
// code there is the station's position in the line's real station list, from 1 at the first stop (JU/JP continue 大宮 = 07).
export const recodes=[
  ['JJ','品川','JT03'],['JJ','東京','JT01'],
  ['JE','蘇我','JE18'],
  ['JU','蓮田','JU10'],['JU','久喜','JU13'],
  ['JP','上尾','JP09'],['JP','桶川','JP11'],['JP','北本','JP12'],['JP','鴻巣','JP13'],['JP','熊谷','JP17'],['JP','籠原','JP18'],['JP','深谷','JP19'],
  ['JW','八街','JW09'],['JW','成東','JW11'],['JW','横芝','JW13'],['JW','八日市場','JW15'],['JW','旭','JW17'],['JW','飯岡','JW18'],
  ['JX','上総一ノ宮','JX13'],['JX','大原','JX18'],['JX','御宿','JX20'],['JX','勝浦','JX21'],
  ['JY','小川町','JY13'],['JY','寄居','JY16'],['JY','児玉','JY19'],
]
const FLAT=105

function project(path,x,y){
  let best={dist:Infinity,d:0,x:0,y:0}
  for(let i=0;i<path.length-1;i++){
    const [ax,ay,ad]=path[i],[bx,by,bd]=path[i+1],vx=bx-ax,vy=by-ay,l=vx*vx+vy*vy||1
    const t=Math.max(0,Math.min(1,((x-ax)*vx+(y-ay)*vy)/l)),px=ax+vx*t,py=ay+vy*t,dist=Math.hypot(x-px,y-py)
    if(dist<best.dist)best={dist,d:+(ad+(bd-ad)*t).toFixed(2),x:+px.toFixed(2),y:+py.toFixed(2)}
  }
  return best
}
function elevation(profile,d){
  let i=0;while(i+2<profile.length&&profile[i+1][0]<=d)i++
  const [a,y,r]=profile[i],[b,z,s]=profile[i+1]
  const length=b-a-s-r,ease=Math.min(70,length*.145),x=Math.max(0,Math.min(length,d-a-r))
  const run=x<ease?x*x/(2*ease):x>length-ease?length-ease-(length-x)**2/(2*ease):x-ease/2
  return y+(z-y)*run/(length-ease)
}
// Level the track through a new platform, as every other station on the route is.
function levelAt(profile,d){
  if(!profile)return
  const z=+elevation(profile,d).toFixed(2),before=profile.slice()
  // Drop the knots near the platform and put a flat one in; if the ramps it leaves are steeper than the model allows
  // (0.05 over a metre, as tests/infrastructure.test.mjs checks), drop knots further out so the grade spreads over more track.
  for(const margin of [180,400,700,1100,1600]){
    const next=before.filter(k=>Math.abs(k[0]-d)>FLAT+margin)
    next.push([d,z,FLAT]);next.sort((a,b)=>a[0]-b[0])
    const k=next.findIndex(r=>r[0]===d)
    const steep=[k,k+1].some(j=>{
      if(j<1||j>=next.length)return false
      const [a,,p]=next[j-1],[b,,q]=next[j],m=(a+p+b-q)/2
      return Math.abs(elevation(next,m+.5)-elevation(next,m-.5))>=.05
    })
    if(!steep||margin===1600){profile.splice(0,profile.length,...next);return}
  }
}
const key=s=>s.code+'/'+s.name
// Course stops point into the route's stop list by index: carry them across by station.
function tag(code){for(const t of courses[code])for(const s of t.stops)s.key=key(rail[code].stops[s.i])}
function untag(code){
  const at=new Map(rail[code].stops.map((s,i)=>[key(s),i]))
  for(const t of courses[code])for(const s of t.stops){s.i=at.get(s.key);delete s.key}
}

const done=[]
function pointAt(path,d){
  const i=Math.max(1,path.findIndex(p=>p[2]>=d)),[ax,ay,ad]=path[i-1],[bx,by,bd]=path[i],t=(d-ad)/(bd-ad||1)
  return {x:r2(ax+(bx-ax)*t),y:r2(ay+(by-ay)*t)}
}
const at=(list,d)=>{let v=list[0][1];for(const k of list){if(k[0]>d)break;v=k[1]}return v}
const r2=d=>+d.toFixed(2)
for(const [code,from,to,donor] of realignments){
  const line=rail[code],src=rail[donor]
  const a=line.stops.find(s=>s.name===from),b=line.stops.find(s=>s.name===to)
  const a2=src.stops.find(s=>s.name===from),b2=src.stops.find(s=>s.name===to)
  // Already on the donor's tracks: every donor platform between the two is within 15 m.
  const between=src.stops.filter(s=>s.d>a2.d&&s.d<b2.d)
  if(between.length&&between.every(s=>project(line.path,s.x,s.y).dist<15))continue
  // Rejoin: the first vertex past the far station from which the two paths stay together for 1 km.
  const k=line.path.findIndex((p,i)=>p[2]>b.d&&line.path.slice(i).filter(q=>q[2]<p[2]+1000).every(q=>project(src.path,q[0],q[1]).dist<.5))
  if(k<0)throw Error(`${code}: does not rejoin ${donor} after ${to}`)
  // Both ends are matched by projection, so donor distances map onto this route without a jump.
  const A=a.d,A2=project(src.path,a.x,a.y).d,B=line.path[k][2],B2=project(src.path,line.path[k][0],line.path[k][1]).d
  if(Math.hypot(a.x-a2.x,a.y-a2.y)>15)throw Error(`${code} ${from}: not on ${donor}'s platform`)
  const L=line.stops.at(-1).d,L2=src.stops.at(-1).d,delta=(B2-A2)-(B-A)
  // Per direction: own window [w0,w1], donor window [v0,v1]; the station end (`from`) is the own one's.
  const windows=dir=>dir?{w0:L-B,w1:L-A,v0:L2-B2,v1:L2-A2,end:1}:{w0:A,w1:B,v0:A2,v1:B2,end:0}
  const splice=(own,theirs,dir,{flat}={})=>{
    // Records within 50 m of the station end are the station's own (its key, its stop): keep this route's.
    const {w0,w1,v0,v1,end}=windows(dir),e=50
    const before=own.filter(r=>end?r[0]<w0:r[0]<=w0+e)
    const after=own.filter(r=>end?r[0]>=w1-e:r[0]>w1).map(r=>[r2(r[0]+delta),...r.slice(1)])
    const mid=theirs.filter(r=>end?r[0]>=v0&&r[0]<v1-e:r[0]>v0+e&&r[0]<=v1)
      .map(r=>[r2(w0+r[0]-v0),...r.slice(1)]).map(r=>flat&&r[2]>0?[r[0],r[1],flat]:r)
    return [...before,...mid,...after]
  }
  const changes=(own,theirs,dir)=>{
    const {w0,w1,v0,v1}=windows(dir),out=[]
    for(const r of [...own.filter(r=>r[0]<w0),[w0,at(theirs,v0)],
      ...theirs.filter(r=>r[0]>v0&&r[0]<=v1).map(r=>[r2(w0+r[0]-v0),r[1]]),
      [r2(w1+delta),at(own,w1)],...own.filter(r=>r[0]>w1).map(r=>[r2(r[0]+delta),r[1]])])
      if(out.at(-1)?.[1]!==r[1])out.push(r)
    return out
  }
  const spans=(own,theirs,dir)=>{
    const {w0,w1,v0,v1}=windows(dir),out=[]
    for(const [s,t,...rest] of own){
      if(s<w0)out.push([s,Math.min(t,w0),...rest])
      if(t>w1)out.push([r2(Math.max(s,w1)+delta),r2(t+delta),...rest])
    }
    for(const [s,t,...rest] of theirs)if(t>v0&&s<v1)out.push([r2(w0+Math.max(s,v0)-v0),r2(w0+Math.min(t,v1)-v0),...rest])
    return out.filter(r=>r[1]>r[0]).sort((p,q)=>p[0]-q[0])
  }
  // Path (direction 0); the courses' paths are it and its reverse.
  const cut=pointAt(line.path,A)
  const path=[...line.path.filter(p=>p[2]<A),[cut.x,cut.y,A],...src.path.filter(p=>p[2]>A2+1&&p[2]<B2).map(p=>[p[0],p[1],r2(A+p[2]-A2)]),
    ...line.path.filter(p=>p[2]>=B).map(p=>[p[0],p[1],r2(p[2]+delta)])]
  const length=path.at(-1)[2]
  line.path=path
  // The far station takes the donor's platform; later stops move along.
  for(const s of line.stops)if(s.d>A){
    if(s===b)Object.assign(s,{d:r2(A+b2.d-A2),x:b2.x,y:b2.y})
    else if(s.d>B)s.d=r2(s.d+delta)
    else throw Error(`${code} ${s.name}: own stop inside the realigned stretch`)
  }
  for(const [dir,track] of courses[code].entries()){
    const theirs=courses[donor][dir],{w0,w1,v0}=windows(dir),flat=track.profile.find(p=>p[2]>0)[2]
    track.path=dir?path.slice().reverse().map(p=>[p[0],p[1],r2(length-p[2])]):path.map(p=>[...p])
    track.profile=splice(track.profile,theirs.profile,dir,{flat})
    track.water=spans(track.water,theirs.water,dir)
    for(const s of track.stops){
      if(s.d>w0&&s.d<w1){ // the far station: the donor's platform
        const t=theirs.stops.find(x=>src.stops[x.i].name===to)
        Object.assign(s,{d:r2(w0+t.d-v0),ground:t.ground,elevationSource:t.elevationSource,railEstimate:t.railEstimate,railZ:t.railZ})
      }else if(s.d>=w1-(dir?1:0)&&!(dir===0&&s.d<=w0))s.d=r2(s.d+delta)
    }
    track.stops.sort((p,q)=>p.d-q.d)
    const own=infra.routes[code]?.[dir],them=infra.routes[donor]?.[dir]
    if(own&&them){
      own.profile=splice(own.profile,them.profile,dir,{flat:own.profile.find(p=>p[2]>0)[2]})
      own.water=spans(own.water,them.water,dir)
    }
    const st=structures.routes[code],ss=structures.routes[donor]
    if(st?.[dir]&&ss?.[dir])st[dir]=changes(st[dir],ss[dir],dir)
  }
  done.push(`~ ${code} ${from}–${to} on ${donor}'s tracks (${(delta>=0?'+':'')+delta.toFixed(1)} m)`)
}
// A stretch that got shorter between two stations can leave a ramp steeper than the model allows (0.053 as tests/infrastructure.test.mjs
// checks); a free knot (flat 0) is moved towards the previous one until the ramp is at most 4 %. Station knots never move.
function easeGrades(profile){
  for(let pass=0;pass<8;pass++){
    let changed=false
    for(let j=1;j<profile.length;j++){
      const [a,y,p]=profile[j-1],[b,z,q]=profile[j],run=b-a-p-q
      if(run>0&&Math.abs(z-y)/run>.04&&q===0){profile[j][1]=+(y+Math.sign(z-y)*.04*run).toFixed(2);changed=true}
      else if(run>0&&Math.abs(z-y)/run>.04&&p===0&&j>1){profile[j-1][1]=+(z-Math.sign(z-y)*.04*run).toFixed(2);changed=true}
    }
    if(!changed)break
  }
}
for(const [code,from,to,files,viaList,[BLEND0,BLEND1],opts={}] of reroutes){
  const line=rail[code],a=line.stops.find(s=>s.name===from),b=line.stops.find(s=>s.name===to),vs=viaList.map(([n])=>line.stops.find(s=>s.name===n)),A=a.d,B=b.d
  const R=6378137*Math.cos(35.68*Math.PI/180),Y0=Math.asinh(Math.tan(35.68*Math.PI/180))
  // The OSM lines are given in order and share their end points; `via` stands at the first join.
  let osm=[],junction=-1
  for(const file of files){
    const pts=JSON.parse(readFileSync(new URL('../../'+file,import.meta.url))).points_lon_lat
      .map(([lon,lat])=>[R*(lon-139.75)*Math.PI/180,R*(Y0-Math.asinh(Math.tan(lat*Math.PI/180)))])
    if(osm.length&&junction<0)junction=osm.length-1
    osm=osm.concat(osm.length?pts.slice(1):pts)
  }
  // A station between the ends stands at the join of two OSM files, or (given lon/lat) at the OSM vertex nearest its OSM station node.
  const jvs=viaList.map(([,lon,lat])=>{
    if(lon===undefined)return junction
    const [x,y]=[R*(lon-139.75)*Math.PI/180,R*(Y0-Math.asinh(Math.tan(lat*Math.PI/180)))]
    let best=0;osm.forEach((p,i)=>{if(Math.hypot(p[0]-x,p[1]-y)<Math.hypot(osm[best][0]-x,osm[best][1]-y))best=i});return best
  })
  const cut=(d)=>pointAt(line.path,d),pa=cut(A),pb=cut(B)
  const cum=[0];for(let i=1;i<osm.length;i++)cum.push(cum[i-1]+Math.hypot(osm[i][0]-osm[i-1][0],osm[i][1]-osm[i-1][1]))
  const S=cum.at(-1)
  // Each end leaves its platform along the old path's heading there (a train must stand on a straight run) and bends onto
  // the OSM line by a cubic Hermite curve; the OSM line itself runs from BLEND0 metres after the first station to BLEND1 before the last.
  const unit=(x,y)=>{const l=Math.hypot(x,y)||1;return [x/l,y/l]}
  const heading=d=>{const p=cut(d-60),q=cut(d+60);return unit(q.x-p.x,q.y-p.y)}
  const hermite=(p0,t0,p1,t1)=>{
    const c=Math.hypot(p1[0]-p0[0],p1[1]-p0[1]),n=Math.max(4,Math.ceil(c/30)),out=[]
    for(let i=0;i<=n;i++){
      const u=i/n,h00=2*u**3-3*u**2+1,h10=u**3-2*u**2+u,h01=-2*u**3+3*u**2,h11=u**3-u**2
      out.push([h00*p0[0]+h10*c*t0[0]+h01*p1[0]+h11*c*t1[0],h00*p0[1]+h10*c*t0[1]+h01*p1[1]+h11*c*t1[1]])
    }
    return out
  }
  const j1=cum.findIndex(c=>c>=BLEND0),j2=cum.length-1-[...cum].reverse().findIndex(c=>S-c>=BLEND1)
  // Already drawn from OSM: every vertex of the straight part of the OSM line is on the route's path.
  if(osm.slice(j1,j2+1).every(p=>project(line.path,p[0],p[1]).dist<.5))continue
  jvs.forEach((jv,i)=>{if(!(j1<jv&&jv<j2))throw Error(`${code} ${viaList[i][0]}: not on the OSM line between the curves`)})
  const dir=(i)=>unit(osm[i+1][0]-osm[i-1][0],osm[i+1][1]-osm[i-1][1])
  const head=hermite([pa.x,pa.y],heading(A),osm[j1],dir(j1)).slice(0,-1),tail=hermite(osm[j2],dir(j2),[pb.x,pb.y],heading(B)).slice(1)
  const warped=[...head,...osm.slice(j1,j2+1),...tail]
  const ivs=jvs.map(jv=>head.length+(jv-j1))
  // Distances along the new stretch.
  const mids=[];let acc=A,prev=[pa.x,pa.y];const Vn=[]
  warped.forEach((p,i)=>{acc+=Math.hypot(p[0]-prev[0],p[1]-prev[1]);prev=p;mids.push([r2(p[0]),r2(p[1]),r2(acc)]);const k=ivs.indexOf(i);if(k>=0)Vn[k]=r2(acc)})
  mids[0]=[pa.x,pa.y,A]
  const B2=r2(acc),delta=r2(B2-B),L=line.stops.at(-1).d
  const path=[...line.path.filter(p=>p[2]<A),...mids,...line.path.filter(p=>p[2]>B).map(p=>[p[0],p[1],r2(p[2]+delta)])]
  line.path=path
  const length=path.at(-1)[2]
  // Old distance -> new distance, piecewise linear through the stations (direction 0); direction 1 measures from the other end.
  const old=[A,...vs.map(v=>v.d),B],now=[A,...Vn,B2]
  const f0=d=>{
    if(d<=A)return d
    if(d>=B)return r2(d+delta)
    let i=0;while(old[i+1]<d)i++
    return r2(now[i]+(d-old[i])*(now[i+1]-now[i])/(old[i+1]-old[i]))
  }
  const f1=e=>r2(L+delta-f0(L-e))
  for(const s of line.stops){
    if(vs.includes(s))continue
    if(s.d>A&&s.d<B)throw Error(`${code} ${s.name}: own stop inside the rerouted stretch`)
    s.d=f0(s.d)
  }
  // [d, ...] records (knots) and [from, to, ...] spans.
  const knots=(list,f)=>{list.forEach(r=>{r[0]=f(r[0])});return list}
  const spans=(list,f)=>{list.forEach(r=>{r[0]=f(r[0]);r[1]=f(r[1])});return list}
  // lineOnly: the course tracks of this route are separate per-direction tracks that already follow the real line (千代田線); only the
  // route's centre line and its nominal stop positions move.
  if(!opts.lineOnly)for(const [dir,track] of courses[code].entries()){
    const f=dir?f1:f0
    track.path=dir?path.slice().reverse().map(p=>[p[0],p[1],r2(length-p[2])]):path.map(p=>[...p])
    knots(track.profile,f);spans(track.water,f);for(const z of track.zones)z[0]=f(z[0])
    for(const s of track.stops)s.d=f(s.d)
    const own=infra.routes[code]?.[dir]
    if(own){if(own.profile){knots(own.profile,f);easeGrades(own.profile)};spans(own.water,f);spans(own.truss??[],f)}
    const st=structures.routes[code]?.[dir];if(st)knots(st,f)
  }
  // The via station stands on the OSM line at its real place.
  vs.forEach((v,i)=>Object.assign(v,{d:Vn[i],x:r2(warped[ivs[i]][0]),y:r2(warped[ivs[i]][1])}))
  done.push(`~ ${code} ${from}–${to} redrawn from OSM${vs.length?' via '+viaList.map(v=>v[0]).join('・'):''} (${(delta>=0?'+':'')+delta.toFixed(1)} m, ${osm.length} points)`)
}
for(const [code,name,donor,stopCode,prev,next] of additions){
  const line=rail[code]
  if(line.stops.some(s=>s.name===name))continue
  const source=rail[donor].stops.find(s=>s.name===name)
  const p=project(line.path,source.x,source.y)
  if(p.dist>15)throw Error(`${code} ${name}: ${p.dist.toFixed(1)} m from the route`)
  const k=line.stops.findIndex(s=>s.d>p.d)
  if(line.stops[k-1]?.name!==prev||line.stops[k]?.name!==next)throw Error(`${code} ${name}: not between ${prev} and ${next}`)
  tag(code)
  const {name:_,code:__,d:___,x:____,y:_____,...rest}=source
  line.stops.splice(k,0,{name,en:source.en,code:stopCode,d:p.d,x:p.x,y:p.y,...rest})
  const length=line.stops.at(-1).d
  for(const [dir,track] of courses[code].entries()){
    const d=+(dir?length-p.d:p.d).toFixed(2)
    const near=track.stops.reduce((a,b)=>Math.abs(b.d-d)<Math.abs(a.d-d)?b:a)
    const z=+elevation(track.profile,d).toFixed(2),lift=near.railZ-near.ground
    const stop={side:near.side,src:near.src,span:near.span,width:near.width,d,i:-1,key:key({code:stopCode,name}),layout:near.layout,
      ground:+(z-lift).toFixed(2),elevationSource:'model',railEstimate:z,railZ:z}
    track.stops.push(stop);track.stops.sort((a,b)=>a.d-b.d)
    levelAt(track.profile,d);levelAt(infra.routes[code]?.[dir]?.profile,d)
  }
  untag(code)
  done.push(`+ ${code} ${prev}–${name}–${next} (${p.dist.toFixed(1)} m from ${donor})`)
}
for(const [code,name,newCode] of recodes){
  const stop=rail[code].stops.find(s=>s.name===name)
  if(!stop)throw Error(`${code} ${name}: no such stop to renumber`)
  if(stop.code===newCode)continue
  done.push(`# ${code} ${name} ${stop.code} -> ${newCode}`)
  stop.code=newCode
}
const lonLat=(lat,lon)=>{
  const R=6378137*Math.cos(35.68*Math.PI/180),Y0=Math.asinh(Math.tan(35.68*Math.PI/180))
  return [R*(lon-139.75)*Math.PI/180,R*(Y0-Math.asinh(Math.tan(lat*Math.PI/180)))]
}
for(const m of missing){
  const line=rail[m.route]
  if(line.stops.some(s=>s.name===m.name))continue
  const [sx,sy]=lonLat(m.lat,m.lon),p=project(line.path,sx,sy)
  if(p.dist>MAX_OFF)throw Error(`${m.route} ${m.name}: ${p.dist.toFixed(0)} m from the route's track`)
  const k=line.stops.findIndex(s=>s.d>p.d)
  if(k<1)throw Error(`${m.route} ${m.name}: outside the route's stops`)
  tag(m.route)
  line.stops.splice(k,0,{name:m.name,en:m.en,code:m.code,d:p.d,x:p.x,y:p.y,id:m.id})
  const length=line.stops.at(-1).d
  for(const [dir,track] of courses[m.route].entries()){
    const d=+(dir?length-p.d:p.d).toFixed(2)
    const near=track.stops.reduce((a,b)=>Math.abs(b.d-d)<Math.abs(a.d-d)?b:a)
    const z=+elevation(track.profile,d).toFixed(2),lift=near.railZ-near.ground
    track.stops.push({side:near.side,src:near.src,span:near.span,width:near.width,d,i:-1,key:key(line.stops[k]),layout:near.layout,
      ground:+(z-lift).toFixed(2),elevationSource:'model',railEstimate:z,railZ:z})
    track.stops.sort((a,b)=>a.d-b.d)
    levelAt(track.profile,d);levelAt(infra.routes[m.route]?.[dir]?.profile,d)
  }
  // A stop that is not underground does not stand in a "tunnel" record (a short road underpass in the OSM structure data
  // can overlap its platform and would give it a station box): 地上 / 高架 stops get the surrounding track marked as such.
  if(m.structure!=='地下'){
    const type=m.structure==='高架'?'elevated':'surface',reach=FLAT+30
    for(const [dir,rec] of (structures.routes[m.route]??[]).entries()){
      const d=dir?length-p.d:p.d,a=d-reach,b=d+reach,typeAt=x=>{let t=rec[0][1];for(const r of rec){if(r[0]>x)break;t=r[1]};return t}
      if(![a,b,d].some(x=>typeAt(x)==='tunnel')&&!rec.some(r=>r[1]==='tunnel'&&r[0]>a&&r[0]<b))continue
      const back=typeAt(b)==='tunnel'?type:typeAt(b),kept=rec.filter(r=>r[0]<=a||r[0]>=b)
      const merged=[...kept.filter(r=>r[0]<a),[Math.max(0,+a.toFixed(0)),type],...(back!==type?[[+b.toFixed(0),back]]:[]),...kept.filter(r=>r[0]>=b)]
        .filter((r,i,all)=>(i===0||r[0]>all[i-1][0])&&(i===0||r[1]!==all[i-1][1])||i===0)
      merged[0][0]=0
      rec.splice(0,rec.length,...merged)
      done.push(`~ ${m.route} dir ${dir} structure around ${m.name}: ${type}`)
    }
  }
  untag(m.route)
  done.push(`+ ${m.route} ${line.stops[k-1].name}–${m.name} ${m.code}–${line.stops[k+1]?.name} (${p.dist.toFixed(0)} m from OSM)`)
}
for(const [code,name,prev,next] of removals){
  const line=rail[code],k=line.stops.findIndex(s=>s.name===name)
  if(k<0)continue
  if(line.stops[k-1]?.name!==prev||line.stops[k+1]?.name!==next)throw Error(`${code} ${name}: not between ${prev} and ${next}`)
  tag(code)
  const gone=key(line.stops[k])
  line.stops.splice(k,1)
  for(const track of courses[code])track.stops=track.stops.filter(s=>s.key!==gone)
  untag(code)
  done.push(`- ${code} ${prev}–${name}–${next}`)
}
for(const [code,track] of Object.entries(courses))for(const t of track){
  const n=rail[code].stops.length
  if(t.stops.length!==n||new Set(t.stops.map(s=>s.i)).size!==n)throw Error(code+' course stops out of step')
}
writeFileSync(new URL('rail.json',root),JSON.stringify(rail))
writeFileSync(new URL('courses.json',root),JSON.stringify(courses))
writeFileSync(new URL('infrastructure/routes.json',root),JSON.stringify(infra))
writeFileSync(new URL('track-structures.json',root),JSON.stringify(structures)+'\n')
console.log(done.join('\n')||'nothing to change')

// docs/stations/coverage.csv lists every route stop by index: renumber, give a stop copied from a donor route the donor
// platform's mapped OSM counts (the same physical station), and mark a station found in OSM as unresolved (nothing mapped yet).
const covUrl=new URL('../../docs/stations/coverage.csv',import.meta.url)
const [head,...rows]=readFileSync(covUrl,'utf8').trimEnd().split('\n').map(r=>r.split(','))
const byRoute=new Map()
for(const r of rows){if(!byRoute.has(r[0]))byRoute.set(r[0],[]);byRoute.get(r[0]).push(r)}
for(const code of new Set([...additions,...removals,...recodes].map(a=>a[0]).concat(missing.map(m=>m.route)))){
  const old=byRoute.get(code)
  byRoute.set(code,rail[code].stops.map((s,i)=>{
    const [f,b]=courses[code].map(t=>t.stops.find(x=>x.i===i))
    const row=old.find(r=>r[3]===s.name)
    if(row)return [code,String(i),s.code,s.name,...row.slice(4)]
    const add=additions.find(a=>a[0]===code&&a[1]===s.name)
    if(add){
      const from=byRoute.get(add[2]).find(r=>r[3]===s.name)
      return [code,String(i),s.code,s.name,from[4],from[5],f.layout,b.layout,String(f.src),String(b.src),from[10]]
    }
    // A station found in OSM / ja.wikipedia: no mapped exits or platform footprints yet.
    return [code,String(i),s.code,s.name,'0','0',f.layout,b.layout,String(f.src),String(b.src),'unresolved']
  }))
}
writeFileSync(covUrl,[head,...[...byRoute.values()].flat()].map(r=>r.join(',')).join('\n')+'\n')
