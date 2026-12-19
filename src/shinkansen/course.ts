import {cover as geomCover} from './cover.ts'
import {profiles,groundSamples} from './profile.ts'
import type {Track,TrackStop} from '../course.ts'
import type {Dir,Line,Point} from '../lines.ts'
import type {StructureRun} from '../trackStructures.ts'
import {isHighSpeed,sampleFor,configs} from './catalog.ts'
/** Profile elevations are simulation values, not railway survey levels. GSI structure evidence is partial; the
 * Ueno twilight transition and height offsets are explicitly approximated. */
export function highSpeedTrack(line:Line,dir:Dir):Track|undefined{
 const c=line.code;if(!isHighSpeed(c))return
 const L=line.length,forward=dir===1
 // The source snaps both Tokyo termini to the common station centre. The
 // first BX edge is only 12 m; don't extrapolate this switch-like kink onto
 // the unmeasured half-platform. Smooth only the first 309 m inside the station.
 const pts=c==='BX'?line.path.filter((_,i)=>i!==1&&i!==2):line.path
 const path:Point[]=forward?pts:pts.slice().reverse().map(([x,y,d])=>[x,y,L-d])
 const cfg=configs[c],sample=sampleFor(c,dir,line.sampleNumber)!
 const base=profiles[c],alt=base.filter(p=>p[2]>0).map(p=>p[1]),ground=groundSamples[c].map(p=>p[0])
 const indices=forward?[0,1,2]:[2,1,0]
 const stops:TrackStop[]=indices.map((i,k)=>({i,d:forward?line.stops[i].d:L-line.stops[i].d,side:(k===1?-1:1) as Dir,
   src:1,span:line.train.count*line.train.length+16,width:9,layout:'island',platform:String(sample.platforms[k]),level:cfg.levels[i],railZ:alt[i],ground:ground[i],elevationSource:'model'}))
 const profile:Track['profile']=forward?base:base.slice().reverse().map(([d,h,w])=>[L-d,h,w])
 const geom=geomCover[c]
 const cover:StructureRun[]=forward?geom:geom.map((v,i)=>[(i===geom.length-1?0:L-geom[i+1][0]),v[1]] as StructureRun).reverse()
 // Ueno B4 and the operator's Akihabara–Ueno tunnel description bound a
 // schematic buried interval even where independent GSI map matching is uncertain.
 const boundaries=new Set(cover.map(r=>r[0]));if(c==='NX'){boundaries.add(forward?2400:L-5250);boundaries.add(forward?5250:L-2400)}
 const zones:Track['zones']=[]
 for(const d of [...boundaries].sort((a,b)=>a-b)){
   const kind=cover.findLast(r=>r[0]<=d)![1],q=forward?d+.01:L-d-.01
   const buried=kind==='tunnel'||kind==='underground'||c==='NX'&&q>=2400&&q<=5250
   zones.push([d,buried?1:0,c==='NX'?110:175])
 }
 return {path,stops,zones,profile,structures:cover}
}

