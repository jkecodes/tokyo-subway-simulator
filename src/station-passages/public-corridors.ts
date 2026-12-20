import type {CommerceEnd,CommerceSite,Place} from '../commerce/registry.ts'

type Point=[number,number]
const tokyoSource='https://www.jreast.co.jp/en/estation/stations/1039.html'
const shinagawaSource='https://www.jreast.co.jp/takanawachikutei/pdf/takanawa_17_siryou.pdf#page=17'
const place=(at:Point,ja:string,en:string,zh:string):Place=>({at,ja,en,zh,kind:'hall'})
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
const tokyo:Point[]=[[-21.1,-133.4],[-13,-145],[15,-139],[77,-119],[110.2,-112],[110.2,-96.5]]
const shinagawa:Point[]=[[-115.4,-56.8],[-66.4,-57],[-44.9,-58],[119.2,-60],[202.3,-61.6]]
export const stationPublicCorridors:readonly CommerceSite[]=[
 {id:'tokyo-north-free-1f',title:'東京駅 1F 北自由通路',en:'Tokyo Station · 1F North Free Passage',zh:'東京站 1F 北自由通道',
  source:tokyoSource,guide:tokyo,floor:floor(tokyo,4.2),elevation:()=>0,
  ends:[
   end('J01','J','東京','Tokyo','丸の内北口改札','Marunouchi North Gate','丸之內北口閘外',tokyo[0],-1),
   end('JK26','JK','東京','Tokyo','八重洲北口改札','Yaesu North Gate','八重洲北口閘外',tokyo[5],0)],
  points:[place(tokyo[0],'丸の内北口','Marunouchi North side','丸之內北口'),
   place(tokyo[2],'北自由通路（1F）','North Free Passage (1F)','北自由通道（1F）'),
   place(tokyo[4],'日本橋口方面','For Nihombashi Exit','往日本橋口'),
   place(tokyo[5],'八重洲北口','Yaesu North side','八重洲北口')]},
 {id:'shinagawa-east-west-2f',title:'品川駅 2F 東西自由通路',en:'Shinagawa Station · 2F East–West Free Passage',zh:'品川站 2F 東西自由通道',
  source:shinagawaSource,guide:shinagawa,floor:floor(shinagawa,10),elevation:()=>0,
  ends:[
   end('J25','J','品川','Shinagawa','JR 中央改札','JR Central Gate','JR 中央閘口外',shinagawa[1],-Math.PI/2),
   end('JK20','JK','品川','Shinagawa','JR 北改札','JR North Gate','JR 北側閘口外',shinagawa[2],-Math.PI/2)],
  points:[place(shinagawa[0],'高輪口（西口）','Takanawa Exit (west)','高輪口（西口）'),
   place(shinagawa[1],'JR 中央改札（改札外）','JR Central Gate · public side','JR 中央閘口外'),
   place(shinagawa[2],'JR 北改札（改札外）','JR North Gate · public side','JR 北側閘口外'),
   place(shinagawa[3],'東海道新幹線 改札方面','For Tokaido Shinkansen gates','往東海道新幹線閘口'),
   place(shinagawa[4],'港南口（東口）','Konan Exit (east)','港南口（東口）')]}
]
