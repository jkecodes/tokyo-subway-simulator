import {Course,loadTracks} from '../course.ts'
import {loadNetwork,type Network} from '../lines.ts'
import {terrain} from '../infrastructure/ground.ts'
import {loadStationAtlas,stationSurvey} from '../station-access/atlas.ts'
import {Complex} from '../station-access/complex.ts'
import {complexPlan,coursesAt,faceAt,handBuilt} from '../station-access/complex-plan.ts'
import {fromComplex,mergeShibuya,type StationMapModel} from './model.ts'

const frame=()=>new Promise<void>(r=>setTimeout(r,0))
/** Station names the game knows (every stop of the network). */
export function stationNames(net:Network){
  return [...new Set(Object.values(net).flatMap(l=>l.stops.map(s=>s.name)))]
}
/** The map of one station complex, built from the same plan the walk uses: the courses stopping here, the exit survey
 * and the transfer survey. `progress` is told how many courses are done. Throws if no stop has this name. */
export async function buildStationMap(name:string,progress?:(done:number,total:number)=>void):Promise<StationMapModel>{
  const [net,tracks]=await Promise.all([loadNetwork(),loadTracks()])
  await loadStationAtlas()
  const stop=Object.values(net).flatMap(l=>l.stops).find(s=>s.name===name)
  if(!stop)throw new Error('Unknown station: '+name)
  const centre={x:stop.x,y:stop.y}
  const ground=(x:number,z:number)=>terrain?.at(x,z)??null
  const made=new Map<string,Course|undefined>()
  const wanted:[string,1|-1][]=[]
  for(const [code,line] of Object.entries(net))if(tracks[code]&&line.stops.some(s=>s.name===name))for(const dir of [1,-1] as const)wanted.push([code,dir])
  let done=0
  for(const [code,dir] of wanted){
    await frame()
    made.set(code+dir,new Course(net[code],dir,tracks))
    progress?.(++done,wanted.length)
  }
  const courses=coursesAt(net,name,centre,(code,dir)=>made.get(code+dir))
  const plan=complexPlan({name,centre,courses,survey:stationSurvey({name,x:centre.x,y:centre.y}),ground})
  const half=new Map<string,number>()
  for(const {course,st} of courses){
    const id=faceAt(course,st,ground).id
    half.set(id,Math.max(half.get(id)??0,st.half))
  }
  const model=fromComplex(new Complex(plan),{half,colour:code=>net[code]?.color??'#8aa0b8'})
  return handBuilt.has(name)&&name==='渋谷'?mergeShibuya(model):model
}
