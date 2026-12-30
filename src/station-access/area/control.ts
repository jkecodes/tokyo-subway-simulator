/**
 * The free-walk station area of one generic complex, as the player has it (p50): its plan, the one scene, the
 * free walker, and the exit streets. Normal play needs no menu: walking up a platform stair arrives here
 * (RailWorld hands over at the stair top), walking down a platform stair leaves (back to that platform, or
 * to another line's by the same restart a transfer uses), walking up to an exit top goes out onto that exit's
 * street walk, and walking to the street walk's far end comes back down the other exit. Transfer doorways
 * (paid in-gate transfers, links between concourse floors) are walked through like area edges. The location
 * (station, floor, inside or outside the gates, exit) is named on entering each place.
 */
import type {Complex} from '../complex.ts'
import {staysBelow} from '../complex.ts'
import type {RealExit} from '../exits.ts'
import type {ExitStreet,Ground} from '../exit-street.ts'
import {ExitStreetView} from '../exit-street-view.ts'
import type {Light} from '../exit-scene.ts'
import type {Shop} from '../shopfronts.ts'
import {buildArea,type AreaPlan} from './plan.ts'
import {AreaIndex,AreaWalker,arrival,exitArrival,stairArrival,type AreaEvent} from './walker.ts'
import {AreaView,type AreaSigns} from './view.ts'
import {AreaMachines,type AreaMachineView} from './machine-bank.ts'
import type {MachineKind,TicketAdapter} from '../../ticket-machine/types.ts'

