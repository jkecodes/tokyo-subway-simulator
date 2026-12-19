import type {Track,TrackStop} from '../course.ts'
import type {Dir,Line,Point} from '../lines.ts'
import type {StructureRun} from '../trackStructures.ts'
import {isHighSpeed,sampleFor,configs} from './catalog.ts'
/** Profile elevations are simulation values, not railway survey levels. Only
 * portal brackets around Ueno are approximate until an independently tagged cover pack is loaded. */
export function highSpeedTrack(line:Line,dir:Dir):Track|undefined{
 const c=line.code;if(!isHighSpeed(c))return
 const L=line.length,forward=dir===1
 // The source snaps both Tokyo termini to the common station centre. The
 // first BX edge is only 12 m; don't extrapolate this switch-like kink onto
 // the unmeasured half-platform. Smooth only the first 203 m inside the station.
 const pts=c==='BX'?line.path.filter((_,i)=>i!==1):line.path
 const path:Point[]=forward?pts:pts.slice().reverse().map(([x,y,d])=>[x,y,L-d])
 const cfg=configs[c],sample=sampleFor(c,dir,line.sampleNumber)!
 const alt=c==='BX'?[14,4,21]:[14,-22,24],ground=c==='BX'?[4,4,7]:[4,5,11]
 const indices=forward?[0,1,2]:[2,1,0]
 const stops:TrackStop[]=indices.map((i,k)=>({i,d:forward?line.stops[i].d:L-line.stops[i].d,side:(k===1?-1:1) as Dir,
   src:1,span:line.train.count*line.train.length+16,width:9,layout:'island',platform:String(sample.platforms[k]),level:cfg.levels[i],railZ:alt[i],ground:ground[i],elevationSource:'model'}))
 const profile:[number,number,number][]=stops.map(t=>[t.d,t.railZ!,Math.min(225,line.train.count*line.train.length/2+9)])
 let cover:StructureRun[]=c==='BX'?[[0,'unknown']]:[[0,'unknown'],[1980,'tunnel'],[6550,'unknown']]
 if(!forward){const old=cover;cover=old.map((v,i)=>[(i+1===old.length?0:L-old[i+1][0]),v[1]] as StructureRun).reverse()}
 const zones:Track['zones']=cover.map(([d,kind])=>[d,kind==='tunnel'?1:0,c==='NX'?110:175])
 return {path,stops,zones,profile,structures:cover}
}

