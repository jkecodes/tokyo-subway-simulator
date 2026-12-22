import * as T from 'three'
import {sampleTriangle} from '../streets/geometry.ts'
import type {Course} from '../course.ts'
import {mappedFormation,terrain,waterAtlas,type Ground,type XY,type Water} from './ground.ts'
import {nearPortal} from './portals.ts'
import {arakawa} from '../scene/riverside.ts'
import {gapAt} from '../scene/way.ts'
import {groundCover} from '../scene/ground-cover.ts'
import type {Surfaces} from '../scene/materials.ts'
const matColor=new T.Color()
/** Subdivisions of a 64 m DEM cell inside a portal patch: 4 m triangles. */
const FINE=16
/** Next to open track the drawn ground stays this far under the rail head. */
const DROP=.58
const OFF=1<<20
const key2=(i:number,j:number)=>(i+OFF)*2097152+(j+OFF)
const mod=(a:number,b:number)=>((a%b)+b)%b
type Plan=[number,number]
/** Separating-axis test of two convex polygons in plan (x, z). */
function overlap(a:Plan[],b:Plan[]){
 for(const poly of [a,b])for(let i=0;i<poly.length;i++){
  const p=poly[i],q=poly[(i+1)%poly.length],nx=q[1]-p[1],nz=p[0]-q[0]
  let a0=Infinity,a1=-Infinity,b0=Infinity,b1=-Infinity
  for(const v of a){const t=v[0]*nx+v[1]*nz;if(t<a0)a0=t;if(t>a1)a1=t}
  for(const v of b){const t=v[0]*nx+v[1]*nz;if(t<b0)b0=t;if(t>b1)b1=t}
  if(a1<b0||b1<a0)return false
 }
 return true
}
/** Offline terrain/water chunks. Use scene x/z, never rotate a rectangle to fake a river.
 *
 * The DEM mesh is a 64 m triangle grid, far coarser than a railway cutting.
 * Every triangle that a train's running envelope crosses on open track has
 * all three corners held DROP under the rail, so no interpolated ground can
 * rise into a passing train. Around tunnel portals the cells along the track
 * are subdivided to 4 m: the ramp runs in a narrow cut (walls, aprons and the
 * portal face are drawn with the track) while the hillside over the tunnel
 * keeps its surveyed height instead of being dragged down into a 64 m pit. */
