import type {CommerceSite,Place} from '../commerce/registry.ts'
import type {PublicLink,Name3} from '../commerce/public-links.ts'
import {westGeometry as g} from './geometry.ts'
const source='https://www.shinjuku-kojiinfo.metro.tokyo.lg.jp/PDF/SNP12.pdf'
const labels=(ja:string,en:string,zh:string):Name3=>({ja,en,zh})
const place=(at:number[],name:Name3,kind:Place['kind']='junction'):Place=>({at,...name,kind})
const metro=labels('メトロプロムナード B1・サブナード方面','B1 Metro Promenade · towards Subnade','B1 Metro 地下步道、往 Subnade')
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
const west:CommerceSite={id:'shinjuku-west',title:underground.ja,en:underground.en,zh:underground.zh,source,
 floor:g.floor,guide:[...g.promenade.slice().reverse(),...g.reroute.slice(1)],ends:[],elevation:()=>0,
 points:[place(at(g.promenade),metro),place([-143,31],labels('12月19日切替・新仮設通路','Dec 19 switch · new temporary passage','12 月 19 日改道・新臨時通道')),
 place([-85,120],underground),place([67.6,67],labels('JR 東西自由通路・東口方面','JR East–West Public Passage · East Exit side','JR 東西公共通道、往東口')),
 place(at(g.reroute),labels('小田急線 西口地下改札前','Odakyu West underground gate · public side','小田急西口地下閘口前'),'hall'),
 place(at(g.keio),labels('京王線 西口・改札前','Keio Line west side · public side','京王線西口閘外'),'hall'),
 place(at(g.department),labels('京王百貨店 地下入口方面','Toward Keio Department Store basement entrance','往京王百貨地下入口'),'shop'),
 place([-115,246],mall,'shop'),place(at(g.mall),stairs,'stairs')]}
const stair:CommerceSite={id:'shinjuku-west-koshu-stair',title:stairs.ja,en:stairs.en,zh:stairs.zh,source:'https://www.openstreetmap.org/way/687121728',floor:g.stairFloor,guide:g.stairs,ends:[],points:[place(g.stairs[0],underground,'stairs'),place(at(g.stairs),street,'stairs')],elevation:rise}
const sidewalk:CommerceSite={id:'shinjuku-west-koshu',title:street.ja,en:street.en,zh:street.zh,source:'https://www.openstreetmap.org/way/1526436213',openAir:true,
 floor:g.streetFloor,guide:g.street,ends:[],elevation:()=>0,points:[place(g.street[0],stairs,'stairs'),place([-106.1,359.9],labels('信号横断歩道','Signalized crossing','有號誌的行人穿越道')),place([-73.7,361.1],labels('甲州街道 横断歩道','Koshu-kaido crossing','甲州街道行人穿越道')),place(at(g.street),busta)]}
const link=(id:string,from:string,p:number[],to:string,q:number[],label:Name3,reverseLabel:Name3):PublicLink=>({id,from:{site:from,at:p},to:{site:to,at:q},both:true,label,reverseLabel})
export const westSites:CommerceSite[]=[west,stair,sidewalk]
export const westLinks:PublicLink[]=[
 link('shinjuku-promenade-west','subnade',at(g.promenade),west.id,at(g.promenade),underground,metro),
 link('shinjuku-west-east-free-passage','subnade',[67.6,67],west.id,[67.6,67],labels('JR 東西自由通路・西口方面','JR East–West Public Passage · West Exit side','JR 東西公共通道、往西口'),labels('JR 東口方面','JR East Exit side','往 JR 東口')),
 link('shinjuku-west-mall-stair',west.id,g.stairs[0],stair.id,g.stairs[0],stairs,mall),
 link('shinjuku-west-koshu-street',stair.id,at(g.stairs),sidewalk.id,at(g.stairs),street,stairs),
 link('shinjuku-west-koshu-busta',sidewalk.id,at(g.street),'takashimaya-deck',[-59,-41],busta,street)
]
