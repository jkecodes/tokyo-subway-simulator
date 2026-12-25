import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Ground,alignmentAt,measuredGap,mappedFormation} from '../src/infrastructure/ground.ts'
import {elevation} from '../src/course.ts'
const file=(s)=>readFileSync(new URL('../public/data/'+s,import.meta.url))
const courses=JSON.parse(file('courses.json')), {routes,junctions}=JSON.parse(file('infrastructure/routes.json'))
const read=s=>gunzipSync(file('infrastructure/'+s))
const buf=read('ground.bin'), ground=new Ground(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength))
test('GSI terrain is in metres, offline, continuous on neighbouring tiles but not invented offshore',()=>{
 assert.equal(ground.tile.size,3443);assert.equal(ground.at(1e7,1e7),null)
 const mid=routes.JV[0].bridge.reduce((x,y)=>(x+y)/2)
 const p=alignmentAt(routes.JV[0].alignment,mid),low=ground.at(p.x,p.z)
 assert.ok(low>170&&low<350,'mountain valley terrain, not a flat datum: '+low)
 let max=-Infinity;for(const [key,buf] of ground.tile)if(key.startsWith('-5'))for(const h of buf)max=Math.max(max,h/10)
 assert.ok(max>500)
 const numeric=[...ground.tile.values()].find(r=>r.some(v=>v===-32768));assert.ok(numeric)
})
test('DEM-derived ride profiles keep sourced railhead profiles intact and all simulation grades finite',()=>{
 const unprofiledPrivate=new Set(['IN','SW','KA','OT','KM','AP','OH','KO','KS']);let missing=0
 let changed=0,knots=0
 for(const [k,pair] of Object.entries(courses))for(const [i,c] of pair.entries()){
   if(!routes[k]){
     assert.ok(unprofiledPrivate.has(k),'unexpected missing rail profile: '+k);missing++
     // The six later legal alignments are not a height/bridge survey. Keep the course profile; never copy another line.
     assert.ok(c.profile.length>=2);for(let j=1;j<c.profile.length;j++)assert.ok(Number.isFinite(elevation(c.profile,(c.profile[j-1][0]+c.profile[j][0])/2)),k)
     continue
   }
   const t=routes[k][i],published=c.stops.some(s=>['toei','shared','published'].includes(s.elevationSource))
   if(published)assert.equal(t.profile,undefined,k+' replaced a sourced railhead')
   if(!t.profile)continue;changed++;knots+=t.profile.length
   for(let j=1;j<t.profile.length;j++){
     const [a,y,p]=t.profile[j-1],[b,z,q]=t.profile[j]
     assert.ok(b-a-p-q>0)
     const m=(a+p+b-q)/2
     assert.ok(Math.abs(elevation(t.profile,m+.5)-elevation(t.profile,m-.5))<.053,k+' implausible model grade')
     assert.ok(Number.isFinite(y+z))
   }
 }
 assert.equal(missing,18);assert.equal(changed,74);assert.equal(knots,15899) // p20: 三河島・南千住 level the JJ profile and the redrawn stretch drops knots; was 15905 (+7: JS 横浜–戸塚 takes the JO profile there (docs/next-stop-signs.md)
})
test('four-track data are source ways, not symmetric offsets; both directions and true switch endpoints survive',()=>{
 for(const [k,partner] of [['DT','OM'],['OM','DT'],['JB','JC'],['JC','JB']])for(const r of routes[k]){
   assert.ok(r.neighbors.some(n=>n[8]===partner));assert.ok(r.neighbors.some(n=>n[8]==='switch'))
   assert.ok(r.neighbors.every((n,i,t)=>Number.isSafeInteger(n[7])&&(!i||t[i-1][0]<=n[0])))
   const d=r.neighbors.find(n=>n[8]===partner&&mappedFormation(r,n[0]))[0]
   assert.ok(mappedFormation(r,d));assert.equal(mappedFormation(r,-50),false)
   assert.ok(r.gaps.length>0 && r.gaps.every(g=>g[1]>2.7 && g[1]<34));assert.equal(measuredGap(r,-50),null)
 }
 assert.deepEqual(routes.DT[0].outerPlatforms,routes.DT[1].outerPlatforms)
 assert.equal(routes.DT[0].outerPlatforms.length,2)
})
test('grade-separated crossings preserve the measured order wherever both running ways match',()=>{
 let supported=0
 for(const j of junctions){
   const heights={}
   for(const pair of Object.values(routes))for(const r of pair){
     if(r.scene!==j.area)continue
     for(const side of ['upper','lower']){
       const near=(r.alignment||[]).flatMap(a=>a.samples).filter(([d,x,z,id])=>id===j[side]&&Math.hypot(x-j.xy[0],z-j.xy[1])<=40).sort((a,b)=>Math.hypot(a[1]-j.xy[0],a[2]-j.xy[1])-Math.hypot(b[1]-j.xy[0],b[2]-j.xy[1]))[0]
       if(near)heights[side]=elevation(r.profile,near[0])
     }
   }
   if('upper' in heights&&'lower' in heights){supported++;assert.ok(heights.upper-heights.lower>4)}
 }
 assert.equal(junctions.length,6);assert.equal(supported,5)
})
test('riverbanks retain source IDs, islands and the bridge remains single-track both directions',()=>{
 const w=JSON.parse(read('water.bin'))
 assert.ok(w.features.some(x=>x[1]==='多摩川')); assert.ok(Object.values(w.tiles).some(list=>list.some(([,p])=>p.length>1)))
 for(const t of routes.JV){assert.equal(t.bridge[1]-t.bridge[0],105.5);assert.ok(alignmentAt(t.alignment,(t.bridge[0]+t.bridge[1])/2));assert.equal(t.neighbors,undefined)
   const mid=(t.bridge[0]+t.bridge[1])/2,at=alignmentAt(t.alignment,mid);const clearance=elevation(t.profile,mid)-ground.at(at.x,at.z)
   assert.ok(clearance>18&&clearance<31,'bridge must clear the valley, not plunge toward an unknown antique station datum')
}
})

test('Jōban bridge is direction-matched, not copied onto all nearby commuting lines',()=>{
 const a=routes.JJ[0].truss,b=routes.JJ[1].truss
 assert.deepEqual(a[0][2],[317467639,601853570]);assert.deepEqual(b[0][2],[317467644])
 for(const v of [a,b]){assert.equal(v.length,1);assert.ok(v[0][1]-v[0][0]>495&&v[0][1]-v[0][0]<510)}
 assert.ok(routes.JL.every(t=>!t.truss))
})
