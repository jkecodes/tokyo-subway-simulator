import {isMusashiKosugiEastJR} from './geometry.ts'
import type {Course,Platform} from '../course.ts'
import type {Network} from '../lines.ts'
import {isThrough} from '../through.ts'
import {floorsFor,type ComplexPlan,type Face,type Link} from './complex.ts'
import {stationExits,transferRow,type RealExit} from './exits.ts'
import type {ComplexSurvey} from './atlas.ts'

/** Stations with their own hand-built walks; the generic complex stays out of their way. */
export const handBuilt=new Set(['渋谷','神田'])
/** Two stops of the same name farther apart than this are different places, not one complex. */
export const COMPLEX_RADIUS=600
/** Letters of a stop code: the line it belongs to (G08 → G, Mb03 → Mb, JY01 → JY). */
export const lineOf=(code:string)=>/^[A-Za-z]+/.exec(code)?.[0]??code
const numberOf=(code:string)=>Number(/\d+/.exec(code)?.[0]??NaN)
/** +1 when the course runs toward higher station numbers of the stop's own line here. */
export function headingAt(course:Course,st:Platform):1|-1{
  const own=lineOf(st.stop.code),n=numberOf(st.stop.code)
  for(const [k,s] of [[1,course.stations[st.index+1]],[-1,course.stations[st.index-1]]] as const){
    if(!s||lineOf(s.stop.code)!==own)continue
    const m=numberOf(s.stop.code);if(Number.isFinite(m)&&Number.isFinite(n)&&m!==n)return (Math.sign(m-n)*k) as 1|-1
  }
  return course.dir
}
/** Where a course's platform is, and on which schematic floor. `ground` is the DEM. */
export function faceAt(course:Course,st:Platform,ground:(x:number,z:number)=>number|null):Face{
  const f=course.frame(st.d),line=lineOf(st.stop.code),heading=headingAt(course,st)
  const g=ground(f.x,f.z)??st.ground??f.y
  // Official JR / Tokyu diagrams are authoritative here: source elevations place the
  // Nambu platform too high over the DEM and must not generate a fictitious 3F label.
  const surveyed=st.stop.name!=='武蔵小杉'?undefined
    :st.stop.code==='JN07'?{floor:0,concourse:1}
    :isMusashiKosugiEastJR(st.stop)||['TQ11','MG11'].includes(st.stop.code)?{floor:1,concourse:0}:undefined
  const {floor,concourse}=surveyed??floorsFor(f.y+course.line.train.floor-g)
  // Platform centre: beside the track on the platform side, at the stop's centre.
  const lateral=st.side*(st.edge+1.6)
  return {id:line+(heading>0?'+':'-'),line,code:course.line.code,dir:course.dir,heading,
    towards:course.stations.at(-1)!.stop.name,loop:course.line.stops[0]?.code===course.line.stops.at(-1)?.code,side:st.side>0?1:-1,x:f.x-f.dz*lateral,z:f.z+f.dx*lateral,ax:f.dx,az:f.dz,floor,concourse}
}
type Pair={a:string;b:string;kind:Link['kind'];paid:boolean;summary:string}
/** Complex routes taken from the platform-layout survey (docs/stations/layouts/*.csv, from
 * ja.wikipedia), not guessed. Face ids are `${line}${heading>0?'+':'-'}`. */
export const sourcedRoutes:Record<string,{source:string;confidence:'high'|'medium';floors?:Record<string,number>;pairs:Pair[]}>={
  // 島式2面4線を銀座線と半蔵門線が方向別に共有; 同方向は同一ホーム乗換 (layouts G02/Z02, high).
  // Both islands are on one level (B1); the game's rail models put Z deeper, so the floor is set here.
  '表参道':{source:'ja.wikipedia 表参道駅 via docs/stations/layouts (G02, Z02)',confidence:'high',floors:{'G-':-2,'G+':-2,'Z-':-2,'Z+':-2},pairs:[
    {a:'G-',b:'Z-',kind:'cross',paid:true,summary:'Same island platform, across the platform (toward Shibuya)'},
    {a:'G+',b:'Z+',kind:'cross',paid:true,summary:'Same island platform, across the platform (toward Asakusa / Oshiage)'},
    {a:'G-',b:'Z+',kind:'concourse',paid:true,summary:'Other island: through the shared paid concourse'},
    {a:'G+',b:'Z-',kind:'concourse',paid:true,summary:'Other island: through the shared paid concourse'},
  ]},
  // 上下2層の方向別ホーム: B1=銀座線渋谷方面+丸ノ内線荻窪方面, B2=銀座線浅草方面+丸ノ内線池袋方面 (layouts G05/M13, high).
  '赤坂見附':{source:'ja.wikipedia 赤坂見附駅 via docs/stations/layouts (G05, M13)',confidence:'high',floors:{'G-':-2,'M-':-2,'G+':-3,'M+':-3},pairs:[
    {a:'G-',b:'M-',kind:'cross',paid:true,summary:'Upper level (B1): same island platform, across the platform'},
    {a:'G+',b:'M+',kind:'cross',paid:true,summary:'Lower level (B2): same island platform, across the platform'},
    {a:'G-',b:'M+',kind:'stairs',paid:true,summary:'Stairs between the two platform levels, inside the gates'},
    {a:'G+',b:'M-',kind:'stairs',paid:true,summary:'Stairs between the two platform levels, inside the gates'},
  ]},
  // 中央の島式ホームで半蔵門線押上方面と新宿線新宿方面が対面 (2013年に壁撤去) (layouts Z06/S05, medium).
  '九段下':{source:'ja.wikipedia 九段下駅 via docs/stations/layouts (Z06, S05)',confidence:'medium',floors:{'Z+':-3,'S-':-3},pairs:[
    {a:'Z+',b:'S-',kind:'cross',paid:true,summary:'Shared central island since the 2013 wall removal: across the platform'},
  ]},
}
export interface PlanInput{
  name:string;centre:{x:number;y:number};courses:{course:Course;st:Platform}[]
  survey?:ComplexSurvey;ground:(x:number,z:number)=>number|null;exits?:RealExit[]
  /** The player's own course and stop: always a face, even at the end of the line. */
  origin?:{course:Course;st:Platform}
}
/** Build the complex plan from every course stopping here. Faces of a course's last stop are
 * skipped (no train departs that way). */
