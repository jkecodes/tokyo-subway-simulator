import * as T from 'three'
import {type Course} from '../course.ts'
import {clamp,type Vehicle} from '../lines.ts'
import {makeTrain,type Train} from '../train/index.ts'
import {gapAt} from './way.ts'
import {OpposingRuns,carShown,POOL} from './traffic-plan.ts'

// Snapshot the opposite-direction service spacing once at boarding. Traffic proceeds on the
// service clock, including pause and fast-forward. Every opposite consist in sight of the camera
// keeps one low-detail model of its own from the moment it comes into sight until it is out of
// sight again (scene/traffic-plan.ts, docs/platform-fixes.md): a model is never moved from one
// consist to another while either can be seen.
export class Traffic {
  private c:Course
  private models:Train[]=[]
  private beam=new T.SpotLight(0xfff3d8,0,96,.42,.8,1.42)
  private scene:T.Scene
  private disposed=false
  readonly plan:OpposingRuns
  /** Current simulation distances on the opposing track, for scenery animation. */
  consistCentres(){return this.plan.trains.map(t=>t.at)}
  get cars(){return this.models.flatMap(m=>m.cars)}
  get light(){return this.beam}
  distance=Infinity
  constructor(scene:T.Scene,c:Course,start:number,vehicles:Vehicle[]=[],now=0){
    this.scene=scene;this.c=c
    const first=this.buildTrain()
    this.models.push(first)
    this.plan=new OpposingRuns(c,start,vehicles,now,{length:first.length,count:first.cars.length})
    scene.add(this.beam,this.beam.target)
  }
  private buildTrain(){
    const line=this.c.line, reverse=this.c.stations.slice().reverse().map(s=>s.stop)
    const run={calls:reverse,type:'各駅停車',lowDetail:true,dir:(this.c.dir===1?-1:1) as 1|-1}
    const train=makeTrain(line.code,reverse.at(-1)!.name,'34',line.stops,run)
    for(const car of train.cars){car.visible=false;this.scene.add(car)}
    return train
  }
  private model(slot:number){
    while(this.models.length<=slot&&this.models.length<POOL)this.models.push(this.buildTrain())
    return this.models[slot]
  }
  refreshIdentity(){
    const n=this.models.length
    for(const m of this.models)m.dispose()
    this.models=Array.from({length:n},()=>this.buildTrain())
  }
  /** `view`: the camera's distance along the course; `elapsed`: service clock seconds. */
  update(view:number,elapsed:number){
    if(this.disposed)return
    const c=this.c,plan=this.plan
    plan.update(view,elapsed)
    this.beam.intensity=0;this.distance=Infinity
    const drawn=new Set<number>()
    let nearest:{at:number;train:Train}|undefined
    const ortho=(p:number)=>c.place(p,gapAt(c,p))
    for(const [id,slot] of plan.slots){
      const run=plan.trains.find(t=>t.id===id),train=this.model(slot)
      if(!run||!train)continue
      drawn.add(slot)
      const centres=plan.carCentres(run)
      let seen=false
      for(let i=0;i<train.cars.length;i++){
        const car=train.cars[i],center=centres[i]
        car.visible=carShown(c,view,center,plan.car.length)
        if(!car.visible)continue
        seen=true
        const p=ortho(center),a=ortho(center-6),b=ortho(center+6)
        car.position.set(p.x,p.y,p.z)
        car.rotation.set(-p.pitch,Math.atan2(b.x-a.x,b.z-a.z),0,'YXZ')
      }
      if(!seen)continue
      const stop=c.nearest(run.at)
      const side=stop.side,door=clamp(Math.min(run.dwell-1,21-run.dwell)/1.9,0,1)
      train.update(run.v*3.6,0,side<0?door:0,side>0?door:0,elapsed,stop.stop.name,run.dwell>0,c.limit(run.at))
      if(!nearest||Math.abs(run.at-view)<Math.abs(nearest.at-view))nearest={at:run.at,train}
    }
    for(let i=0;i<this.models.length;i++)if(!drawn.has(i))for(const car of this.models[i].cars)car.visible=false
    if(!nearest)return
    this.distance=Math.abs(nearest.at-view)
    if(nearest.train.cars[0].visible){
      const head=nearest.at-plan.car.length*plan.car.count/2
      const p=ortho(head-.4),q=ortho(head-35)
      this.beam.position.set(p.x,p.y+2.34,p.z)
      this.beam.target.position.set(q.x,q.y+.7,q.z)
      this.beam.intensity=c.tunnel(head)?96:5
    }
  }
  dispose(){
    this.disposed=true
    for(const m of this.models)m.dispose()
    this.beam.removeFromParent();this.beam.target.removeFromParent()
  }
}
