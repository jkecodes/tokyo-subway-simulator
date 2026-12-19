import raw from './kanda-odbl.json' with {type:'json'}
import type {Course,Platform} from '../course.ts'
import {GuidedWalk,walkGraph} from '../station-access/guided-walk.ts'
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
const graph=walkGraph(kandaData),gates=new Set(kandaData.gates.map(String))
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
export class KandaWalk extends GuidedWalk{
  from:Face;to:Face
  constructor(from:Face,to:Face,access:Access='stairs'){
    super(kandaData,graph,journey(from,to,access))
    this.from=from;this.to=to
  }
}
