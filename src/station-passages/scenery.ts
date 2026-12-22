import * as T from 'three'
import {Boards,posterAtlas,boardHeight,type BoardSpec} from './boards.ts'
import {context as SE} from '../shinagawa-ends/context.ts'
import {liftOpenings} from '../shinagawa-ends/geometry.ts'
/** What the two JR free passages show besides their walls and floor (src/commerce/view.ts draws those
 * with each site's own `look`). Original drawings in the JR East wayfinding manner: yellow exit
 * boards with black text, black gate and line boards with white text, a yellow tactile guide line;
 * advertising light boxes and column screens carry the project's generated adverts (public/art/
 * posters.png). Placement is schematic (positions along the passage, not surveyed). */
type P=[number,number]
export interface PassageSign extends BoardSpec{seenFrom:P[]}
export interface PassagePlan{signs:PassageSign[];lightBoxes:{x:number;z:number;yaw:number;w:number;h:number;y:number;n:number}[];tactile:P[]}
const len=(g:readonly P[])=>{const l=[0];for(let i=1;i<g.length;i++)l.push(l[i-1]+Math.hypot(g[i][0]-g[i-1][0],g[i][1]-g[i-1][1]));return l}
/** Point and unit direction at arclength s along a polyline. */
export function at(g:readonly P[],s:number):{p:P;u:P}{
 const l=len(g);let i=1;while(i<g.length-1&&l[i]<s)i++
 const a=g[i-1],b=g[i],d=l[i]-l[i-1],t=Math.max(0,Math.min(1,(s-l[i-1])/d))
 return {p:[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],u:[(b[0]-a[0])/d,(b[1]-a[1])/d]}
}
const yawOf=(n:P)=>Math.atan2(n[0],n[1])
/** A two-faced board hung across the passage at arclength s. The front is read walking toward the
 * guide's last point (`ahead`), the back walking toward its first point (`behind`). */
function across(g:readonly P[],s:number,y:number,ceiling:number,style:BoardSpec['style'],ahead:{ja:string;en:string;sub?:string},behind:{ja:string;en:string;sub?:string},width=3.4):PassageSign{
 const {p,u}=at(g,s),l=len(g).at(-1)!
 const f=at(g,Math.min(l,s+14)).p,b=at(g,Math.max(0,s-14)).p   // a walker 14 m before the board, either way
 return {x:p[0],y,z:p[1],yaw:yawOf([-u[0],-u[1]]),width,style,front:ahead,back:behind,hang:ceiling,seenFrom:[b,f]}
}
/** The Shinagawa guide up to the JR Shinagawa East Building's east face: the roofed part of the passage; past
 * it the guide runs on the open 港南口 deck (p48, src/shinagawa-ends). */
