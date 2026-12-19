import type {CommerceSite,CommerceEnd,Place} from '../commerce/registry.ts'
import {footprints as F} from './footprints.ts'
import {decorate} from './scenery.ts'
const end=(code:string,line:string,name:string,en:string,gate:string,point:number[],facing:number):CommerceEnd=>({code,line,name,en,gate,point,facing})
const mark=(at:number[],ja:string,en:string,kind:Place['kind']='junction'):Place=>({at,ja,en,kind})
const join=(...paths:number[][][])=>paths.flatMap((p,i)=>i?p.slice(1):p)
const a=F.subnade.anchors,p=F.subnade.paths,b=F.takashimaya.anchors,q=F.takashimaya.paths,c=F.terrace.anchors
const sat=(v:number)=>Math.max(0,Math.min(1,v))
// B10 descends from the Metro Promenade to the arcade. The north arm bends away from the other passages.
// Absolute height in this diagram is illustrative; only true level sequence is asserted.
const h=(x:number,z:number)=>(z<-48?-3.3:(z<0&&x>170)?-3.3*sat((-25-z)/13):x<106?3.0*sat((z+5)/15):0)
const sub:CommerceSite={id:'subnade',title:'新宿サブナード',en:'Shinjuku Subnade',source:'https://www.subnade.co.jp/access/',floor:F.subnade.floor,
 guide:join(p['jc:m8'],p['m8:b10'],p['b10:m9']),ends:[
 end('JC05','JC','新宿','Shinjuku','JR 東改札',a.jc,0),end('M08','M','新宿','Shinjuku','丸ノ内線 東改札',a.m8,-Math.PI/2),
 end('M09','M','新宿三丁目','Shinjuku-sanchome','伊勢丹方面改札',a.m9,0.64)],
 points:[mark(a.jc,'JR 東改札','JR East Gate','hall'),mark(a.m8,'丸ノ内線 新宿駅','Marunouchi Shinjuku','hall'),mark(a.b10,'B10　サブナード連絡階段','B10 · stairs down to the arcade','stairs'),
 mark(a.arc,'新宿サブナード　B1','Shinjuku Subnade · shopping floor B1','shop'),mark(a.west,'西武新宿駅方面','Toward Seibu-Shinjuku'),mark(a.seibu,'1・2番出口方面　西武新宿駅連絡口','West public landing · no playable Seibu train','hall'),mark(a.m9,'伊勢丹方面改札','Metro Isetan gate','hall')],
 elevation:h,decorate:scene=>decorate(scene,'subnade',F.subnade.floor,h)}
const f13:CommerceSite={id:'takashimaya-basement',title:'新宿高島屋 地下鉄口',en:'Takashimaya · Subway entrance',source:'https://www.takashimaya.co.jp/shinjuku/access/',floor:F.takashimaya.floor,
 guide:join(q['f13:turn'],q['turn:door']),ends:[end('F13','F','新宿三丁目','Shinjuku-sanchome','高島屋方面改札',b.f13,0.5)],
 points:[mark(b.f13,'高島屋方面改札','Takashimaya-side Metro gate','hall'),mark(b.turn,'E8地上出口と地下鉄口の分岐','E8 street exit / department store fork'),mark(b.door,'高島屋　地下1階　地下鉄口','Times Square · B1 store entrance','shop'),mark(b.lift,'E8　地上行エレベーター方面','E8 · lift to street level','stairs')],elevation:()=>0,decorate:scene=>decorate(scene,'basement',F.takashimaya.floor,()=>0)}
const terrace:CommerceSite={id:'takashimaya-deck',title:'新宿高島屋 2階JR口',en:'Takashimaya · JR deck',source:'https://www.takashimaya.co.jp/shinjuku/wheelchair/',floor:F.terrace.floor,openAir:true,
 guide:F.terrace.paths['jr:door'],ends:[end('J17','J','新宿','Shinjuku','JR 新南改札',c.jr,Math.PI)],
 points:[mark(c.jr,'新南改札','New South gate','hall'),mark([53,6],'2階デッキ　高島屋方面','2F deck · Takashimaya'),mark(c.door,'高島屋　2階JR口','Takashimaya · 2F JR entrance','shop')],elevation:()=>0,decorate:scene=>decorate(scene,'deck',F.terrace.floor,()=>0)}
// Optional locale fields are consumed by the shared commerce panel. Physical in-station
// signage keeps Japanese + English, as on the existing station and arcade fixtures.
function localize(site:CommerceSite,zh:string,ends:([string,string,string])[],places:string[]){
 if(ends.length!==site.ends.length||places.length!==site.points.length)throw Error('Missing Shinjuku wayfinding translation')
 Object.assign(site,{zh});site.ends.forEach((e,i)=>{const [zh,gateEn,gateZh]=ends[i];Object.assign(e,{zh,gateEn,gateZh})})
 site.points.forEach((p,i)=>Object.assign(p,{zh:places[i]}));return site
}
export const shinjukuSites=[
 localize(sub,'新宿 Subnade 地下街',[['新宿','JR East Gate','JR 東側閘口'],['新宿','Marunouchi East Gate','丸之內線東側閘口'],['新宿三丁目','Isetan-side gate','伊勢丹方向閘口']],
  ['JR 東側閘口','丸之內線新宿站','B10：下樓通往地下街','新宿 Subnade 地下街 B1','往西武新宿站','1、2 號出口旁公共通道（不可搭車）','伊勢丹方向閘口']),
 localize(f13,'新宿高島屋地下鐵入口',[['新宿三丁目','Takashimaya-side gate','高島屋方向閘口']],
  ['高島屋方向地鐵閘口','E8 地面出口與百貨地下入口岔路','高島屋 B1 地下鐵入口','往 E8 地面電梯']),
 localize(terrace,'新宿高島屋 2 樓 JR 入口',[['新宿','JR New South Gate','JR 新南閘口']],
  ['JR 新南閘口','2 樓空橋，往高島屋','高島屋 2 樓 JR 入口'])]
export const arcadeSideWalk=join(p['b10:arc'],p['arc:west'],p['west:seibu'])
