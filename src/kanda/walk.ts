import raw from './kanda-odbl.json' with {type:'json'}
import type {Course,Platform} from '../course.ts'
export type Face='M1'|'M2'|'R1'|'R2'|'R3'|'R4'|'R5'|'R6'
export type Access='stairs'|'lift'|'escalator'
export type KandaLanding={kanda:Face;at:number}
export const faces:{id:Face;code:string;dir:1|-1;towards:string}[]=[
  {id:'M1',code:'G',dir:-1,towards:'渋谷'},{id:'M2',code:'G',dir:1,towards:'浅草'},
  {id:'R1',code:'JK',dir:1,towards:'東京・横浜'},{id:'R2',code:'J',dir:-1,towards:'東京・品川'},
  {id:'R3',code:'J',dir:1,towards:'上野・池袋'},{id:'R4',code:'JK',dir:-1,towards:'上野・大宮'},
  {id:'R5',code:'JC',dir:1,towards:'新宿・高尾'},{id:'R6',code:'JC',dir:-1,towards:'東京'},
]
export const kandaData=raw as unknown as {nodes:Record<string,[number,number,number]>;edges:[string|number,string|number,number,0|1][];gates:number[];fixedJR:number[];escalators:number[];lifts:number[];roads:[number,string,string,number[][]][];blocks:[number,number[][]][];exits:Record<string,[string,number,number]>}
export function faceAt(station:string,code:string,dir:number){return station==='神田'?faces.find(f=>f.code===code&&f.dir===dir)?.id:undefined}
/** Align the geographical doorway to the modeled, finite platform and its actual collision-safe
 * apron. Never offer F across a track or in the passing train. Floor heights are illustrative. */
export function landingD(course:Course,st:Platform,face:Face){
  const [x,z]=kandaData.nodes[face]
  let best=Infinity,at=st.d
  for(let d=st.d-st.half+1.3;d<st.d+st.half-1.2;d+=.4){const p=course.frame(d),dist=(p.x-x)**2+(p.z-z)**2;if(dist<best){at=d;best=dist}}
  return at
}
interface Arc{to:string;distance:number;oneWay:boolean;source:number}
const graph=new Map<string,Arc[]>(),gates=new Set(kandaData.gates.map(String))
function add(a:string,b:string,oneWay:boolean,source:number){
  const [x,z,h]=kandaData.nodes[a],[u,v,j]=kandaData.nodes[b]
  const distance=Math.hypot(u-x,v-z,(j-h)*4)
  const list=graph.get(a)??[];list.push({to:b,distance,oneWay,source});graph.set(a,list)
}
for(const [a,b,src,one] of kandaData.edges){add(String(a),String(b),!!one,src);if(!one)add(String(b),String(a),false,src)}
/** No nearest-neighbour stitching. A usable trip is a sequence of contiguous pedestrian
 * edges, has the expected number of actual fare readers, and respects signed one-way stairs. */
