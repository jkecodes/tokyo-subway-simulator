import {geometry} from './alignment.ts'
export const highSpeedCodes=['BX','NX'] as const
export const isHighSpeed=(code:string)=>code==='BX'||code==='NX'
export type StockId='BX'|'NX'|'NXV'
export interface ShinkansenSample {line:'BX'|'NX'; dir:1|-1; number:string; label:string; en:string; stock:StockId; family:'tokaido'|'tohoku'|'joetsu'|'hokuriku'; platforms:[number,number,number]; times:[string,string,string]; nonReserved:number[]; source:string}
const jr='https://timetables.jreast.co.jp/2612/train/'
/** Frozen 19 Dec 2026 playable sample. Numbers, calls and platforms are from the
 * published timetable, not live departures. Times/platforms run in travel order. */
export const serviceDate='2026-12-19'
export const samples:ShinkansenSample[]=[
 {line:'BX',dir:1,number:'21A',label:'のぞみ21号',en:'Nozomi 21',stock:'BX',family:'tokaido',platforms:[16,23,4],times:['09:30','09:37','09:47'],nonReserved:[1,2],source:jr+'005/008391.html'},
 {line:'BX',dir:-1,number:'24A',label:'のぞみ24号',en:'Nozomi 24',stock:'BX',family:'tokaido',platforms:[1,22,19],times:['15:57','16:09','16:15'],nonReserved:[1,2],source:jr+'020/023591.html'},
 {line:'NX',dir:1,number:'3001B',label:'はやぶさ1号',en:'Hayabusa 1',stock:'NX',family:'tohoku',platforms:[22,20,17],times:['06:32','06:38','06:56'],nonReserved:[],source:jr+'030/033851.html'},
 {line:'NX',dir:1,number:'601E',label:'あさま601号',en:'Asama 601',stock:'NXV',family:'hokuriku',platforms:[23,19,18],times:['06:52','06:58','07:16'],nonReserved:[1,2,3,4,5],source:jr+'035/038741.html'},
 {line:'NX',dir:-1,number:'304C',label:'とき304号',en:'Toki 304',stock:'NXV',family:'joetsu',platforms:[13,22,23],times:['08:36','08:55','09:00'],nonReserved:[1,2,3,4,5],source:jr+'010/010111.html'}
]
export const runId=(s:ShinkansenSample)=>[serviceDate,s.line,s.number,s.dir].join(':')
export function sampleFor(code:string,dir:number,id?:string){const available=samples.filter(s=>s.line===code&&s.dir===dir);return available.find(s=>s.number===id)??available[0]}
export const configs={
 BX:{names:['東京','品川','新横浜'],en:['Tokyo','Shinagawa','Shin-Yokohama'],levels:['2F','1F','3F'],gates:['八重洲中央口','新幹線北口','東口改札']},
 NX:{names:['東京','上野','大宮'],en:['Tokyo','Ueno','Omiya'],levels:['2F','B4F','3F'],gates:['新幹線南のりかえ口','新幹線のりかえ口','新幹線南のりかえ口']}
}
export function rail(code:string){
 if(!isHighSpeed(code))return
 const g=geometry[code],c=configs[code]
 return {path:g.points,stops:g.indices.map((j,i)=>{const [x,y,d]=g.points[j];return {d,x,y,name:c.names[i],en:c.en[i],code:code+String(i+1).padStart(2,'0')}})}
}
/** Canonical seat identifiers are car:row+letter, independent of direction. 
 * Only selected verified standard-car sample rows are offered. Do not sell seats
 * that only exist in a proxy mesh or claim this is every seat in a complete consist. */
export function seatPolicy(s:ShinkansenSample,car:number):'reserved'|'free'|undefined{
 if(s.stock==='BX'&&![2,4].includes(car)||s.stock==='NX'&&![2,4].includes(car)||s.stock==='NXV'&&![2,6].includes(car))return
 return s.nonReserved.includes(car)?'free':'reserved'
}
export function availableSeatIds(s:ShinkansenSample,car:number){
 return seatPolicy(s,car)?[4,5,6,7].flatMap(r=>Array.from('ABCDE',letter=>car+':'+r+letter)):[]
}

/** Boarding only, not merely train passage. No through trains across Tokyo. */
export function boardableRunsAt(code:string,stopCode:string){
 if(!isHighSpeed(code)||!new RegExp('^'+code+'0[1-3]$').test(stopCode))return []
 const i=Number(stopCode.slice(-2))-1
 return samples.filter(s=>s.line===code&&i+s.dir>=0&&i+s.dir<=2).map(s=>{
   const k=s.dir===1?i:2-i
   return {id:runId(s),number:s.number,label:s.label,dir:s.dir,stock:s.stock,track:s.platforms[k],time:s.times[k]}
 })
}