export function complexPlan(input:PlanInput):ComplexPlan{
  const faces:Face[]=[],stop=new Map<string,string>()
  // p66 (Muse p65 QA: 新宿's gates, and so its ticket machines, stood elsewhere depending on the line the player came in
  // on): faces are laid out in the courses' own (network) order, not with the player's course first, so the same station
  // has the same plan whichever line arrives. The origin still leads while its course is not among `courses` yet (the
  // first build, before the other lines are in), and it is always a face, even at the end of its line.
  const has=input.origin&&input.courses.some(c=>c.course===input.origin!.course&&c.st===input.origin!.st)
  for(const {course,st} of input.origin&&!has?[input.origin,...input.courses]:input.courses){
    if(st.index===course.stations.length-1&&st!==input.origin?.st)continue
    const f=faceAt(course,st,input.ground)
    if(stop.has(f.id))continue
    stop.set(f.id,st.stop.code);faces.push(f)
  }
  const sourced=sourcedRoutes[input.name],links:Link[]=[]
  if(sourced)for(const f of faces){const fl=sourced.floors?.[f.id];if(fl!==undefined)f.floor=fl}
  for(let i=0;i<faces.length;i++)for(let j=i+1;j<faces.length;j++){
    const a=faces[i],b=faces[j];if(a.line===b.line)continue
    const p=sourced?.pairs.find(p=>(p.a===a.id&&p.b===b.id)||(p.a===b.id&&p.b===a.id))
    const row=transferRow(input.name,{code:stop.get(a.id)!,line:a.line},{code:stop.get(b.id)!,line:b.line})
    if(p){
      // The sourced route (per direction, with its platform geometry) stays; the transfer survey is
      // per line pair and only refines it: an agreeing row adds its source, a disagreeing row
      // lowers the confidence and says so, so neither fact is lost.
      const agrees=row?.paid==null||row.paid===p.paid
      links.push({a:p.a,b:p.b,kind:p.kind,paid:p.paid,summary:p.summary+(agrees?'':' (transfers.csv says '+(row!.paid?'paid':'unpaid')+')'),
        source:sourced!.source+(row?.source?' · '+row.source:''),confidence:agrees?sourced!.confidence:'low',schematic:false})
      continue
    }
    // Surveyed paid yes/no decides over the schematic default (two gates); unknown stays schematic.
    if(row)links.push({a:a.id,b:b.id,kind:'concourse',paid:row.paid===true,summary:row.summary,source:row.source??'docs/stations/exits/transfers.csv',confidence:row.confidence,schematic:row.paid===null})
  }
  const exits=input.exits??stationExits(input.name,input.centre,input.survey)
  return {station:input.name,faces,exits,links}
}
/** Courses (both directions of every non-through line) stopping at `name` within the complex radius. */
export function coursesAt(net:Network,name:string,centre:{x:number;y:number},course:(code:string,dir:1|-1)=>Course|undefined){
  const out:{course:Course;st:Platform}[]=[]
  for(const [code,line] of Object.entries(net)){
    if(isThrough(code))continue
    const stop=line.stops.find(s=>s.name===name&&Math.hypot(s.x-centre.x,s.y-centre.y)<=COMPLEX_RADIUS)
    if(!stop)continue
    for(const dir of [1,-1] as const){
      const c=course(code,dir),st=c?.stations.find(s=>s.stop.code===stop.code&&s.stop.name===name)
      if(c&&st)out.push({course:c,st})
    }
  }
  return out
}
/** Platform distance nearest the plan point (x, z), inside the collision-safe platform. */
export function landingNear(course:Course,st:Platform,x:number,z:number){
  let best=Infinity,at=st.d
  for(let d=st.d-st.half+1.3;d<st.d+st.half-1.2;d+=.4){const p=course.frame(d),dist=(p.x-x)**2+(p.z-z)**2;if(dist<best){at=d;best=dist}}
  return at
}
