import type {CommerceEnd,CommerceSite,Place,SiteLook} from '../commerce/registry.ts'
import {within} from '../commerce/walk.ts'
import {decoratePassage,passagePlan,shinagawaIndoor,type Column} from './scenery.ts'
import {context as SE} from '../shinagawa-ends/context.ts'
import {liftOpenings} from '../shinagawa-ends/geometry.ts'
import {drawShinagawaEnds} from '../shinagawa-ends/scenery.ts'

type Point=[number,number]
const tokyoSource='https://www.jreast.co.jp/en/estation/stations/1039.html'
const shinagawaSource='https://www.jreast.co.jp/takanawachikutei/pdf/takanawa_17_siryou.pdf#page=17'
const place=(at:Point,ja:string,en:string,zh:string,kind:Place['kind']='hall'):Place=>({at,ja,en,zh,kind})
const end=(code:string,line:string,name:string,en:string,gate:string,gateEn:string,gateZh:string,point:Point,facing:number):CommerceEnd=>({code,line,name,en,zh:name==='東京'?'東京':'品川',gate,gateEn,gateZh,point,facing})

// Bounded, single mitered public footprint: the renderer draws only perimeter
// walls, so the short bends never get a transverse wall. Dimensions are schematic
// except for the 20 m width identified in the JR Shinagawa engineering drawing.
function floor(path:Point[],half:number):number[][][][]{
 const left:Point[]=[],right:Point[]=[]
 const unit=([x,z]:Point,[u,v]:Point):Point=>{const n=Math.hypot(u-x,v-z);return [(u-x)/n,(v-z)/n]}
 for(let i=0;i<path.length;i++){
  const [x,z]=path[i],a=unit(path[Math.max(0,i-1)],path[Math.max(1,i)])
  const b=unit(path[Math.min(i,path.length-2)],path[Math.min(i+1,path.length-1)])
  const d=1+a[0]*b[0]+a[1]*b[1],nx=-(a[1]+b[1])*half/d,nz=(a[0]+b[0])*half/d
  const cap=i===0?-3:i===path.length-1?3:0,cx=x+cap*b[0],cz=z+cap*b[1]
  left.push([cx+nx,cz+nz]);right.push([cx-nx,cz-nz])
 }
 return [[left.concat(right.reverse(),[left[0]])]]
}
/** Square structural columns down the Shinagawa passage, two rows 5.5 m either side of its centre line
 * every 16 m (schematic positions; the passage's columns carry advertising screens). Each is a hole in
 * the walkable floor, so the walker goes round it, and the renderer walls it to the ceiling. */
function columns(path:Point[],off:number,every:number,half:number,keepClear:Point[]):Column[]{
 const out:Column[]=[],l=[0];for(let i=1;i<path.length;i++)l.push(l[i-1]+Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]))
 for(let s=every;s<l.at(-1)!-every/2;s+=every){
  let i=1;while(i<path.length-1&&l[i]<s)i++
  const a=path[i-1],b=path[i],d=l[i]-l[i-1],t=(s-l[i-1])/d,u:Point=[(b[0]-a[0])/d,(b[1]-a[1])/d],p:Point=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
  if(keepClear.some(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<6))continue
  for(const k of [-1,1])out.push({x:p[0]-u[1]*off*k,z:p[1]+u[0]*off*k,u,half})
 }
 return out
}
const hole=(c:Column):number[][]=>{const {x,z,u,half:h}=c,v=[-u[1],u[0]],q=(a:number,b:number)=>[x+u[0]*a+v[0]*b,z+u[1]*a+v[1]*b]
 return [q(-h,-h),q(-h,h),q(h,h),q(h,-h),q(-h,-h)]}
