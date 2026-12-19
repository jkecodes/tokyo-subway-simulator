/** A guided, one-dimensional walk along a chain of mapped pedestrian edges. Shared by the
 * Kanda and Shibuya interchange models. Nodes are [x, z, floor] (floor 0 = street level,
 * y = floor × 4 m, illustrative); IC readers are nodes, one tap authorizes one passage. */
export type WalkNode=[x:number,z:number,floor:number]
export interface WalkNet{
  nodes:Record<string,WalkNode>
  edges:[a:string|number,b:string|number,source:number,oneWay:0|1][]
  gates:(string|number)[]
  lifts:number[]
  escalators:number[]
}
export interface Arc{to:string;distance:number;oneWay:boolean;source:number}
export type Graph=Map<string,Arc[]>
export function walkGraph(net:WalkNet):Graph{
  const graph:Graph=new Map()
  const add=(a:string,b:string,oneWay:boolean,source:number)=>{
    const [x,z,h]=net.nodes[a],[u,v,j]=net.nodes[b]
    const list=graph.get(a)??[];list.push({to:b,distance:Math.hypot(u-x,v-z,(j-h)*4),oneWay,source});graph.set(a,list)
  }
  for(const [a,b,src,one] of net.edges){add(String(a),String(b),!!one,src);if(!one)add(String(b),String(a),false,src)}
  return graph
}
export class GuidedWalk{
  metres=[0];readers:number[]=[];distance=0
  private ticket?:number
  equipment:{i:number;kind:'lift'|'escalator'}[]=[]
  private requested?:{from:number;to:number}
  cabin?:{from:number;to:number;seconds:number}
  /** Called when a reader is actually passed; `entering` is true when the walker becomes paid. */
  onCross?:(entering:boolean,readerIndex:number)=>void|boolean
  get needsLift(){return !!this.requested}
  get floor(){const h=this.sample().y/4,label=(f:number)=>f<0?'B'+(-f):(f+1)+'F';const a=Math.floor(h+.0001),b=Math.ceil(h-.0001);return a===b?label(a):label(a)+' ↔ '+label(b)}
  protected net:WalkNet;protected graph:Graph;path:string[];private startPaid:boolean
  constructor(net:WalkNet,graph:Graph,path:string[],startPaid=true){
    this.net=net;this.graph=graph;this.path=path;this.startPaid=startPaid
    const gates=new Set(net.gates.map(String))
    for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i];const edge=graph.get(a)!.find(e=>e.to===b)!;this.metres.push(this.metres.at(-1)!+edge.distance);if(net.lifts.includes(edge.source)||net.escalators.includes(edge.source))this.equipment.push({i:i-1,kind:net.lifts.includes(edge.source)?'lift':'escalator'});if(gates.has(b))this.readers.push(this.metres[i])}
  }
  get length(){return this.metres.at(-1)!}
  get end(){return this.distance>this.length-.05}
  get atReader(){return this.readers.find(r=>Math.abs(this.distance-r)<1.25)}
  get paid(){return (this.readers.filter(g=>this.distance>=g).length%2===0)===this.startPaid}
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
    const was=this.paid
    let next=Math.max(0,Math.min(this.length,this.distance+m))
    if(m<0)for(let i=this.path.length-2;i>=0;i--){
      if(this.distance<=this.metres[i]||next>=this.metres[i+1])continue
      if(this.graph.get(this.path[i])!.find(e=>e.to===this.path[i+1])!.oneWay){next=Math.max(next,Math.min(this.distance,this.metres[i+1]));break}
    }
    for(const g of (m>0?this.readers:[...this.readers].reverse())){
      if(!((this.distance<g&&next>=g)||(this.distance>=g&&next<g)))continue
      if(this.ticket===g){this.ticket=undefined;if(this.onCross?.(!was,this.readers.indexOf(g))!==false)continue}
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
    const a=this.net.nodes[this.path[i]],b=this.net.nodes[this.path[i+1]],t=(d-this.metres[i])/(this.metres[i+1]-this.metres[i])
    return {x:a[0]+(b[0]-a[0])*t,z:a[1]+(b[1]-a[1])*t,y:(a[2]+(b[2]-a[2])*t)*4,yaw:Math.atan2(a[0]-b[0],a[1]-b[1])}
  }
}
