import type {CommerceSite,Place} from '../commerce/registry.ts'
import type {PublicLink} from '../commerce/public-links.ts'
import {levels as L} from './levels.ts'
import {stationInterior} from './scenery.ts'
type Label={ja:string;en:string;zh:string}
const text=(ja:string,en:string,zh:string):Label=>({ja,en,zh})
function poi(at:number[],label:Label,kind:Place['kind']='hall'){return {at,...label,kind}}
const d=L.deck,a=L.arrivals,b=L.departures
const lift2=text('2F 新南改札・歩行者広場','2F · JR New South Gate / pedestrian plaza','2 樓：JR 新南閘口、行人廣場')
const lift3=text('3F 高速バス到着・タクシー方面','3F · bus arrivals / taxis','3 樓：高速巴士抵達、計程車方向')
const lift4=text('4F 高速バス出発・待合室','4F · bus departures / waiting room','4 樓：高速巴士出發、候車室')
const lift=(label:Label)=>text('D エレベーター → '+label.ja,'Lift D → '+label.en,'D 電梯 → '+label.zh)
const escalator=text('4F直通エスカレーター ↑ 高速バス出発','Direct escalator up to 4F departures','直達 4 樓上行手扶梯：高速巴士出發')
const info=text('3F 東京観光情報センター前','3F · Tokyo Tourist Information Center (entrance)','3 樓：東京觀光資訊中心門前')
const curb=text('3F 高速バスおりば方面（歩道）','3F · arrivals, pedestrian side','3 樓：高速巴士下車處方向（人行道側）')
const taxi=text('3F タクシーのりば方面','3F · toward taxi pick-up','3 樓：計程車乘車處方向')
const wait=text('4F 待合室（バス乗車対象外）','4F · expressway bus waiting room (no bus boarding)','4 樓：高速巴士候車室（遊戲不提供巴士搭乘）')
const entrance=text('4F 出発フロア入口','4F · departure concourse','4 樓：出發大廳入口')
const official='https://www.shinjuku-busterminal.co.jp/access/'
export function extendTerrace(original:CommerceSite):CommerceSite{
 if(original.id!=='takashimaya-deck')throw new Error('Busta shares the New South 2F deck only')
 return {...original,floor:[...original.floor,...d.floor],points:[...original.points,
  poi(d.anchors.koshu,text('2F 甲州街道歩道・南口方面','2F · Koshu-kaido sidewalk / South Exit','2 樓：甲州街道人行道、南口方向'),'junction'),
  poi(d.anchors.plaza,lift2),poi(d.anchors.lift,lift(lift3),'stairs'),poi(d.anchors.escalator,escalator,'stairs')],
  // The previous terrace decorator wrapped a rail all the way around the narrow
  // deck. Do not place that rail across the public plaza where the paths now join.
  decorate:scene=>stationInterior(scene,'deck')}
}
const join=(...ps:number[][][])=>ps.flatMap((path,i)=>i?path.slice(1):path)
const arrivals:CommerceSite & {zh:string}={id:'busta-3f',title:'バスタ新宿 3F 到着階',en:'Busta Shinjuku · 3F arrivals',zh:'新宿巴士總站 3 樓抵達層',source:official,
 floor:a.floor,ends:[],guide:join(a.paths['lift:info'],a.paths['info:arrivals'],a.paths['arrivals:taxiDirection']),points:[poi(a.anchors.lift,lift(lift2),'stairs'),poi(a.anchors.info,info),poi(a.anchors.arrivals,curb),poi(a.anchors.taxiDirection,taxi)],elevation:()=>4.5,decorate:scene=>stationInterior(scene,'arrivals')}
const departures:CommerceSite & {zh:string}={id:'busta-4f',title:'バスタ新宿 4F 出発階',en:'Busta Shinjuku · 4F departures',zh:'新宿巴士總站 4 樓出發層',source:official,
 floor:b.floor,ends:[],guide:join(b.paths['lift:escalator'],b.paths['escalator:hall'],b.paths['hall:wait']),points:[poi(b.anchors.lift,lift(lift3),'stairs'),poi(b.anchors.escalator,lift4,'stairs'),poi(b.anchors.hall,entrance),poi(b.anchors.wait,wait)],
 elevation:()=>9,decorate:scene=>stationInterior(scene,'departures')}
const low=d.anchors.escalator,high=b.anchors.escalator,dx=high[0]-low[0],dz=high[1]-low[1],len=Math.hypot(dx,dz),cx=dx/len,cz=dz/len
export const slopeAt=(along:number,across=0)=>[low[0]+cx*along-cz*across,low[1]+cz*along+cx*across]
const slopeRing=[slopeAt(-.65,-.76),slopeAt(len+.65,-.76),slopeAt(len+.65,.76),slopeAt(-.65,.76),slopeAt(-.65,-.76)]
const rise=(x:number,z:number)=>9*Math.max(0,Math.min(1,((x-low[0])*cx+(z-low[1])*cz)/len))
// On the moving stair itself the landing names stay HUD / mini-map labels: a hanging plaque over the
// 1.5 m-wide step band sits in the passenger's head room (shinjuku-west-clearance). The 2F and 4F floors keep theirs.
const slope:CommerceSite & {zh:string}={id:'busta-direct-escalator',title:'バスタ新宿 2F→4F 直通エスカレーター',en:'Busta Shinjuku · direct escalator up',zh:'新宿巴士總站：2 樓直達 4 樓上行手扶梯',source:official,openAir:true,
 floor:[[slopeRing]],ends:[],guide:[low,high],points:[poi(low,escalator,'junction'),poi(high,lift4,'junction')],elevation:rise,decorate:scene=>stationInterior(scene,'slope',slopeAt,rise,len)}
export const bustaLevels:CommerceSite[]=[arrivals,departures,slope]
const end=(site:string,at:number[])=>({site,at})
export const bustaLinks: PublicLink[]=[
 {id:'busta-lift-d-2-3',liftSeconds:4,from:end('takashimaya-deck',d.anchors.lift),to:end(arrivals.id,a.anchors.lift),both:true,label:lift(lift3),reverseLabel:lift(lift2)},
 {id:'busta-lift-d-3-4',liftSeconds:4,from:end(arrivals.id,a.anchors.lift),to:end(departures.id,b.anchors.lift),both:true,label:lift(lift4),reverseLabel:lift(lift3)},
 {id:'busta-direct-up-start',from:end('takashimaya-deck',low),to:end(slope.id,low),both:true,label:escalator,reverseLabel:lift2},
 {id:'busta-direct-up-end',from:end(slope.id,high),to:end(departures.id,high),both:false,label:entrance}
]
