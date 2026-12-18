import fs from 'node:fs'
import {networkFrom} from '../../src/lines.ts'
import {Course} from '../../src/course.ts'
import {coverZones} from '../../src/trackStructures.ts'
import {resolveSites} from '../../src/crossings.ts'
import {gapAt} from '../../src/scene/way.ts'
const json=(name)=>JSON.parse(fs.readFileSync(new URL('../../public/data/'+name+'.json',import.meta.url)))
const db=json('crossing-sites'),tracks=json('courses'),structures=json('track-structures'),net=networkFrom(json('rail'))
const unique=new Set(),lines=new Set(), stats={}
for(const [code,pair] of Object.entries(tracks)){
  if(!db.routes[code]?.some(a=>a.length))continue
  stats[code]=[]
  for(const [di,t] of pair.entries()){
    t.structures=structures.routes[code][di]
    if(![...'GMHTCYZNFAISE','Mb'].includes(code))t.zones=coverZones(t.zones,t.structures)
    const c=new Course(net[code],di?-1:1,tracks),sites=resolveSites(c,db,gapAt)
    stats[code].push(sites.map(s=>s.id))
    for(const s of sites){unique.add(s.id);lines.add(code)}
  }
}
const count=(ids,f)=>[...ids].filter(id=>f(db.sites[id])).length
const sg=new Set(stats.SG.flat())
console.log('unique rendered sites',unique.size,'route ids',lines.size,'gates',count(unique,s=>s.gate),'lights',count(unique,s=>s.light),'bells',count(unique,s=>s.bell))
console.log('SG',sg.size,'gates',count(sg,s=>s.gate),'lights',count(sg,s=>s.light),'bells',count(sg,s=>s.bell))
console.log('placeable unique sites / direction',Object.fromEntries(Object.entries(stats).map(([c,p])=>[c,p.map(a=>a.length)])))
