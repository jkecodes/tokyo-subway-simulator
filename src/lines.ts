import {rail as highSpeedRail,isHighSpeed,highSpeedCodes,sampleFor} from './shinkansen/catalog.ts'
import {privateRail,privateCodes} from './private-rail/catalog.ts'
import { getTrainSpec, type TrainSpec } from './train/fleet.ts'
import type {Service} from './services.ts'
import { lineName, registerStops } from './i18n.ts'
import { jrCodes, tokyuCodes } from './identity.ts'
import { baseCode, throughCodes } from './through.ts'
export { throughCodes, isThrough, throughRoutes } from './through.ts'

export type Dir = 1 | -1
export type Stop = { name:string; en:string; code:string; d:number; x:number; y:number; id?:string }
export type Point = [x:number, y:number, d:number]
export type Line = {
  sampleNumber?:string; code:string; name:string; en:string; color:string; ink:string; operator:string
  max:number; accel:number; brake:number; train:TrainSpec; model:string; home:number
  stops:Stop[]; path:Point[]; length:number
}
export type Network = Record<string,Line>
export type Journey = { line:Line; hostCode?:string; stockCode?:string; start:number; dir:Dir; train?:Vehicle; service?:Service }
export type Vehicle = {
  id:string; number:string; line:string; from:number; to:number|null; dir:Dir; destination:string; type:string
  delay:number|null; updatedAt:number; progress:number; segmentSeconds:number; destinationIndex:number
  basis:'live'|'timetable'|'pattern'; stopIndices:number[]
}
export type Feed = {
  now:number
  lines:Record<string,{status:'normal'|'disrupted'|'unknown';text:string;updatedAt:number|null;source:'metro'|'odpt'|null;stale:boolean;trainsAvailable:boolean;closed?:boolean}>
  trains:Vehicle[]; estimates:Vehicle[]
  feeds:Record<string,{state:'ok'|'stale'|'unavailable'|'disabled';fetchedAt:number|null;sourceAt:number|null;url:string}>
}

