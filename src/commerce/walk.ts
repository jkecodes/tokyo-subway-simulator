import {jstDaySecond,type CommerceEnd,type CommerceSite} from './registry.ts'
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
export const canStand=(s:CommerceSite,x:number,z:number)=>[[0,0],[.2,0],[-.2,0],[0,.2],[0,-.2]].every(([a,b])=>within(s,x+a,z+b))
export class CommerceWalk{
 readonly site:CommerceSite;readonly origin:CommerceEnd
 x:number;z:number;look:number;pitch=0;travel=0;clock=12*3600
 constructor(site:CommerceSite,origin:CommerceEnd){this.site=site;this.origin=origin;[this.x,this.z]=origin.point;this.look=origin.facing}
 get near(){return this.site.ends.find(e=>Math.hypot(this.x-e.point[0],this.z-e.point[1])<1.9)}
 get place(){return this.site.points.reduce((a,b)=>this.dist(a.at)<this.dist(b.at)?a:b)}
 get elevation(){return this.site.elevation(this.x,this.z)}
 dist(p:number[]){return Math.hypot(this.x-p[0],this.z-p[1])}
 move(forward:number,across:number){
  const s=Math.sin(this.look),c=Math.cos(this.look),dx=across*c-forward*s,dz=-forward*c-across*s
  const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.20))
  for(let i=0;i<n;i++){let x=this.x,z=this.z
   const hours=jstDaySecond(this.clock)
   const mayUseSideWalk=this.site.id!=='coredo'||Math.abs(z+137)>5||hours>=6*3600||x+dx/n<=4||dx<=0
   if(mayUseSideWalk&&canStand(this.site,x+dx/n,z))x+=dx/n
   if(canStand(this.site,x,z+dz/n))z+=dz/n
   this.travel+=Math.hypot(x-this.x,z-this.z);this.x=x;this.z=z
  }
 }
}
