/** Public passenger routes only. Each sheet selects one circulation spine per railway
 * at a station, not every exit or an engineering drawing. Japanese floor naming has no 0F. */
export type Corridor='BX'|'NX'
export type Name='東京'|'品川'|'上野'|'大宮'|'新横浜'
export type Zone='public'|'conventional'|'shinkansen'
export type Access='stairs'|'escalator'|'lift'
type JRLine='J'|'JK'|'JH'
export interface Sheet {
 station:Name; en:string; code:Corridor; stop:string; conventional:JRLine[];
 conventionalFloor:number; gateFloor:number; intermediate:number[]; platformFloor:number; tracks:number[];
 transferGate:string; publicGate?:string; otherGates:string[]; approach:number; hall:number; accent:number;
 /** Scope is just the evidence-backed vertical section, not a through accessible itinerary. */
 platformAccess:Access[]; sources:string[]
}
const east=(id:number)=>'https://www.jreast.co.jp/estation/stations/'+id+'.html'
const central=(id:string)=>'https://railway.jr-central.co.jp/station-guide/shinkansen/'+id+'/map.html'
export const sheets:Sheet[]=[
 {station:'東京',en:'Tokyo',code:'BX',stop:'BX01',conventional:['J','JK'],conventionalFloor:2,gateFloor:1,intermediate:[],platformFloor:2,tracks:[14,15,16,17,18,19],transferGate:'新幹線中央のりかえ口',publicGate:'新幹線八重洲中央口',otherGates:['南のりかえ口'],approach:49,hall:22,accent:0xf28e38,platformAccess:['stairs','escalator','lift'],sources:[east(1039),central('tokyo'),'https://media.jreast.co.jp/articles/625']},
 {station:'東京',en:'Tokyo',code:'NX',stop:'NX01',conventional:['J','JK'],conventionalFloor:2,gateFloor:1,intermediate:[],platformFloor:2,tracks:[20,21,22,23],transferGate:'新幹線南のりかえ口',otherGates:['新幹線北のりかえ口'],approach:57,hall:20,accent:0x338866,platformAccess:['stairs','escalator','lift'],sources:[east(1039),'https://www.jreast.co.jp/e/stations/e1039.html']},
 {station:'品川',en:'Shinagawa',code:'BX',stop:'BX02',conventional:['J','JK'],conventionalFloor:1,gateFloor:2,intermediate:[],platformFloor:1,tracks:[21,22,23,24],transferGate:'新幹線北のりかえ口',publicGate:'新幹線北口',otherGates:['新幹線南のりかえ口','新幹線南口'],approach:56,hall:18,accent:0x527d9d,platformAccess:['stairs','escalator','lift'],sources:[east(788),central('shinagawa'),'https://jr-central.co.jp/000044688.pdf']},
 {station:'上野',en:'Ueno',code:'NX',stop:'NX02',conventional:['J','JK'],conventionalFloor:2,gateFloor:1,intermediate:[-3],platformFloor:-4,tracks:[19,20,21,22],transferGate:'新幹線のりかえ口',otherGates:[],approach:37,hall:33,accent:0x687c85,platformAccess:['stairs','escalator','lift'],sources:[east(204),'https://www.jreast.co.jp/e/stations/e204.html','https://media.jreast.co.jp/articles/3260']},
 {station:'大宮',en:'Omiya',code:'NX',stop:'NX03',conventional:['JK'],conventionalFloor:1,gateFloor:2,intermediate:[],platformFloor:3,tracks:[13,14,15,16,17,18],transferGate:'新幹線南のりかえ口',otherGates:['新幹線北のりかえ口'],approach:42,hall:22,accent:0x958255,platformAccess:['stairs','escalator','lift'],sources:[east(350),'https://www.jreast.co.jp/estation/station/info.aspx?StationCd=0350']},
 {station:'新横浜',en:'Shin-Yokohama',code:'BX',stop:'BX03',conventional:['JH'],conventionalFloor:1,gateFloor:2,intermediate:[],platformFloor:3,tracks:[1,2,3,4],transferGate:'東のりかえ口',publicGate:'新幹線東口',otherGates:['西のりかえ口','新幹線西口'],approach:25,hall:19,accent:0x507d69,platformAccess:['stairs','escalator','lift'],sources:[east(888),central('shin-yokohama'),'https://www.city.yokohama.lg.jp/kurashi/machizukuri-kankyo/doro/jigyo_kikaku/barrier-free/kososakutei/kouhoku.files/0007_20231128.pdf']}
]
export const floorLabel=(f:number)=>f<0?'B'+-f+'F':f+'F'
export const datum=(f:number)=>(f<0?f:f-1)*4.25 // representative metric only
export const sheetAt=(code:string,station:string)=>sheets.filter(x=>x.station===station&&(x.code===code||x.conventional.some(c=>c===code)))
export const serviceName=(c:Corridor)=>c==='BX'?'東海道新幹線':'東北・上越・北陸新幹線'