export function journey(from:Face,to:Face,access:Access='stairs'){
  if(from===to)throw Error('Already on this platform')
  const queue:[number,string,string[]][]=[[0,from,[from]]],seen=new Set<string>()
  while(queue.length){
    queue.sort((a,b)=>b[0]-a[0]);const [d,a,path]=queue.pop()!
    if(a===to){
      if(path.filter(x=>gates.has(x)).length!==(from[0]===to[0]?0:2))throw Error('Unverified gate sequence')
      return path
    }
    if(seen.has(a))continue;seen.add(a)
    for(const e of graph.get(a)??[]){
      if(seen.has(e.to)||(faces.some(f=>f.id===e.to)&&e.to!==to))continue
      if((kandaData.fixedJR.includes(e.source)&&access!=='stairs')||(kandaData.lifts.includes(e.source)&&access!=='lift')||(kandaData.escalators.includes(e.source)&&access!=='escalator'))continue
      queue.push([d+e.distance,e.to,[...path,e.to]])
    }
  }
  throw Error('No mapped transfer')
}
export class KandaWalk{
  path:string[];metres=[0];readers:number[]=[];distance=0;from:Face;to:Face
  onCross?:(enter:boolean,face:Face)=>boolean
  private ticket?:number
  equipment:{i:number;kind:'lift'|'escalator'}[]=[]
  private requested?:{from:number;to:number}
  cabin?:{from:number;to:number;seconds:number}
  get needsLift(){return !!this.requested}
  get floor(){const h=this.sample().y/4,label=(f:number)=>f<0?'B'+(-f):(f+1)+'F';const a=Math.floor(h+.0001),b=Math.ceil(h-.0001);return a===b?label(a):label(a)+' ↔ '+label(b)}
  constructor(from:Face,to:Face,access:Access='stairs'){
    this.from=from;this.to=to;this.path=journey(from,to,access)
    for(let i=1;i<this.path.length;i++){const a=this.path[i-1],b=this.path[i];const edge=graph.get(a)!.find(e=>e.to===b)!;this.metres.push(this.metres.at(-1)!+edge.distance);if(kandaData.lifts.includes(edge.source)||kandaData.escalators.includes(edge.source))this.equipment.push({i:i-1,kind:kandaData.lifts.includes(edge.source)?'lift':'escalator'});if(gates.has(b))this.readers.push(this.metres[i])}
  }
  get length(){return this.metres.at(-1)!}
  get end(){return this.distance>this.length-.05}
  get atReader(){return this.readers.find(r=>Math.abs(this.distance-r)<1.25)}
  get paid(){return this.readers.filter(g=>this.distance>=g).length%2===0}
  callLift(){if(!this.requested||this.cabin)return false;this.cabin={...this.requested,seconds:0};this.requested=undefined;return true}
  tick(dt:number){
    if(dt<=0||!Number.isFinite(dt))return
    if(this.cabin){
      const c=this.cabin;c.seconds+=dt
      // Time to enter/close and arrive/open; departure never jumps directly between floors.
      this.distance=c.from+(c.to-c.from)*Math.max(0,Math.min(1,(c.seconds-1.2)/4))
      if(c.seconds>=6.2)this.cabin=undefined
      return
    }
    const belt=this.equipment.find(q=>q.kind==='escalator'&&this.distance>this.metres[q.i]+.001&&this.distance<this.metres[q.i+1]-.001)
    if(belt)this.move(Math.min(dt*.55,this.metres[belt.i+1]-this.distance))
  }
  tap(){if(this.callLift())return true;const r=this.atReader;if(r===undefined)return false;this.ticket=r;return true}
  move(m:number){
    if(!Number.isFinite(m)||!m||this.cabin)return
    this.requested=undefined
    let next=Math.max(0,Math.min(this.length,this.distance+m))
    if(m<0)for(let i=this.path.length-2;i>=0;i--){
      if(this.distance<=this.metres[i]||next>=this.metres[i+1])continue
      if(graph.get(this.path[i])!.find(e=>e.to===this.path[i+1])!.oneWay){next=Math.max(next,Math.min(this.distance,this.metres[i+1]));break}
    }
    for(const g of (m>0?this.readers:[...this.readers].reverse())){
      if(!((this.distance<g&&next>=g)||(this.distance>=g&&next<g)))continue
      if(this.ticket===g){this.ticket=undefined;const i=this.readers.indexOf(g);if(!this.onCross||this.onCross(m>0?i%2===1:i%2===0,i===0?this.from:this.to))continue}
      next=m>0?g-.04:g+.04;break
    }
    for(const {i,kind} of this.equipment)if(kind==='lift'){
      const lo=this.metres[i],hi=this.metres[i+1]
      if(m>0&&this.distance<=lo+.001&&next>lo){next=lo;this.requested={from:lo,to:hi};break}
      if(m<0&&this.distance>=hi-.001&&next<hi){next=hi;this.requested={from:hi,to:lo};break}
    }
    this.distance=next;if(this.ticket!==undefined&&Math.abs(next-this.ticket)>1.4)this.ticket=undefined
  }
  sample(d=this.distance){
    d=Math.max(0,Math.min(this.length,d));const i=Math.min(this.path.length-2,Math.max(0,this.metres.findLastIndex(m=>m<=d)))
    const a=kandaData.nodes[this.path[i]],b=kandaData.nodes[this.path[i+1]],t=(d-this.metres[i])/(this.metres[i+1]-this.metres[i])
    return {x:a[0]+(b[0]-a[0])*t,z:a[1]+(b[1]-a[1])*t,y:(a[2]+(b[2]-a[2])*t)*4,yaw:Math.atan2(a[0]-b[0],a[1]-b[1])}
  }
}