export const lines = [...'GMHTCYZNFAISE', ...jrCodes, ...highSpeedCodes, ...tokyuCodes,...privateCodes]
export const branches = [...lines,'Mb',...throughCodes]
export const isToei = (code:string) => ['A','I','S','E'].includes(baseCode(code))
export const isJr = (code:string) => isHighSpeed(code)||jrCodes.includes(baseCode(code))
export const isTokyu = (code:string) => tokyuCodes.includes(baseCode(code))
/** Operator group of a line, used to heading the line list. */
export const operatorGroup = (code:string) => code==='BX'?'BX':privateRail[code] ? 'PR' : isToei(code) ? 'A' : isJr(code) ? 'J' : isTokyu(code) ? 'TQ' : 'G'
export const mainCode = (code:string)=>baseCode(code)
export const home = (line:Line):Journey=>{
 const start=line.home,dir=start===line.stops.length-1?-1:1,s=sampleFor(line.code,dir)
 return s?{line,start,dir,stockCode:s.stock,service:{id:s.number,type:s.label,stopIndices:dir===1?[0,1,2]:[2,1,0]}}:{line,start,dir}
}
export const terminal = (line:Line,dir:Dir)=>dir>0 ? line.stops.length-1 : 0
export const clamp = (v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v))
export const mix = (a:number,b:number,t:number)=>a+(b-a)*t
export const smoothstep = (a:number,b:number,x:number)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
export const mod = (a:number,m:number)=>(a%m+m)%m
export const sign = (v:number):Dir=>v<0?-1:1
export const km = (m:number)=>m>=1000?(m/1000).toFixed(1)+' km':Math.round(m)+' m'
export const jst = (when:number) => new Date(when+9*3600000).toISOString().slice(11,19)
export const jp = (s:string)=>s.normalize('NFKC').toLowerCase().replace(/[ヶケ]/g,'け').replace(/[\s・ー‐\-]/g,'')
export const routeName=(line:Line)=>lineName(line.code)
export const seatName=(plan:Journey)=>plan.line.stops[plan.start].name
export const destIndex=(plan:Journey)=>plan.train?.destinationIndex??plan.service?.stopIndices.at(-1)??terminal(plan.line,plan.dir)
export const destName=(plan:Journey)=>plan.line.stops[destIndex(plan)]?.name??plan.line.stops[terminal(plan.line,plan.dir)].name
export const meta:Record<string,[string,string,string,number,number,number,number]> = {
  // Display colour, line speed (km/h), representative startup and service braking (km/h/s), initial station
  BX:['東海道新幹線','Tokaido Shinkansen','#2876b4',185,2.0,2.6,0],
  NX:['東北新幹線','Tohoku Shinkansen','#278663',130,1.7,2.7,0],
  G:['銀座','Ginza','#ffa51f',65,3.3,3.5,8],
  M:['丸ノ内','Marunouchi','#ff4649',75,3.2,3.5,15],
  Mb:['丸ノ内','Marunouchi Branch','#ff595e',65,3.2,3.5,0],
  H:['日比谷','Hibiya','#b9c6d2',80,3.3,3.5,3],
  T:['東西','Tozai','#16b7ed',100,3.3,3.5,8],
  C:['千代田','Chiyoda','#04c796',80,3.3,3.5,2],
  Y:['有楽町','Yurakucho','#deba6b',80,3.3,3.5,17],
  Z:['半蔵門','Hanzomon','#ab8cfa',80,3.3,3.5,0],
  N:['南北','Namboku','#26d1c8',80,3.3,3.5,6],
  F:['副都心','Fukutoshin','#c67845',80,3.3,3.5,8],
  A:['浅草','Asakusa','#ff7792',70,3.3,3.5,9],
  I:['三田','Mita','#3793fa',75,3.3,3.5,8],
  S:['新宿','Shinjuku','#95d940',75,3.3,3.5,0],
  E:['大江戸','Oedo','#e254a5',70,3.0,3.5,0],
  J:['山手','Yamanote','#80c241',90,3.0,3.5,0],
  JK:['京浜東北','Keihin-Tohoku','#00b2e5',90,3.0,3.5,0],
  JC:['中央快速','Chuo Rapid','#f15a22',95,3.0,3.5,0],
  JB:['中央・総武','Chuo-Sobu','#ffd400',95,3.0,3.5,0],
  JA:['埼京','Saikyo','#00ac9a',100,3.0,3.5,0],
  JL:['常磐各停','Joban Local','#808285',95,3.0,3.5,0],
  JJ:['常磐快速','Joban Rapid','#00b261',110,3.0,3.5,0],
  JE:['京葉','Keiyo','#c9242f',100,3.0,3.5,0],
  JM:['武蔵野','Musashino','#f15a22',100,3.0,3.5,0],
  JN:['南武','Nambu','#ffd400',90,3.0,3.5,0],
  JH:['横浜','Yokohama','#76b82a',90,3.0,3.5,0],
  JO:['横須賀','Yokosuka','#0067c0',110,3.0,3.5,0],
  JS:['湘南新宿','Shonan-Shinjuku','#e31e26',110,3.0,3.5,0],
  JT:['東海道','Tokaido','#f68b1e',110,3.0,3.5,0],
  JI:['根岸','Negishi','#00b2e5',90,3.0,3.5,0],
  JW:['総武本線','Sobu Main','#ffd400',110,3.0,3.5,0],
  JV:['青梅','Ome','#f15a22',90,3.0,3.5,0],
  JQ:['鶴見','Tsurumi','#ffd400',75,3.0,3.5,0],
  JG:['相模','Sagami','#009944',85,3.0,3.5,0],
  JY:['八高','Hachiko','#a5a5a5',85,3.0,3.5,0],
  JD:['川越','Kawagoe','#00b261',90,3.0,3.5,0],
  JP:['高崎','Takasaki','#f68b1e',110,3.0,3.5,0],
  JX:['外房','Sotobo','#e60012',110,3.0,3.5,0],
  JZ:['内房','Uchibo','#00a0e9',110,3.0,3.5,0],
  JF:['成田','Narita','#00a63c',100,3.0,3.5,0],
  JR:['五日市','Itsukaichi','#f15a22',85,3.0,3.5,0],
  JU:['宇都宮','Utsunomiya','#f68b1e',110,3.0,3.5,0],
  TQ:['東急東横','Toyoko','#da0442',100,3.0,3.5,0],
  DT:['田園都市','Den-en-toshi','#20a288',90,3.0,3.5,0],
  OM:['大井町','Oimachi','#f18c43',85,3.0,3.5,0],
  IK:['池上','Ikegami','#ee86a7',70,3.0,3.5,0],
  TM:['多摩川','Tamagawa','#ae0378',70,3.0,3.5,0],
  SG:['世田谷','Setagaya','#fcc800',40,3.0,3.5,0],
  KD:['こどもの国','Kodomonokuni','#0071be',70,3.0,3.5,0],
  MG:['目黒','Meguro','#009cd2',90,3.0,3.5,0],
  SH:['新横浜','Shin-yokohama','#890d84',90,3.0,3.5,0],
  FT:['副都心・東横','Fukutoshin-Toyoko','#9c5e31',100,3.3,3.5,0],
  ZD:['田園都市・半蔵門','Den-en-toshi-Hanzomon','#8f76d6',90,3.3,3.5,0],
  NM:['目黒・南北','Meguro-Namboku','#26d1c8',90,3.3,3.5,0],
  IM:['目黒・三田','Meguro-Mita','#0079c2',90,3.3,3.5,0],
  TB:['中央総武・東西','Chuo-Sobu-Tozai','#ffd400',100,3.3,3.5,0],
  CJ:['千代田・常磐','Chiyoda-Joban','#04c796',95,3.3,3.5,0]
}
for(const code of privateCodes){
  const p=privateRail[code]
  meta[code]=[p.actual[0].replace(/線$/,''),p.actual[1].replace(/ Line$/,''),p.color,p.cap,2.8,3.4,0]
}
export function networkFrom(data:Record<string,Pick<Line,'path'|'stops'>>):Network {
  return Object.fromEntries(branches.map(code=>{
    const [ja,en,color,max,accel,brake,home]=meta[code]
    const train=getTrainSpec(code)
    const {stops,path}=data[code]??highSpeedRail(code)!
    registerStops(stops)
    const name=isHighSpeed(code)?ja:ja+'線'
    const model=train.series+(privateRail[code]?.suffix??(isToei(code)?'形':'系'))
    const operator=code==='BX'?'東海旅客鉄道':privateRail[code]?.company[0]??(isToei(code)?'都営地下鉄':isJr(code)?'東日本旅客鉄道':isTokyu(code)?'東急電鉄' :'東京メトロ')
    const rgb=parseInt(color.slice(1),16),luma=.213*(rgb>>16)+.715*(rgb>>8&255)+.072*(rgb&255)
    const ink=['M','Mb','I','E','F'].includes(code)||(code.length>1&&code!=='Mb'&&luma<142)?'#fff':'#11151c'
    return [code,{code,name,en:isHighSpeed(code)?en:en+' Line',operator,color,ink,max,accel,brake,home,train,model,stops,path,length:stops.at(-1)!.d}]
  }))
}
export async function loadNetwork():Promise<Network> {
  return networkFrom(await (await fetch('/data/rail.json')).json())
}

export function segment<T>(path:T[],d:number,station:(x:T)=>number) {
  let lo=0,hi=path.length-1
  while(hi-lo>1){const mid=(lo+hi)>>1; if(station(path[mid])<=d)lo=mid;else hi=mid}
  return lo
}
export function pointAt(path:Point[], d:number){
  const n=segment(path,d,p=>p[2]), a=path[n], b=path[n+1]
  const t=clamp((d-a[2])/(b[2]-a[2]),0,1)
  return {x:mix(a[0],b[0],t),y:mix(a[1],b[1],t),angle:Math.atan2(b[1]-a[1],b[0]-a[0])}
}
export function progressAt(v:Vehicle,since=0){
  return v.to===null?0:clamp(v.progress+Math.min(30,Math.max(0,since))/Math.max(1,v.segmentSeconds),0,.982)
}
export function position(v:Vehicle,line:Line,since=0){
  const {from,to}=v
  const origin=line.stops[from].d
  if(to===null)return origin
  return mix(origin,line.stops[to].d,progressAt(v,since))
}
export function optionsAt(network:Network, name:string){
  return Object.values(network).flatMap(line=>line.stops.flatMap((st,index)=>st.name===name?[{line,st,index}]:[]))
}
