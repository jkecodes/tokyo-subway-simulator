import type {CommerceSite,Place} from '../commerce/registry.ts'
import type {PublicLink,Name3} from '../commerce/public-links.ts'
import {westGeometry as g} from './geometry.ts'
import {tmgToWest} from './frame.ts'
const labels=(ja:string,en:string,zh:string):Name3=>({ja,en,zh})
const place=(at:number[],name:Name3,kind:Place['kind']='junction'):Place=>({at,...name,kind})
const underground=labels('西口地下広場 B1','B1 West underground plaza','B1 西口地下廣場')
const mall=labels('京王モール B1・通路','B1 Keio Mall · passage','B1 京王地下街通道')
const stairs=labels('甲州街道方面・3番出入口','Koshu-kaido · Exit 3 stair','往甲州街道、3 號出口樓梯')
const street=labels('甲州街道 歩道','Koshu-kaido · public sidewalk','甲州街道人行道')
const busta=labels('新南改札・バスタ新宿・高島屋 2F方面','New South Gate / Busta / Takashimaya 2F','往 JR 新南閘口、新宿巴士總站、高島屋 2F')
const at=(path:number[][])=>path.at(-1)!
const bounds=(n:number)=>Math.max(0,Math.min(1,n))
const rise=(x:number,z:number)=>{
 const [a,b]=g.stairs,dx=b[0]-a[0],dz=b[1]-a[1]
 return 3.3*bounds(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz))
}
// The B1 west underground plaza itself is src/shinjuku-commerce/west.ts (JR/Marunouchi/Oedo/Keio New
// Line gate ends). Only the Keio Mall exit 3 stair and the Koshu-kaido sidewalk to the Busta deck are added
// here; they join the plaza where the mall corridor meets the stair foot (TMG point mapped by frame.ts).
export const westMallStair=tmgToWest(g.stairs[0])
const stair:CommerceSite={id:'shinjuku-west-koshu-stair',title:stairs.ja,en:stairs.en,zh:stairs.zh,source:'https://www.openstreetmap.org/way/687121728',floor:g.stairFloor,guide:g.stairs,ends:[],points:[place(g.stairs[0],underground,'stairs'),place(at(g.stairs),street,'stairs')],elevation:rise}
const sidewalk:CommerceSite={id:'shinjuku-west-koshu',title:street.ja,en:street.en,zh:street.zh,source:'https://www.openstreetmap.org/way/1526436213',openAir:true,
 floor:g.streetFloor,guide:g.street,ends:[],elevation:()=>0,points:[place(g.street[0],stairs,'stairs'),place([-106.1,359.9],labels('信号横断歩道','Signalized crossing','有號誌的行人穿越道')),place([-73.7,361.1],labels('甲州街道 横断歩道','Koshu-kaido crossing','甲州街道行人穿越道')),place(at(g.street),busta)]}
const link=(id:string,from:string,p:number[],to:string,q:number[],label:Name3,reverseLabel:Name3):PublicLink=>({id,from:{site:from,at:p},to:{site:to,at:q},both:true,label,reverseLabel})
export const westSites:CommerceSite[]=[stair,sidewalk]
export const westLinks:PublicLink[]=[
 link('shinjuku-west-mall-stair','shinjuku-west',westMallStair,stair.id,g.stairs[0],stairs,mall),
 link('shinjuku-west-koshu-street',stair.id,at(g.stairs),sidewalk.id,at(g.stairs),street,stairs),
 link('shinjuku-west-koshu-busta',sidewalk.id,at(g.street),'takashimaya-deck',[-59,-41],busta,street)
]