export function shinagawaIndoor<Q extends readonly number[]>(guide:readonly Q[]):number[][]{
 const out:number[][]=[]
 for(let i=0;i<guide.length;i++){const p=guide[i]
  if(p[0]<=SE.facadeX){out.push([p[0],p[1]]);continue}
  const a=guide[i-1],t=(SE.facadeX-a[0])/(p[0]-a[0]);out.push([SE.facadeX,a[1]+(p[1]-a[1])*t]);break}
 return out
}
const inRing=(x:number,z:number,r:readonly (readonly number[])[])=>{let yes=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i],b=r[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])yes=!yes}return yes}
export function passagePlan(id:string,guide:readonly P[],half:number,ceiling:number,within:(x:number,z:number)=>boolean):PassagePlan{
 const shinagawa=id==='shinagawa-east-west-2f',total=len(shinagawa?shinagawaIndoor(guide) as P[]:guide).at(-1)!,y=ceiling-.62,signs:PassageSign[]=[],lightBoxes:PassagePlan['lightBoxes']=[]
 if(id==='tokyo-north-free-1f'){
  signs.push(across(guide,12,y,ceiling,'jr-exit',{ja:'↑ 八重洲北口',en:'Yaesu North Exit · Nihombashi Exit',sub:'八重洲北口改札・日本橋口方面'},{ja:'↑ 丸の内北口',en:'Marunouchi North Exit',sub:'丸の内北口改札・丸の内オアゾ方面'}))
  signs.push(across(guide,total-12,y,ceiling,'jr-exit',{ja:'↑ 八重洲北口',en:'Yaesu North Exit',sub:'八重洲北口改札・八重洲地下街方面'},{ja:'↑ 丸の内北口',en:'Marunouchi North Exit · Marunouchi Building side',sub:'丸の内北口改札方面'}))
  signs.push(across(guide,total/2+8,y,ceiling,'jr-gate',{ja:'↑ JR線 八重洲北口改札',en:'JR lines · Yaesu North Gate',sub:'八重洲北口・日本橋口方面'},{ja:'↑ JR線 丸の内北口改札',en:'JR lines · Marunouchi North Gate',sub:'丸の内北口方面'}))
 }else{
  signs.push(across(guide,14,y,ceiling,'jr-exit',{ja:'↑ 港南口',en:'Konan Exit (east)',sub:'JR線 中央改札・北改札・新幹線'},{ja:'↑ 高輪口',en:'Takanawa Exit (west)',sub:'京急線・国道15号（第一京浜）方面'}))
  signs.push(across(guide,total-14,y,ceiling,'jr-exit',{ja:'↑ 港南口',en:'Konan Exit (east)',sub:'港南口デッキ方面'},{ja:'↑ 高輪口',en:'Takanawa Exit (west)',sub:'JR線 中央改札・京急線方面'}))
  signs.push(across(guide,len(guide)[3]-18,y,ceiling,'shinkansen',{ja:'↑ 東海道新幹線',en:'Tokaido Shinkansen gates',sub:'のりかえ口・新幹線改札'},{ja:'↑ JR線 中央改札',en:'JR lines · Central Gate',sub:'山手線・京浜東北線・東海道線'}))
 }
 // Advertising light boxes on the walls (both sides, staggered), not at the ends or the gates.
 const step=id==='tokyo-north-free-1f'?7:9,size=id==='tokyo-north-free-1f'?1.15:1.3
 let n=0
 for(let s=6;s<total-6;s+=step)for(const side of [-1,1]){
  if((Math.round(s/step)+(side>0?1:0))%2)continue
  const {p,u}=at(guide,s),v:P=[-u[1]*side,u[0]*side]
  // walk out from the guide to the wall along v; the box stands 0.06 m in front of it
  let d=0;while(d<half+2&&within(p[0]+v[0]*(d+.05),p[1]+v[1]*(d+.05)))d+=.05
  while(within(p[0]+v[0]*(d+.005),p[1]+v[1]*(d+.005)))d+=.005
  if(d<half-1.5||d>=half+2)continue          // no wall within reach: a side hall opens there (Shinagawa 高輪口 2F)
  const wx=p[0]+v[0]*(d-.07),wz=p[1]+v[1]*(d-.07)
  if(shinagawa&&[-.7,0,.7].some(k=>[...SE.openings,...liftOpenings()].some(r=>inRing(wx+u[0]*k,wz+u[1]*k,r))))continue   // the wall is open there (a lift door too)
  lightBoxes.push({x:p[0]+v[0]*(d-.07),z:p[1]+v[1]*(d-.07),yaw:yawOf([-v[0],-v[1]]),w:size,h:size,y:1.55,n:n++})
 }
 return {signs,lightBoxes,tactile:[...guide]}
}
/** Column screens of the Shinagawa passage: one portrait screen on each column face that looks
 * along the passage. */
export interface Column{x:number;z:number;u:P;half:number}
export function decoratePassage(scene:T.Scene,plan:PassagePlan,columns:readonly Column[]=[]){
 const b=new Boards(scene),textures:T.Texture[]=[],mats:T.Material[]=[],geos:T.BufferGeometry[]=[],planes:T.Mesh[]=[]
 const poster=posterAtlas(t=>textures.push(t))
 const picture=(n:number,x:number,y:number,z:number,yaw:number,w:number,h:number,name:string,crop=1)=>{
  const t=poster(n)
  if(crop<1){t.repeat.x*=crop;t.offset.x+=.496*(1-crop)/2}
  const m=new T.MeshBasicMaterial({map:t,side:T.FrontSide,color:new T.Color(.9,.9,.9)}),g=new T.PlaneGeometry(w,h);mats.push(m);geos.push(g)
  const o=new T.Mesh(g,m);o.position.set(x,y,z);o.rotation.y=yaw;o.name=name;o.userData={advert:n%4};scene.add(o);planes.push(o)
 }
 for(const l of plan.lightBoxes){
  const sx=Math.sin(l.yaw),sz=Math.cos(l.yaw)
  b.box(0xc9ccce,l.x-sx*.035,l.y,l.z-sz*.035,l.w+.12,l.h+.12,.065,l.yaw)            // aluminium frame
  picture(l.n,l.x+sx*.002,l.y,l.z+sz*.002,l.yaw,l.w,l.h,'light-box')
 }
 for(const [i,c] of columns.entries())for(const k of [1,-1]){
  const n:P=[c.u[0]*k,c.u[1]*k],x=c.x+n[0]*(c.half+.035),z=c.z+n[1]*(c.half+.035)
  b.box(0x1d1f21,x-n[0]*.02,1.55,z-n[1]*.02,.84,1.48,.04,yawOf(n))                 // screen bezel
  picture(i*2+(k>0?0:1),x,1.55,z,yawOf(n),.78,1.39,'column-screen',.5625)
 }
 for(const s of plan.signs)b.board(s)
 for(let i=1;i<plan.tactile.length;i++){const a=plan.tactile[i-1],q=plan.tactile[i],l=Math.hypot(q[0]-a[0],q[1]-a[1])
  b.box(0xe9b50c,(a[0]+q[0])/2,.004,(a[1]+q[1])/2,l+.3,.008,.3,-Math.atan2(q[1]-a[1],q[0]-a[0]))}
 b.finish()
 return ()=>{for(const o of planes)scene.remove(o);for(const t of textures)t.dispose();for(const m of mats)m.dispose();for(const g of geos)g.dispose();b.dispose()}
}
export {boardHeight}
