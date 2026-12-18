// Offline source inventory. Counts candidates before rail/landmark clearance
// and streaming, not simultaneously drawn buildings or surveyed real uses.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {chooseSkin,gable,polygonArea,skinNames} from '../../src/streets/skin-profile.ts'
const root=new URL('../../public/data/',import.meta.url),read=s=>JSON.parse(readFileSync(new URL(s,root)))
const urban=read('urban/index.json'),base=read('streets/index.json'),colour=read('urban/facade-colours.json')
const styles=Object.fromEntries(skinNames.map(v=>[v,0]));let total=0,pitched=0,hipped=0;const offsets=new Map()
function visit(cell,rows,scale){
 const [a,b]=cell.split(',').map(Number)
 const start=offsets.get(cell)||0;offsets.set(cell,start+rows.b.length)
 for(const [i,[h,...rings]] of rows.b.entries()){
  const polys=rings.map(r=>{const p=[];for(let i=0;i<r.length;i+=2)p.push({x:a*256+r[i]*scale,y:b*256+r[i+1]*scale})
   if(p.length&&p[0].x===p.at(-1).x&&p[0].y===p.at(-1).y)p.pop();return p})
  const [outer,...holes]=polys,x=outer.map(p=>p.x),z=outer.map(p=>p.y)
  const s=chooseSkin(.5*(Math.min(...x)+Math.max(...x)),.5*(Math.min(...z)+Math.max(...z)),h,polygonArea(outer)-holes.reduce((t,p)=>t+polygonArea(p),0),colour.zones[cell]?.[start+i])
  styles[skinNames[s.style]]++;total++;if(s.variant!==3&&gable(outer,!!holes.length,h||6.2,s.style)){if(s.variant===1)hipped++;else pitched++}
 }
}
for(const k of base.tiles)visit(k,read('streets/'+k.replace(',','_')+'.json'),1)
for(const p of Object.keys(urban.packs)){const pack=JSON.parse(gunzipSync(readFileSync(new URL('urban/'+p+'.bin',root))))
 for(const [k,r] of Object.entries(pack))visit(k,r,.1)
}
console.log(JSON.stringify({total,styles,gabled:pitched,hipped,mappedZone:colour.withinMappedZone,mappedWallColours:colour.matched},null,2))
