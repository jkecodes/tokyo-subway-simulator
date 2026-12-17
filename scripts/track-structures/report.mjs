// Print station-relative runs in travel order. No network, no dependencies.
// e.g. node scripts/track-structures/report.mjs DT 0
import {readFileSync} from 'node:fs'
const read=n=>JSON.parse(readFileSync(new URL('../../public/data/'+n,import.meta.url)))
const co=read('courses.json'), rail=read('rail.json'), table=read('track-structures.json')
const [code,orientation='0']=process.argv.slice(2)
if(!(code in table.routes)||!['0','1'].includes(orientation)){
  console.error('Usage: node scripts/track-structures/report.mjs <'+Object.keys(table.routes).sort().join('|')+'> [0|1]');process.exit(2)
}
const track=co[code][+orientation], runs=table.routes[code][+orientation], stop=s=>rail[code].stops[s.i]
console.log('from station\tto station\tfrom m (course)\tto m (course)\tkind')
for(const [i,s] of track.stops.slice(0,-1).entries()){
  const next=track.stops[i+1]
  for(const [j,[d,k]] of runs.entries()){
    const from=Math.max(s.d,d),to=Math.min(next.d,runs[j+1]?.[0]??next.d)
    if(to>from)console.log([stop(s).name,stop(next).name,from.toFixed(1),to.toFixed(1),k].join('\t'))
  }
}
