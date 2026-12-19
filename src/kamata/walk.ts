import {project} from '../rail-atlas/geometry.ts'
import {KAMATA_STREET as street,KAMATA_LIFT as lift} from '../surface/kamata-street.ts'
export const services={
 IK:{station:'蒲田',dir:-1,label:'蒲田 · IK',floor:'2F'},TM:{station:'蒲田',dir:-1,label:'蒲田 · TM',floor:'2F'},
 JK:{station:'蒲田',dir:1,label:'蒲田 · JK',floor:'1F'},AP:{station:'京急蒲田',dir:1,label:'京急蒲田 · AP',floor:'2F'}
} as const
export type Face=keyof typeof services
export type Landing={kamata:Face;at:number;dir:1|-1}
export function faceAt(name:string,code:string):Face|undefined{
 return Object.hasOwn(services,code)&&services[code as Face].station===name?code as Face:undefined
}
export function targets(from:Face):Face[]{return (Object.keys(services) as Face[]).filter(x=>x!==from)}
export function frame(lon:number,lat:number){const [x,z]=project(lon,lat);return{x,z}}
interface Node{id:string;x:number;y:number;z:number;floor:string;gate?:true;out?:true}
type Leg='walk'|'lift'|'street'
const p=(id:string,lon:number,lat:number,y:number,floor:string,gate?:true):Node=>({id,...frame(lon,lat),y,floor,gate})
// Platform centres from OSM stop positions. Interior bends, widths and heights are schematic;
// gate ordering and floors follow operator station plans, not a surveyed interior.
const nodes:Record<string,Node>=Object.fromEntries([
 p('IK',139.714672,35.561797,5,'2F'),p('TM',139.714673,35.561701,5,'2F'),
 p('IK-end',139.71507,35.561845,5,'2F'),p('TM-end',139.71506,35.561748,5,'2F'),
 p('tokyu-hall',139.715125,35.56179,5,'2F'),p('tokyu-gate',139.71521,35.561815,5,'2F',true),
 p('west',139.71555,35.56217,5,'2F'),p('hall',139.71599,35.56243,5,'2F'),
 p('jr-gate',139.715967,35.562413,5,'2F',true),p('jr-top',139.715865,35.56249,5,'2F'),
 p('JK',139.715887,35.562595,0,'1F'),p('east-top',139.71641,35.56248,5,'2F'),
 p('east-foot',139.71656,35.56254,0,'1F'),
 p('kk-hall',139.72383,35.56087,4.55,'改札階'),p('kk-gate',139.72390,35.56092,4.55,'改札階',true),
 p('kk-stair',139.72399,35.56099,4.55,'改札階'),p('AP',139.724055,35.56114,9.55,'2F')
].map(n=>[n.id,n]))
export const sourceLinks={
 jr:'https://www.jreast.co.jp/estation/stations/478.html',tokyu:'https://www.tokyu.co.jp/area/kamata/station/',
 keikyu:'https://www.keikyu.co.jp/ride/kakueki/KK11.html',street:'https://keikyufaq.fastcloud.jp/fa/keikyucall/web/knowledge654.html'
}
function routeNodes(from:Face,to:Face,withLift:boolean){
 if(!targets(from).includes(to))throw Error('Different supported platforms required')
 const graph=new Map<string,string[]>(),points={...nodes},legs=new Map<string,Leg>()
 function link(a:string,b:string,type:Leg='walk'){for(const [x,y] of [[a,b],[b,a]]){graph.set(x,[...(graph.get(x)??[]),y]);legs.set(x+'>'+y,type)}}
 const chain=(a:string[])=>a.slice(1).forEach((v,i)=>link(a[i],v))
 chain(['IK','IK-end','tokyu-hall','TM-end','TM']);chain(['tokyu-hall','tokyu-gate','west','hall','jr-gate','jr-top','JK']);chain(['hall','east-top','east-foot','s0'])
 chain(['s58','kk-hall','kk-gate','kk-stair','AP'])
 function streetNode(id:string,q:readonly[number,number],h:number,floor:string){points[id]={...p(id,...q,h,floor),out:true}}
 street.points.forEach((q,i)=>streetNode('s'+i,q,street.surfaceY[i],i>50?'2F':'1F'))
 for(let i=1;i<street.points.length;i++)if(!withLift||i<=49||i>53)link('s'+(i-1),'s'+i,'street')
 if(withLift){lift.points.forEach((q,i)=>streetNode('l'+i,q,lift.surfaceY[i],i>=5?'2F':'1F'));const path=['s49','l1','l2','l3','l4','l5','l6','l7','s53'];for(let i=1;i<path.length;i++)link(path[i-1],path[i],i===5?'lift':'street')}
 const queue:string[][]=[[from]],seen=new Set<string>([from]);for(const path of queue){let a=path.at(-1)!;if(a===to)return{pts:path.map(id=>points[id]),legs:path.slice(1).map((b,i)=>legs.get(path[i]+'>'+b)!)};for(const b of graph.get(a)??[])if(!seen.has(b)){seen.add(b);queue.push([...path,b])}}
 throw Error('Disconnected platform')
}
export class KamataWalk{
 onCross?:(enter:boolean,face:Face)=>boolean
 readonly pts:Node[];readonly legs:Leg[];readonly metres=[0];readonly readers:number[]=[];readonly lift?:number
 distance=0;private permit?:number;private trip?:{a:number;b:number;elapsed:number}
 readonly from:Face;readonly to:Face;constructor(from:Face,to:Face,withLift=false){this.from=from;this.to=to;const {pts,legs}=routeNodes(from,to,withLift);this.pts=pts;this.legs=legs
  for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i];this.metres.push(this.metres[i-1]+Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z));if(b.gate)this.readers.push(this.metres[i]);if(legs[i-1]==='lift')this.lift=i-1}}
 get length(){return this.metres.at(-1)!}get end(){return this.distance>=this.length-.025}get paid(){return this.readers.filter(v=>this.distance>=v).length%2===0}
 get atReader(){return this.readers.find(v=>Math.abs(this.distance-v)<1.15)}
 get readerFace(){const gate=this.atReader;return gate===undefined?undefined:gate===this.readers[0]?this.from:this.to}
 get liftReady(){const i=this.lift;return !this.trip&&i!==undefined&&(Math.abs(this.distance-this.metres[i])<.04||Math.abs(this.distance-this.metres[i+1])<.04)}
 get lifting(){return !!this.trip}
 tap(){if(this.liftReady){const i=this.lift!,l=this.metres[i],h=this.metres[i+1],f=Math.abs(this.distance-l)<.04;this.trip={a:f?l:h,b:f?h:l,elapsed:0};return true}if(this.atReader===undefined)return false;this.permit=this.atReader;return true}
 tick(dt:number){if(!this.trip||!Number.isFinite(dt)||dt<=0)return;const t=this.trip;t.elapsed+=dt;this.distance=t.a+(t.b-t.a)*Math.min(1,Math.max(0,(t.elapsed-1)/4));if(t.elapsed>=5.5)this.trip=undefined}
 move(m:number){if(!Number.isFinite(m)||!m||this.trip)return;const d=this.distance;let n=Math.min(this.length,Math.max(0,d+m));const i=this.lift
  if(i!==undefined){const a=this.metres[i],b=this.metres[i+1];if(d<=a+.001&&n>a)n=a;if(d>=b-.001&&n<b)n=b}
  for(const gate of (m>0?this.readers:[...this.readers].reverse()))if(d<gate&&n>=gate||d>=gate&&n<gate){if(this.permit===gate){this.permit=undefined;const first=gate===this.readers[0];if(!this.onCross||this.onCross(m>0?!first:first,first?this.from:this.to))continue}n=gate+(m>0?-.035:.035);break}
  this.distance=n;if(this.permit!==undefined&&Math.abs(n-this.permit)>1.2)this.permit=undefined}
 sample(d=this.distance){d=Math.min(this.length,Math.max(0,d));const i=Math.min(this.pts.length-2,this.metres.findLastIndex(k=>k<=d));const a=this.pts[i],b=this.pts[i+1],t=(d-this.metres[i])/(this.metres[i+1]-this.metres[i])
  const q=(v:number,w:number)=>v+(w-v)*t
  const r=Math.abs(a.x-b.x)+Math.abs(a.z-b.z)<.001?(this.pts[i+2]??b):b
  return{x:q(a.x,b.x),z:q(a.z,b.z),y:q(a.y,b.y),yaw:Math.atan2(a.x-r.x,a.z-r.z),floor:a.floor===b.floor?a.floor:t<.03?a.floor:t>.97?b.floor:a.floor+' ↔ '+b.floor,segment:i}}
}
