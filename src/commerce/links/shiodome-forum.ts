import {forumFloor,forumGuide} from './forum-floor.ts'
import {sioFloor,sioGuide,cityDoor,carettaDoor} from './sio-floor.ts'
import type {CommerceSite} from '../registry.ts'
import {decoratePassage} from './two-passages-decor.ts'
const turn=(a:number[],b:number[])=>Math.atan2(a[0]-b[0],a[1]-b[1])
function endpoints(g:number[][],list:[string,string,string,string,string][]){return list.map(([code,line,name,en,gate],i)=>{
 const id=i===0?0:g.length-1,point=g[id];return {code,line,name,en,gate,point,facing:turn(point,g[i===0?1:id-1])}
})}
const sh=(_x:number,z:number)=>-2.95*Math.max(0,Math.min(1,(z-271)/15))
export const shiodome:CommerceSite={
 id:'shiodome-siosite',title:'汐留シオサイト 地下歩道',en:'Shiodome SIO-SITE · public underpass',source:'https://www.sio-site.or.jp/map/map1_2.html',
 floor:sioFloor,guide:sioGuide,elevation:sh,decorate:scene=>decoratePassage(scene,'sio',sioGuide,sh),
 ends:endpoints(sioGuide,[['J29','J','新橋','Shimbashi','汐留地下改札 B1'],['E19','E','汐留','Shiodome','新橋駅方面改札 B2']]),
 points:[
 {at:sioGuide[0],ja:'JR新橋駅　汐留地下改札',en:'JR Shimbashi · Shiodome underground gate',kind:'hall'},
 {at:sioGuide[6],ja:'浅草線新橋駅・ゆりかもめ方面',en:'For Asakusa Line and Yurikamome',kind:'junction'},
 {at:cityDoor,ja:'汐留シティセンター　地下入口',en:'Shiodome City Center · entrance only',kind:'shop'},
 {at:sioGuide[11],ja:'公共地下歩道　大江戸線 / カレッタ方面',en:'Public junction · Oedo Line / Caretta',kind:'junction'},
 {at:carettaDoor,ja:'カレッタ汐留　地下広場方面',en:'Caretta Shiodome · plaza approach',kind:'shop'},
 {at:sioGuide[12],ja:'大江戸線　改札階へ',en:'Down to Oedo Line ticket hall',kind:'stairs'},
 {at:sioGuide.at(-1)!,ja:'都営大江戸線　新橋駅方面改札',en:'Toei Oedo · Shimbashi-side gate',kind:'hall'}
 ]}
const fv=(_x:number,z:number)=>-.95*Math.max(0,Math.min(1,(z-75)/13))-.65*Math.max(0,Math.min(1,(z-263)/12))
export const internationalForum:CommerceSite={id:'tokyo-forum',title:'東京国際フォーラム　地下コンコース',en:'Tokyo International Forum · B1 public concourse',
 source:'https://www.t-i-forum.co.jp/access/access/',floor:forumFloor,guide:forumGuide,jstHours:[420,1410],elevation:fv,decorate:scene=>decoratePassage(scene,'forum',forumGuide,fv),
 ends:endpoints(forumGuide,[['JE01','JE','東京','Tokyo','京葉線 4番出口方面'],['Y18','Y','有楽町','Yurakucho','東京国際フォーラム方面改札・D5']]),
 points:[
 {at:forumGuide[0],ja:'東京駅 京葉線・4番出口',en:'Keiyo Line · Tokyo exit 4',kind:'hall'},
 {at:[135,85],ja:'東京国際フォーラム B1 接続口',en:'International Forum · B1 connection',kind:'stairs'},
 {at:[94,105],ja:'地下コンコース　ホールA方面',en:'Public concourse, A-block side',kind:'junction'},
 {at:[79,160],ja:'中央ブリッジ方面　ガラス棟',en:'Central bridge / glass building',kind:'junction'},
 {at:[51,247],ja:'ホールD方面　有楽町駅へ',en:'D block · continue to Yurakucho',kind:'junction'},
 {at:forumGuide.at(-1)!,ja:'東京メトロ有楽町駅　D5出口',en:'Yurakucho Line · D5 exit',kind:'hall'}]}
