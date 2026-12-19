import type {Course} from '../course.ts'
import {clamp,position,segment,mix,type Vehicle} from '../lines.ts'
import {isTube} from './way.ts'
import {opposingBodyClear} from './clearance.ts'
import {COURSE_REACH,inSight} from '../platform-service/sight.ts'

/** One opposite-direction consist on the course's other track, by the middle of its formation. */
export type PathRun={at:number;v:number;target:number;dwell:number;calls:number[];id:string;elapsed:number;
  /** Withdrawing from the terminus into the track beyond it, for a following train. */
  out?:boolean}
/** Most opposite consists drawn at once. More than this in sight is not expected (two-minute
 * headways put about two in the 3 km window of an open-air platform); a fifth waits unseen. */
export const POOL=4

/** May one opposite car (centre `centre`, `length` long) be drawn for a viewer at `view`?
 * Out of sight it is not. Where the opposite track runs in its own bore (a tube line's twin
 * tunnels, or a stacked station's other level) the car is hidden, because that bore is not built
 * and the car would show through the ridden tunnel; but a viewer standing in a station box sees
 * every car that is at least partly inside that box, so a train never appears or vanishes on the
 * platform: it passes the end wall's opposite-track opening. */
export function carShown(c:Course,view:number,centre:number,length:number){
  if(!inSight(c,view,centre,length/2))return false
  const station=c.nearest(centre)
  const separate=!opposingBodyClear(c,station,centre,length)||
    c.tunnel(centre)&&isTube(c,centre)&&(station.layout==='stacked'||Math.abs(station.d-centre)>station.half+3)
  if(!separate)return true
  if(station.layout==='stacked')return false
  const box=c.nearest(view)
  return box===station&&Math.abs(view-box.d)<=box.half+1&&Math.abs(centre-station.d)-length/2<station.half
}

/** Opposite traffic as a plan, without models (scene/traffic.ts draws it). Snapshot the
 * opposite-direction service spacing once at boarding; it proceeds on the service clock. */
export class OpposingRuns{
  readonly c:Course
  trains:PathRun[]=[]
  private previous=0
  /** Which drawn model slot each run holds; a run keeps its slot until it is out of sight. */
  readonly slots=new Map<string,number>()
  /** Car length and car count of the drawn opposite formation. */
  readonly car:{length:number;count:number}
  constructor(c:Course,start:number,vehicles:Vehicle[]=[],now=0,car={length:c.lengthOfCar,count:c.line.train.count}){
    this.c=c;this.car=car
    const line=c.line
    const tt=vehicles.filter(v=>v.line===line.code&&v.dir!==c.dir&&v.from!==v.destinationIndex)
    for(const v of tt){
      const from=c.travelIndex(v.from),to=v.to===null?from:c.travelIndex(v.to)
      if(to>from||from===0||!c.stations[from]||!c.stations[to])continue
      const chainage=position(v,line,Math.min(16,Math.max(0,(Date.now()-now)*.001)))
      const stop=c.stations[from]
      const progress=v.to===null?0:(chainage-stop.stop.d)/(c.stations[to].stop.d-stop.stop.d)
      const s=mix(stop.d,c.stations[to].d,progress)
      const calls=v.stopIndices?.map(index=>c.travelIndex(index)).filter(i=>i<from).sort((a,b)=>b-a)??[]
      const target=calls[0]??from-1
      const speed=v.to===null?0:Math.min(c.line.max*.245,Math.sqrt(1.35*Math.max(0,s-c.stations[target].d)))
      this.trains.push({at:s,v:speed,target,dwell:v.to===null?11:0,calls,id:v.id,elapsed:0})
    }
    // A self-contained free run has its own counter service, including at
    // night when there are no trains on the real-world map.
    if(!this.trains.length){
      for(let s=Math.min(c.length,start+775);s<=c.length;s+=2550){
        const target=segment(c.stations,s,z=>z.d)
        this.trains.push({at:s,v:s===c.length?0:12,target,dwell:s===c.length?8:0,calls:[],id:'local'+s,elapsed:0})
      }
    }
  }
  private step(dt:number){
    const c=this.c,half=this.car.length*this.car.count/2
    for(const run of this.trains){
      if(run.out){
        run.v=Math.min(11,run.v+.6*dt);run.at-=run.v*dt
        continue
      }
      // target < 0: it has terminated at the course's first station and stands there until the
      // next train comes for the platform, then draws forward into the track beyond it.
      if(run.target<0){
        run.dwell-=dt
        if(run.dwell<=0&&this.trains.some(o=>o!==run&&!o.out&&o.target>=0&&o.at-run.at<2*half+800))run.out=true
        continue
      }
      if(run.dwell>0){
        run.dwell-=dt
        continue
      }
      const dist=run.at-c.stations[run.target].d
      const desired=Math.min(Math.sqrt(Math.max(0,dist)*1.47),c.suggested(run.at)/3.6)
      const a=clamp((desired-run.v)*2,-1.04,.82)
      run.v=Math.max(0,run.v+a*dt)
      run.at-=run.v*dt
      if(dist<.5){
        run.at=c.stations[run.target].d
        run.v=0;run.dwell=22
        run.target=run.calls.find(i=>i<run.target)??run.target-1
      }
    }
  }
  /** Advance to service time `elapsed` and settle which runs are drawn for a viewer at `view`. */
  update(view:number,elapsed:number){
    let dt=Math.max(0,elapsed-this.previous)
    this.previous=elapsed
    while(dt>.0001){const chunk=Math.min(.2,dt);this.step(chunk);dt-=chunk}
    // A terminated consist stands at its platform until nobody can see it, or leaves at the end
    // of the modelled track (course.ts frames end 500 m past the terminus).
    const end=-COURSE_REACH+this.car.length*this.car.count/2
    this.trains=this.trains.filter(t=>t.out?t.at>end&&this.anyShown(t,view):t.target>=0||t.dwell>0||this.anyShown(t,view))
    for(const id of [...this.slots.keys()]){
      const run=this.trains.find(t=>t.id===id)
      if(!run||!this.anyShown(run,view))this.slots.delete(id)
    }
    const used=new Set(this.slots.values())
    const waiting=this.trains.filter(t=>!this.slots.has(t.id)&&this.anyShown(t,view))
      .sort((a,b)=>Math.abs(a.at-view)-Math.abs(b.at-view))
    for(const run of waiting){
      let free=0;while(used.has(free))free++
      if(free>=POOL)break
      used.add(free);this.slots.set(run.id,free)
    }
  }
  /** Car centres of a run, front (lowest distance: it runs towards the course start) first. */
  carCentres(run:PathRun){
    const {length,count}=this.car,half=length*count/2
    return Array.from({length:count},(_,i)=>run.at-half+length*(i+.5))
  }
  anyShown(run:PathRun,view:number){
    return this.carCentres(run).some(centre=>carShown(this.c,view,centre,this.car.length))
  }
}
