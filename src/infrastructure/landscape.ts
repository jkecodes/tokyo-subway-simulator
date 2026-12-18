import * as T from 'three'
import {sampleTriangle} from '../streets/geometry.ts'
import type {Course} from '../course.ts'
import {terrain,waterAtlas,type Ground,type XY,type Water} from './ground.ts'
import {arakawa} from '../scene/riverside.ts'
const matColor=new T.Color()
/** Offline terrain/water chunks. Use scene x/z, never rotate a rectangle to fake a river. */
export class CorridorLandscape{
 private meshes=new Map<string,T.Group>()
 private hydro?:Water
 private land=new T.MeshStandardMaterial({vertexColors:true,roughness:1,side:T.DoubleSide})
 private river:T.Material
 private c:Course
 private scene:T.Scene
 private key=''
 private close=new Map<string,[number,number,number][]>()
 private disabled=false
 constructor(c:Course,scene:T.Scene,water:T.Material){
  this.c=c;this.scene=scene;this.river=water
  // DEM is bare earth, not an obstacle/cut survey. Keep local coarse terrain
  // below the rail only close to open tracks; do not carve subway paths.
  for(let d=0;d<=c.length;d+=20){
   if(c.tunnel(d))continue
   const p=c.frame(d),i=Math.floor(p.x/128),j=Math.floor(p.z/128),k=i+','+j
   if(!this.close.has(k))this.close.set(k,[])
   this.close.get(k)!.push([p.x,p.z,p.y])
  }
 }
 async load(){this.hydro=await waterAtlas()}
 private groundY(x:number,z:number,y:number){
  const i=Math.floor(x/128),j=Math.floor(z/128)
  let h=y
  for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++)for(const [u,v,e] of this.close.get(a+','+b)??[]){
   const r=Math.hypot(u-x,v-z)
   if(r<96)h=Math.min(h,e-.58+Math.max(0,r-32)*.35)
  }
  return h
 }
 private gridHeights=new Map<string,number|null>()
 /** Sample the terrain actually drawn, including the local railway cutting. */
 surface(x:number,z:number):number|null{
  const g=terrain;if(!g)return null
  const {step}=g,ix=Math.floor(x/step),iz=Math.floor(z/step)
  const h=(i:number,j:number)=>{
   const id=i+','+j;if(this.gridHeights.has(id))return this.gridHeights.get(id)!
   const n=g.n,tx=Math.floor(i/n),tz=Math.floor(j/n)
   // Shared border nodes can belong to the last tile at the survey boundary.
   let v:number|undefined
   for(const a of i%n===0?[tx,tx-1]:[tx])for(const b of j%n===0?[tz,tz-1]:[tz]){
    const t=g.tile.get(a+','+b);if(t){const w=t[(j-b*n)*(n+1)+(i-a*n)];if(w!==-32768)v=w}
   }
   const y=v==null?null:this.groundY(i*step,j*step,v/10)
   if(this.gridHeights.size>20000)this.gridHeights.clear()
   this.gridHeights.set(id,y);return y
  }
  const a=h(ix,iz),b=h(ix+1,iz),c=h(ix,iz+1),d=h(ix+1,iz+1)
  if(a===null||b===null||c===null||d===null)return null
  return sampleTriangle(x/step-ix,z/step-iz,a,b,c,d)
 }
 private chunk(i:number,j:number,g:Ground){
  const group=new T.Group();group.name='Survey terrain '+i+','+j
  const {step,n}=g,size=n*step,x0=i*size,z0=j*size,buf=g.tile.get(i+','+j)
  if(!buf)return group
  const p:number[]=[],col:number[]=[],idx:number[]=[]
  for(let r=0;r<=n;r++)for(let c=0;c<=n;c++){
   const v=r*(n+1)+c,x=x0+c*step,z=z0+r*step,y=buf[v]/10
   p.push(x,buf[v]===-32768?-1:this.groundY(x,z,y),z)
   const h=Math.max(0,Math.min(1,(y-60)/210))
   matColor.setRGB(.115-.047*h,.137+.012*h,.106-.037*h);col.push(matColor.r,matColor.g,matColor.b)
   if(c<n&&r<n){const a=v,b=v+1,d=v+n+1,e=d+1
    if([buf[a],buf[b],buf[d]].every(v=>v!==-32768))idx.push(a,d,b)
    if([buf[b],buf[d],buf[e]].every(v=>v!==-32768))idx.push(b,d,e)
   }
  }
  const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(p,3));geom.setAttribute('color',new T.Float32BufferAttribute(col,3));geom.setIndex(idx);geom.computeVertexNormals();group.add(new T.Mesh(geom,this.land))
  const wp:number[]=[]
  // Clip by real outer and inner rings upstream. Subdivide triangles to drape
  // long river reaches on the same DEM; water levels are approximate, not tidal readings.
  const tri=(a:XY,b:XY,c:XY,depth=0)=>{
   const edges=[[a,b,c],[b,c,a],[c,a,b]].sort((u,v)=>Math.hypot(v[0][0]-v[1][0],v[0][1]-v[1][1])-Math.hypot(u[0][0]-u[1][0],u[0][1]-u[1][1]))
   const [u,v,w]=edges[0]
   if(depth<8&&Math.hypot(u[0]-v[0],u[1]-v[1])>72){
    const m:XY=[(u[0]+v[0])/2,(u[1]+v[1])/2];tri(u,m,w,depth+1);tri(m,v,w,depth+1);return
   }
   // Earcut triangulates in x/z; keep normals looking up for a front-side material.
   const order=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])>0?[a,c,b]:[a,b,c]
   for(const [x,z] of order)wp.push(x,(g.at(x,z)??0)+.55,z)
  }
  for(const [,rings] of this.hydro?.tiles[i+','+j]??[]){
   const [outer,...holes]=rings.map(r=>r.slice(0,-1).map(([x,z])=>new T.Vector2(x,z)))
   if(outer.length<3)continue
   const pts=[...outer,...holes.flat()],indices=T.ShapeUtils.triangulateShape(outer,holes)
   for(const f of indices)tri(...f.map(k=>[pts[k].x,pts[k].y] as XY) as [XY,XY,XY])
  }
  if(wp.length){const water=new T.BufferGeometry();water.setAttribute('position',new T.Float32BufferAttribute(wp,3));group.add(new T.Mesh(water,this.river))}
  return group
 }
 update(d:number,streetEye?:{x:number;z:number}){
  if(this.disabled||!terrain||!this.hydro)return
  const c=this.c,p=streetEye??c.frame(d),i=Math.floor(p.x/1024),j=Math.floor(p.z/1024)
  const active=!!streetEye||!c.tunnel(d)||!c.tunnel(d+300)||!c.tunnel(d-300)
  // The existing detailed Tozai model includes engineered banks, water, roads and terrain here.
  const special=c.line.code==='T'&&arakawa(c,d),k=i+','+j+':'+active+':'+special
  if(this.key===k)return
  this.key=k;const want=new Set<string>()
  if(active&&!special)for(let x=i-2;x<=i+2;x++)for(let z=j-2;z<=j+2;z++){
   const key=x+','+z;if(!terrain.tile.has(key))continue
   want.add(key)
   if(!this.meshes.has(key)){const chunk=this.chunk(x,z,terrain);this.meshes.set(key,chunk);this.scene.add(chunk)}
  }
  for(const [id,m] of this.meshes)if(!want.has(id)){this.drop(m);this.meshes.delete(id)}
 }
 private drop(m:T.Group){m.removeFromParent();m.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()})}
 dispose(){this.disabled=true;for(const m of this.meshes.values())this.drop(m);this.meshes.clear();this.land.dispose()}
}
