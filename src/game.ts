import {prepareLighting} from './scene/station-lighting.ts'
import {prepareStationModels} from './scene/station-models.ts'
import {resolveBinding,type BindingContext} from './controls/bindings.ts'
import {footStep,runKeys} from './controls/foot-step.ts'
import {ends,type AzabudaiLanding} from './azabudai/walk.ts'
import {endpoints,type ToranomonLanding} from './toranomon/walk.ts'
import {services as kamataServices,type Face as KamataFace,type Landing as KamataLanding} from './kamata/walk.ts'
import {virtualWallet} from './fares/adapter.ts'
import type {CommerceLanding} from './commerce/registry.ts'
import {faces,type KandaLanding} from './kanda/walk.ts'
import type {ShibuyaFace} from './shibuya/plan.ts'
import type {QaSpawn} from './dev/qa-spawn.ts'
import {parseTarget} from './shibuya/panel.ts'
export type ShibuyaLanding={shibuya:ShibuyaFace;at:number}
/** Arrival on another line's platform after a generic complex transfer (station-access/complex.ts). */
export type ComplexLanding={complex:string;at:number;
  /** Arrived down this platform's stair from the free-walk station area (p50), not at the transfer landing. */
  stair?:boolean}
export type Landing={portal:StreetEnd;at:number}|KandaLanding|ShibuyaLanding|ComplexLanding|AzabudaiLanding|ToranomonLanding|KamataLanding|CommerceLanding
import {parseComplexTarget} from './station-access/complex-trip.ts'
import {COMPLEX_RADIUS} from './station-access/complex-plan.ts'
import {Dispatch} from './platform-service/dispatch.ts'
import {streetPortals,type StreetEnd} from './surface-transfer/corridor.ts'
import {showAccess} from './station-access/panel.ts'
import {practiceDestination,ReceiptToast} from './station-access/fare-strip.ts'
import {trainForRun} from './station-picker/formation.ts'
import type {Network,Journey,Vehicle} from './lines.ts'
import type {Mode} from './simulation.ts'
export interface Host {
  back:()=>void
  chart:(line:Journey['line'],d:number,dir:Journey['dir'])=>void
  restart:(mode:Mode,plan:Journey,landing?:Landing)=>void
  help:()=>void
  settings:()=>void
  message:(text:string)=>void
  full:()=>void
  sound:()=>void
  vehicles:()=>{vehicles:Vehicle[];now:number}
}
export type CameraType='cab'|'passenger'|'window'|'exterior'|'front'|'platform'

import {loadTracks,Course} from './course.ts'
import {Simulation} from './simulation.ts'
import {stationRun} from './services.ts'
import {RailWorld} from './scene/world.ts'
import {RailAudio} from './audio.ts'
import {PovMap} from './pov/map.ts'
import {Hud,views} from './hud.ts'
import {bindDriveInput} from './drive-input.ts'
import {emergency,fullPower} from './mascon.ts'
import {$,prefs,toast,savePrefs} from './ui.ts'
import {tr} from './i18n.ts'
import {boardingNotice} from './station-access/boarding-text.ts'
import {announcementFor} from './pa/journey.ts'
import {PassengerPA} from './pa/passenger-pa.ts'
import './hud.css'
import './mascon.css'

/** Own one local copy of a service. A later live observation must never
 * teleport a player or silently change their braking distance. */
