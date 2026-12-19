// Make each route's stop list its physical platforms, so 駅名標 name the adjacent station.
// Run once: node scripts/lines/physical-stops.mjs  (idempotent; rewrites rail.json, courses.json,
// infrastructure/routes.json). Sources and reasons: docs/next-stop-signs.md.
//
// A missing stop is copied from a line that already stops there on the same tracks (its
// coordinates are projected onto this route). A removed stop is a platform the route's tracks
// do not have. Service patterns that pass a platform live in src/services.ts, not here.
import {readFileSync,writeFileSync} from 'node:fs'

const root=new URL('../../public/data/',import.meta.url)
const read=name=>JSON.parse(readFileSync(new URL(name,root)))
const rail=read('rail.json'),courses=read('courses.json'),infra=read('infrastructure/routes.json')

// [route, station, donor route, code on this route, previous stop, next stop]
export const additions=[
  ['JS','西大井','JO','JS16','大崎','武蔵小杉'],
  ['JS','新川崎','JO','JS14','武蔵小杉','横浜'],
  ['JJ','新橋','JT','JT02','品川','東京'],
  ['JF','稲毛','JB','JF27','津田沼','千葉'],
  ['JF','都賀','JW','JF30','千葉','佐倉'],
  ['JF','四街道','JW','JF31','都賀','佐倉'],
  ['JF','物井','JW','JF32','四街道','佐倉'],
]
// [route, station, previous stop, next stop]. Empty for now: the 中央線快速 rows for 信濃町 (JC13)
// and 代々木 (JC11) have no platform on the rapid tracks, but docs/stations/exits/transfers.csv still
// names them; see "Open items" in docs/next-stop-signs.md before adding them here.
export const removals=[]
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
  const z=+elevation(profile,d).toFixed(2)
  const kept=profile.filter(k=>Math.abs(k[0]-d)>FLAT+180)
  kept.push([d,z,FLAT]);kept.sort((a,b)=>a[0]-b[0])
  profile.splice(0,profile.length,...kept)
}
const key=s=>s.code+'/'+s.name
// Course stops point into the route's stop list by index: carry them across by station.
function tag(code){for(const t of courses[code])for(const s of t.stops)s.key=key(rail[code].stops[s.i])}
function untag(code){
  const at=new Map(rail[code].stops.map((s,i)=>[key(s),i]))
  for(const t of courses[code])for(const s of t.stops){s.i=at.get(s.key);delete s.key}
}

const done=[]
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
console.log(done.join('\n')||'nothing to change')

// docs/stations/coverage.csv lists every route stop by index: renumber, and give a new stop the
// donor platform's mapped OSM counts (the same physical station).
const covUrl=new URL('../../docs/stations/coverage.csv',import.meta.url)
const [head,...rows]=readFileSync(covUrl,'utf8').trimEnd().split('\n').map(r=>r.split(','))
const byRoute=new Map()
for(const r of rows){if(!byRoute.has(r[0]))byRoute.set(r[0],[]);byRoute.get(r[0]).push(r)}
for(const code of new Set([...additions,...removals].map(a=>a[0]))){
  const old=byRoute.get(code),find=s=>old.find(r=>r[2]===s.code&&r[3]===s.name)
  byRoute.set(code,rail[code].stops.map((s,i)=>{
    const row=find(s)
    if(row)return [code,String(i),...row.slice(2)]
    const donor=additions.find(a=>a[0]===code&&a[1]===s.name)[2]
    const from=byRoute.get(donor).find(r=>r[3]===s.name)
    const [f,b]=courses[code].map(t=>t.stops.find(x=>x.i===i))
    return [code,String(i),s.code,s.name,from[4],from[5],f.layout,b.layout,String(f.src),String(b.src),from[10]]
  }))
}
writeFileSync(covUrl,[head,...[...byRoute.values()].flat()].map(r=>r.join(',')).join('\n')+'\n')
