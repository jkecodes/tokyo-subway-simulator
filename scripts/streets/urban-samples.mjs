// Sample actual forward-direction rendered cover at 100 m for coverage reporting.
// Through services overlap, so this is service-km, not unique railway km.
import fs from 'node:fs'
import {coverZones} from '../../src/trackStructures.ts'
import {privateCoverZones} from '../../src/private-rail/cover.ts'
const read=p=>JSON.parse(fs.readFileSync(new URL('../../'+p,import.meta.url)))
const courses=read('public/data/courses.json'), runs=read('public/data/track-structures.json').routes
const out={}
for(const [id,[t]] of Object.entries(courses)){
 const orig=[...'GMHTCYZNFAISE','Mb'].includes(id),end=t.stops.at(-1).d
 const zones=privateCoverZones(id,end,1,!orig&&runs[id]?coverZones(t.zones,runs[id][0]):t.zones)
 let i=0,j=0;const a=[]
 for(let start=0;start<end;start+=100){
  const span=Math.min(100,end-start),d=start+span*.5
  while(i+1<zones.length&&zones[i+1][0]<=d)i++
  while(j+2<t.path.length&&t.path[j+1][2]<d)j++
  if(zones[i][1])continue
  const [x,z,s]=t.path[j],[u,v,e]=t.path[j+1],f=(d-s)/(e-s||1)
  a.push([Math.round(x+(u-x)*f),Math.round(z+(v-z)*f),Math.round(d),Math.round(span)])
 }
 out[id]=a
}
console.log(JSON.stringify(out))