export class Game {
  audioContext?:AudioContext
  private pa=new PassengerPA()
  private audio:RailAudio
  private net:Network
  private plan:Journey
  private mode:Mode
  private host:Host
  private game:HTMLElement
  private sim!:Simulation
  get walking(){return this.stage==='on'&&this.world?.onPlatform}
  private world!:RailWorld
  private inset!:PovMap
  private hud!:Hud
  private stage:'loading'|'on'|'pause'|'route'|'chart'|'station-map'|'finish'|'off'='loading'
  private keys=new Set<string>()
  private abort=new AbortController()
  private raf=0
  private last=0
  private rate=1
  private lastUiTime=0
  private lastObservation=-500
  private repeatKey=''
  private lastStep=0
  private releaseControl=()=>{}
  private hornOwner?:number|string
  private quality=prefs.quality
  private light=prefs.light
  constructor(net:Network,plan:Journey,mode:Mode,audio:AudioContext|undefined,host:Host){
    this.net=net;this.plan={...plan,line:trainForRun(net,plan)};this.mode=mode;this.host=host
    this.audioContext=audio;this.audio=new RailAudio(audio,this.plan.line)
    this.game=$('#game')
  }
  async open(landing?:Landing){
    this.host.message(tr('線路を読み込み中','Loading tracks'))
    void prepareLighting(prefs.quality)
    const initAudio=this.audio.init()
    const [tracks,dispatch]=await Promise.all([loadTracks(),Dispatch.load(),prepareStationModels(prefs.quality==='low'||matchMedia('(pointer:coarse)').matches)])
    if(this.abort.signal.aborted)return
    if(this.mode==='ride'&&!landing)virtualWallet.scenarioRide()
    this.sim=new Simulation(new Course(this.plan.line,this.plan.dir,tracks),this.plan,this.mode)
    this.sim.driverAssist=prefs.assist
    this.sim.events=name=>{
      this.audio.event(name,this.sim)
      if(name==='arrival')this.hud.arrival()
      this.announce(name)
    }
    const start=landing?.at??Date.now()/1000
    this.hud=new Hud(this.game,this.sim,start*1000)
    this.inset=new PovMap(this.game)
    this.world=new RailWorld($<HTMLCanvasElement>('#view'),this.sim,this.net,this.mode==='ride'?'passenger':'cab',this.host.vehicles())
    this.world.dispatch=dispatch;this.world.clockStart=start;this.world.clockNow=start
    this.world.onService=s=>{s.events=this.sim.events;this.plan=s.plan;this.sim=s;this.lastObservation=-500;this.hud.setService(s)}
    this.hud.view(this.world.mode)
    this.world.allowPov=()=>this.stage==='on'&&!this.world.fares.open
    this.world.onDrag=()=>{if(this.stage==='pause')this.world.render()}
    this.install()
    await Promise.all([this.world.open(this.host.message),initAudio])
    if(landing&&!this.abort.signal.aborted){
      if(!('commerce' in landing?this.world.enterCommerce(landing.commerce,landing.site):'azabudai' in landing?this.world.enterAzabudai(landing.azabudai):'toranomon' in landing?this.world.enterTora(landing.toranomon):'kamata' in landing?this.world.enterKamata(landing.kamata):'kanda' in landing?this.world.enterKanda(landing.kanda):'shibuya' in landing?this.world.enterShibuya(landing.shibuya):'complex' in landing?this.world.enterComplex(landing.complex,!!landing.stair):this.world.enterLanding(landing.portal)))throw Error('This entrance does not serve the selected platform')
      this.hud.view('platform')
    }
  }
  /** Dev server only (docs/qa/dev-spawn.md): drive the ordinary entry functions to a QA spawn point.
   * In a production build import.meta.env.DEV is false and the body is dropped. */
  async qaSpawn(spawn:QaSpawn){
    if(import.meta.env.DEV){
      const {runQaSpawn}=await import('./dev/qa-runner.ts')
      return runQaSpawn(spawn,{world:this.world,alive:()=>!this.abort.signal.aborted&&this.stage!=='off',running:()=>this.stage==='on',
        view:()=>{this.keys.clear();this.hud.view(this.world.mode,this.world.car)},
        resumeAfterHitch:()=>{if(this.stage!=='pause'||!this.hitchPaused)return false;this.resume();return true},onHitch:l=>{this.qaHitch=l}})
    }
    return false
  }
  /** F starts a generic exit or transfer walk only where nothing else at this spot claims F. */
  private complexOffer(){
    const w=this.world.walker,c=this.world.complexes
    if(!w||this.world.surface||this.world.shibuyaFace||this.world.kandaFace||this.world.facilities.active)return false
    if(w.upper&&w.positionName==='exit-top'&&this.world.streetPortal)return false
    return c.canExit(w)||(c.canTransfer(w)&&c.nearTransfer(w))
  }
  begin(){
    if(this.abort.signal.aborted)return
    this.stage='on';this.last=performance.now()
    this.hud.update(this.rate)
    this.frame(this.last)
    if(!this.audioContext||!this.audio.ready)toast(tr('音声を開始できませんでした。サウンド設定をご確認ください。','Audio couldn’t start. Check your sound settings.'))
  }
  private frame=(t:number)=>{
    if(this.stage==='off')return
    this.raf=requestAnimationFrame(this.frame)
    const dt=Math.max(0,(t-this.last)/1000)
    this.last=Math.max(t,this.last)
    if(this.stage!=='on')return
    // The integrator already substeps at 60 Hz. Consume the entire visible
    // frame interval, including a loading hitch. A long OS suspension is
    // a real pause, never an unseen drive past a station.
    if(dt>2){this.autoPause();this.hitchPaused=true;this.qaHitch?.();return}
    const s=this.sim
    if(s.plan.train?.basis==='live'&&t-this.lastObservation>=300){
      const data=this.host.vehicles()
      s.observe(data.vehicles.find(v=>v.id===s.plan.train?.id),data.now,Date.now(),this.rate)
      this.lastObservation=t
    }
    const step=footStep(this.keys,dt,this.world.onPlatform)
    if(step){
      if(this.world.onPlatform){if(this.world.walkPlatform(step.forward,step.across,step.run))this.hud.view(this.world.mode,this.world.car)}
      else if(this.world.walk(-step.forward*step.run,step.across*step.run))this.hud.view(this.world.mode,this.world.car,this.world.sitting)
    }
    this.world.kamata?.walk.tick(dt)
    this.world.kanda?.walk.tick(dt)
    this.world.shibuya?.tick(dt)
    this.world.complexTrip?.tick(dt)
    this.world.tickArea()
    this.areaChange()
    this.receiptToast.check(this.world.fares,(text,ms)=>toast(text,ms,'hold'))
    this.world.facilities.active?.tick(dt)
    // The train continues without a passenger who stepped off; their station stays loaded.
    this.world.stepService(dt*this.rate)
    this.world.tickPublicLift()
    this.world.render(t)
    this.inset.update(t,this.world,prefs.povMap)
    if(t-this.lastUiTime>40||dt===0){
      this.hud.update(this.rate);showAccess(this.game,this.world);this.lastUiTime=t
      if(this.restoreFarePov&&!this.world.fares.open)this.closePracticeFare()
      this.playAudio()
    }
    if(this.sim.phase==='end'&&!this.world.onPlatform&&!(this.sim.mode==='ride'&&this.world.atKamataTerminal))this.pause(true)
  }
  private lastPlace?:object
  /** p57: the practice wallet's tap-out receipt as a toast when it is made (fare-strip.ts). */
  private receiptToast=new ReceiptToast()
  /** The station area (p50): name each place briefly on entering it; take another line's platform stair to its course. */
  private areaChange(){
    const w=this.world,p=w.inArea?w.areaPlace:undefined
    // p57: 'yield': a place name waits behind the fare receipt's toast instead of replacing it (fare-strip.ts ReceiptToast).
    if(p&&p!==this.lastPlace&&p.ja)toast(tr(p.ja,p.en,p.zh),2200,'yield')
    this.lastPlace=p
    const t=w.pendingTransfer,c=w.area?.complex;if(!t)return
    w.pendingTransfer=undefined
    const f=c?.face(t.face),line=f&&this.net[f.code],here=w.footStation?.stop
    const i=here&&line?line.stops.findIndex(s=>s.name===c!.plan.station&&Math.hypot(s.x-here.x,s.y-here.y)<=COMPLEX_RADIUS):-1
    if(f&&line&&i!==undefined&&i>=0){this.keys.clear();this.host.restart('ride',stationRun(line,i,f.dir),{complex:f.id,at:w.clockNow,stair:true})}
  }
  private playAudio(){
    if(this.stage!=='on'||this.world?.onPlatform)this.pa.silence()
    if(this.sim&&this.world)this.audio.update(this.sim,this.world.mode,this.stage!=='on',prefs.muted?0:prefs.volume,this.rate,this.world.listenerCar,this.world.traffic?.distance)
  }
  private install(){
    const signal=this.abort.signal
    const feet=new Map<number,string>()
    this.game.addEventListener('pointerdown',e=>{
      const b=(e.target as HTMLElement).closest<HTMLElement>('[data-foot]')
      if(!b||this.stage!=='on'||this.sim.mode!=='ride')return
      e.preventDefault();b.setPointerCapture(e.pointerId);feet.set(e.pointerId,b.dataset.foot!);this.keys.add(b.dataset.foot!)
    },{signal})
    const lift=(e:PointerEvent)=>{const k=feet.get(e.pointerId);if(k){feet.delete(e.pointerId);if(![...feet.values()].includes(k))this.keys.delete(k)}}
    for(const k of ['pointerup','pointercancel','lostpointercapture'] as const)this.game.addEventListener(k,lift,{signal})
    const resize=()=>{this.world.resize();if(this.stage!=='loading')this.world.render()}
    window.addEventListener('resize',resize,{signal})
    window.addEventListener('keyup',e=>{
      this.keys.delete(e.code)
      // With both Shift keys down some systems report only one release.
      if(!e.shiftKey&&e.code.startsWith('Shift'))for(const k of runKeys)this.keys.delete(k)
      if(e.code===this.repeatKey)this.repeatKey=''
      if(e.code===this.hornOwner)this.stopHorn()
    },{signal})
    this.game.addEventListener('pointerdown',e=>{
      const horn=(e.target as HTMLElement).closest<HTMLElement>('#horn')
      if(!horn||e.button!==0||this.hornOwner!==undefined)return
      e.preventDefault()
      horn.setPointerCapture(e.pointerId)
      this.startHorn(e.pointerId)
    },{signal})
    const release=(e:PointerEvent)=>{if(this.hornOwner===e.pointerId)this.stopHorn()}
    window.addEventListener('pointerup',release,{signal})
    window.addEventListener('pointercancel',release,{signal})
    this.game.addEventListener('lostpointercapture',release,{signal})
    window.addEventListener('blur',()=>this.clearInput(),{signal})
    this.releaseControl=bindDriveInput(this.game,signal,
      ()=>this.stage==='on'&&this.sim.canSetNotch?this.sim.notch:null,
      n=>{this.repeatKey='';this.setNotch(n)},
      (x,y)=>this.world.gripStops(x,y))
    this.game.addEventListener('click',e=>{
      const button=(e.target as HTMLElement).closest<HTMLButtonElement>('button')
      if(!button||button.disabled)return
      button.blur()
      const {act,view}=button.dataset
      if(act==='horn'){
        if(e.detail===0&&this.hornOwner===undefined){this.startHorn('click');this.stopHorn()}
        return
      }
      if(view)this.view(view as CameraType)
      // The pointer path already stepped on press. Keep keyboard and AT clicks.
      if(e.detail>0&&(act==='brake'||act==='power'||act==='emergency'))return
      if(act)this.action(act)
    },{signal})
    this.game.querySelector('#view')?.addEventListener('pointerdown',event=>{
      const e=event as PointerEvent
      if(e.button!==0||!e.isPrimary||this.stage!=='on'||!this.world.ticketMachineAt(e.clientX,e.clientY))return
      e.preventDefault();e.stopImmediatePropagation();this.action('ticket-machine')
    },{signal,capture:true})
    this.game.addEventListener('contextmenu',e=>e.preventDefault(),{signal})
    $('#view').addEventListener('webglcontextlost',e=>{
      e.preventDefault();this.autoPause()
      toast(tr('3D 描画を中断しました。再開できない場合は、設定を軽量にしてやり直してください。','3D rendering stopped. If you can’t resume, lower the graphics quality in Settings and restart your trip.'),7000)
    },{signal})
  }
  private startHorn(owner:number|string){
    if(this.stage!=='on'||this.sim.mode!=='drive'||this.hornOwner!==undefined)return
    this.hornOwner=owner
    this.audio.horn(true)
    $('#horn',this.game).setAttribute('aria-pressed','true')
  }
  private stopHorn(){
    if(this.hornOwner===undefined)return
    this.hornOwner=undefined
    this.audio.horn(false)
    $('#horn',this.game).setAttribute('aria-pressed','false')
  }
  private clearInput(){
    this.keys.clear();this.repeatKey='';this.releaseControl();this.stopHorn()
  }
  private setNotch(n:number){
    if(this.stage==='on'&&this.sim.setNotch(n)){
      this.audio.notch(this.sim)
      this.hud.update(this.rate)
    }
  }
  private view(mode:CameraType){
    if(this.world.onPlatform)return
    this.stopHorn()
    this.releaseControl()
    this.world.switchTo(mode);this.hud.view(mode,this.world.car);this.keys.clear();this.playAudio()
  }
  private speed(){this.rate=this.rate===1?2:this.rate===2?4:1;this.hud.update(this.rate)}
  private swap(){
    if(this.world.onPlatform)return
    this.clearInput()
    const s=this.sim
    s.switchMode();this.hud.mode();this.view(s.mode==='ride'?'passenger':'cab')
    this.hud.update(this.rate)
  }
  pausePointerForPanel(){
    // A shortcut may open during asset loading, before a RailWorld even exists.
    if(this.stage!=='on'||!this.world)return ()=>{}
    this.clearInput()
    const restore=this.world.suspendPov()
    return ()=>{if(this.stage==='on')restore()}
  }
  private openAccessOptions(){
    const foot=this.game.querySelector('#foot')
    const choices=Array.from(foot?.querySelectorAll<HTMLSelectElement>('label:not([hidden]) select')??[])
    if(!choices.some(select=>!select.hidden&&!select.disabled&&select.options.length>0)||document.querySelector('dialog[open]'))return
    const d=document.createElement('dialog'),restore=this.pausePointerForPanel()
    d.className='access-options-dialog'
    d.setAttribute('aria-label',tr('出口・乗換を選択','Station choices','車站出口／轉乘選單'))
    const heading=document.createElement('h2')
    heading.textContent=d.getAttribute('aria-label');d.append(heading)
    const copies:{original:HTMLSelectElement;copy:HTMLSelectElement;wrap:HTMLLabelElement}[]=[]
    for(const original of choices){
      const wrap=document.createElement('label'),copy=original.cloneNode(true) as HTMLSelectElement
      copy.removeAttribute('name');copy.removeAttribute('id');copy.value=original.value
      const text=original.parentElement?.querySelector('span')?.textContent||original.getAttribute('aria-label')||heading.textContent
      wrap.append(text??'',copy);d.append(wrap)
      copies.push({original,copy,wrap})
      copy.onchange=()=>{
        original.value=copy.value;original.dispatchEvent(new Event('change',{bubbles:true}))
        showAccess(this.game,this.world);updateChoices()
      }
    }
    function updateChoices(){
      for(const {original,copy,wrap} of copies){
        wrap.hidden=original.hidden||!!original.closest('label[hidden]')||!original.options.length
        copy.disabled=original.disabled
        if(copy.innerHTML!==original.innerHTML)copy.replaceChildren(...Array.from(original.options,option=>option.cloneNode(true)))
        copy.value=original.value
        copy.hidden=original.hidden
      }
      for(const [source,button] of starts){button.textContent=source.textContent;button.disabled=source.disabled;button.hidden=source.hidden}
    }
    let closed=false
    const close=(act?:()=>void)=>{if(closed)return;closed=true;d.close();d.remove();act?.();restore()}
    const starts=new Map<HTMLButtonElement,HTMLButtonElement>()
    for(const button of foot?.querySelectorAll<HTMLButtonElement>('[data-act$="-start"]:not([hidden])')??[]){
      const next=document.createElement('button');next.type='button';next.textContent=button.textContent
      next.onclick=()=>{if(!button.disabled&&!button.hidden)close(()=>button.click())};d.append(next);starts.set(button,next)
    }
    const done=document.createElement('button');done.type='button'
    done.textContent=tr('閉じる（Esc）','Close (Esc)','關閉（Esc）')
    done.onclick=()=>close();d.append(done)
    d.addEventListener('cancel',e=>{e.preventDefault();close()})
    updateChoices();this.game.append(d);d.showModal();d.querySelector<HTMLSelectElement>('label:not([hidden]) select:not(:disabled)')?.focus()
  }
  private restoreFarePov?:()=>void
  private closePracticeFare(restore=true){
    this.world.fares.open=false
    const resume=this.restoreFarePov
    this.restoreFarePov=undefined
    if(restore)resume?.()
  }
  private restorePanelPov?:()=>void
  private action(k:string){
    const s=this.sim
    if(this.stage==='loading'||this.stage==='off')return
    switch(k){
      case 'pause':case 'resume':this.togglePause();return
      case 'exit':this.world.releasePov();this.host.back();return
      case 'chart':
        if(this.stage==='on'){
          this.restorePanelPov=this.world.suspendPov();this.stage='chart';this.clearInput();this.playAudio()
          this.host.chart(this.net[s.course.line.code],s.course.chainage(this.world.footStation?.d??s.position),s.course.dir)
        }
        return
      case 'station-map':if(this.stage==='on')void this.openStationMap();return
      case 'line':this.route();return
      case 'route-close':this.resume();return
      case 'restart':this.host.restart(s.mode,this.plan);return
      case 'access-terminal':
        if(this.stage==='finish'&&s.mode==='ride'){this.world.switchTo('passenger');if(this.world.getOff()){this.hud.view('platform',this.world.car);this.resume()}}
        return
      case 'turn':this.host.restart(s.mode,{...stationRun(this.net[this.plan.line.code],s.final.i,this.plan.dir===1?-1:1,this.plan.service?.id),stockCode:this.plan.stockCode,hostCode:this.plan.hostCode});return
      case 'settings':this.host.settings();return
      case 'help':this.host.help();return
      case 'full':this.host.full();return
      case 'sound':this.host.sound();return
    }
    if(this.stage!=='on')return
    if(k==='access-options'){this.openAccessOptions();return}
    if(k==='ticket-machine'){if(this.world.commerce)return;this.clearInput();this.world.ticketBank?.open(this.game,()=>this.world.suspendPov());return}
    if(k==='fare-adjust'){this.world.payExtraFare();return}
    if(k==='facility-lift'||k==='facility-escalator'){this.world.facilityAction(k==='facility-lift'?'lift':'escalator');return}
    if(this.world.facilities.active&&['access-door','access-tap','access-link'].includes(k))return
    const world=this.world,kanda=world.kanda
    if(world.commerce&&(k.startsWith('access-')||k.endsWith('-start'))){
      if(k==='access-link'){
        const w=world.commerce.walk,e=w.near
        if(world.commerceLift)return
        const key=this.game.querySelector<HTMLSelectElement>('[name=commerce-choice]')?.value??''
        if(key&&key!=='station'){world.usePublicLink(key);return}
        if(e&&e!==w.origin){
          const line=this.net[e.line],i=line?.stops.findIndex(stop=>stop.code===e.code)
          if(i!==undefined&&i>=0){this.clearInput();this.host.restart('ride',stationRun(line,i,i===line.stops.length-1?-1:1),{commerce:e.code,site:w.site.id,at:world.clockNow})}
        }else if(e)world.leaveCommerce()
      }
      return
    }
    if(k==='access-link'&&world.beginCommerce())return
    if(world.azabudai&&k.startsWith('access-')){
      if(k==='access-link'){
        const walk=world.azabudai.walk
        if(walk.atEnd){const target=walk.target,line=this.net[ends[target].line],i=line.stops.findIndex(s=>s.code===target)
          if(i>=0){this.clearInput();this.host.restart('ride',stationRun(line,i,1),{azabudai:target,at:world.clockNow})}}
        else world.leaveAzabudai()
      }
      return
    }
    if(k==='access-link'&&world.beginAzabudai())return
    const transfer=world.toranomon
    if(transfer){
      const w=transfer.walk
      if(k==='access-tap')w.tap()
      if(k==='access-link'){
        if(w.branch||w.nearby){w.toggleBranch();transfer.look=0}
        else if(w.platform===w.start){transfer.dispose();world.toranomon=undefined}
        else if(w.platform&&w.paid){const dest=w.platform,line=this.net[endpoints[dest].line],i=line.stops.findIndex(st=>st.code===dest)
          const dir=this.game.querySelector<HTMLSelectElement>('[name=tora-direction]')?.value==='-1'?-1:1
          if(i>=0){this.keys.clear();this.host.restart('ride',stationRun(line,i,dir),{toranomon:dest,at:world.clockNow})}}
      }
      if(k.startsWith('access-')||k.startsWith('facility-'))return
    }
    if(k==='tora-start'||(k==='access-link'&&world.toraEnd&&!world.walker?.upper)){world.beginTora();return}
    const kw=world.kamata?.walk
    if(kw&&k.startsWith('access-')){
      if(k==='access-tap')kw.tap()
      if(k==='access-link'&&kw.end&&kw.paid){
        const dest=kamataServices[kw.to],line=this.net[kw.to],i=line?.stops.findIndex(s=>s.name===dest.station),dir=world.kamataDirection
        if(i!==undefined&&i>=0&&line.stops[i+dir]){this.keys.clear();this.host.restart('ride',stationRun(line,i,dir),{kamata:kw.to,at:world.clockNow,dir})}
      }else if(k==='access-link'&&kw.distance<.05){world.kamata!.dispose();world.kamata=undefined}
      return
    }
    if(k==='kamata-start'||(k==='access-link'&&world.kamataFace&&!world.walker?.upper)){
      const target=this.game.querySelector<HTMLSelectElement>('[name=kamata-platform]')?.value as KamataFace
      const lift=this.game.querySelector<HTMLSelectElement>('[name=kamata-way]')?.value==='lift'
      const dir=this.game.querySelector<HTMLSelectElement>('[name=kamata-direction]')?.value==='-1'?-1:1
      world.beginKamata(target,lift,target==='JK'?dir:kamataServices[target]?.dir);return
    }
    const area=world.inArea?world.area:undefined
    if(area&&(k==='access-tap'||k==='access-link'||k==='area-start')){
      const s=area.street
      if(k==='access-tap'){if(!s&&!world.fares.open)area.walker.tap();return}
      if(k==='area-start'){
        const v=this.game.querySelector<HTMLSelectElement>('[name=area-target]')?.value??'',[kind,id]=[v.slice(0,v.indexOf(':')),v.slice(v.indexOf(':')+1)]
        if(id&&area.travel(kind==='exit'?{exit:id}:{face:id}))this.keys.clear()
        return
      }
      // F: on the street, back down this exit or down the far one; at an exit top, out onto its street.
      if(s){if(s.view.walk.atEnd&&s.model.target)area.enter({exit:s.model.target.exit.key});else if(s.view.walk.atStart)area.enter({exit:s.exit});return}
      const ev=area.walker.event;if(ev?.kind==='exit')area.toStreet(ev.exit)
      return
    }
    if(k.startsWith('fare-')){
      // At a reader of the practice line, outside the gates, before a tap: the platform walker's or the area's (p53).
      const code=world.footStation?.stop.code
      if(!code||world.surface||world.facilities.active||kanda||world.shibuya||world.complexTrip||world.commerce)return
      if(!practiceDestination(world))return
      const wallet=world.fares
      if(k==='fare-machine'){
        if(wallet.open)this.closePracticeFare()
        else{this.restoreFarePov=this.pausePointerForPanel();wallet.open=true}
      }
      else if(wallet.open&&k==='fare-paper'&&wallet.buy(code,world.course.dir))this.closePracticeFare()
      else if(wallet.open&&k==='fare-charge')wallet.topUp()
      return
    }
    if(kanda&&k.startsWith('access-')){
      if(k==='access-tap')kanda.walk.tap()
      if(k==='access-link'){
        if(kanda.walk.end&&kanda.walk.paid){
          const dest=faces.find(f=>f.id===kanda.walk.to)!,line=this.net[dest.code],i=line.stops.findIndex(s=>s.name==='神田')
          if(i>=0){this.keys.clear();this.host.restart('ride',stationRun(line,i,dest.dir),{kanda:dest.id,at:world.clockNow})}
        }else if(kanda.walk.distance<=.05){kanda.dispose();world.kanda=undefined}
      }
      return
    }
    const trip=world.shibuya
    if(trip&&k.startsWith('access-')){
      if(k==='access-tap')trip.tap()
      if(k==='access-link'){
        if(trip.phase==='inside'&&trip.target.kind==='face'&&trip.inside.walk.end&&trip.inside.walk.paid){
          const t=trip.target,line=this.net[t.code],i=line?.stops.findIndex(s=>s.name==='渋谷')
          if(line&&i!==undefined&&i>=0){this.keys.clear();this.host.restart('ride',stationRun(line,i,t.dir),{shibuya:t.face,at:world.clockNow})}
        }else if(trip.phase==='inside'&&trip.target.kind==='exit'&&trip.inside.walk.end)trip.toStreet()
        else if(trip.phase==='street'&&trip.street!.walk.atEnd)trip.reenter()
        else if(trip.home)world.endShibuya()
        else if(trip.phase!=='inside')trip.stepBack()
        else if(trip.inside.walk.distance<=.05)world.endShibuya()
      }
      return
    }
    const ct=world.complexTrip
    if(ct&&k.startsWith('access-')){
      if(k==='access-tap')ct.tap()
      if(k==='access-link'){
        if(ct.transferred&&ct.target.kind==='face'){
          const f=ct.complex.face(ct.target.face)!,line=this.net[f.code],here=world.footStation?.stop
          const i=here?line?.stops.findIndex(s=>s.name===ct.complex.plan.station&&Math.hypot(s.x-here.x,s.y-here.y)<=COMPLEX_RADIUS):-1
          if(line&&i!==undefined&&i>=0){this.keys.clear();this.host.restart('ride',stationRun(line,i,f.dir),{complex:f.id,at:world.clockNow})}
        }else if(ct.phase==='inside'&&ct.target.kind==='exit'&&ct.inside.walk.end)ct.toStreet()
        else if(ct.phase==='street'&&ct.street!.walk.atEnd&&ct.model?.target)ct.reenter()
        else if(ct.home)world.endComplex()
        else if(ct.phase!=='inside')ct.stepBack()
        else if(ct.inside.walk.distance<=.05)world.endComplex()
      }
      return
    }
    if(k==='complex-start'||(k==='access-link'&&this.complexOffer())){
      const target=parseComplexTarget(this.game.querySelector<HTMLSelectElement>('[name=complex-target]')?.value??'')
      if(target)world.beginComplex(target)
      return
    }
    if(k==='shibuya-start'||(k==='access-link'&&world.shibuyaFace&&!world.walker?.upper&&Math.abs(world.shibuyaOffset)<=2.1)){
      const target=parseTarget(this.game.querySelector<HTMLSelectElement>('[name=shibuya-target]')?.value??'')
      if(target)world.beginShibuya(target)
      return
    }
    if(k==='kanda-start'||(k==='access-link'&&world.kandaFace&&!world.walker?.upper)){
      const value=this.game.querySelector<HTMLSelectElement>('[name=kanda-platform]')?.value
      const mode=this.game.querySelector<HTMLSelectElement>('[name=kanda-mode]')?.value
      if(value)world.beginKanda(value,mode==='lift'||mode==='escalator'?mode:'stairs')
      return
    }
    switch(k){
      case 'access-door':{
        const ok=this.world.onPlatform?this.world.getOn():this.world.getOff()
        if(ok){this.keys.clear();this.hud.view(this.world.mode,this.world.car)}
        else toast(this.world.onPlatform?boardingNotice(this.world.boarding):tr('停車中、開いたドアの前に立ってください','Stand at an open doorway while the train is stopped'),2600)
        return
      }
      case 'access-tap':if(!this.world.surface&&!this.world.fares.open)this.world.walker?.tap();return
      case 'access-exterior':world.toggleExteriorView();return
      case 'access-wait':this.world.skipToApproach();return
      case 'access-link':{
        const end=this.world.adjoiningPortal
        if(end&&this.world.walker&&!this.world.walker.paid){
          const code=streetPortals[end].station,line=this.net[code[0]],i=line?.stops.findIndex(st=>st.code===code)
          if(i!==undefined&&i>=0)this.host.restart('ride',stationRun(line,i,1),{portal:end,at:this.world.clockNow})
          return
        }
        if(!this.world.toggleStreet()&&!this.world.surface)this.world.walker?.choose();return
      }
      case 'hide':this.clearInput();this.hud.toggle();break
      case 'prev-car':case 'next-car':case 'seat':{
        if(this.world.onPlatform)return
        this.stopHorn()
        if(k==='seat'){
          if(this.world.sitting)this.world.stand();else this.world.sit()
        }else this.world.passengerChoice(this.world.car+(k==='prev-car'?-1:1),this.world.sitting)
        this.hud.view(this.world.mode,this.world.car,this.world.sitting)
        this.playAudio()
        break
      }
      case 'speed':this.speed();break
      case 'follow':
        s.followEnabled=!s.followEnabled
        if(s.followEnabled)this.rate=1
        this.lastObservation=-500
        break
      case 'swap':this.swap();break
      case 'assist':
        prefs.assist=!prefs.assist;s.driverAssist=prefs.assist;savePrefs()
        toast(prefs.assist?tr('ブレーキ補助をオンにしました','Brake assist on'):tr('ブレーキ補助をオフにしました','Brake assist off'),1800);break
      case 'power':case 'brake':case 'neutral':case 'emergency':
        if(s.mode==='ride')return
        this.repeatKey='';this.releaseControl()
        return this.setNotch(k==='neutral'?0:k==='emergency'?emergency:s.notch+(k==='power'?1:-1))
      case 'door':
        if(s.mode==='ride')return
        this.repeatKey='';this.releaseControl()
        if(s.phase==='missed'||s.phase==='driving')s.recover()
        else s.useDoor()
        break
    }
    this.hud.update(this.rate)
  }
  private announce(name:string){
    if(this.stage!=='on'||this.world?.onPlatform)return
    const notice=announcementFor(this.net,this.sim,name)
    if(notice)this.pa.play(notice,this.audioContext,prefs.muted?0:prefs.volume)
  }
  bindingContext(target?:HTMLElement|null):BindingContext{
    return this.stage!=='on'?'paused':this.world.onPlatform?'platform':this.sim.mode==='drive'
      ?target?.id==='mascon'?'mascon':'drive':this.world.sitting?'seated':'ride'
  }
  key(ev:KeyboardEvent){
    if(this.stage==='off'||this.stage==='loading'||this.world.ticketBank?.openNow)return
    const code=ev.code,target=ev.target as HTMLElement|null
    if(this.stage==='on'&&code==='Escape'&&this.world.fares.open){
      ev.preventDefault();if(!ev.repeat)this.closePracticeFare();return
    }
    if(this.world.fares.open&&['KeyW','KeyA','KeyS','KeyD'].includes(code)){
      ev.preventDefault();return
    }
    // Dev server only (docs/qa/dev-spawn.md, p54): 0 on foot walks the player from inside the gates (platform, its stair or
    // the paid side of a free-walk station area) to 2.3 m before the line's gate, not tapped (qa-runner.ts runQaToGate).
    // A production build replaces import.meta.env.DEV with false and drops the block with the dev module.
    if(import.meta.env.DEV){
      if(code==='Digit0'&&this.stage==='on'&&this.world.onPlatform&&!this.world.fares.open){
        ev.preventDefault();if(ev.repeat)return
        this.keys.clear()
        void import('./dev/qa-runner.ts').then(({runQaToGate})=>runQaToGate({world:this.world,alive:()=>!this.abort.signal.aborted&&this.stage!=='off',running:()=>this.stage==='on',
          view:()=>{this.keys.clear();this.hud.view(this.world.mode,this.world.car)},
          resumeAfterHitch:()=>{if(this.stage!=='pause'||!this.hitchPaused)return false;this.resume();return true},onHitch:l=>{this.qaHitch=l}})).catch(e=>console.error('[qa-to-gate]',e))
        return
      }
    }
    // A focused native control keeps its standard accept/step behavior.
    if(['Enter','Space'].includes(code)&&target?.matches('button,a,summary')&&target.id!=='horn')return
    const context=this.bindingContext(target)
    const stroke=ev.shiftKey&&(/^(Arrow|Equal$|Minus$)/.test(code))?'Shift+'+code:code
    const bind=resolveBinding(context,stroke,prefs.powerKey)
    const action=target?.id==='horn'&&['Space','Enter'].includes(code)&&this.stage==='on'?'horn':bind
    if(!action)return
    ev.preventDefault()
    if(action==='pause'){if(!ev.repeat)this.togglePause();return}
    if(this.stage!=='on')return
    if(action==='horn'){if(!ev.repeat)this.startHorn(code);return}
    if(action.startsWith('look-')){
      const p=action.slice(5)
      this.world.look(p==='left'?55:p==='right'?-55:0,p==='up'?45:p==='down'?-45:0)
      this.world.onDrag();return
    }
    if(action==='zoom-in'||action==='zoom-out'){this.world.zoomBy(action==='zoom-in'?-3:3);return}
    if(action==='run'){this.keys.add(code);return}
    if(action.startsWith('walk-')){this.keys.add(code);if(ev.shiftKey)this.keys.add('ShiftLeft');return}
    if(action==='power'||action==='brake'){
      if(!this.sim.canSetNotch)return
      if(ev.repeat&&(code!==this.repeatKey||performance.now()-this.lastStep<105))return
      this.releaseControl()
      this.repeatKey=code;this.lastStep=performance.now()
      this.setNotch(this.sim.notch+(action==='power'?1:-1));return
    }
    if(ev.repeat)return
    if(action.startsWith('mascon-')){
      if(!this.sim.canSetNotch)return
      this.clearInput()
      this.setNotch(action==='mascon-home'?emergency:action==='mascon-end'?fullPower:this.sim.notch+(action==='mascon-left'?-1:1));return
    }
    if(action==='seat-left'||action==='seat-right'){this.world.shiftSeat(action==='seat-right'?1:-1);return}
    if(action==='seat'&&!this.world.riding)return
    if(action==='access-door'&&!this.world.riding&&!this.world.onPlatform)return
    if(['ticket-machine','fare-machine','fare-paper','fare-charge','fare-adjust','access-exterior'].includes(action)){
      const button=this.game.querySelector<HTMLButtonElement>(`[data-act="${action}"]`)
      if(!button||button.hidden||button.disabled||button.closest('[hidden]'))return
    }
    if(action==='view-cycle'){this.view(views[(views.findIndex(v=>v[0]===this.world.mode)+1)%views.length][0]);return}
    if(action==='view-reset'){this.releaseControl();this.world.reset();return}
    if(/^view-[1-5]$/.test(action)){this.view(views[Number(action.slice(-1))-1][0]);return}
    this.action(action==='game-map'?'chart':action)
  }
  /** The station map, over the game and paused: the walk's real position goes in as the "you are here" marker. Esc, ✕ or the button closes it. */
  private async openStationMap(){
    const world=this.world,st=world.footStation
    if(!world.onPlatform||!st)return
    this.restorePanelPov=world.suspendPov();this.stage='station-map';this.clearInput();this.playAudio()
    try{
      const {openGameStationMap}=await import('./station-map/from-game.ts')
      await openGameStationMap(world,()=>{if(this.stage==='station-map')this.resume()})
    }catch{
      toast(tr('駅マップを開けませんでした','The station map could not be opened','無法開啟車站地圖'),2200)
      if(this.stage==='station-map')this.resume()
    }
  }
  /** The current pause is the one Game.frame made after a frame hitch over 2 s (cleared by any other pause or a resume). */
  private hitchPaused=false
  /** Dev server only: the QA runner's hitch guard (qa-runner.ts), told when Game.frame makes that pause. Never set in production. */
  private qaHitch?:()=>void
  private pause(end=false,restoreOnResume=false){
    this.hitchPaused=false
    if(this.hud.hidden)this.hud.toggle()
    const fareRestore=this.restoreFarePov
    this.closePracticeFare(false)
    if(restoreOnResume&&!end)this.restorePanelPov=fareRestore??this.world.suspendPov()
    else{this.restorePanelPov=undefined;this.world.releasePov()}
    this.stage=end?'finish':'pause'
    this.clearInput();this.playAudio()
    this.hud.pause(end)
  }
  autoPause(){
    if(this.stage==='on')this.pause()
  }
  get onMap(){return this.stage==='chart'}
  refreshLanguage(){
    if(!this.hud||!this.world||this.stage==='off')return
    this.hud.refreshLanguage()
    this.world.refreshLanguage()
    this.hud.view(this.world.mode,this.world.car,this.world.sitting)
    this.hud.update(this.rate)
    if(this.stage==='pause'||this.stage==='finish')this.hud.pause(this.stage==='finish')
    if(this.stage==='route')this.hud.route()
  }
  fromMap(){
    if(!this.onMap)return
    this.world.resize()
    this.resume()
  }
  private togglePause(){
    if(this.stage==='on')this.pause(false,true)
    else if(this.stage==='pause'||this.stage==='route')this.resume()
  }
  private route(){
    this.restorePanelPov=this.pausePointerForPanel();this.stage='route';this.clearInput();this.hud.route();this.playAudio()
  }
  private resume(){
    this.hitchPaused=false
    $('#route-layer').hidden=true;$('#pause-layer').hidden=true
    this.stage='on';this.last=performance.now()
    const restore=this.restorePanelPov;this.restorePanelPov=undefined;restore?.()
    if(this.audioContext?.state==='suspended')void this.audioContext.resume().catch(()=>{})
    this.playAudio()
  }
  applySettings(){
    if(!this.world||!this.sim)return
    if(prefs.muted||!prefs.volume){this.stopHorn();this.pa.silence()}
    if(this.quality!==prefs.quality||this.light!==prefs.light){
      this.world.updateSettings()
      this.quality=prefs.quality;this.light=prefs.light
      if(this.stage!=='loading')this.world.render()
    }
    this.sim.driverAssist=prefs.assist
    if(this.game.dataset.mascon!==prefs.mascon||this.game.dataset.powerKey!==prefs.powerKey){
      this.clearInput()
      this.hud.controls()
      this.hud.update(this.rate)
    }
    if(this.stage==='pause'||this.stage==='finish')this.hud.pause(this.stage==='finish')
    this.playAudio()
  }
  dispose(reuseAudio=false){
    this.stopHorn()
    this.stage='off';this.abort.abort();cancelAnimationFrame(this.raf)
    this.pa.silence()
    this.audio.dispose()
    if(!reuseAudio)void this.audioContext?.close().catch(()=>{})
    this.world?.dispose();this.game.replaceChildren()
  }
}
