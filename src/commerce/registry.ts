import {oazoFloor,oazoGuide} from './oazo-footprint.ts'
export interface CommerceEnd{zh?:string;gateEn?:string;gateZh?:string;code:string;line:string;name:string;en:string;gate:string;point:number[];facing:number}
export interface Place{zh?:string;at:number[];ja:string;en:string;kind:'shop'|'junction'|'stairs'|'hall'}
export interface CommerceSite{zh?:string;jstHours?:readonly [number,number];openAir?:boolean;decorate?:(scene:import('three').Scene)=>()=>void;id:string;title:string;en:string;source:string;floor:number[][][][];guide:number[][];ends:CommerceEnd[];points:Place[];elevation:(x:number,z:number)=>number}
export type CommerceLanding={commerce:string;at:number}
const pin=(at:number[],ja:string,en:string,kind:Place['kind'],zh:string):Place=>({at,ja,en,kind,zh})
const portal=(code:string,line:string,name:string,en:string,gate:string,point:number[],facing:number,zh:string,gateEn:string,gateZh:string):CommerceEnd=>({code,line,name,en,gate,point,facing,zh,gateEn,gateZh})
const clip=(n:number)=>Math.max(0,Math.min(1,n))
const oazo:CommerceSite={id:'oazo',title:'丸の内オアゾ',zh:'丸之內 OAZO',en:'Marunouchi OAZO',source:'https://visit-chiyoda.tokyo/app/spot/detail/323',
 floor:oazoFloor,guide:oazoGuide,ends:[
 portal('M17','M','東京','Tokyo','丸の内北口方面',oazoGuide[0],-.24,'東京','Marunouchi North Exit side','丸之內北口方向'),
 portal('T09','T','大手町','Otemachi','中央東改札',oazoGuide.at(-1)!,1.91,'大手町','Central East gate','中央東驗票口')],
 points:[pin([90,228],'丸の内地下北口方面','Marunouchi north side','junction','丸之內地下北口方向'),pin([131,209],'丸の内オアゾ B1','OAZO · B1','shop','丸之內 OAZO 地下一樓'),
 pin([195,220],'地下店舗街','OAZO gallery','shop','OAZO 地下商店街'),pin([225,147],'丸の内オアゾ','Marunouchi OAZO','shop','丸之內 OAZO'),
 pin([242,76],'大手町駅方面 B2b・B2c','For Otemachi · B2b / B2c','stairs','大手町站方向 · B2b／B2c 出口'),pin([253,46],'東西線　中央東改札方面','Tozai line · central east gate','hall','東西線中央東驗票口方向')],
 // The Tozai east central gate is on B2, OAZO's retail floor B1. The actual
 // stair/escalator projection is mapped, but this rise is illustrative, not a survey.
 elevation:(_x,z)=>-3.3*clip((76-z)/15)}
// Local, diagram-derived reconstruction: northbound main public passage, eastward
// bend to JR and a *side* public-road recess at A6. None of these are GIS endpoints.
const coredoGuide=[[0,0],[0,-35],[0,-137],[0,-202],[0,-244],[0,-281],[0,-312],[65,-312],[83,-312]]
const coredo:CommerceSite={id:'coredo',title:'コレド室町1',zh:'COREDO 室町 1',en:'COREDO Muromachi 1',source:'https://mitsui-shopping-park.com/urban/muromachi/',
 guide:coredoGuide,floor:[[[[-3.8,4],[3.8,4],[3.8,-132],[29,-132],[29,-142],[3.8,-142],[3.8,-306],[87,-306],[87,-318],[-5.5,-318],[-5.5,-258],[-3.8,-258],[-3.8,4]]]],
 ends:[portal('Z09','Z','三越前','Mitsukoshimae','日本橋方面改札',coredoGuide[0],0,'三越前','Nihombashi-side gate','日本橋方向驗票口'),
 portal('G12','G','三越前','Mitsukoshimae','室町三丁目方面改札',[-1.2,-202],0,'三越前','Muromachi 3-chome gate','室町三丁目方向驗票口'),
 portal('JF20','JF','新日本橋','Shin-Nihombashi','JR 改札（JO20）',coredoGuide.at(-1)!,Math.PI/2,'新日本橋','JR gate (JO20)','JR 驗票口（JO20）')],
 points:[pin([0,-35],'三越本店方面','Mitsukoshi side','junction','三越本店方向'),pin([0,-137],'A6　江戸桜通り地下歩道 →','Edo Sakura-dori public walkway','junction','A6 江戶櫻通地下步道 →'),
 pin([24,-137],'コレド室町1　B1入口','COREDO Muromachi 1 · B1 entrance','shop','COREDO 室町 1 地下一樓入口'),pin([0,-202],'室町三丁目方面改札','Muromachi 3-chome gate','hall','室町三丁目方向驗票口'),
 pin([0,-252],'室町テラス方面','For COREDO Muromachi Terrace','junction','COREDO 室町 Terrace 方向'),pin([0,-311],'JR新日本橋駅 →','JR Shin-Nihombashi','junction','JR 新日本橋站 →')],
 elevation:()=>0}
export const sites:readonly CommerceSite[]=[oazo,coredo]
export function entrance(code:string|undefined){if(!code)return;for(const site of sites){const end=site.ends.find(e=>e.code===code);if(end)return {site,end}}}
export const entranceOffset=8.2
export const atEntrance=(w?:{paid:boolean;positionName:string;u:number;lateral:number})=>!!w&&!w.paid&&w.positionName==='unpaid-concourse'&&Math.abs(w.u-entranceOffset)<1.4&&Math.abs(w.lateral)<1.06

/** Facility-specific admission only. Never prevent departure from a space already
 * entered. Real-life exceptional closures are not live service information. */
export const jstDaySecond=(epochSeconds:number)=>(((epochSeconds+9*3600)%86400)+86400)%86400
export function isSiteOpen(site:CommerceSite,clock:number){
 if(!site.jstHours)return true
 const [a,b]=site.jstHours,minute=jstDaySecond(clock)/60
 return a<=b?minute>=a&&minute<b:minute>=a||minute<b
}
