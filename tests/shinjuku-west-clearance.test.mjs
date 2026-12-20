// Guided-walk clearance (scripts/stations/clearance-lib.mjs walkFindings) for the public
// commerce passages: a body probe along each site's guide must not pass through any drawn box
// or plaque. clearance-lib patches prototypes, so this file runs in its own process.
import test from 'node:test'
import assert from 'node:assert/strict'
import {walkFindings} from '../scripts/stations/clearance-lib.mjs'
const {sites}=await import('../src/commerce/registry.ts')
const {CommerceView}=await import('../src/commerce/view.ts')
const {westPlaza}=await import('../src/shinjuku-commerce/west-footprint.ts')
const along=(site,pts)=>{
 const len=[0];for(let i=1;i<pts.length;i++)len.push(len[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]))
 return {length:len.at(-1),sample(d){let i=1;while(i<pts.length-1&&len[i]<d)i++;const a=pts[i-1],b=pts[i],u=Math.min(1,Math.max(0,(d-len[i-1])/((len[i]-len[i-1])||1)));const x=a[0]+(b[0]-a[0])*u,z=a[1]+(b[1]-a[1])*u;return {x,z,y:site.elevation(x,z)}}}
}
for(const site of sites){
 test(site.id+': guide walk clears every fixture, plaque and gate frame',()=>{
  const view=new CommerceView(site,site.ends[0]??{point:site.guide[0],facing:0}) // sites reached only by public links have no railway end
  const walks=site.id==='shinjuku-west'?[westPlaza.spine,...Object.values(westPlaza.paths)]:[site.guide]
  const found=walks.flatMap((pts,i)=>walkFindings(site.id,'guide '+i,{scene:view.scene,walk:along(site,pts)}))
  view.dispose()
  assert.deepEqual(found,[])
 })
}
