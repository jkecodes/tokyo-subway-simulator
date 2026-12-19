// Companion of physical-stops.mjs: carries its renumbering and its new stations into the survey tables
// (docs/stations/layouts/jr2.csv, docs/stations/exits/exits.csv and transfers.csv, docs/pa/station-kana.tsv).
// Run after physical-stops.mjs, then: node scripts/stations/build-layouts.mjs, build-exits.mjs, scripts/pa/build-readings.mjs.
// Idempotent.
import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {recodes} from './physical-stops.mjs'
const root=new URL('../../',import.meta.url)
const missing=JSON.parse(readFileSync(new URL('docs/stations/missing-stations.json',root))).stations
const rail=JSON.parse(readFileSync(new URL('public/data/rail.json',root)))
const eol=t=>t.includes('\r\n')?'\r\n':'\n'
const edit=(file,fn)=>{const url=new URL(file,root),t=readFileSync(url,'utf8'),e=eol(t),out=fn(t.split(/\r?\n/)).join(e);if(out!==t)writeFileSync(url,out)}

// The old code of each renumbered stop is the one its row still carries: take it from git-free data by asking the
// survey itself (route + station name), so the script needs no record of the previous numbers.
const layoutDir='docs/stations/layouts/'
for(const f of readdirSync(new URL(layoutDir,root)).filter(f=>f.endsWith('.csv')&&!f.startsWith('_')))
  edit(layoutDir+f,lines=>lines.map(l=>{
    const c=l.split(',');if(c.length!==12)return l
    const r=recodes.find(([route,name])=>c[2]===route&&c[1]===name)
    if(r)c[0]=r[2]
    return c.join(',')
  }))
edit(layoutDir+'jr2.csv',lines=>{
  const have=new Set(lines.map(l=>l.split(',')).filter(c=>c.length===12).map(c=>c[2]+'|'+c[1]))
  const rows=[]
  for(const m of missing){
    if(m.through_of||have.has(m.route+'|'+m.name))continue
    if(/,/.test(m.note))throw Error('comma in note: '+m.name)
    rows.push([m.code,m.name,m.route,m.wiki,m.structure,'',m.layout,m.faces,m.tracks,m.shared_with,m.note,m.confidence].join(','))
  }
  const end=lines.at(-1)===''?lines.length-1:lines.length
  return [...lines.slice(0,end),...rows,...lines.slice(end)]
})

// exits.csv / transfers.csv list the codes of every line at a station: a renumbered stop changes its code there.
const swap=(codes,station)=>{
  let list=codes.split(' ')
  for(const [route,name,code] of recodes){
    if(name!==station)continue
    // the old code is the one the route's own prefix gave, except 東京/品川 on JJ (old JJ01/JJ03)
    const old=list.find(c=>c.startsWith(route)&&!rail[route].stops.some(s=>s.name===station&&s.code===c))
    if(old)list=list.map(c=>c===old?code:c)
  }
  return [...new Set(list)].join(' ')
}
const names=new Set(recodes.map(r=>r[1]))
const fix=(cols)=>l=>{
  const m=/^([^,"]+),/.exec(l);if(!m||!names.has(m[1]))return l
  const c=l.split(',')
  for(const i of cols)c[i]=swap(c[i],m[1])
  return c.join(',')
}
edit('docs/stations/exits/exits.csv',lines=>lines.map(fix([1])))
edit('docs/stations/exits/transfers.csv',lines=>lines.map(fix([1,2])))

// docs/pa/station-kana.tsv: one reading per new station name (the rail rows carry none).
edit('docs/pa/station-kana.tsv',lines=>{
  const have=new Set(lines.filter(l=>l.trim()&&!l.startsWith('#')).map(l=>l.split('\t')[0].trim()))
  const rows=[...new Map(missing.map(m=>[m.name,m.kana])).entries()].filter(([n])=>!have.has(n)).map(([n,k])=>n+'\t'+k)
  const end=lines.at(-1)===''?lines.length-1:lines.length
  return [...lines.slice(0,end),...rows,...lines.slice(end)]
})