export type Name3={ja:string;en:string;zh:string}
export interface AreaHost{
  signs:AreaSigns
  light:Light
  /** Absolute ground height (the street walk's terrain). */
  ground:Ground
  /** The world's gate check for the line's gate at this station (crossGate). */
  cross:(enter:boolean,line:string)=>boolean
  /** Street walk model of an exit (ComplexControl.streetModel). */
  street:(e:RealExit)=>Promise<{model:ExitStreet;shops:Shop[]}|undefined>
  /** Station name and line names for the place labels. */
  station:Name3
  line:(line:string)=>Name3
  /** p65: the fare adapter of the ticket machines outside this line's gate (fares/adapter.ts makeFareAdapter, kind
   * 'local'), or undefined where it has none. Left out: the area has no machines. */
  machine?:(line:string)=>TicketAdapter|undefined
  /** p65: a machine's model and screen (createTicketMachineView). Left out (headless): the machines are solid, not drawn. */
  machineView?:(kind:MachineKind,adapter:TicketAdapter)=>AreaMachineView
}
export type AreaStart={face:string}|{exit:string}|{portal:number}|{at:{x:number;y:number;z:number;ux:number;uz:number};paid:boolean}
/** What the world has to do after a move: leave down a platform stair, or through the passage doorway. */
/** `portal` / `line`: the doorway walked into (p69: 新宿's shop doorways, `shop` the commerce site's line; else the passage). */
export type AreaExit={kind:'platform';face:string}|{kind:'passage';portal:number;line:string;shop?:string}
export class StationArea{
  readonly complex:Complex;readonly plan:AreaPlan;readonly index:AreaIndex;readonly view:AreaView
  /** p65: the ticket machines outside the gates (area/machine-bank.ts). */
  readonly machines:AreaMachines
  walker:AreaWalker
  /** On the street of an exit (its street walk); undefined inside the station. */
  street?:{view:ExitStreetView;exit:string;model:ExitStreet}
  /** Exit tops the walker stood at and has not walked away from yet (no bounce straight back out). */
  private held=new Set<string>()
  private models=new Map<string,Promise<{model:ExitStreet;shops:Shop[]}|undefined>>()
  private ready=new Map<string,ExitStreet>()
  private host:AreaHost
  private disposed=false
  /** The place last named (for the HUD and the entry toast). */
  place:Name3={ja:'',en:'',zh:''}
  /** Notice for the HUD: the exit's street is still loading, the exit leads inside, … */
  notice:''|'loading'|'inside'|'tap'=''
  constructor(complex:Complex,host:AreaHost,start:AreaStart,opts:{passage?:string;shops?:readonly string[];plan?:AreaPlan}={}){
    this.complex=complex;this.host=host
    this.plan=opts.plan??buildArea(complex,{passage:opts.passage,shops:opts.shops})
    this.index=new AreaIndex(this.plan)
    // p65: ticket machines outside the gates of every line the host gives a fare adapter for (area/machines.ts).
    const adapters=new Map<string,TicketAdapter>()
    if(host.machine)for(const g of this.plan.gates){const a=host.machine(g.line);if(a)adapters.set(g.line,a)}
    this.view=new AreaView(this.plan,complex,host.signs,host.light,this.index,{machines:adapters.keys()})
    this.machines=new AreaMachines(this.view.machinePlaces,adapters,this.index,this.view.scene,host.machineView)
    this.walker=this.spawn(start)
    this.place=this.placeName()
    void Promise.resolve().then(()=>this.loadShops())
  }
  private async loadShops(){
    // The station's shops come with any exit's street data (loadShops is per station and cached).
    const e=this.complex.plan.exits.find(q=>q.connects==='street');if(!e)return
    const got=await this.model(e);if(got&&!this.disposed)this.view.addShops(got.shops)
  }
  private spawn(start:AreaStart){
    const p='face' in start?stairArrival(this.plan,start.face):'exit' in start?exitArrival(this.plan,start.exit):'portal' in start?arrival(this.plan.portals[start.portal]):start.at
    if(!p)throw Error('No such place in the station area')
    const paid='face' in start?true:'exit' in start?false:'portal' in start?this.plan.portals[start.portal].zone==='paid':start.paid
    const w=new AreaWalker(this.index,p,paid);w.onCross=(enter,line)=>this.host.cross(enter,line)
    this.view.yaw=Math.atan2(-p.ux,-p.uz);this.view.pitch=0
    if('exit' in start)this.held.add(start.exit)
    return w
  }
  /** Back into the area at a place (after the platform, the street or the passage). */
  enter(start:AreaStart){this.street?.view.dispose();this.street=undefined;const old=this.walker;this.walker=this.spawn(start);this.walker.permit=0;void old}
  get onStreet(){return !!this.street}
  /** Walk: forward / across (right) in metres, relative to the camera. Returns what the world must do, if anything. */
  move(forward:number,across:number,turn=across):AreaExit|undefined{
    if(this.street){
      const s=this.street,walk=s.view.walk
      if(walk.atStart&&forward<0){this.enter({exit:s.exit});return}
      if(walk.atEnd&&forward>0&&s.model.target){this.enter({exit:s.model.target.exit.key});return}
      walk.move(forward);s.view.look-=turn*.48;return
    }
    const y=this.view.yaw,dx=-Math.sin(y)*forward+Math.cos(y)*across,dz=-Math.cos(y)*forward-Math.sin(y)*across
    this.walker.move(dx,dz)
    if(this.walker.notice==='tap')this.notice='tap';else if(this.notice==='tap')this.notice=''
    return this.react(this.walker.event)
  }
  private react(ev:AreaEvent|undefined):AreaExit|undefined{
    // Leaving an exit top behind re-arms it.
    for(const k of this.held){const t=this.plan.exitTops[k];if(!t||Math.hypot(this.walker.x-t.x,this.walker.z-t.z)>2.2)this.held.delete(k)}
    if(!ev){if(this.notice==='loading'||this.notice==='inside')this.notice='';return}
    if(ev.kind==='platform')return {kind:'platform',face:ev.face}
    if(ev.kind==='portal'){
      if(ev.portal.to<0){const t=ev.portal.toLine;return {kind:'passage',portal:ev.portal.id,line:ev.portal.line,...t.startsWith('shop:')?{shop:t.slice(5)}:{}}}
      this.enter({portal:ev.portal.to});return
    }
    if(ev.kind==='exit'){
      if(this.held.has(ev.exit))return
      const e=this.complex.exit(ev.exit)!,t=this.plan.exitTops[ev.exit]
      if(!t?.street){this.notice='inside';return}
      const m=this.ready.get(ev.exit)
      if(!m){this.notice='loading';void this.model(e);return}
      this.toStreet(ev.exit,m)
    }
  }
  /** Out onto the exit's street walk (ExitStreetView, the same as the guided exit walk's). */
  toStreet(exit:string,model=this.ready.get(exit)){
    if(!model||this.disposed)return false
    this.street?.view.dispose()
    this.street={view:new ExitStreetView(model,this.host.ground,this.host.signs.exitLabel,this.host.light),exit,model}
    this.street.view.walk.distance=0;this.notice='';return true
  }
  /** Exit streets being fetched and built for the area (the two nearest exits are fetched ahead in tick()); the
   * dev QA runner waits for them before it judges the scene settled (src/dev/qa-runner.ts pending()). */
  streetsLoading=0
  private model(e:RealExit){
    let p=this.models.get(e.key)
    if(!p){
      this.streetsLoading++
      p=this.host.street(e).finally(()=>{this.streetsLoading--}).then(r=>{
        if(r&&!this.disposed){
          this.ready.set(e.key,r.model)
          // The exit top shows the street the street walk will show (relative to the exit's ground).
          const g0=this.host.ground(e.x,e.z),rel:Ground=(x,z)=>this.host.ground(x,z)-g0
          // Only its own headhouse (p62): the street walk's far exit has a top of its own in the area, drawn at its own
          // ground; drawn again in this exit's street (this exit's ground as 0) it stood as much higher or lower (上野: exit
          // 7's doorway canopy 2.0 m over its stair top, from the street of the exit 50 m west of it, 1.5 m under its own).
          const m=r.model,houses=[{exit:m.exit,house:m.house,style:m.style,label:this.host.signs.exitLabel(m.exit)}]
          this.view.upgrade(e.key,{houses,ways:m.ways,buildings:m.buildings,path:[[e.x,e.z]],shops:m.shops},rel)
        }
        return r
      })
      this.models.set(e.key,p)
    }
    return p
  }
  /** Once a frame: name the place on entering it; load the street of exits the walker is nearing. */
  tick(){
    if(this.disposed)return
    if(!this.street)for(const k of this.view.nearExits(45).slice(0,2)){const e=this.complex.exit(k);if(e&&this.plan.exitTops[k]?.street)void this.model(e)}
    const p=this.placeName(),changed=p.ja!==this.place.ja
    this.place=p
    return changed?p:undefined
  }
  /** Station, floor and place: 「銀座駅 B1 改札外」, 「銀座駅 A9 出口」, on the street 「銀座駅 A9 出口 · 地上」. */
  placeName():Name3{
    const st=this.host.station
    if(this.street){const e=this.complex.exit(this.street.exit)!;return {ja:`${st.ja}駅 ${e.label} 出口 · 地上`,en:`${st.en} Sta. · Exit ${e.label} · street`,zh:`${st.zh}站 ${e.label} 出口 · 地面`}}
    const w=this.walker,r=w.run,floor=w.floor
    if(r?.role&&'exit' in r.role&&(r.kind==='stair'||r.to.startsWith('E:'))){const e=this.complex.exit(r.role.exit)!;return {ja:`${st.ja}駅 ${e.label} 出口`,en:`${st.en} Sta. · Exit ${e.label}`,zh:`${st.zh}站 ${e.label} 出口`}}
    if(r?.kind==='landing'&&r.to.startsWith('F:')){const e=this.complex.exit(r.to.slice(2));if(e)return {ja:`${st.ja}駅 ${floor} ${e.label} 出口`,en:`${st.en} Sta. · ${floor} · Exit ${e.label}`,zh:`${st.zh}站 ${floor} ${e.label} 出口`}}
    if(r?.role&&'platform' in r.role){const f=this.complex.face(r.role.platform[0]);if(f){const l=this.host.line(f.line);return {ja:`${st.ja}駅 ${l.ja} ${f.towards}方面 ホームへ`,en:`${st.en} Sta. · ${l.en} for ${f.towards} · to the platform`,zh:`${st.zh}站 ${l.zh} 往${f.towards} 月台`}}}
    const line=r?.line?this.host.line(r.line):undefined
    if(w.paid)return {ja:`${st.ja}駅 ${floor} 改札内${line?`（${line.ja}）`:''}`,en:`${st.en} Sta. · ${floor} · inside the gates${line?` (${line.en})`:''}`,zh:`${st.zh}站 ${floor} 付費區${line?`（${line.zh}）`:''}`}
    return {ja:`${st.ja}駅 ${floor} 改札外`,en:`${st.en} Sta. · ${floor} · outside the gates`,zh:`${st.zh}站 ${floor} 非付費區`}
  }
  /** Fast travel (the station menu): to an exit's top landing (outside the gates) or a platform stair top of the
   * walker's own fare zone. Never across a gate: an exit only from outside, a stair top only from inside. */
  travel(to:{exit:string}|{face:string}){
    if(this.street)return false
    if('exit' in to){if(this.walker.paid||!this.plan.exitTops[to.exit])return false
      const r=this.plan.runs.find(q=>q.kind==='landing'&&q.to==='F:'+to.exit)
      const at=r?{x:r.a.x,y:r.a.y,z:r.a.z,ux:(r.b.x-r.a.x)/Math.hypot(r.b.x-r.a.x,r.b.z-r.a.z),uz:(r.b.z-r.a.z)/Math.hypot(r.b.x-r.a.x,r.b.z-r.a.z)}:exitArrival(this.plan,to.exit)
      if(!at)return false
      this.enter({at,paid:false});return true}
    if(!this.walker.paid||!this.plan.stairTops[to.face])return false
    // A stair top of the line the walker is in, or of a line joined to it inside the gates (a transfer doorway).
    const here=this.walker.run?.line,there=this.plan.stairTops[to.face].line
    if(here!==there&&!this.plan.portals.some(p=>p.line===here&&p.toLine===there&&p.zone==='paid'))return false
    this.enter({face:to.face});return true
  }
  /** Exits that leave the street walk somewhere else: none is sealed with `connects` other than the street. */
  streetExit(key:string){const e=this.complex.exit(key);return !!e&&e.connects==='street'&&!staysBelow(e)}
  render(r:import('../../scene/venue.ts').Painter,aspect:number){
    if(this.street)this.street.view.render(r,aspect);else this.view.render(r,aspect,this.walker)
  }
  look(dx:number,dy:number){
    const v=this.street?.view
    if(v){v.look+=dx*.00435;v.pitch=Math.max(-1.18,Math.min(1.18,v.pitch+dy*.0038));return}
    this.view.yaw+=dx*.00435;this.view.pitch=Math.max(-1.18,Math.min(1.18,this.view.pitch+dy*.0038))
  }
  /** p65: the ticket machine the walker stands at (outside the gates, in front of it); none on the street. */
  get machine(){return this.street?undefined:this.machines.nearest(this.walker)}
  /** p65: open that machine's screen (Y, or the HUD's 券売機 button). */
  openMachine(root:HTMLElement,suspend?:()=>()=>void){return !this.street&&this.machines.open(this.walker,root,suspend)}
  dispose(){this.disposed=true;this.street?.view.dispose();this.street=undefined;this.machines.dispose();this.view.dispose()}
}
