// DEM metres from bundled GSI-derived 64 m grid; no invented track-survey precision.
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {geometry} from '../../src/shinkansen/alignment.ts'
import {cover} from '../../src/shinkansen/cover.ts'
import {Ground} from '../../src/infrastructure/ground.ts'
import {pointAt} from '../../src/lines.ts'
import {structureAt} from '../../src/trackStructures.ts'
const raw=gunzipSync(readFileSync('public/data/infrastructure/ground.bin')),dem=new Ground(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength)),profiles={},stations={}
for(const [code,g]of Object.entries(geometry)){
 const L=g.points.at(-1)[2],ds=g.indices.map(i=>g.points[i][2]);stations[code]=[]
 const add=(d,at=-1)=>{const p=pointAt(g.points,d),e=dem.at(p.x,p.y),known=e!==null,ground=e??[4,code==='NX'?5:4,code==='NX'?11:7][at]??5
 const inferred=structureAt(cover[code],d),underground=code==='NX'&&d>=2400&&d<=5250
 const offset=at>=0?(code==='NX'?[9,-25,12]:[9,0,12])[at]:underground||inferred==='tunnel'||inferred==='underground'?-12:inferred==='elevated'?8:inferred==='surface'?1.25:4
 if(at>=0)stations[code].push([+ground.toFixed(1),known])
 return [d,ground+offset,at>=0?210:0]}
 const pts=ds.map((d,i)=>add(d,i))
 for(let d=400;d<L;d+=400)if(ds.every(st=>Math.abs(st-d)>550))pts.push(add(d))
 pts.sort((a,b)=>a[0]-b[0])
 // Offsets above are schematic. Constrain gradients instead of multiplying DEM
 // noise through a tunnel/bridge transition, preserving station platform levels.
 for(let pass=0;pass<10;pass++){
  for(const [i,p] of pts.entries()){if(p[2])continue
   for(const n of [pts[i-1],pts[i+1]].filter(Boolean)){const bound=(Math.abs(p[0]-n[0])-n[2]-35)*.021;p[1]=Math.max(n[1]-bound,Math.min(n[1]+bound,p[1]))}
  }
 }
 profiles[code]=pts.map(([d,h,w])=>[d,+h.toFixed(2),w])
}
writeFileSync('src/shinkansen/profile.ts','// GSI DEM + estimated structural offsets, NOT surveyed rail heights.\nexport const profiles:Record<string,[number,number,number][]>='+JSON.stringify(profiles)+'\nexport const groundSamples:Record<string,[number,boolean][]>='+JSON.stringify(stations)+'\n')

