import type {Course,Platform} from '../course.ts'
import {Simulation} from '../simulation.ts'
import {approachSeconds,rearmSeconds,runPose,type Dispatch,type Run} from './dispatch.ts'
import {COURSE_REACH,inSight,platformSight} from './sight.ts'

/** runPose's approach: −0.38 t² metres over the last 40 s, entering at 0.76 t m/s. */
const RAMP=.38*approachSeconds**2,CRUISE=.76*approachSeconds
/** Where a platform's next train comes from: behind (−1, the usual way) or, at an origin terminus
 * with too little track behind it, ahead (+1, the line it arrives from before it reverses).
 * `distance` is how far out (centre to stop) it is first placed, `lead` the seconds it runs at
 * the approach's entry speed before runPose's 40 s braking curve. */
export type Approach={from:-1|1;distance:number;lead:number}
export function approachFor(c:Course,st:Platform):Approach{
  // Its nearest end must start out of sight of every point of the platform.
  const need=st.half+c.halfTrain+platformSight(c,st)+10,prefer=Math.max(RAMP,need)
  const behind=st.d+COURSE_REACH-c.halfTrain,ahead=c.length+COURSE_REACH-c.halfTrain-st.d
  let from:-1|1=-1,room=behind
  if(behind<need&&ahead>behind){from=1;room=ahead}
  const distance=Math.min(prefer,room)
  return {from,distance,lead:Math.max(0,(distance-RAMP)/CRUISE)}
}
/** First moment the run is placed on the track. */
export function startAt(r:Run,a:Approach){
  return a.distance>RAMP?r.arr-approachSeconds-a.lead:r.arr-Math.sqrt(a.distance/.38)
}
/** runPose with the out-of-sight entry: a constant-speed run in from `distance`, then the same
 * braking curve, door cycle and departure. From ahead the approach is mirrored. */
export function stagedPose(t:number,r:Run,a:Approach){
  if(t<startAt(r,a))return
  if(t<r.arr-approachSeconds)return {phase:'approach',offset:a.from*(RAMP+CRUISE*(r.arr-approachSeconds-t)),speed:CRUISE,doors:0}
  const p=runPose(t,r)
  if(!p)return
  return p.phase==='approach'?{...p,offset:-a.from*p.offset}:p
}
/** A run started later than its entry time (the platform was still occupied, or the player came
 * down after it should have set off) keeps its whole approach and runs that much late. */
export function delayed(r:Run,a:Approach,now:number):Run{
  const late=now-startAt(r,a)
  return late>1e-6?{...r,arr:r.arr+late,dep:r.dep+late}:r
}

/** The own-direction service seen from one platform: the timetable rows, the single consist that
 * berths there, and consists that already left but are still in sight (docs/platform-fixes.md).
 * Headless: RailWorld extends it and draws one train model per consist. */
