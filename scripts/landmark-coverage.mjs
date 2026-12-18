// Offline inventory: node scripts/landmark-coverage.mjs [--candidates WIKIDATA_SPARQL.json]
// Map distance measures likely viewing opportunities, not verified lines of sight.
import {readFileSync} from 'node:fs'
import {landmarks,projectLandmark} from '../src/scene/landmarks/catalog.ts'
const tracks=JSON.parse(readFileSync(new URL('../public/data/courses.json',import.meta.url)))
const inventory=landmarks.map(l=>({...l,modelled:true}))
const seen=new Set(inventory.map(l=>l.id))
const snapshot=JSON.parse(readFileSync(new URL('../docs/landmarks/wikidata-candidates.json',import.meta.url)))
for(const [id,name,lat,lon] of snapshot){
  if(seen.has(id))continue
  seen.add(id);const [x,z]=projectLandmark(lat,lon);inventory.push({id,name,x,z,modelled:false})
}
if(process.argv[2]==='--candidates'){
  for(const row of JSON.parse(readFileSync(process.argv[3])).results.bindings){
    const id=row.item?.value.split('/').at(-1)
    const match=/^Point\(\s*([-\d.]+)\s+([-\d.]+)\s*\)$/.exec(row.coord?.value??'')
    if(!id||!/^Q\d+$/.test(id)||!match||seen.has(id))continue
    seen.add(id);const [x,z]=projectLandmark(+match[2],+match[1])
    inventory.push({id,name:row.itemLabel?.value??id,x,z,modelled:false})
  }
}
const rows=[]
for(const l of inventory){
  let best=Infinity,line='',at=0
  for(const [code,[track]] of Object.entries(tracks)){
    let zone=0
    for(let j=1;j<track.path.length;j++){
      const [x,z,d]=track.path[j-1],[x1,z1,d1]=track.path[j]
      while(zone+1<track.zones.length&&track.zones[zone+1][0]<=d)zone++
      // Split the actual polyline segment at each portal; don't convert a partly
      // underground edge into an entirely outdoor one.
      const dx=x1-x,dz=z1-z,n=dx*dx+dz*dz
      if(!n||!(d1>d))continue
      const snap=((l.x-x)*dx+(l.z-z)*dz)/n
      for(let q=zone;q<track.zones.length&&track.zones[q][0]<d1;q++){
        if(track.zones[q][1])continue
        const lo=Math.max(0,(track.zones[q][0]-d)/(d1-d)),hi=Math.min(1,((track.zones[q+1]?.[0]??d1)-d)/(d1-d))
        const t=Math.max(lo,Math.min(hi,snap)),dist=Math.hypot(l.x-x-t*dx,l.z-z-t*dz)
        if(dist<best){best=dist;line=code;at=d+t*(d1-d)}
      }
    }
  }
  rows.push([l.id,l.name,l.modelled?'modelled':'candidate',line,Math.round(at),Math.round(best)])
}
const quote=s=>'"'+String(s).replaceAll('"','""')+'"'
console.log('wikidata,name,status,nearest_surface_route,chainage_m,distance_to_track_m')
for(const row of rows.sort((a,b)=>a[5]-b[5]))console.log(row.map(quote).join(','))