const jr={bg:'#1d2124',bar:'#3a9a4a',ja:'#ffffff',en:'#d6d9db'}
// Finishes (schematic, not surveyed): Tokyo's passage in warm stone and cream panels; Shinagawa's
// 20 m wide passage in light grey stone under a higher ceiling. JR-style black gate plaques for both.
const tokyoLook:SiteLook={floor:0xc9c1b1,wall:0xe2dccd,ceiling:0xe8e5dc,base:0x6c665d,rail:0xb9b2a3,plaque:jr}
const shinagawaLook:SiteLook={floor:0xc3c3be,wall:0xdadddd,ceiling:0xe4e7e7,base:0x777c7f,rail:0xaeb3b5,height:4.2,plaque:jr}
const tokyo:Point[]=[[-21.1,-133.4],[-13,-145],[15,-139],[77,-119],[110.2,-112],[110.2,-96.5]]
const shinagawa:Point[]=[[-115.4,-56.8],[-66.4,-57],[-44.9,-58],[119.2,-60],[182,-61.21]]
// Columns stand in the roofed passage only (up to the JR Shinagawa East Building's east face, p48), not on the deck.
export const shinagawaColumns=columns(shinagawaIndoor(shinagawa) as Point[],5.5,16,.45,[shinagawa[1],shinagawa[2]])
const ring=(r:readonly (readonly number[])[])=>r.map(p=>[p[0],p[1]])
export const stationPublicCorridors:readonly CommerceSite[]=[
 {id:'tokyo-north-free-1f',title:'東京駅 1F 北自由通路',en:'Tokyo Station · 1F North Free Passage',zh:'東京站 1F 北自由通道',
  source:tokyoSource,guide:tokyo,floor:floor(tokyo,4.2),elevation:()=>0,look:tokyoLook,
  ends:[
   end('J01','J','東京','Tokyo','丸の内北口改札','Marunouchi North Gate','丸之內北口閘外',tokyo[0],-1),
   end('JK26','JK','東京','Tokyo','八重洲北口改札','Yaesu North Gate','八重洲北口閘外',tokyo[5],0)],
  points:[place(tokyo[0],'丸の内北口','Marunouchi North side','丸之內北口'),
   place(tokyo[2],'北自由通路（1F）','North Free Passage (1F)','北自由通道（1F）'),
   place(tokyo[4],'日本橋口方面','For Nihombashi Exit','往日本橋口'),
   place(tokyo[5],'八重洲北口','Yaesu North side','八重洲北口')]},
 {id:'shinagawa-east-west-2f',title:'品川駅 2F 東西自由通路',en:'Shinagawa Station · 2F East–West Free Passage',zh:'品川站 2F 東西自由通道',
  source:shinagawaSource,guide:shinagawa,
  // p48: the roofed 2F (the 20 m passage to the East Building's east face, with the 高輪口 2F hall and its branch to the
  // 京急 side) and the open 港南口 deck: scripts/shinagawa-ends/context.py, the passage strip itself built as floor() does.
  // p55: the wall is open in front of each 高輪口 lift's 2F door too (shinagawa-ends/geometry.ts liftOpenings).
  floor:[[...SE.enclosed.map(ring),...shinagawaColumns.map(hole)],SE.deck.map(ring)],openAirFloors:[1],openings:[...SE.openings,...liftOpenings()].map(ring),
  elevation:()=>0,look:shinagawaLook,viewFar:420,
  ends:[
   end('J25','J','品川','Shinagawa','JR 中央改札','JR Central Gate','JR 中央閘口外',shinagawa[1],-Math.PI/2),
   end('JK20','JK','品川','Shinagawa','JR 北改札','JR North Gate','JR 北側閘口外',shinagawa[2],-Math.PI/2)],
  points:[place(shinagawa[0],'高輪口（西口）','Takanawa Exit (west)','高輪口（西口）'),
   place(shinagawa[1],'JR 中央改札（改札外）','JR Central Gate · public side','JR 中央閘口外'),
   place(shinagawa[2],'JR 北改札（改札外）','JR North Gate · public side','JR 北側閘口外'),
   place(shinagawa[3],'東海道新幹線 改札方面','For Tokaido Shinkansen gates','往東海道新幹線閘口'),
   place(shinagawa[4],'港南口デッキ（2F）','Konan Exit deck (2F)','港南口天橋（2F）'),
   place([-122,16.2],'高輪口 2F（階段・エレベーター 1F 国道15号）','Takanawa 2F · stairs / lift to Route 15','高輪口 2F（樓梯、電梯往 1F 國道15號）','junction'),
   place([-96,-22],'高輪口 2F 京急側（階段・エレベーター）','Takanawa 2F · Keikyu side stairs / lift','高輪口 2F 京急側（樓梯、電梯）','junction'),
   place([141.6,-68.9],'港南口 エスカレーター（1F から上り）','Konan escalator (up from 1F)','港南口手扶梯（自 1F 上行）','junction'),
   place(SE.ntt[1] as unknown as Point,'NTTデータ品川ビル 別館（2F デッキ）','NTT DATA Shinagawa Building annex · 2F deck','NTT DATA 品川大樓別館（2F 天橋）','junction'),
   place(SE.skyway[3] as unknown as Point,'品川イーストワンタワー（2F デッキ）','Shinagawa East One Tower · 2F deck','品川 East One Tower（2F 天橋）','junction')]}
]
for(const site of stationPublicCorridors){
 const half=site.id==='tokyo-north-free-1f'?4.2:10,cols=site.id==='shinagawa-east-west-2f'?shinagawaColumns:[]
 site.decorate=scene=>{
  const a=decoratePassage(scene,passagePlan(site.id,site.guide as Point[],half,site.look?.height??3.1,(x,z)=>within(site,x,z)),cols)
  // Shinagawa (p48): the street, the stairs, the escalator, the lifts and the 港南口 deck around the 2F floor.
  const b=site.id==='shinagawa-east-west-2f'?drawShinagawaEnds(scene,{view:'2f',side:'konan',site:site.id}):undefined
  return ()=>{a();b?.()}
 }
}