export class ServiceStage{
  sim!:Simulation
  course!:Course
  dispatch!:Dispatch
  clockStart=Date.now()/1000
  clockNow=this.clockStart
  footStation?:Platform
  /** Only the visible consist occupies this same-direction track. Independently scheduled
   * departure rows have stable ids and get a real approaching, berthing and departing train. */
  timedRun?:Run
  activeNumber?:string
  absent=false
  /** Consists that were replaced as the platform's train while still in sight. They keep
   * running on their own simulation until they are out of sight, then go. */
  readonly leaving:Simulation[]=[]
  /** Where the camera is along the course; RailWorld sets it every frame. */
  view?:number
  onService:(s:Simulation)=>void=()=>{}
  protected floorTime=0
  protected terminalSince?:number
  protected lastVisit=-1
  protected schedulePoll=-1
  protected future:Run[]=[]
  protected viewAt(){return this.view??this.footStation?.d??this.sim.position}
  /** Is any part of the platform's own consist in sight? */
  get ownInSight(){return !this.absent&&inSight(this.course,this.viewAt(),this.sim.position,this.course.halfTrain)}
  protected rowsFor(st:Platform,from:number,n=3){return this.dispatch?.next(this.course.line,st.i,this.course.dir,from,n)??[]}
  protected refreshFuture(){
    const st=this.footStation
    if(!st)return
    const tick=Math.floor(this.clockNow)
    if(tick===this.schedulePoll&&this.lastVisit===st.index)return
    this.lastVisit=st.index;this.schedulePoll=tick
    this.future=this.rowsFor(st,Math.max(this.floorTime,this.clockNow),3)
  }
  get upcoming(){this.refreshFuture();return this.future[0]}
  boardAt(st:Platform):Run[]{
    const s=this.sim,now=this.clockNow,r=this.timedRun
    let occupied:Run|undefined
    if(r&&r.index===st.i&&now>=r.arr-approachSeconds&&now<r.dep)occupied=r
    else if(!this.absent&&s.current.index===st.index&&s.current!==s.final&&['open','closing','closed'].includes(s.phase)){
      const remain=s.phase==='open'?Math.max(0,s.dwell)+4.5:s.phase==='closing'?Math.max(0,3.6-s.stage)+.9:Math.max(0,.9-s.stage)
      occupied={id:'current-'+s.current.index+'-'+s.service,code:s.course.line.code,index:st.i,dir:s.course.dir,number:this.activeNumber??'',type:s.service,calls:s.calls.map(v=>v.i),
        dest:s.final.i,arr:now-1,dep:now+remain,basis:'current'}
    }
    if(this.footStation?.index===st.index){
      this.refreshFuture();return occupied?[occupied,...this.future.filter(v=>v.id!==occupied.id)]:this.future
    }
    const next=this.rowsFor(st,occupied?Math.max(now,occupied.dep+rearmSeconds):now)
    return occupied?[occupied,...next]:next
  }
  /** May the next run be placed on its approach now? From behind, the previous consist's rear
   * must have left the platform (it is ahead, driving away); from ahead it shares the very track
   * the new one comes in on, so it and every leaving consist must be out of sight. */
  protected platformClear(st:Platform,a:Approach){
    const c=this.course,view=this.viewAt()
    if(a.from>0)return (this.absent||!this.ownInSight)&&!this.leaving.some(g=>inSight(c,view,g.position,c.halfTrain))
    return this.absent||this.sim.position-c.halfTrain>st.d+st.half+10
  }
  /** Replace the platform's consist by the run's train. RailWorld swaps the models. */
  protected startService(r:Run){
    const st=this.footStation!
    const old=this.sim,plan={line:this.course.line,start:st.i,dir:this.course.dir,service:{id:r.id,type:r.type,stopIndices:r.calls}}
    const next=new Simulation(this.course,plan,'ride')
    next.elapsed=this.clockNow-this.clockStart;next.driverAssist=old.driverAssist
    const keep=!this.absent&&this.ownInSight
    this.sim=next;this.timedRun=r;this.activeNumber=r.number;this.absent=false
    this.floorTime=r.dep+rearmSeconds;this.schedulePoll=-1
    if(keep)this.leaving.push(old)
    this.handoff(old,keep)
    // The new run takes over the old one's event listener (announcements, sounds); a leaving
    // consist is silent.
    this.onService(next)
    old.events=()=>{}
  }
  /** Model hook: `kept` means `old` is now one of `leaving` and its model must stay drawn. */
  protected handoff(_old:Simulation,_kept:boolean){}
  /** Model hook: a leaving consist went out of sight. */
  protected dropLeaving(_g:Simulation){}
  private stepLeaving(dt:number){
    const c=this.course,view=this.viewAt()
    for(const g of [...this.leaving]){
      if(dt>0)g.step(dt)
      // Two consists can never overlap on one track; a following train that caught up (only
      // possible after a time skip) takes the place.
      const overlap=!this.absent&&g.position>this.sim.position&&g.position-this.sim.position<2*c.halfTrain+1
      if(overlap||!inSight(c,view,g.position,c.halfTrain)){
        this.leaving.splice(this.leaving.indexOf(g),1);this.dropLeaving(g)
      }
    }
  }
  stepService(dt:number){
    this.clockNow+=dt
    const st=this.footStation,c=this.course
    if(this.timedRun&&this.sim.mode!=='ride')this.timedRun=undefined
    // A short-working train terminating at an intermediate platform must vacate it before a later
    // through service. It drives on and is only dropped once out of sight; at the end of the course
    // there is no later service and the train simply stays. Never move its passenger.
    if(st&&!this.absent&&!this.timedRun&&this.sim.phase==='end'&&this.sim.current.index===st.index&&st.index<c.stations.length-1){
      this.terminalSince??=this.clockNow
      const t=this.clockNow-this.terminalSince
      if(t>=12){
        this.sim.doors=Math.max(0,1-(t-12)/2.5)
        if(t>=15){this.sim.speed=.72*(t-15);this.sim.position=st.d+.36*(t-15)**2}
        if(!this.ownInSight)this.absent=true
      }
    }else this.terminalSince=undefined
    if(st&&!this.timedRun){
      const r=this.upcoming
      if(r){
        const a=approachFor(c,st)
        // Don't swap a consist out under a walker, and never place a train where it can be seen:
        // a run that could not start on time is delayed so it still drives in from out of sight.
        if(this.clockNow>=startAt(r,a)&&this.clockNow<r.dep-4.5&&this.platformClear(st,a))this.startService(delayed(r,a,this.clockNow))
      }
    }
    const s=this.sim,r=this.timedRun
    if(r){
      if(this.clockNow>=r.dep){
        this.timedRun=undefined;s.position=s.current.d;s.speed=0;s.doors=0;s.phase='closed';s.stage=.91
        s.step(Math.min(dt,Math.max(.001,this.clockNow-r.dep)))
      }else{
        const pose=stagedPose(this.clockNow,r,approachFor(c,this.footStation??s.current))
        if(pose){s.elapsed=this.clockNow-this.clockStart;s.position=s.current.d+pose.offset;s.speed=pose.speed;s.doors=pose.doors;s.notch=0
          s.phase=pose.phase==='approach'?'driving':pose.phase==='opening'?'opening':pose.phase==='open'?'open':'closing'
          s.stage=0;s.dwell=Math.max(0,r.dep-4.5-this.clockNow)}
      }
    }else if(!this.absent)s.step(dt)
    this.stepLeaving(dt)
  }
  /** Advance the service clock to the next run's entry (never the walker, their gate state or
   * their platform). Consists still in sight are integrated second by second so they leave by
   * driving away; once nothing is in sight the clock jumps. */
  protected skipAhead(){
    const r=this.upcoming,st=this.footStation
    if(this.timedRun||!r||!st)return false
    const delta=startAt(r,approachFor(this.course,st))-this.clockNow
    if(delta<=1)return false
    let t=delta,n=0
    while(t>.0001&&n++<1800&&(this.ownInSight||this.leaving.length)){
      const step=Math.min(1,t);this.stepService(step);t-=step
      if(this.timedRun)return true
    }
    this.clockNow+=t;this.schedulePoll=-1;this.stepService(.001);return true
  }
}
