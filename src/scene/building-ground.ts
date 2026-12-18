// In metres, X east / Z south. Yaw uses THREE's Y-axis rotation.
export type Surface=(x:number,z:number)=>number|null
export type Plot={x:number;z:number;w:number;l:number;yaw:number}
export type Relief={low:number;high:number}
export type Envelope=(x:number,z:number,w:number,l:number,rotation:number)=>number
export function point(p:Plot,u:number,v:number):[number,number]{
 const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
 return [p.x+c*u+s*v,p.z-s*u+c*v]
}
/** Exact extrema of the piecewise-planar 64 m terrain within a rotated rectangle:
 * its corners, terrain grid vertices and intersections of its edges with all
 * three families of triangle edges. Sampling only the centre misses cuttings. */
export function relief(p:Plot,surface:Surface):Relief|null{
 const corners=[point(p,-p.w/2,-p.l/2),point(p,p.w/2,-p.l/2),point(p,p.w/2,p.l/2),point(p,-p.w/2,p.l/2)]
 let low=Infinity,high=-Infinity,missing=false
 const add=(x:number,z:number)=>{const h=surface(x,z);if(h===null){missing=true;return} low=Math.min(low,h);high=Math.max(high,h)}
 for(let i=0;i<4;i++){
  const [x,z]=corners[i],[u,v]=corners[(i+1)%4],dx=u-x,dz=v-z;add(x,z)
  for(const [a,b] of [[x,u],[z,v],[x+z,u+v]]){
   for(let n=(Math.floor(Math.min(a,b)/64)+1)*64;n<Math.max(a,b);n+=64){
    const t=(n-a)/(b-a);add(x+t*dx,z+t*dz)
   }
  }
 }
 const cx=corners.map(c=>c[0]),cz=corners.map(c=>c[1]),cs=Math.cos(p.yaw),sn=Math.sin(p.yaw)
 for(let x=Math.ceil(Math.min(...cx)/64)*64;x<=Math.max(...cx);x+=64)for(let z=Math.ceil(Math.min(...cz)/64)*64;z<=Math.max(...cz);z+=64){
  if(Math.abs(cs*(x-p.x)-sn*(z-p.z))<=p.w/2&&Math.abs(sn*(x-p.x)+cs*(z-p.z))<=p.l/2)add(x,z)
 }
 return missing?null:{low,high}
}
/** Ground-anchored foundations for existing landmark load-bearing parts only.
 * Keep running clearance empty even under an over-track station building.
 * Split only when required; never lift a whole foundation to the rail roof. */
export function footings(p:Plot,base:number,surface:Surface,roof:Envelope,place:(p:Plot,bottom:number,top:number)=>void,depth=0){
 const r=relief(p,surface)
 if(!r||r.low>=base-.02)return
 const bottom=r.low-.08
 if(roof(p.x,p.z,p.w,p.l,-p.yaw)<=bottom){
  place(p,bottom,base+.03);return
 }
 if(depth===8||Math.max(p.w,p.l)<3)return
 const along=p.w>=p.l
 for(const sign of [-1,1]){
  const [x,z]=point(p,along?sign*p.w/4:0,along?0:sign*p.l/4)
  footings({...p,x,z,w:along?p.w/2:p.w,l:along?p.l:p.l/2},base,surface,roof,place,depth+1)
 }
}
/** Terrain tiles visible this frame span a 5x5 window. At its margins a
 * distant building would otherwise stand over empty space (often in fog). */
export function inGroundWindow(p:Plot,cx:number,cz:number){
 const i=Math.floor(cx/1024),j=Math.floor(cz/1024),c=Math.abs(Math.cos(p.yaw)),s=Math.abs(Math.sin(p.yaw))
 const rx=(c*p.w+s*p.l)*.5,rz=(s*p.w+c*p.l)*.5
 return p.x-rx>=(i-2)*1024&&p.x+rx<=(i+3)*1024&&p.z-rz>=(j-2)*1024&&p.z+rz<=(j+3)*1024
}
/** A generalized map rectangle is not proof of a building straddling the
 * railway: omit a conflict instead of shaving its base up to train-roof level. */
export function groundedPlot(p:Plot,surface:Surface,roof:Envelope,padW=0,padL=0){
 const r=relief(p,surface)
 if(!r)return null
 const bottom=r.low-.08
 return roof(p.x,p.z,p.w+padW,p.l+padL,-p.yaw)>bottom?null:{datum:r.high,bottom}
}