export class CorridorLandscape{
 private meshes=new Map<string,T.Group>()
 private hydro?:Water
 private land=new T.MeshStandardMaterial({vertexColors:true,roughness:1,side:T.DoubleSide})
 private river:T.Material
 private c:Course
 private scene:T.Scene
 private key=''
 private close=new Map<string,[number,number,number][]>()
 /** Coarse DEM cells drawn at FINE resolution. */
 private patch=new Set<number>()
 /** Highest permitted ground at a fine-grid node (coarse node i,j = fine i*FINE,j*FINE). */
 private caps=new Map<number,number>()
 private disabled=false
 constructor(c:Course,scene:T.Scene,water:T.Material,kit?:Surfaces){
  if(kit)groundCover(this.land,kit)
  this.c=c;this.scene=scene;this.river=water
  const zone=(d:number)=>nearPortal(c,d)
  // DEM is bare earth, not an obstacle/cut survey. Keep local coarse terrain
  // below the rail only close to open tracks; do not carve subway paths.
  // Portal approaches get their own narrow cut instead of this broad pit.
  for(let d=0;d<=c.length;d+=20){
   if(c.tunnel(d)||zone(d))continue
   const p=c.frame(d),i=Math.floor(p.x/128),j=Math.floor(p.z/128),k=i+','+j
   if(!this.close.has(k))this.close.set(k,[])
   this.close.get(k)!.push([p.x,p.z,p.y])
  }
  const g=terrain;if(!g)return
  // Plan quads swept by the open-track corridor, with the lowest rail on them.
  const quads:{q:Plan[];cap:number;zone:boolean}[]=[]
  const half=c.line.train.width/2+.3
  const open=(d:number)=>!c.tunnel(d-2)||!c.tunnel(d)||!c.tunnel(d+2)
  let prev:{l:Plan;r:Plan;y:number;zone:boolean}|undefined
  for(let d=-200;d<=c.length+200;){
   const z=zone(d)
   if(open(d)){
    const p=c.frame(d),gap=gapAt(c,d)
    let lo=-half,hi=gap+half
    if(z){
     // Both running envelopes, the retaining walls and any open platforms.
     const s=c.nearest(d),wide=Math.abs(s.d-d)<s.half+3&&s.side<0?4:0
     lo=-2.6-wide;hi=gap+2.6+wide
    }
    const l:Plan=[p.x-p.dz*lo,p.z+p.dx*lo],r:Plan=[p.x-p.dz*hi,p.z+p.dx*hi]
    if(prev)quads.push({q:[prev.l,prev.r,r,l],cap:Math.min(prev.y,p.y)-DROP,zone:prev.zone||z})
    prev={l,r,y:p.y,zone:z}
   }else prev=undefined
   d+=z?1:4
  }
  // Mapped neighbouring ways are drawn as open ballast and rails beside the
  // ridden pair; inside the narrow portal cuts they need their own clearance.
  for(const [d,x0,z0,y0,x1,z1,y1] of c.track.infra?.neighbors??[]){
   if(!zone(d)||!mappedFormation(c.track.infra,d))continue
   const n=Math.hypot(x1-x0,z1-z0);if(n<.35)continue
   const sx=-(z1-z0)/n*1.9,sz=(x1-x0)/n*1.9
   quads.push({q:[[x0-sx,z0-sz],[x0+sx,z0+sz],[x1+sx,z1+sz],[x1-sx,z1-sz]],cap:Math.min(y0,y1)-DROP,zone:true})
  }
  const {step}=g,f=step/FINE
  const cells=(q:Plan[])=>{
   const xs=q.map(v=>v[0]),zs=q.map(v=>v[1])
   return [Math.floor(Math.min(...xs)/step),Math.floor(Math.max(...xs)/step),Math.floor(Math.min(...zs)/step),Math.floor(Math.max(...zs)/step)]
  }
  for(const {q,zone:z} of quads)if(z){
   const [i0,i1,j0,j1]=cells(q)
   for(let i=i0-1;i<=i1+1;i++)for(let j=j0-1;j<=j1+1;j++)this.patch.add(key2(i,j))
  }
  for(const k of [...this.patch]){
   const i=Math.floor(k/2097152)-OFF,j=k-(i+OFF)*2097152-OFF
   if([this.raw(i,j),this.raw(i+1,j),this.raw(i,j+1),this.raw(i+1,j+1)].some(v=>v===null))this.patch.delete(k)
  }
  const tri=(a:Plan,b:Plan,e:Plan):Plan[]=>[a,b,e]
  for(const {q,cap} of quads){
   const [i0,i1,j0,j1]=cells(q)
   const xs=q.map(v=>v[0]),zs=q.map(v=>v[1])
   for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
    if(!this.patch.has(key2(i,j))){
     const a:Plan=[i*step,j*step],b:Plan=[a[0]+step,a[1]],d:Plan=[a[0],a[1]+step],e:Plan=[b[0],d[1]]
     if(overlap(tri(a,d,b),q))for(const [u,v] of [[i,j],[i,j+1],[i+1,j]])this.limit(u*FINE,v*FINE,cap)
     if(overlap(tri(b,d,e),q))for(const [u,v] of [[i+1,j],[i,j+1],[i+1,j+1]])this.limit(u*FINE,v*FINE,cap)
     continue
    }
    const I0=Math.max(i*FINE,Math.floor(Math.min(...xs)/f)),I1=Math.min(i*FINE+FINE-1,Math.floor(Math.max(...xs)/f))
    const J0=Math.max(j*FINE,Math.floor(Math.min(...zs)/f)),J1=Math.min(j*FINE+FINE-1,Math.floor(Math.max(...zs)/f))
    for(let I=I0;I<=I1;I++)for(let J=J0;J<=J1;J++){
     const a:Plan=[I*f,J*f],b:Plan=[a[0]+f,a[1]],d:Plan=[a[0],a[1]+f],e:Plan=[b[0],d[1]]
     if(overlap(tri(a,d,b),q))for(const [u,v] of [[I,J],[I,J+1],[I+1,J]])this.limitFine(u,v,cap)
     if(overlap(tri(b,d,e),q))for(const [u,v] of [[I+1,J],[I,J+1],[I+1,J+1]])this.limitFine(u,v,cap)
    }
   }
  }
 }
 private limit(I:number,J:number,y:number){
  const k=key2(I,J),old=this.caps.get(k)
  if(old===undefined||y<old)this.caps.set(k,y)
 }
 /** A node on a patch edge that borders a coarse cell is not free: it lies on
  * that cell's straight edge. Hold the edge's two coarse ends down instead. */
 private limitFine(I:number,J:number,y:number){
  const mi=mod(I,FINE),mj=mod(J,FINE)
  if(mi!==0&&mj!==0||!this.pinned(I,J))return this.limit(I,J,y)
  if(mi===0&&mj===0)return this.limit(I,J,y)
  const i=Math.floor(I/FINE),j=Math.floor(J/FINE)
  if(mi===0){this.limit(i*FINE,j*FINE,y);this.limit(i*FINE,(j+1)*FINE,y)}
  else{this.limit(i*FINE,j*FINE,y);this.limit((i+1)*FINE,j*FINE,y)}
 }
 /** Whether a node on a cell edge must follow that edge's coarse line. */
 private pinned(I:number,J:number){
  const mi=mod(I,FINE),mj=mod(J,FINE),i=Math.floor(I/FINE),j=Math.floor(J/FINE)
  if(mi===0&&mj===0)return true
  if(mi===0)return !(this.patch.has(key2(i-1,j))&&this.patch.has(key2(i,j)))
  if(mj===0)return !(this.patch.has(key2(i,j-1))&&this.patch.has(key2(i,j)))
  return false
 }
 async load(){this.hydro=await waterAtlas()}
 /** Lowest ground permitted by the broad pit around ordinary open track. */
 private pit(x:number,z:number){
  const i=Math.floor(x/128),j=Math.floor(z/128)
  let h=Infinity
  for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++)for(const [u,v,e] of this.close.get(a+','+b)??[]){
   const r=Math.hypot(u-x,v-z)
   if(r<96)h=Math.min(h,e-DROP+Math.max(0,r-32)*.35)
  }
  return h
 }
 /** DEM node height in metres, null at no-data. */
 private raw(i:number,j:number):number|null{
  const g=terrain;if(!g)return null
  const n=g.n,tx=Math.floor(i/n),tz=Math.floor(j/n)
  // Shared border nodes can belong to the last tile at the survey boundary.
  let v:number|undefined
  for(const a of i%n===0?[tx,tx-1]:[tx])for(const b of j%n===0?[tz,tz-1]:[tz]){
   const t=g.tile.get(a+','+b);if(t){const w=t[(j-b*n)*(n+1)+(i-a*n)];if(w!==-32768)v=w}
  }
  return v==null?null:v/10
 }
 private settle(i:number,j:number,y:number){
  const step=terrain!.step
  return Math.min(y,this.pit(i*step,j*step),this.caps.get(key2(i*FINE,j*FINE))??Infinity)
 }
 private gridHeights=new Map<number,number|null>()
 private coarse(i:number,j:number){
  const id=key2(i,j);if(this.gridHeights.has(id))return this.gridHeights.get(id)!
  const r=this.raw(i,j),y=r===null?null:this.settle(i,j,r)
  if(this.gridHeights.size>20000)this.gridHeights.clear()
  this.gridHeights.set(id,y);return y
 }
 /** Surveyed surface inside a coarse cell, as the coarse mesh would draw it. */
 private natural(I:number,J:number){
  const i=Math.floor(I/FINE),j=Math.floor(J/FINE)
  const a=this.raw(i,j),b=this.raw(i+1,j),c=this.raw(i,j+1),d=this.raw(i+1,j+1)
  if(a===null||b===null||c===null||d===null)return null
  return sampleTriangle(mod(I,FINE)/FINE,mod(J,FINE)/FINE,a,b,c,d)
 }
 private fineHeights=new Map<number,number|null>()
 private node(I:number,J:number):number|null{
  const mi=mod(I,FINE),mj=mod(J,FINE),i=Math.floor(I/FINE),j=Math.floor(J/FINE)
  if(mi===0&&mj===0)return this.coarse(i,j)
  const id=key2(I,J);if(this.fineHeights.has(id))return this.fineHeights.get(id)!
  let y:number|null
  if(this.pinned(I,J)){
   const [p,q,t]=mi===0?[this.coarse(i,j),this.coarse(i,j+1),mj/FINE]:[this.coarse(i,j),this.coarse(i+1,j),mi/FINE]
   y=p===null||q===null?null:p+(q-p)*t
  }else{
   const n=this.natural(I,J),f=terrain!.step/FINE
   y=n===null?null:Math.min(n,this.pit(I*f,J*f),this.caps.get(id)??Infinity)
  }
  if(this.fineHeights.size>200000)this.fineHeights.clear()
  this.fineHeights.set(id,y);return y
 }
 /** Sample the terrain actually drawn, including the local railway cutting. */
 surface(x:number,z:number):number|null{
  const g=terrain;if(!g)return null
  const {step}=g,ix=Math.floor(x/step),iz=Math.floor(z/step)
  if(this.patch.has(key2(ix,iz))){
   const f=step/FINE,I=Math.floor(x/f),J=Math.floor(z/f)
   const a=this.node(I,J),b=this.node(I+1,J),c=this.node(I,J+1),d=this.node(I+1,J+1)
   if(a===null||b===null||c===null||d===null)return null
   return sampleTriangle(x/f-I,z/f-J,a,b,c,d)
  }
  const a=this.coarse(ix,iz),b=this.coarse(ix+1,iz),c=this.coarse(ix,iz+1),d=this.coarse(ix+1,iz+1)
  if(a===null||b===null||c===null||d===null)return null
  return sampleTriangle(x/step-ix,z/step-iz,a,b,c,d)
 }
 private chunk(i:number,j:number,g:Ground){
  const group=new T.Group();group.name='Survey terrain '+i+','+j
  const {step,n}=g,size=n*step,x0=i*size,z0=j*size,buf=g.tile.get(i+','+j)
  if(!buf)return group
  const p:number[]=[],col:number[]=[],idx:number[]=[]
  const shade=(y:number)=>{
   const h=Math.max(0,Math.min(1,(y-60)/210))
   matColor.setRGB(.115-.047*h,.137+.012*h,.106-.037*h);col.push(matColor.r,matColor.g,matColor.b)
  }
  for(let r=0;r<=n;r++)for(let c=0;c<=n;c++){
   const v=r*(n+1)+c,x=x0+c*step,z=z0+r*step,y=buf[v]/10
   p.push(x,buf[v]===-32768?-1:this.settle(i*n+c,j*n+r,y),z)
   shade(y)
  }
  // Fine nodes are shared between neighbouring patch cells (smooth normals);
  // coarse corners reuse the coarse vertices above.
  const fine=new Map<number,number>(),f=step/FINE
  const at=(I:number,J:number)=>{
   if(mod(I,FINE)===0&&mod(J,FINE)===0){
    const c=I/FINE-i*n,r=J/FINE-j*n
    if(c>=0&&c<=n&&r>=0&&r<=n)return r*(n+1)+c
   }
   const k=key2(I,J);let v=fine.get(k)
   if(v===undefined){
    const y=this.node(I,J);if(y===null)return -1
    v=p.length/3;p.push(I*f,y,J*f);shade(this.natural(I,J)??y);fine.set(k,v)
   }
   return v
  }
  for(let r=0;r<n;r++)for(let c=0;c<n;c++){
   const v=r*(n+1)+c,a=v,b=v+1,d=v+n+1,e=d+1
   if(this.patch.has(key2(i*n+c,j*n+r))){
    const I0=(i*n+c)*FINE,J0=(j*n+r)*FINE
    for(let u=0;u<FINE;u++)for(let w=0;w<FINE;w++){
     const A=at(I0+u,J0+w),B=at(I0+u+1,J0+w),D=at(I0+u,J0+w+1),E=at(I0+u+1,J0+w+1)
     if(A>=0&&B>=0&&D>=0)idx.push(A,D,B)
     if(B>=0&&D>=0&&E>=0)idx.push(B,D,E)
    }
    continue
   }
   if([buf[a],buf[b],buf[d]].every(v=>v!==-32768))idx.push(a,d,b)
   if([buf[b],buf[d],buf[e]].every(v=>v!==-32768))idx.push(b,d,e)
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
