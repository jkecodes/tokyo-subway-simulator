import type {CommerceEnd,CommerceSite,Place} from './registry.ts'
// Free world-space walking, not rail-following: the camera may face across the
// walkway, stop, backtrack, and enter a public cul-de-sac without changing trains.
const inside=(x:number,z:number,ring:number[][])=>{
 let yes=false
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const a=ring[i],b=ring[j]
  if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])yes=!yes
 }return yes
}
export const within=(site:CommerceSite,x:number,z:number)=>site.floor.some(([outer,...holes])=>inside(x,z,outer)&&!holes.some(h=>inside(x,z,h)))
/** How far from a gate end (m) the HUD still names that gate on arriving there, when no marked point is nearer (issue #8). */
export const GATE_TITLE=12
export const canStand=(s:CommerceSite,x:number,z:number)=>[[0,0],[.2,0],[-.2,0],[0,.2],[0,-.2]].every(([a,b])=>within(s,x+a,z+b))
export class CommerceWalk{
 readonly site:CommerceSite;readonly origin:CommerceEnd
 x:number;z:number;look:number;pitch=0;travel=0;clock=12*3600
 constructor(site:CommerceSite,origin:CommerceEnd){this.site=site;this.origin=origin;[this.x,this.z]=origin.point;this.look=origin.facing}
 get near(){return this.site.ends.find(e=>Math.hypot(this.x-e.point[0],this.z-e.point[1])<1.9)}
 /** The gate end the walker has arrived at (issue #8): the one in reach (`near`, where F leaves), or the nearest one
  * within GATE_TITLE m of the walker when no marked point of the site is nearer than it. Arriving at the JR west or
  * central-west gate from E01, the walker stands in front of its gate row a few metres from the end point, and the
  * nearest marked points (the Keio plaza gate, the works board) are tens of metres off: the HUD names the JR gate. */
 get gate():CommerceEnd|undefined{
  const end=this.near;if(end)return end
  let best:CommerceEnd|undefined,bd=GATE_TITLE
  for(const e of this.site.ends){const d=this.dist(e.point);if(d<=bd){bd=d;best=e}}
  if(!best||this.site.points.some(p=>this.dist(p.at)<bd))return
  return best
 }
 // At (and arriving at) a gate end the HUD names that gate, not the nearest marked point: the JR west gate sits
 // closer to the Keio plaza mark than to any mark of its own (issue #8).
 get place():Place{
  const end=this.gate
  if(end)return {at:end.point,ja:end.gate,en:end.gateEn??end.gate,zh:end.gateZh,kind:'hall'}
  return this.site.points.reduce((a,b)=>this.dist(a.at)<this.dist(b.at)?a:b)
 }
 get elevation(){return this.site.elevation(this.x,this.z)}
 dist(p:number[]){return Math.hypot(this.x-p[0],this.z-p[1])}
 move(forward:number,across:number){
  const s=Math.sin(this.look),c=Math.cos(this.look),dx=across*c-forward*s,dz=-forward*c-across*s
  const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.20))
  for(let i=0;i<n;i++){let x=this.x,z=this.z
   const hours=((this.clock%86400)+86400)%86400
   const mayUseSideWalk=this.site.id!=='coredo'||hours>=6*3600||x+dx/n<=4||dx<=0
   if(mayUseSideWalk&&canStand(this.site,x+dx/n,z))x+=dx/n
   if(canStand(this.site,x,z+dz/n))z+=dz/n
   this.travel+=Math.hypot(x-this.x,z-this.z);this.x=x;this.z=z
  }
 }
}
