/** Physical (not exaggerated) terrain metres in the existing local Mercator projection.
 * Optional samples remain null at sea/no-data; zero is a real elevation. */
import {unzip} from '../city.ts'
export type XY=[number,number]
export type SurveyLine={range:[number,number];samples:[number,number,number,number][]; service:string}
export type Neighbor=[d:number,x:number,z:number,y:number,ex:number,ez:number,ey:number,way:number,service:string]
export type RouteAdditions={
  profile?:[number,number,number][]; water?:[number,number,number][];
  alignment?:SurveyLine[]; scene?:string; bridge?:[number,number]; truss?:[number,number,number[]][]; neighbors?:Neighbor[]; gaps?:XY[]; outerPlatforms?:string[]
}
export type Catalog={routes:Record<string,[RouteAdditions,RouteAdditions]>}
export class Ground{
 readonly tile=new Map<string,Int16Array>()
 readonly step:number
 readonly n:number
 constructor(buf:ArrayBuffer){
  const v=new DataView(buf)
  if(v.getUint32(0)!==0x4a44454d||v.getUint16(4,true)!==1)throw Error('Invalid DEM header')
  this.step=v.getUint16(6,true);this.n=v.getUint16(8,true)
  const a=new Int16Array(buf,10),l=(this.n+1)**2
  if(this.n!==16||this.step!==64||a.length%(l+2)!==0)throw Error('Invalid DEM tile record')
  for(let i=0;i<a.length;i+=l+2)this.tile.set(a[i]+','+a[i+1],a.subarray(i+2,i+2+l))
 }
 at(x:number,z:number){
  const {n,step}=this,size=n*step,i=Math.floor(x/size),j=Math.floor(z/size),a=this.tile.get(i+','+j)
  if(!a)return null
  const u=x/step-i*n,v=z/step-j*n,c=Math.min(n-1,Math.floor(u)),r=Math.min(n-1,Math.floor(v)),f=u-c,g=v-r,p=r*(n+1)+c
  const h=[a[p],a[p+1],a[p+n+1],a[p+n+2]]
  if(h.some(h=>h===-32768))return null
  return ((1-g)*((1-f)*h[0]+f*h[1])+g*((1-f)*h[2]+f*h[3]))/10
 }
}
export type Water={
 features:[string,string][];tiles:Record<string,[number,XY[][]][]>
}
export let terrain:Ground|undefined
let cached:Promise<Catalog>|undefined,hydro:Promise<Water>|undefined
export function loadInfrastructure(){
 return cached??=Promise.all([unzip('/data/infrastructure/ground.bin'),fetch('/data/infrastructure/routes.json').then(async r=>{
    if(!r.ok)throw Error('Route infrastructure unavailable');return await r.json() as Catalog
 })]).then(([b,c])=>{terrain=new Ground(b);return c}).catch(e=>{cached=undefined;throw e})
}
export function waterAtlas(){return hydro??=unzip('/data/infrastructure/water.bin').then(b=>JSON.parse(new TextDecoder().decode(b)) as Water).catch(e=>{hydro=undefined;throw e})}

/** Only ease between the old centreline and dated OSM alignment at the ends.
 * Internally, physical UP/DOWN paths follow different, tagged oneway ways. */
export function alignmentAt(rows:SurveyLine[]|undefined,d:number){
 const row=rows?.find(r=>r.range[0]<=d&&r.range[1]>=d)
 if(!row)return null
 const a=row.samples;let l=0,h=a.length-1
 while(l+1<h){const m=(l+h)>>>1;if(a[m][0]<=d)l=m;else h=m}
 const q=a[l],r=a[l+1],u=Math.max(0,Math.min(1,(d-q[0])/(r[0]-q[0])))
 const v=Math.min(1,(d-row.range[0])/32,(row.range[1]-d)/32),w=v*v*(3-2*v)
 return {x:q[1]+(r[1]-q[1])*u,z:q[2]+(r[2]-q[2])*u,w,way:u<.5?q[3]:r[3]}
}

/** Left bound of a distance-sorted immutable table; no full scan per track section. */
export function lowerBound(rows:ReadonlyArray<readonly number[]|Neighbor>,d:number){
 let lo=0,hi=rows.length
 while(lo<hi){const m=(lo+hi)>>>1;if(rows[m][0]<d)lo=m+1;else hi=m}
 return lo
}
export function measuredGap(extra:RouteAdditions|undefined,d:number){
 const rows=extra?.gaps;if(!rows?.length)return null
 const i=lowerBound(rows,d)
 if(i===0||i===rows.length)return null
 const [a,u]=rows[i-1],[b,v]=rows[i];return b-a>18?null:u+(v-u)*(d-a)/(b-a)
}
export function mappedFormation(extra:RouteAdditions|undefined,d:number){
 const rows=extra?.neighbors
 if(!rows?.length||!extra?.alignment?.some(a=>a.range[0]+8<=d&&d<=a.range[1]-8))return false
 const i=lowerBound(rows,d-12);return i<rows.length&&rows[i][0]<=d+12
}
