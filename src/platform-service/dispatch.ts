import {boardableRunsAt,isHighSpeed,sampleFor,serviceDate} from '../shinkansen/catalog.ts'
import type {Line,Dir} from '../lines.ts'
import {departures} from '../services.ts'
import type * as Local from '../../server/timetable.mjs'

export type Source='timetable'|'pattern'|'free'|'current'
export interface Run{id:string;code:string;index:number;dir:Dir;number:string;type:string;calls:number[];dest:number;arr:number;dep:number;basis:Source}
export const approachSeconds=40, departSeconds=28, rearmSeconds=54
const DAY=86400
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(n,b))
export const plateTime=(seconds:number)=>new Date((seconds+9*3600)*1000).toISOString().slice(11,16)
/** Platform, door and board share the same clock. Arrival and departure are epoch seconds;
 * doors may never be boardable while a train is braking, moving away or still opening. */
export function runPose(t:number,r:Run){
  if(t<r.arr-approachSeconds||t>=r.dep+departSeconds)return
  if(t<r.arr){const left=r.arr-t;return {phase:'approach',offset:-.38*left**2,speed:.76*left,doors:0}}
  if(t<r.arr+2)return {phase:'opening',offset:0,speed:0,doors:clamp((t-r.arr)/2,0,1)}
  if(t<r.dep-4.5)return {phase:'open',offset:0,speed:0,doors:1}
  if(t<r.dep)return {phase:'closing',offset:0,speed:0,doors:clamp((r.dep-.8-t)/2.6,0,1)}
  const out=t-r.dep;return {phase:'depart',offset:.43*out**2,speed:.86*out,doors:0}
}
/** Reads the same *bundled offline* service-day tables as the simulator's local feed.
 * Never fetches external live predictions, ODPT keys or provider-only timetables. */
export class Dispatch{
  private cache=new Map<string,Run[]>()
  private data:typeof Local
  constructor(data:typeof Local){this.data=data}
  static async load(){return new Dispatch(await import('../../server/timetable.mjs'))}
  private table(line:Line,i:number,dir:Dir,t:number){
    const clock=this.data.serviceClock(t*1000),key=[clock.date,line.code,i,dir].join(':')
    const old=this.cache.get(key);if(old)return old
    const dayBase=Math.round(t-clock.seconds),schedule=this.data.localSchedule(clock.day)[line.code],list:Run[]=[]
    if(schedule)for(const trip of schedule.trips){
      const indices=trip.indices,k=indices.indexOf(i),dest=indices.at(-1)
      if(k<0||dest===undefined||dest===i||Math.sign(dest-i)!==dir||!line.stops[dest]||k===indices.length-1)continue
      const dep=dayBase+trip.times[2*k+1],given=dayBase+trip.times[2*k]
      // An originating row can list equal arrival and departure; stage a boarding dwell before it.
      const arr=Math.min(given,dep-12),calls=indices.slice(k)
      list.push({id:[key,trip.number,dep].join('/'),number:trip.number,type:trip.type,code:line.code,index:i,dir,calls,dest,arr,dep,basis:schedule.basis})
    }
    list.sort((a,b)=>a.dep-b.dep||a.id.localeCompare(b.id))
    if(this.cache.size>120)this.cache.clear()
    this.cache.set(key,list);return list
  }
  next(line:Line,i:number,dir:Dir,from:number,n=3):Run[]{
    if(!line.stops[i]||!line.stops[i+dir]||!Number.isFinite(from)||n<=0)return []
    if(isHighSpeed(line.code)){
      const selected=sampleFor(line.code,dir,line.sampleNumber),k=dir===1?i:2-i
      const runs=boardableRunsAt(line.code,line.stops[i].code).filter(r=>r.dir===dir&&(!selected||r.track===selected.platforms[k]&&r.stock===selected.stock)).map(r=>{
        const dep=Date.parse(serviceDate+'T'+r.time+':00+09:00')/1000,calls=dir===1?[0,1,2].slice(i):[2,1,0].slice(2-i)
        return {id:r.id,code:line.code,index:i,dir,number:r.number,type:r.label,calls,dest:calls.at(-1)!,arr:dep-25,dep,basis:'timetable' as const}
      })
      return runs.filter(r=>r.dep>=from).sort((a,b)=>a.dep-b.dep).slice(0,n)
    }
    const day=this.data.serviceClock(from*1000)
    if(this.data.localSchedule(day.day)[line.code]){
      const visible:Run[]=[]
      for(const clock of [from,from+DAY]){if(visible.length>=n)break;for(const r of this.table(line,i,dir,clock)){
        if(r.dep<from||visible.some(x=>x.id===r.id))continue
        // One modeled directional platform cannot berth two simultaneous services. Keep the first
        // feasible one; never spawn two overlapping consists on a single boarding edge.
        if(visible.length&&r.arr-visible.at(-1)!.dep<departSeconds)continue
        visible.push(r);if(visible.length>=n)break
      }
      }
      // There are no real overnight Metro/Toei services in this gap. Only the *game*
      // runs a clearly labelled service; stop the fallback before a real train approaches.
      const hour=(Math.floor((from+9*3600)/3600)%24+24)%24
      if(hour>=1&&hour<5&&(!visible[0]||visible[0].arr-from>15*60)){
        const first=visible[0]?.arr??Infinity
        return [...this.free(line,i,dir,from,n).filter(r=>r.dep+rearmSeconds<first),...visible].slice(0,n)
      }
      return visible
    }
    return this.free(line,i,dir,from,n)
  }
  private free(line:Line,i:number,dir:Dir,from:number,n:number):Run[]{
    const types=departures(line,i,dir),out:Run[]=[];if(!types.length)return out
    // Non-feed lines (including through-course variants) are *free simulation services*, not official timetables.
    const pitch=150,start=Math.ceil(from/pitch)
    for(let j=0;j<n;j++){
      const seq=start+j,dep=seq*pitch,opt=types[seq%types.length],id=[line.code,i,dir,'SIM',seq].join('/')
      out.push({id,code:line.code,index:i,dir,number:'S'+seq%10000,type:opt.type,calls:opt.stopIndices,dest:opt.stopIndices.at(-1)!,basis:'free',arr:dep-24,dep})
    }
    return out
  }
}
