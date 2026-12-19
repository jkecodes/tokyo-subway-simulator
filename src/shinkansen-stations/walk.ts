import {datum,floorLabel,type Access,type Sheet,type Zone} from './profiles.ts'
export interface Pass {enter:boolean;access:'public'|'transfer';sheet:Sheet;track:number}
export interface Result {ok:boolean;reason?:string}
export type Validate=(req:Pass)=>Result
export type Space='hall'|'stairs'|'escalator'|'lift'
export interface Node {x:number;z:number;floor:number;after:Space;tag?:string}
const cap=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x))
/** Floor sequence based on passenger diagrams; horizontal distances, turns and vertical metres
 * are deliberately schematic. Never compute a transfer from a shared station name alone. */
export function pathFor(sheet:Sheet,access:'public'|'transfer',equipment:Access,track:number){
 if(!sheet.tracks.includes(track)||access==='public'&&!sheet.publicGate)throw Error('Not a documented gate/platform')
 if(!sheet.platformAccess.includes(equipment))throw Error('Unverified access type')
 let x=0,z=0,dir=0
 const nodes:Node[]=[];const put=(floor:number,after:Space='hall',tag?:string)=>nodes.push({x,z,floor,after,tag})
 const go=(length:number,floor:number,after:Space='hall',tag?:string)=>{x+=Math.sin(dir)*length;z-=Math.cos(dir)*length;put(floor,after,tag)}
 const turn=(quarter=1)=>{dir+=quarter*Math.PI/2}
 const flight=(a:number,b:number,mode:Access)=>{nodes.at(-1)!.after=mode;go(mode==='lift'?0:Math.abs(datum(b)-datum(a))*2.35,b)}
 if(access==='transfer'){
   put(sheet.conventionalFloor,'hall','JR');go(7,sheet.conventionalFloor)
   if(sheet.station==='上野'&&equipment==='lift'){
     // JR's accessible local route uses 3F and conventional 1F; no direct 2F→1F shortcut.
     flight(2,3,'lift');go(15,3,'hall','3F');turn(-1);go(9,3);flight(3,1,'lift')
   }else flight(sheet.conventionalFloor,sheet.gateFloor,equipment)
 }else put(sheet.gateFloor,'hall','PUBLIC')
 go(8,sheet.gateFloor);turn();go(access==='transfer'?sheet.approach:12,sheet.gateFloor);turn(-1)
 go(5,sheet.gateFloor,'hall','GATE');go(7,sheet.gateFloor)
 const lower=sheet.intermediate.slice()
 if(sheet.station==='上野'&&equipment==='escalator')lower.unshift(-1) // alternate public passenger escalators via B1, not a B2 concourse
 for(const f of lower){flight(nodes.at(-1)!.floor,f,equipment);go(8,f,'hall',floorLabel(f));turn();go(9,f);turn(-1)}
 go(sheet.hall+Math.floor(sheet.tracks.indexOf(track)/2)*5,sheet.intermediate.at(-1)??sheet.gateFloor)
 flight(nodes.at(-1)!.floor,sheet.platformFloor,equipment);go(9,sheet.platformFloor,'hall','PLATFORM')
 return nodes
}
export class StationWalk{
 readonly nodes:Node[];readonly marks=[0];readonly gate:number;readonly length:number;position:number;armed=false;denied='';lastFare?:Pass
 lateral=0;private requested?:{lo:number;hi:number;start:number;end:number}
 cabin?:{lo:number;hi:number;start:number;end:number;t:number}
 readonly sheet:Sheet;readonly access:'public'|'transfer';readonly equipment:Access;readonly track:number;readonly inbound:boolean;readonly validate:Validate
 constructor(sheet:Sheet,access:'public'|'transfer',equipment:Access,track:number,inbound:boolean,validate:Validate){
   this.sheet=sheet;this.access=access;this.equipment=equipment;this.track=track;this.inbound=inbound;this.validate=validate
   this.nodes=pathFor(sheet,access,equipment,track)
   for(let i=1;i<this.nodes.length;i++){const a=this.nodes[i-1],b=this.nodes[i];this.marks.push(this.marks[i-1]+Math.hypot(b.x-a.x,b.z-a.z,datum(b.floor)-datum(a.floor)))}
   this.length=this.marks.at(-1)!;this.position=inbound?0:this.length;this.gate=this.marks[this.nodes.findIndex(n=>n.tag==='GATE')]
 }
 get zone():Zone{return this.position>=this.gate?'shinkansen':this.access==='public'?'public':'conventional'}
 get atReader(){return Math.abs(this.position-this.gate)<=1.1}
 get needsLift(){return !!this.requested}
 get reached(){return this.inbound?this.position>=this.length-.025:this.position<=.025}
 get returned(){return this.inbound?this.position<=.025:this.position>=this.length-.025}
 get floor(){const {i}=this.sample();const a=this.nodes[i].floor,b=this.nodes[i+1].floor;return a===b?floorLabel(a):floorLabel(a)+' ↔ '+floorLabel(b)}
 /** Swipe arms one crossing. No purchase, deduction or mutation is allowed on this preview. */
 interact(){if(this.requested){this.cabin={...this.requested,t:0};this.requested=undefined;return true}if(!this.atReader||this.cabin)return false;this.armed=true;this.denied='';return true}
 tick(dt:number){
  if(dt<=0||!Number.isFinite(dt))return
  if(this.cabin){const c=this.cabin;c.t+=dt;const ride=1+Math.abs(c.end-c.start)/1.9
    this.position=c.start+(c.end-c.start)*cap((c.t-.9)/ride,0,1)
    if(c.t>=ride+1.8){this.position=c.end;this.cabin=undefined}return}
  const {i}=this.sample();if(this.nodes[i].after==='escalator'&&this.position>this.marks[i]+.02&&this.position<this.marks[i+1]-.02){
    // Direction of the selected example flight; backwards movement is still bounded.
    const edge=this.inbound?this.marks[i+1]:this.marks[i];this.move(Math.sign(edge-this.position)*Math.min(dt*.55,Math.abs(edge-this.position)))}
 }
 move(m:number,across=0){if(!Number.isFinite(m)||!Number.isFinite(across)||this.cabin)return
   const narrow=this.atReader||this.sample().kind!=='hall';this.lateral=cap(this.lateral+across,narrow?-.38:-1.35,narrow?.38:1.35)
   if(!m)return
   let next=cap(this.position+m,0,this.length);this.requested=undefined
   // Choose the first boundary in travel order, including on long frames.
   const obstacles:{d:number;kind:'gate'|'lift';lo:number;hi:number}[]=[]
   if(m>0?this.position<this.gate&&next>=this.gate:this.position>=this.gate&&next<this.gate)obstacles.push({d:this.gate,kind:'gate',lo:0,hi:0})
   this.nodes.forEach((n,i)=>{if(n.after!=='lift'||i+1>=this.marks.length)return
     const lo=this.marks[i],hi=this.marks[i+1];if(m>0?this.position<=lo+1e-5&&next>lo:this.position>=hi-1e-5&&next<hi)obstacles.push({d:m>0?lo:hi,kind:'lift',lo,hi})})
   obstacles.sort((a,b)=>Math.sign(m)*(a.d-b.d))
   for(const o of obstacles){
     if(o.kind==='lift'){next=o.d;this.requested={lo:o.lo,hi:o.hi,start:o.d,end:m>0?o.hi:o.lo};break}
     if(this.armed){this.armed=false;const req={enter:m>0,access:this.access,sheet:this.sheet,track:this.track};const r=this.validate(req)
       if(r.ok){this.lastFare=req;this.denied='';continue}this.denied=r.reason??'wrong-gate'}
     next=this.gate-Math.sign(m)*.045;break
   }
   this.position=next;if(!this.atReader){this.armed=false;this.denied=''}
 }
 sample(d=this.position){d=cap(d,0,this.length);let i=Math.max(0,this.marks.findLastIndex(v=>v<=d));i=Math.min(i,this.nodes.length-2)
    const a=this.nodes[i],b=this.nodes[i+1],t=cap((d-this.marks[i])/(this.marks[i+1]-this.marks[i]),0,1)
    // Vertical lift has no orientation vector; keep the direction on approach.
    const prev=i>0?this.nodes[i-1]:a,dx=b.x-a.x,dz=b.z-a.z
    return {i,kind:a.after,x:a.x+t*dx,y:datum(a.floor)+(datum(b.floor)-datum(a.floor))*t,z:a.z+t*dz,
      yaw:Math.hypot(dx,dz)>.001?Math.atan2(-dx,-dz):Math.atan2(prev.x-a.x,prev.z-a.z)}
 }
}
