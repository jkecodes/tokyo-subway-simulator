import {Venue} from './venue.ts'
import {configureLighting,prepareLighting} from './station-lighting.ts'
import {PassageView} from '../toranomon/view.ts'
import {endAt,endpoints as toraEndpoints,type End} from '../toranomon/walk.ts'
import {TicketBank,ticketLanguage} from '../fares/station.ts'
import {errors,virtualWallet,fareStop,facilitiesAt,makeFareAdapter} from '../fares/adapter.ts'
import {createTicketMachineView} from '../ticket-machine/controls.ts'
import {publicApproach,publicChoices,type PublicChoice} from '../commerce/public-links.ts'
import {publicLinks} from '../commerce/links.ts'
import {canStand} from '../commerce/walk.ts'
import {CommerceView} from '../commerce/view.ts'
import {areaCommerceStations as AREA_COMMERCE,atEntrance as atCommerceEntrance,entrance,entranceOffset as commerceOffset,isSiteOpen,sites} from '../commerce/registry.ts'
import {streetViewpoint} from '../station-realism/visual-profile.ts'
import {stationSurvey as entranceSurvey} from '../station-access/atlas.ts'
import {faceAt,faces,landingD,type Access,type Face} from '../kanda/walk.ts'
import {AzabudaiView} from '../azabudai/view.ts'
import {publicEnd,atEntrance,entranceOffset,type End as AzabudaiEnd} from '../azabudai/walk.ts'
import {KamataView} from '../kamata/view.ts'
import {services as kamataServices,faceAt as kamataAt,targets as kamataTargets,type Face as KamataFace} from '../kamata/walk.ts'
import {KandaView} from '../kanda/view.ts'
import {shibuyaFaceAt,shibuyaLanding,shibuyaTargets,shibuyaExits,type ShibuyaFace,type ShibuyaTarget,type ShibuyaExit} from '../shibuya/plan.ts'
import {ShibuyaTrip} from '../shibuya/trip.ts'
import {terrain} from '../infrastructure/ground.ts'
import {unzip} from '../city.ts'
import {lineName} from '../i18n.ts'
import {shibuyaFaceTowards} from '../shibuya/names.ts'
import type {StreetTile} from '../streets/geometry.ts'
import {DoorwayView} from './doorway-view.ts'
import {rearmSeconds} from '../platform-service/dispatch.ts'
import {ServiceStage,approachFor} from '../platform-service/stage.ts'
import {COURSE_REACH,platformSight} from '../platform-service/sight.ts'
import {endOfExit} from '../station-access/walker.ts'
import * as T from 'three'
import {type Course,type Platform} from '../course.ts'
import type {CameraType} from '../game.ts'
import {clamp, mix, smoothstep, type Network, type Vehicle} from '../lines.ts'
import {Simulation} from '../simulation.ts'
import {deckFloor,stairChoice,layout,type Deck} from '../train/green-layout.ts'
import {updateTrainVisionLcd} from '../lcd/updateTrainVisionLcd.ts'
import {makeTrain,preloadTrainAds,type Train} from '../train/index.ts'
import {lookAngles} from '../pov-angle.ts'
import {bindPovPointer} from '../pov-pointer.ts'
import {prefs,toast} from '../ui.ts'
import {ledgerReceiptText,RECEIPT_TOAST_MS} from '../station-access/fare-strip.ts'
import {tr} from '../i18n.ts'
import {Surfaces,lightingMode,type LightMode} from './materials.ts'
import {PI,type Batch} from './geometry.ts'
import {gapAt,isTube,trackSection} from './way.ts'
import {Station} from './station.ts'
import {exterior} from './exterior.ts'
import {MotionSample} from '../pov/motion.ts'
import {Film} from './post.ts'
import {ResolutionPolicy,viewSettings,cameraFov} from './adaptive.ts'
import {Skyline} from './cityscape.ts'
import {StreetCorridor} from '../streets/corridor.ts'
import {Traffic} from './traffic.ts'
import {CrossingScenery} from './crossings.ts'
import {reflectedLight} from './reflected-light.ts'
import {Rivers} from './rivers.ts'
import {Trackside} from './trackside.ts'

import {stationStairSpec,platformGap} from '../station-access/geometry.ts'
import {doorAt,flight,openAt,passageStart,Walker} from '../station-access/walker.ts'
import {boardingState,type BoardingState} from '../station-access/boarding.ts'
import {portalAt,streetPortals,type StreetData,type StreetEnd} from '../surface-transfer/corridor.ts'
import {StreetScene} from '../surface-transfer/streetscape.ts'
import {AccessScene} from '../station-access/scene.ts'
import {FacilityControl} from '../station-facilities/controller.ts'
import {FareWallet,destination,icFare} from '../station-access/fares.ts'
import {baseCode} from '../through.ts'
import {ComplexControl,shopEntrance} from '../station-access/complex-control.ts'
import type {ComplexTarget} from '../station-access/complex-trip.ts'
import {groundOf} from '../station-access/exit-street.ts'
import {StationArea,type AreaExit,type AreaStart,type Name3} from '../station-access/area/control.ts'
import {displayLine} from '../identity.ts'
import {passageName} from '../wayfinding/hud.ts'
import {handBuilt} from '../station-access/complex-plan.ts'

const worldUp=new T.Vector3(0,1,0)
const len=60
const skyBlue=new T.Color(0x91b2ca),night=new T.Color(0x17283c),dusk=new T.Color(0xb38f88)
const dark=new T.Color(0x060910),inside=new T.Color(0x101a23)
const sunlit=new T.Color(0xfff4e5),sunset=new T.Color(0xffc8a0),moonlit=new T.Color(0x94b6ef)
export class RailWorld extends ServiceStage {
  readonly fares=new FareWallet()
  renderer:T.WebGLRenderer
  film:Film
  private venue:Venue
  scene=new T.Scene()
  camera=new T.PerspectiveCamera(65,16/9,.035,2410)
  train!:Train
  net:Network
  mode:CameraType
  declare sim:Simulation
  kit=new Surfaces()
  declare course:Course
  private stations=new Map<number,Station>()
  private track=new Map<number,Batch>()
  private trackside=new Trackside()
  private core=-999
  private trackSpan=''
  private nextPreparation=0
  private corridorStreet:StreetCorridor
  private city:Skyline
  private crossings:CrossingScenery
  private rivers:Rivers
  traffic?:Traffic
  private snapshot?:{vehicles:Vehicle[],now:number}
  car=0
  sitting=false
  /** Chosen seat in car-local coordinates while sitting. */
  private sitAt:{side:number;z:number}|null=null
  private aimSide=1
  get riding(){return this.mode==='passenger'||this.mode==='window'}
  get listenerCar(){return this.riding||this.mode==='platform'?this.car:0}
  walker?:Walker
  private preview?:{node:number;x:number;z:number;eye:number;yaw:number;startYaw:number;startPitch:number}
  private entrance?:{site:NonNullable<ReturnType<typeof streetViewpoint>>;x:number;z:number}
  get exteriorPreview(){return !!this.preview}
  get verifiableEntrance(){
    const st=this.footStation
    if(!this.onPlatform||!st||this.walker?.positionName!=='exit-top'||this.walker.paid||st.ground===undefined)return
    return this.entrance?.site
  }
  toggleExteriorView(){
    if(this.preview){this.preview=undefined;return}
    const v=this.verifiableEntrance,st=this.footStation
    if(!v||!st||st.ground===undefined)return
    const e=this.entrance
    if(e)this.preview={node:v.node,x:e.x-v.back*Math.sin(v.yaw)+2*Math.cos(v.yaw),z:e.z-v.back*Math.cos(v.yaw)-2*Math.sin(v.yaw),
      eye:(this.rivers.landscape.surface(e.x,e.z)??st.ground)+1.65,yaw:v.yaw+Math.PI-Math.atan2(2,v.back),startYaw:this.rot.x,startPitch:this.rot.y}
  }
  /** Draw the platform's own consist; leaving consists (still in sight) keep their models. */
  private ghosts=new Map<Simulation,{train:Train;contacts:T.Mesh[]}>()
  private boardPoll=new Map<number,number>()
  protected handoff(old:Simulation,kept:boolean){
    if(kept)this.ghosts.set(old,{train:this.train,contacts:this.contacts})
    else{this.train.dispose();for(const m of this.contacts)m.removeFromParent()}
    this.buildTrain();this.contacts=this.makeContacts()
  }
  protected dropLeaving(g:Simulation){
    const model=this.ghosts.get(g);if(!model)return
    this.ghosts.delete(g);model.train.dispose();for(const m of model.contacts)m.removeFromParent()
  }
  stepService(dt:number){
    if(this.sitting&&this.sitAt&&!this.seatPermitted(this.sitAt))this.stand()
    super.stepService(dt)
  }
  /** Player-controlled wait is only offered to a stationary walker on the paid platform.
   * Advance the service clock (never the walker, their gate state or their platform). */
  skipToApproach(){
    const w=this.walker
    if(this.azabudai||this.toranomon||this.kamata||this.kanda||!w||w.upper||!w.paid)return false
    return this.skipAhead()
  }
  ticketBank?:TicketBank
  private atFareGate(code=this.course.line.code,name=this.footStation?.stop.name){const line=this.net[code],st=name&&line?.stops.find(s=>s.name===name);return line&&st?fareStop(line,st):undefined}
  fareMedium='auto'
  private get insideFareGate(){if(this.inArea)return this.area!.walker.paid;return this.toranomon?.walk.paid??this.kamata?.walk.paid??this.kanda?.walk.paid??this.walker?.paid}
  private readerLocation(){
    if(this.inArea){const g=this.area!.onStreet?undefined:this.area!.walker.atReader;if(!g)return;return this.atFareGate(this.area!.complex.plan.faces.find(f=>f.line===g.line)?.code??this.course.line.code)}
    if(this.toranomon){const e=this.toranomon.walk.readerEnd;if(!e)return;const stop=toraEndpoints[e];return this.atFareGate(stop.line,stop.name)}
    if(this.kamata){const f=this.kamata.walk.readerFace;return f?this.atFareGate(f,kamataServices[f].station):undefined}
    if(this.azabudai||this.commerce)return
    if(this.kanda){const w=this.kanda.walk,r=w.atReader;if(r===undefined)return;const f=w.readers[0]===r?w.from:w.to;return this.atFareGate(faces.find(x=>x.id===f)!.code)}return this.walker?.atReader?this.atFareGate():undefined}
  get fareOptions(){const at=this.readerLocation();return at&&!this.insideFareGate?virtualWallet.usableFrom(at):[]}
  private crossGate(enter:boolean,code=this.course.line.code,name=this.footStation?.stop.name){const st=this.atFareGate(code,name);if(!st)return false;
    // The explicitly funded p8 two-stop practice ticket is a separate payment medium.
    // Use exactly one wallet per crossing. Outside its two-station product, fail closed.
    const publicCode=this.net[code]?.stops.find(s=>s.name===name)?.code
    if(this.fares.riding){if(enter||!publicCode||![this.fares.riding.from,this.fares.riding.to].includes(publicCode))return false;this.fares.cross(publicCode,this.course.dir,false);return true}
    if(enter&&publicCode&&this.fareMedium==='auto'&&!virtualWallet.usableFrom(st).length&&
      destination(publicCode,this.course.dir)&&(this.fares.ticket?.from===publicCode||this.fares.ic>=icFare)){this.fares.cross(publicCode,this.course.dir,true);return !!this.fares.riding}
    const r=virtualWallet.cross(enter,st,this.fareMedium);if(r.ok)this.fareMedium='auto';if(!r.ok)toast(errors[r.reason][ticketLanguage()],2400)
    // p64: every tap-out shows what it took and the balance left (the practice wallet's G08/G09 receipt has its own toast).
    else if(!enter){const t=ledgerReceiptText(virtualWallet.receipt);if(t)toast(t,RECEIPT_TOAST_MS,'hold')}
    return r.ok}
  get extraFare(){const at=this.readerLocation();return at&&this.insideFareGate?virtualWallet.adjustmentDue(at):0}
  payExtraFare(){const at=this.readerLocation();if(!at||!this.extraFare)return;const r=virtualWallet.adjust(at);if(!r.ok)toast(errors[r.reason][ticketLanguage()],2400)}
  commerce?:CommerceView
  /** The site the player last arrived from by a commerce landing, at that stop only. */
  private commerceHome?:{code:string;site:string}
  get commerceEntrance(){
    const code=this.footStation?.stop.code,home=this.commerceHome
    return this.onPlatform&&atCommerceEntrance(this.walker)?entrance(code,home&&home.code===code?home.site:undefined):undefined
  }
  beginCommerce(){const p=this.commerceEntrance;if(!p||this.commerce||!isSiteOpen(p.site,this.clockNow))return false;this.commerce=new CommerceView(p.site,p.end);return true}
  /** Public-to-public thresholds (Busta lift D, Isetan B3, Keio Mall exit 3 …), never fare portals. */
  private ridingPublicLift?:{choice:PublicChoice;arrive:number}
  get commerceLift(){return this.ridingPublicLift?.choice}
  get commercialChoices(){const w=this.commerce?.walk;return w?publicChoices(publicLinks,w.site.id,w.x,w.z):[]}
  /** The link just ahead (within a few metres, not yet in reach), for the HUD's early hint (p52). */
  get commercialApproach(){const w=this.commerce?.walk;return w&&!this.ridingPublicLift?publicApproach(publicLinks,w.site.id,w.x,w.z,w.look):undefined}
  usePublicLink(key:string){
    const w=this.commerce?.walk,c=this.commercialChoices.find(p=>p.key===key)
    if(!w||!c||this.ridingPublicLift||this.walker?.paid!==false)return false
    const s=sites.find(s=>s.id===c.target.site);if(!s||!isSiteOpen(s,this.clockNow)||!canStand(s,c.target.at[0],c.target.at[1]))return false
    if(c.liftSeconds>0){this.ridingPublicLift={choice:c,arrive:this.clockNow+c.liftSeconds};return true}
    return this.completePublicLink(c)
  }
  tickPublicLift(){
    const ride=this.ridingPublicLift
    if(ride&&this.clockNow>=ride.arrive){this.ridingPublicLift=undefined;this.completePublicLink(ride.choice)}
  }
  private completePublicLink(c:PublicChoice){
    const old=this.commerce,w=old?.walk,s=sites.find(s=>s.id===c.target.site)
    if(!s||!w||!old)return false
    const next=new CommerceView(s,w.origin),n=next.walk
    ;[n.x,n.z]=c.target.at;n.look=w.look;n.pitch=w.pitch;n.travel=w.travel;n.clock=this.clockNow
    this.commerce=next;old.dispose();return true
  }
  leaveCommerce(){
    const w=this.commerce?.walk;if(!w||w.near!==w.origin)return false;this.commerce!.dispose();this.commerce=undefined
    // p69: back into the free-walk area at the doorway the site was entered by (新宿), or the one of the site's own line.
    const door=this.areaShopDoor;this.areaShopDoor=undefined
    if(this.areaShops.length)this.areaDoor(door)
    return true
  }
  /** The area doorway (portal id) the player went through into a commerce site (p69, 新宿). */
  private areaShopDoor?:number
  /** Into the free-walk area at a doorway (built first if it is not yet): `portal`, else the commerce doorway of the
   * footStation's own line (arrived from its site), else the public passage's. */
  private areaDoor(portal?:number){
    if(!this.areaReady||!this.complexes.face)return false
    try{
      const a=this.area&&this.area.complex===this.complexes.complex?this.area:this.areaFor({face:this.complexes.face})
      const own=this.complexes.originFace?.line
      const d=a.plan.portals.find(p=>p.id===portal&&p.to<0)??a.plan.portals.find(p=>p.to<0&&p.toLine==='shop:'+own)??a.plan.portals.find(p=>p.to<0)
      if(!d){this.closeArea();return false}
      return this.enterArea({portal:d.id})
    }catch{return false}
  }
  enterCommerce(code:string,site?:string){
    const st=this.sim.current
    if(code!==st.stop.code||!entrance(code,site))return false
    this.commerceHome=site?{code,site}:undefined
    this.switchTo('platform');this.footStation=st;this.absent=true;this.floorTime=this.clockNow;this.schedulePoll=-1
    const near=st.side*(st.edge+.21),far=st.side<0?-st.edge-clamp(st.width||5.3,4.1,7.7)+.21:gapAt(this.course,st.d)-st.edge-.21
    const w=this.makeFootWalker(st,st.d,near,near,far)
    w.upper=true;w.paid=false;w.d=w.top+commerceOffset;w.x=w.stair.x;this.rot.x=Math.PI;return true
  }
  private accessScene?:AccessScene
  azabudai?:AzabudaiView
  get azabudaiEnd(){return publicEnd(this.footStation?.stop.code)}
  get azabudaiEntrance(){return this.onPlatform&&this.azabudaiEnd&&atEntrance(this.walker)?this.azabudaiEnd:undefined}
  beginAzabudai(){const end=this.azabudaiEntrance;if(!end||this.azabudai)return false;this.azabudai=new AzabudaiView(end);return true}
  leaveAzabudai(){if(!this.azabudai?.walk.atStart)return false;this.azabudai.dispose();this.azabudai=undefined;return true}
  enterAzabudai(end:AzabudaiEnd){
    const st=this.sim.current
    if(publicEnd(st.stop.code)!==end)return false
    this.switchTo('platform');this.footStation=st;this.absent=true;this.floorTime=this.clockNow;this.schedulePoll=-1
    const near=st.side*(st.edge+.21),far=st.side<0?-st.edge-clamp(st.width||5.3,4.1,7.7)+.21:gapAt(this.course,st.d)-st.edge-.21
    const w=this.makeFootWalker(st,st.d,near,near,far)
    w.upper=true;w.paid=false;w.d=w.top+entranceOffset;w.x=w.stair.x;this.rot.x=Math.PI;return true
  }
  toranomon?:PassageView
  get toraEnd(){return this.footStation&&endAt(this.footStation.stop.code,this.course.line.code)}
  get toraOffset(){return (this.walker?.stair.d??0)-2-(this.walker?.d??0)}
  beginTora(){
    if(!this.toraEnd||!this.walker||this.walker.upper||!this.walker.paid||Math.abs(this.toraOffset)>2.1||this.toranomon)return false
    this.toranomon=new PassageView(this.toraEnd);this.toranomon.walk.onCross=(enter,e)=>this.crossGate(enter,toraEndpoints[e].line,toraEndpoints[e].name);return true
  }
  enterTora(e:End){
    const st=this.sim.current;if(endAt(st.stop.code,this.course.line.code)!==e)return false
    this.switchTo('platform');this.footStation=st;this.absent=true;this.floorTime=this.clockNow;this.schedulePoll=-1
    const near=st.side*(st.edge+.21),far=st.side<0?-st.edge-clamp(st.width||5.3,4.1,7.7)+.21:gapAt(this.course,st.d)-st.edge-.21
    const w=this.makeFootWalker(st,stationStairSpec(this.course,st).d-2,near+(far-near)*.55,near,far)
    return !w.upper&&w.paid
  }
  kamata?:KamataView
  kamataDirection:1|-1=1
  get atKamataTerminal(){return !!kamataAt(this.sim.current.stop.name,this.course.line.code)}
  get kamataFace(){return this.footStation&&kamataAt(this.footStation.stop.name,this.course.line.code)}
  // Hand-off apron just before the fixed stair shell, never within a stair or on a rail.
  get kamataOffset(){return (this.walker?.stair.d??0)-1.4-(this.walker?.d??0)}
  beginKamata(target:KamataFace,lift:boolean,dir:1|-1=1){
    const from=this.kamataFace,w=this.walker
    if(!this.onPlatform||!from||!w||w.upper||!w.paid||this.kamata||Math.abs(this.kamataOffset)>2.1||!kamataTargets(from).includes(target))return false
    this.kamataDirection=dir;this.kamata=new KamataView(from,target,lift,this.day);this.kamata.walk.onCross=(enter,f)=>this.crossGate(enter,f,kamataServices[f].station);return true
  }
  enterKamata(face:KamataFace){
    const st=this.sim.current,c=this.course
    if(kamataAt(st.stop.name,c.line.code)!==face)return false
    this.switchTo('platform');this.footStation=st;this.absent=true;this.floorTime=this.clockNow;this.schedulePoll=-1
    const near=st.side*(st.edge+.21),far=st.side<0?-st.edge-clamp(st.width||5.3,4.1,7.7)+.21:gapAt(c,st.d)-st.edge-.21
    const stair=stationStairSpec(c,st)
    this.makeFootWalker(st,stair.d-1.4,near+(far-near)*.38,near,far);return true
  }
  kanda?:KandaView
  private kandaD=0
  get kandaFace(){return this.footStation&&faceAt(this.footStation.stop.name,this.course.line.code,this.course.dir)}
  get kandaOffset(){return this.kandaD-(this.walker?.d??0)}
  beginKanda(to:string,mode:Access='stairs'){
    const from=this.kandaFace,w=this.walker
    if(!this.onPlatform||!from||!w||w.upper||!w.paid||this.kanda||Math.abs(this.kandaOffset)>2.1||!faces.some(f=>f.id===to)||to===from)return false
    this.kanda=new KandaView(from,to as Face,mode);this.kanda.walk.onCross=(enter,i)=>this.crossGate(enter,faces.find(f=>f.id===(i===0?from:to))!.code);return true
  }
  enterKanda(face:Face){
    const st=this.sim.current
    if(faceAt(st.stop.name,this.course.line.code,this.course.dir)!==face)return false
    this.switchTo('platform');this.footStation=st;this.absent=true;this.floorTime=this.clockNow;this.schedulePoll=-1
    const near=st.side*(st.edge+.21),far=st.side<0?-st.edge-clamp(st.width||5.3,4.1,7.7)+.21:platformGap(this.course,st)-st.edge-.21
    this.makeFootWalker(st,landingD(this.course,st,face),near+(far-near)*.55,near,far)
    return true
  }
  shibuya?:ShibuyaTrip
  private shibuyaD=0
  private shibuyaCells?:Record<string,StreetTile>
  get shibuyaFace(){return this.footStation&&shibuyaFaceAt(this.footStation.stop.name,this.course.line.code,this.course.dir)}
  get shibuyaOffset(){return this.shibuyaD-(this.walker?.d??0)}
  /** Leave the platform for a mapped Shibuya route: same gate rules as the platform walker. */
  beginShibuya(target:ShibuyaTarget){
    const from=this.shibuyaFace,w=this.walker,st=this.footStation
    if(!this.onPlatform||!from||!w||!st||w.upper||!w.paid||this.shibuya||this.kanda||Math.abs(this.shibuyaOffset)>2.1)return false
    if(!shibuyaTargets(from).some(t=>JSON.stringify(t)===JSON.stringify(target)))return false
    const exitLabel=(e:ShibuyaExit)=>{const x=shibuyaExits.find(q=>q.id===e)!;return {ja:x.place,en:x.placeEn}}
    this.shibuya=new ShibuyaTrip(from,target,{
      platforms:entranceSurvey(st.stop)?.platforms??[],cells:this.shibuyaCells,ground:(x,z)=>terrain?.at(x,z)??null,
      onCross:entering=>this.crossGate(entering),
      label:t=>t.kind==='face'
        ?{ja:lineName(t.code)+'　'+shibuyaFaceTowards(t.face)+'方面',en:lineName(t.code)+' · for '+shibuyaFaceTowards(t.face,true),accent:this.net[t.code]?.color??'#888888'}
        :{ja:tr('出口 ','Exit ','出口 ')+t.exit+'　'+exitLabel(t.exit).ja,en:'Exit '+t.exit+' · '+exitLabel(t.exit).en,accent:'#d8a23a'},
      exitLabel,light:this.day,
    })
    if(target.kind==='exit')void this.prepareShibuyaStreet()
    return true
  }
  private async prepareShibuyaStreet(){
    if(this.shibuyaCells){if(this.shibuya)this.shibuya.cells=this.shibuyaCells;return}
    try{
      const cells=JSON.parse(new TextDecoder().decode(await unzip('/data/urban/-3_1.bin'))) as Record<string,StreetTile>
      if(this.closed)return
      this.shibuyaCells=cells;if(this.shibuya)this.shibuya.cells=cells
    }catch{/* the panel keeps reporting that the street is loading */}
  }
  /** Back on the original platform after a street excursion: same train, same walker. */
  endShibuya(){const t=this.shibuya;if(!t)return;t.dispose();this.shibuya=undefined;this.accessScene?.update(this.walker!)}
  enterShibuya(face:ShibuyaFace){
    const st=this.sim.current
    if(shibuyaFaceAt(st.stop.name,this.course.line.code,this.course.dir)!==face)return false
    this.switchTo('platform');this.footStation=st;this.absent=true;this.floorTime=this.clockNow;this.schedulePoll=-1
    const near=st.side*(st.edge+.21),far=st.side<0?-st.edge-clamp(st.width||5.3,4.1,7.7)+.21:platformGap(this.course,st)-st.edge-.21
    this.makeFootWalker(st,shibuyaLanding(this.course,st,face),near+(far-near)*.55,near,far)
    return true
  }
  /** Generic station complex: real exits from the unpaid concourse, transfers from the platform. */
  readonly complexes=new ComplexControl()
  get complexTrip(){return this.complexes.trip}
  beginComplex(target:ComplexTarget){
    const w=this.walker,st=this.footStation,c=this.complexes.complex
    if(!this.onPlatform||!w||!st||!c||this.shibuya||this.kanda||this.surface||this.facilities.active)return false
    return this.complexes.begin(target,w,{...ComplexControl.signs(this.net,c),onCross:(entering,line)=>this.crossGate(entering,c.plan.faces.find(f=>f.line===line)?.code??this.course.line.code),
      ground:groundOf((x,z)=>terrain?.at(x,z)??null,st.ground??0),light:this.day})
  }
  /** Free-walk station area of the generic complex (p50): everything past the platform stair top. */
  area?:StationArea
  /** A platform of another line, reached down its stair in the area: Game restarts that line's course there. */
  pendingTransfer?:{face:string}
  /** The place the area last named (Game shows it briefly on entering). */
  areaPlace?:Name3
  /** May the platform stair top hand over to the free-walk area here? A generic complex that is ready, at a stop
   * where nothing else of the platform scene's upper level is needed (commerce sites, Azabudai, Toranomon,
   * Kuramae's mapped street walk and lifts); Shibuya and Kanda keep their own walks. */
  get areaReady(){
    const st=this.footStation,c=this.complexes.complex
    if(!st||!c||!this.complexes.face||handBuilt.has(st.stop.name)||c.plan.station!==st.stop.name)return false
    if(this.streetPortal||this.toraEnd||this.azabudaiEnd||entrance(st.stop.code)&&!AREA_COMMERCE.has(st.stop.name)||(st.stop.code==='E11'&&st.stop.name==='蔵前'))return false
    return this.onPlatform&&!this.shibuya&&!this.kanda&&!this.kamata&&!this.toranomon&&!this.azabudai&&!this.commerce&&!this.complexTrip&&!this.surface&&!this.facilities.active
  }
  /** At a station whose free-walk area leads to commerce sites (AREA_COMMERCE, p68/p69: 新宿), the lines whose gate opens
   * on one, in the complex's (network) order: each has a doorway off its unpaid concourse into its site, whichever line
   * the player arrived on (so the area is the same each time, p66). */
  get areaShops():string[]{
    const st=this.footStation,c=this.complexes.complex
    if(!st||!c||!AREA_COMMERCE.has(st.stop.name)||c.plan.station!==st.stop.name)return []
    return [...new Set(c.plan.faces.map(f=>f.line))].filter(l=>shopEntrance(this.net,c,l))
  }
  /** The area for this station, built once per stop (the same scene for every visit while the train stays). */
  private areaFor(start:AreaStart){
    const c=this.complexes.complex!,st=this.footStation!
    if(this.area&&this.area.complex===c){this.area.enter(start);return this.area}
    this.area?.dispose()
    const name=(code:string):Name3=>{const l=displayLine(code);return {ja:l.name,en:l.en??l.name,zh:l.name}}
    const hub=this.walker?.publicTrail[0],shops=hub?[]:this.areaShops
    const g=groundOf((x,z)=>terrain?.at(x,z)??null,st.ground??0)
    this.area=new StationArea(c,{
      signs:{...ComplexControl.areaSigns(this.net,c),code:e=>c.plan.faces.find(f=>f.line===c.exitLine.get(e.key))?.code??'G'},
      light:this.day,ground:g,
      cross:(enter,line)=>this.crossGate(enter,c.plan.faces.find(f=>f.line===line)?.code??this.course.line.code),
      street:e=>this.complexes.streetModel(e,c,q=>{const t=this.area?.plan.exitTops[q.key];return t?[t.ux,t.uz]:c.inward.get(q.key)??[1,0]}),
      station:{ja:st.stop.name,en:st.stop.en||st.stop.name,zh:st.stop.name},
      line:l=>name(c.plan.faces.find(f=>f.line===l)?.code??l),
      // p65 (issue #17): ticket machines (tickets, IC top-up: the fare ledger) outside every line's gate here.
      machine:l=>{const code=c.plan.faces.find(f=>f.line===l)?.code,line=code?this.net[code]:undefined,stop=line?.stops.find(s=>s.name===st.stop.name)
        return line&&stop&&facilitiesAt(line,stop).includes('local')?makeFareAdapter(virtualWallet,'local',line,stop):undefined},
      machineView:(kind,adapter)=>createTicketMachineView(kind,adapter,ticketLanguage()),
    },start,{passage:hub?this.complexes.originFace?.line:undefined,shops})
    if(hub)this.areaPassage=passageName(hub)
    return this.area
  }
  /** Name of the public passage the area's doorway leads to (platform scene's schematic passage). */
  areaPassage?:string
  /** Up the platform stair: hand the walker over to the area at this face's stair top, same view direction. */
  enterArea(start:AreaStart,turn=0){
    try{
      const a=this.areaFor(start)
      a.view.yaw+=turn;this.areaPlace=a.place;this.areaOpen=true
      this.preview=undefined
      return true
    }catch{this.area?.dispose();this.area=undefined;return false}
  }
  /** Down a platform stair in the area, or through the passage doorway: back to the platform scene. */
  private leaveArea(exit:AreaExit){
    const a=this.area,w=this.walker,st=this.footStation;if(!a||!w||!st)return
    if(exit.kind==='passage'&&exit.shop){
      // p68/p69: through a doorway into the commerce site its line's gate opens on (新宿: any of the five, whichever line
      // the player came in on), at the site's way in from that gate. Closed (opening hours): back at the doorway.
      const e=shopEntrance(this.net,a.complex,exit.shop)
      if(!e||this.commerce||!isSiteOpen(e.site,this.clockNow)){toast(tr('営業時間外です','Closed at this hour','目前非營業時間'),2400);a.enter({portal:exit.portal});return}
      w.upper=true;w.paid=false;w.d=w.top+commerceOffset;w.x=w.stair.x;this.rot={x:Math.PI,y:0}
      this.closeArea();this.accessScene?.update(w)
      this.commerce=new CommerceView(e.site,e.end);this.areaShopDoor=exit.portal
      return
    }
    if(exit.kind==='passage'){
      // Into the platform scene's public passage branch, outside the gates (passages.ts).
      w.upper=true;w.paid=false;w.d=w.top+8.2;w.x=w.stair.x+1.4;this.rot={x:-Math.PI/2*Math.sign(st.side||1),y:0}
      this.closeArea();this.accessScene?.update(w);return
    }
    if(exit.face!==this.complexes.face){this.pendingTransfer={face:exit.face};return}
    const t=a.plan.stairTops[exit.face],down=t?Math.atan2(-t.ux,-t.uz):0
    w.upper=true;w.paid=true;w.permit=0;w.d=w.top-.6;w.x=w.stair.x
    this.rot={x:Math.PI+(a.view.yaw-down),y:a.view.pitch}
    this.closeArea();this.accessScene?.update(w)
  }
  /** Leave the area scene (it stays built for the next visit while the player is at this stop). */
  private closeArea(){this.areaOpen=false}
  areaOpen=false
  get inArea(){return this.areaOpen&&!!this.area}
  /** QA and fast travel: what the area's walker is doing. */
  areaWalk(forward:number,across:number,turn=across){
    const a=this.area;if(!this.inArea||!a)return
    const out=a.move(forward,across,turn)
    const placed=a.tick();if(placed)this.areaPlace=placed
    if(out)this.leaveArea(out)
  }
  /** Back where the trip started (concourse or platform): same train, same walker. */
  endComplex(){this.complexes.end();if(this.walker)this.accessScene?.update(this.walker)}
  /** Arrive on another line's platform after a generic transfer walk. */
  enterComplex(face:string,stair=false){
    const st=this.sim.current
    if(this.complexes.faceIdAt(this.course,st)!==face)return false
    this.switchTo('platform');this.footStation=st;this.absent=true;this.floorTime=this.clockNow;this.schedulePoll=-1
    const near=st.side*(st.edge+.21),far=st.side<0?-st.edge-clamp(st.width||5.3,4.1,7.7)+.21:platformGap(this.course,st)-st.edge-.21
    const w=this.makeFootWalker(st,this.complexes.landing(this.course,st),near+(far-near)*.55,near,far)
    // Down this platform's stair from the station area (p50): just below its top, facing down, inside the gates.
    if(stair){w.upper=true;w.paid=true;w.d=w.top-.6;w.x=w.stair.x;this.rot={x:Math.PI,y:0};this.accessScene?.update(w)}
    return true
  }
  /** Once a frame while in the station area: name the place on entering it, load nearing exit streets. */
  tickArea(){if(!this.inArea)return;const p=this.area!.tick();if(p)this.areaPlace=p}
  surface?:StreetScene
  streetState:'idle'|'loading'|'ready'|'unavailable'='idle'
  private streetData?:StreetData
  get streetPortal(){return this.footStation&&portalAt(this.footStation.stop.code,this.course.dir)}
  private async prepareStreet(){
    if(!this.streetPortal||this.streetState==='loading'||this.streetData)return
    this.streetState='loading'
    try{
      const r=await fetch('/data/surface-transfer/kuramae.json',{signal:this.signal.signal})
      if(!r.ok)throw Error(String(r.status))
      this.streetData=await r.json();this.streetState='ready'
    }catch{if(!this.closed)this.streetState='unavailable'}
  }
  /** Explicit change from illustrative station space to a geographically referenced public walk.
   * Never switch service, mark IC as paid or move to a different station on arrival. */
  toggleStreet(){
    if(this.facilities.active)return false
    if(this.surface){
      if(!this.surface.walk.atStart)return false
      this.surface.dispose();this.surface=undefined;return true
    }
    if(!this.walker||this.walker.paid||this.walker.positionName!=='exit-top'||!this.streetPortal||!this.streetData)return false
    this.surface=new StreetScene(this.streetData,this.streetPortal);return true
  }
  readonly facilities=new FacilityControl()
  facilityAction(which:'lift'|'escalator'){
    const w=this.walker,st=this.footStation;if(this.surface||!this.onPlatform||!w||!st)return
    const was=this.facilities.active
    if(this.facilities.action(st.stop.code,st.stop.name,w,which)&&was!==this.facilities.active){this.rot={x:0,y:0};this.accessScene?.update(w)}
  }
  get onPlatform(){return this.mode==='platform'}
  private ambient=new T.HemisphereLight(0xe1edff,0x887568,1.1)
  private direct=new T.DirectionalLight(0xfff2d8,1.39)
  private lamp=new T.SpotLight(0xfff4dd,240,147,.38,.64,1.23)
  private fill=new T.SpotLight(0xe5ebff,78,46,.76,.86,1.48)
  private dots=[0,1,2,3].map(()=>new T.PointLight(0xffedce,10,12,1.75))
  private bounce=new T.PointLight(0xd4edff,6,9,1.96)
  private fog=new T.FogExp2(0x070c12,.012)
  private pmrem?:T.PMREMGenerator
  private env?:T.WebGLCubeRenderTarget
  /** One baked sky light per panorama (day, night, and the graded dusk of walk scenes): a walk scene keeps
   * pointing at its own, so going back to the train view never re-bakes the sky under an open walk scene. */
  private skyEnvs=new Map<T.Texture,T.WebGLCubeRenderTarget>()
  private localEnv?:T.WebGLCubeRenderTarget
  private reflectionAt=-1
  private shadowPlane=new T.PlaneGeometry()
  private contacts:T.Mesh[]=[]
  /** The one light every scene is drawn in: the main scene, each walk scene as it is built, and the venue
   * that lights an open walk scene (venue.ts follows it live). */
  private day:LightMode='day'
  private phaseAt=0
  private rot={x:0,y:0}
  private fov=0
  private eyeDistance=0
  get viewDistance(){return this.eyeDistance}
  private motion=new MotionSample()
  private doorwayView=new DoorwayView()
  private poseTime=0
  private reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)')
  private viewRay=new T.Vector3()
  private portals:{at:number;out:number}[]=[]
  private point=new T.Vector3()
  private focus=new T.Vector3()
  private resolution=new ResolutionPolicy()
  private closed=false
  private loaded=false
  private canvas:HTMLCanvasElement
  private offset=0
  private deck:Deck='upper'
  private seat=0
  private signal=new AbortController()
  private pov?:ReturnType<typeof bindPovPointer>
  allowPov=()=>false
  releasePov(){this.pov?.release()}
  suspendPov(){return this.pov?.suspend()??(()=>{})}
  ticketMachineAt(x:number,y:number){
    if(this.commerce)return false
    const rect=this.canvas.getBoundingClientRect()
    if(!rect.width||!rect.height)return false
    const hit=this.pov?.owns()?new T.Vector2():new T.Vector2(2*(x-rect.left)/rect.width-1,1-2*(y-rect.top)/rect.height)
    // p65: in the station area, its own machines and its own camera.
    if(this.inArea){const a=this.area!;return !a.onStreet&&a.machines.hit(a.walker,a.view.camera,hit)}
    return this.ticketBank?.hit(this.camera,hit)??false
  }
  /** The ticket machine at hand (Y): the station area's outside its gates (p65), else the platform concourse's. */
  openTicketMachine(root:HTMLElement){
    if(this.commerce)return false
    if(this.inArea)return this.area!.openMachine(root,()=>this.suspendPov())
    return this.ticketBank?.open(root,()=>this.suspendPov())??false
  }
  get ticketMachineOpen(){return !!this.ticketBank?.openNow||!!this.area?.machines.openNow}
  onDrag:()=>void=()=>{}
  constructor(canvas:HTMLCanvasElement,sim:Simulation,net:Network,mode:CameraType,feed?:{vehicles:Vehicle[],now:number}){
    super()
    this.canvas=canvas;this.snapshot=feed
    this.renderer=new T.WebGLRenderer({canvas,powerPreference:'high-performance',antialias:false,alpha:false,stencil:false})
    this.renderer.info.autoReset=false
    this.renderer.shadowMap.enabled=prefs.quality!=='low'
    this.renderer.shadowMap.type=T.PCFShadowMap
    this.renderer.toneMapping=T.NoToneMapping
    this.renderer.outputColorSpace=T.SRGBColorSpace
    this.film=new Film(this.renderer)
    this.venue=new Venue(this.film,this.kit,(outdoor,panorama)=>outdoor?this.prepareSky(panorama).texture:this.env?.texture,()=>this.day,()=>prefs.quality!=='low')
    this.sim=sim;this.course=sim.course;this.net=net;this.mode=mode;this.cursor()
    for(const [i,[at,under]] of sim.course.track.zones.entries()){
      if(i&&sim.course.track.zones[i-1][1]!==under)this.portals.push({at,out:under?-1:1})
    }
    this.city=new Skyline(this.scene,this.kit,this.course,(x,z)=>this.rivers.landscape.surface(x,z))
    this.crossings=new CrossingScenery(this.scene,this.course)
    this.rivers=new Rivers(this.course,this.kit,this.scene)
    this.corridorStreet=new StreetCorridor(this.scene,this.course,this.rivers.landscape,this.city)
    this.scene.fog=this.fog
    this.direct.castShadow=true
    this.direct.shadow.mapSize.set(2048,2048)
    Object.assign(this.direct.shadow.camera,{top:16,bottom:-16,left:-16,right:16,near:1,far:64})
    this.direct.shadow.camera.updateProjectionMatrix()
    this.direct.shadow.bias=-.00027;this.direct.shadow.normalBias=.014;this.direct.shadow.radius=4.2
    this.lamp.castShadow=true
    this.lamp.shadow.mapSize.set(1024,1024)
    this.lamp.shadow.bias=-.00026;this.lamp.shadow.normalBias=.021;this.lamp.shadow.radius=2.1
    this.scene.add(this.ambient,this.direct,this.direct.target,this.lamp,this.lamp.target,this.fill,this.fill.target,this.bounce,...this.dots)
    this.resize()
    this.attach()
  }
  async open(progress:(message:string)=>void){
    progress(tr('軌道とマテリアルを読み込み中','Loading track and materials'))
    const sim=this.sim
    await Promise.all([
      this.kit.load(v=>{if(!this.closed)progress(tr('照明とマテリアル　','Lighting and materials · ')+Math.round(v*100)+'%')},this.course.line.code==='G'),
      this.city.load(),this.rivers.load(),this.crossings.load(),this.corridorStreet.load(),preloadTrainAds(),
      document.fonts.load('700 45px "Noto Sans JP Variable"',sim.course.line.stops.map(s=>s.name).join('')+'出口停先発各駅停車方面号車優先席'),
      document.fonts.load('700 45px "Inter Variable"','1234567890 TOKYO SUBWAY'),
      document.fonts.load('600 30px "Barlow Condensed"','0123456789 ABC Ginza')
    ])
    if(this.closed)return
    progress(tr('車両・ホームを配置中','Setting up trains and platforms'))
    this.pmrem=new T.PMREMGenerator(this.renderer)
    this.env=this.pmrem.fromEquirectangular(this.kit.stationEnv)
    this.scene.environment=this.env.texture
    this.buildTrain()
    if(this.snapshot)this.traffic=new Traffic(this.scene,this.course,sim.position,this.snapshot.vehicles,this.snapshot.now)
    this.contacts=this.makeContacts()
    this.switchTo(this.mode)
    this.updateSettings()
    if(this.film.colorSpace==='HDR'&&prefs.quality!=='low')this.film.blendProbe(this.env,this.env,.5)
    const buildings=this.city.prepare(this.day)
    this.advance()
    this.locate()
    this.lights(false)
    progress(tr('光源と反射を準備中','Preparing lights and reflections'))
    try{
      await this.film.prepare(this.scene,this.camera)
    }finally{buildings?.dispose()}
    if(this.closed)return
    this.loaded=true
    this.render()
  }
  /** Contact shadows under each car of the current train. */
  private makeContacts(){
    return this.train.cars.map(()=>{
      const mesh=new T.Mesh(this.shadowPlane,this.kit.material('shadow'))
      mesh.scale.set(this.train.width*1.83,this.train.length*1.57,1)
      mesh.renderOrder=1
      this.scene.add(mesh)
      return mesh
    })
  }
  private buildTrain(){
    const sim=this.sim
    this.train=makeTrain(this.course.line.code,sim.destination,this.activeNumber??sim.plan.train?.number??'21S',this.course.line.stops,
      {calls:sim.calls.map(st=>st.stop),type:sim.service,dir:this.course.dir},this.course.line.train.code)
    this.train.setInteriorCar(this.listenerCar)
    this.scene.add(...this.train.cars)
    for(const car of this.train.cars)car.traverse(o=>{
      if(o instanceof T.Mesh){
        o.castShadow=!o.material.transparent
        o.receiveShadow=true
      }
    })
  }
  refreshLanguage(){
    this.train?.refreshLanguage()
    for(const station of this.stations.values())station.labels.refreshLanguage()
  }
  /** Printed textures and signs depend on the railway identity. Rebuild
   * only their owners, preserving the exact trip, opposite traffic, camera
   * pose, audio clock and interior selection, including while paused. */
  refreshIdentity(){
    if(!this.loaded||this.closed)return
    this.train.dispose()
    this.buildTrain()
    this.traffic?.refreshIdentity()
    for(const s of this.stations.values())s.dispose()
    this.stations.clear()
    this.core=-999
    this.reflectionAt=-1
    this.render()
  }
  gripStops(x:number,y:number){
    if(!this.loaded||this.mode!=='cab'||prefs.mascon!=='slider')return
    const {left,top,width,height}=this.canvas.getBoundingClientRect()
    const hit=new T.Vector2((x-left)*2/width-1,1-(y-top)*2/height)
    return this.train.gripStops(this.camera,hit)?.map(v=>top+(1-v)*height/2)
  }
  private attach(){
    const signal=this.signal.signal
    const c=this.canvas
    const pointers=new Map<number,[number,number]>()
    let previous=0
    this.pov=bindPovPointer(c,()=>this.allowPov()&&this.mode!=='exterior',(x,y)=>{
      this.look(-x,-y);this.onDrag()
    },signal)
    document.addEventListener('pointerlockchange',()=>pointers.clear(),{signal})
    c.addEventListener('pointerdown',e=>{
      if(this.pov?.owns())return
      // Pointer Lock and pointer capture are mutually exclusive. Keep ordinary
      // drag coordinates if the lock is denied; touch/exterior still use capture.
      if(!this.pov?.pendingOrOwned())c.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId,[e.clientX,e.clientY]);previous=0
    },{signal})
    c.addEventListener('pointermove',e=>{
      const p=pointers.get(e.pointerId)
      if(!p||this.pov?.owns())return
      const dx=e.clientX-p[0],dy=e.clientY-p[1]
      pointers.set(e.pointerId,[e.clientX,e.clientY])
      if(pointers.size===2){
        const [a,b]=[...pointers.values()]
        const dist=Math.hypot(a[0]-b[0],a[1]-b[1])
        if(previous)this.fov=clamp(this.fov-(dist-previous)*.22,-29,22)
        previous=dist
      }else{
        this.look(dx,dy)
      }
      this.onDrag()
    },{signal})
    c.addEventListener('pointerleave',e=>{if(!c.hasPointerCapture(e.pointerId))pointers.delete(e.pointerId)},{signal})
    for(const k of ['pointerup','pointercancel'] as const)c.addEventListener(k,e=>pointers.delete(e.pointerId),{signal})
    c.addEventListener('wheel',e=>{e.preventDefault();this.fov=clamp(this.fov+e.deltaY*.029,-29,22);this.onDrag()},{signal,passive:false})
    c.addEventListener('dblclick',()=>{this.reset();this.onDrag()},{signal})
  }
  /** Keep a visible pointer until mouse capture succeeds. */
  private cursor(){this.canvas.style.cursor=this.mode==='exterior'?'grab':'crosshair'}
  zoomBy(degrees:number){this.fov=clamp(this.fov+degrees,-29,22);this.onDrag()}
  look(dx:number,dy:number){
    if(this.commerce){const w=this.commerce.walk;w.look+=dx*.00435;w.pitch=clamp(w.pitch+dy*.0038,-1.18,1.18);return}
    if(this.azabudai){this.azabudai.look+=dx*.00435;this.azabudai.pitch=clamp(this.azabudai.pitch+dy*.0038,-1.18,1.18);return}
    if(this.toranomon){this.toranomon.look+=dx*.00435;this.toranomon.pitch=clamp(this.toranomon.pitch+dy*.0038,-1.18,1.18);return}
    if(this.kamata){this.kamata.look+=dx*.00435;this.kamata.pitch=clamp(this.kamata.pitch+dy*.0038,-1.18,1.18);return}
    if(this.shibuya){const v=this.shibuya.current;v.look+=dx*.00435;v.pitch=clamp(v.pitch+dy*.0038,-1.18,1.18);return}
    if(this.complexTrip){const v=this.complexTrip.current;v.look+=dx*.00435;v.pitch=clamp(v.pitch+dy*.0038,-1.18,1.18);return}
    if(this.inArea){this.area!.look(dx,dy);return}
    if(this.kanda){this.kanda.look+=dx*.00435;this.kanda.pitch=clamp(this.kanda.pitch+dy*.0038,-1.18,1.18);return}
    if(this.surface){this.surface.look+=dx*.00435;this.surface.pitch=clamp(this.surface.pitch+dy*.0038,-1.18,1.18);return}
    // All first-person views turn fully; exterior collision-aware orbit has its own limits.
    this.rot=lookAngles(this.rot,dx,dy,this.mode!=='exterior')
  }
  switchTo(mode:CameraType){
    this.doorwayView.clear()
    if(mode==='exterior')this.releasePov()
    this.mode=mode;this.cursor();this.fov=0;this.rot={x:0,y:0};this.offset=0;this.seat=0
    this.train?.setInteriorCar(this.listenerCar)
    this.sitting=false
    this.aimSide=(this.sim.stopped?this.sim.current:this.sim.target).side
  }
  private carCentre(car=this.car){return this.sim.position+this.course.halfTrain-this.train.length*(car+.5)}
  private doorIsOpen(side:number){const s=this.sim;return openAt(s.phase,s.speed,s.doors,s.current.side,side)}
  /** G is the accessible shortcut from a doorway; ordinary WASD passes the same checks. */
  getOff(z?:number){
    if(!this.riding||this.sitting||this.absent)return false
    const st=this.sim.current,t=this.train,c=this.course
    const local=z??((this.mode==='window'?t.doorPositions(this.car).at(-1)!-.08:t.passenger.z)+this.offset)
    if(Math.abs(this.sim.position-st.d)>1.25||!this.doorIsOpen(st.side)||doorAt(local,t.doorPositions(this.car),c.line.train.doorWidth)===undefined)return false
    const d=this.carCentre()-local
    if(Math.abs(d-st.d)>st.half-.3)return false
    const near=st.side*(st.edge+.21),far=st.side<0?-st.edge-clamp(st.width||5.3,4.1,7.7)+.21:platformGap(c,st)-st.edge-.21
    const yaw=this.rot.x-(this.mode==='window'?this.aimSide*1.32:0)
    const pitch=this.rot.y+(this.mode==='window'?-.04:-.089),fov=this.fov+viewSettings[this.mode]-viewSettings.platform
    this.preview=undefined;this.switchTo('platform');this.rot={x:yaw,y:pitch};this.fov=fov;this.footStation=st
    this.doorwayView.capture(this.camera,this.poseTime)
    this.facilities.reset()
    this.makeFootWalker(st,d,near,near,far)
    this.floorTime=Math.max(this.timedRun?.dep??0,this.clockNow+Math.max(0,this.sim.dwell)+4.5)+rearmSeconds;this.schedulePoll=-1
    return true
  }
  private makeFootWalker(st:Platform,d:number,x:number,near:number,far:number){
    const c=this.course
    const site=streetViewpoint(st.stop.name),mapped=site&&entranceSurvey(st.stop)?.exits.find(e=>e.node===site.node)
    this.entrance=site&&mapped?{site,x:mapped.xy[0],z:mapped.xy[1]}:undefined
    const face=this.kandaFace;if(face)this.kandaD=landingD(c,st,face)
    const sface=this.shibuyaFace;if(sface)this.shibuyaD=shibuyaLanding(c,st,sface)
    this.fares.open=false
    // A commerce public-passage branch and the Toranomon passage both take the stair's side branch.
    const w=this.walker=new Walker(d,x,{minD:st.d-st.half+.4,maxD:st.d+st.half-.4,minX:Math.min(near,far),maxX:Math.max(near,far)},stationStairSpec(c,st),this.toraEnd||entrance(st.stop.code)?undefined:passageStart(st.stop.name,baseCode(c.line.code)))
    this.accessScene?.dispose();this.accessScene=new AccessScene(c,this.kit,this.scene,w,st.stop,this.day,st);this.accessScene.update(w)
    this.area?.dispose();this.area=undefined;this.areaOpen=false
    w.onCross=enter=>this.crossGate(enter);this.ticketBank?.dispose();this.ticketBank=new TicketBank(this.scene,c,st,w)
    void this.prepareStreet();void this.complexes.prepare(this.net,c,st);return w
  }
  /** Enter only the destination's public stair landing after walking its full street approach.
   * Never spawn the player on a train or past a gate. */
  enterLanding(portal:StreetEnd){
    const st=this.sim.current
    if(portalAt(st.stop.code,this.course.dir)!==portal)return false
    this.switchTo('platform');this.footStation=st;this.absent=true;this.floorTime=this.clockNow;this.schedulePoll=-1
    const near=st.side*(st.edge+.21),far=st.side<0?-st.edge-clamp(st.width||5.3,4.1,7.7)+.21:platformGap(this.course,st)-st.edge-.21
    const w=this.makeFootWalker(st,st.d,near,near,far)
    w.upper=true;w.paid=false;w.d=w.top+endOfExit;w.x=w.stair.x;this.rot.x=Math.PI
    return true
  }
  get adjoiningPortal(){const walk=this.surface?.walk;return walk?.atEnd?streetPortals[walk.start].target:undefined}
  /** Move in camera space, not relative to the moving body of the train. */
  /** `run` scales the walk itself; where A/D turn the view along a fixed route, the turn keeps its speed. */
  walkPlatform(forward:number,across:number,run=1){
    const turn=across
    forward*=run;across*=run
    if(this.commerce){if(this.ridingPublicLift)return false;this.commerce.walk.clock=this.clockNow;this.commerce.walk.move(forward,across);return false}
    if(this.azabudai){this.azabudai.move(forward,across);return false}
    if(this.toranomon){this.toranomon.walk.move(forward);this.toranomon.look-=turn*.48;return false}
    if(this.kamata){this.kamata.walk.move(forward);this.kamata.look-=turn*.48;return false}
    if(this.shibuya){this.shibuya.move(forward);this.shibuya.current.look-=turn*.48;return false}
    if(this.complexTrip){this.complexTrip.move(forward);this.complexTrip.current.look-=turn*.48;return false}
    if(this.inArea){this.areaWalk(forward,across,turn);return false}
    if(this.kanda){this.kanda.walk.move(forward);this.kanda.look-=turn*.48;return false}
    if(this.surface){this.surface.walk.move(forward);this.surface.look-=turn*.48;return false}
    const w=this.walker,st=this.footStation
    if(!this.onPlatform||!w||!st)return false
    // Benches, columns, vending machines and sign stands as the station drew them (the list
    // fills as the station finishes building; a rebuilt station brings a new list).
    w.solids=this.stations.get(st.index)?.placement.solids??w.solids
    const yaw=this.rot.x,along=forward*Math.cos(yaw)+across*Math.sin(yaw),lat=across*Math.cos(yaw)-forward*Math.sin(yaw)
    if(this.facilities.active){this.facilities.active.move(along,lat);return false}
    const nextX=w.x+lat
    if(this.azabudaiEntrance&&lat>0&&nextX>=w.stair.x+.96&&this.beginAzabudai())return false
    if(this.commerceEntrance&&lat>0&&nextX>=w.stair.x+.96&&this.beginCommerce())return false
    const wasU=w.upper?w.u:-Infinity
    w.move(along,lat);this.accessScene?.update(w)
    // At the top of the platform stair the station area takes over (the free-walk concourse, p50).
    if(w.upper&&w.paid&&!w.inPassage&&w.u>=0&&wasU<0&&this.areaReady&&this.complexes.face&&this.enterArea({face:this.complexes.face},this.rot.x))return false
    // Back from the public passage into the unpaid concourse: the area again, at its passage doorway.
    if(w.upper&&!w.paid&&!w.inPassage&&this.area&&this.areaReady){const own='shop:'+this.complexes.originFace?.line,d=this.area.plan.portals.find(p=>p.to<0&&(p.toLine==='passage'||p.toLine===own));if(d&&w.u>flight.gate+1&&this.enterArea({portal:d.id}))return false}
    // p68: on the unpaid concourse of a station whose area leads to a commerce site (arrived from the site): the area.
    if(w.upper&&!w.paid&&!w.inPassage&&!this.area&&this.areaShops.length&&w.u>flight.gate+1&&this.areaDoor())return false
    if(!w.upper&&lat*st.side<0&&nextX*st.side<=st.edge+.21)return this.getOn()
    return false
  }
  /** QA spawn driver (src/dev/qa-runner.ts, dev server only): walkPlatform with the step given along
   * the track (+d) and across it instead of relative to the camera. Same collision, gates and entrances. */
  walkPlatformAxis(along:number,lat:number){const y=this.rot.x;return this.walkPlatform(along*Math.cos(y)-lat*Math.sin(y),along*Math.sin(y)+lat*Math.cos(y))}
  /** QA spawn driver: turn the platform camera (0 looks along +d, up the platform toward its stair). */
  facePlatform(yaw:number){if(this.onPlatform)this.rot={x:yaw,y:0}}
  /** Can the platform walker board here and now, and if not, what is missing (station-access/boarding.ts;
   * the HUD hint and the G-key notice read it). Undefined away from the platform scene. */
  get boarding():BoardingState|undefined{
    const w=this.walker,st=this.footStation,t=this.train,s=this.sim
    if(!this.onPlatform||!w||!st||!t||this.inArea||this.azabudai||this.kamata||this.toranomon||this.facilities.active)return
    if(this.absent)return {why:'no-train',along:0,toEdge:0,inFront:false}
    return boardingState({walker:w,platform:st,
      sim:{currentIndex:s.current.index,position:s.position,phase:s.phase,speed:s.speed,doors:s.doors,currentSide:s.current.side,dwell:s.dwell},
      train:{halfTrain:this.course.halfTrain,carLength:t.length,cars:t.cars.length,doorPositions:i=>t.doorPositions(i),doorWidth:this.course.line.train.doorWidth}})
  }
  getOn(){
    const w=this.walker,st=this.footStation,t=this.train
    if(this.azabudai||this.kamata||this.toranomon||this.facilities.active||this.absent||!this.onPlatform||!w||!st)return false
    if(this.boarding?.why!=='ok')return false
    const i=Math.floor((this.sim.position+this.course.halfTrain-w.d)/t.length)
    const z=this.carCentre(i)-w.d
    const yaw=this.rot.x,pitch=this.rot.y+.089,fov=this.fov+viewSettings.platform-viewSettings.passenger
    this.ticketBank?.dispose();this.ticketBank=undefined;this.footStation=undefined;this.walker=undefined;this.accessScene?.dispose();this.accessScene=undefined
    this.area?.dispose();this.area=undefined;this.areaOpen=false
    this.enterCar(i);this.switchTo('passenger');this.offset=z-t.passenger.z;this.seat=st.side*(t.width/2-.14)-t.passenger.x
    this.rot={x:yaw,y:pitch};this.fov=fov
    this.doorwayView.capture(this.camera,this.poseTime)
    return true
  }
  /** Make `index` the visible, audible car without touching the walking position. */
  private enterCar(index:number){
    if(this.car!==index)this.deck='upper'
    this.car=clamp(index,0,this.train.cars.length-1)
    this.train.setInteriorCar(this.car)
    this.train.cars[this.car].traverse(o=>{
      if(o instanceof T.Mesh){o.castShadow=!o.material.transparent;o.receiveShadow=true}
    })
  }
  passengerChoice(index:number,sitting:boolean){
    const from=this.sitAt
    this.enterCar(index)
    if(this.mode==='window'&&sitting)this.switchTo('passenger')
    this.offset=0;this.seat=0;this.rot={x:0,y:0}
    // Carrying a seat to another car keeps the same side, near the middle of the car.
    if(sitting){this.sitting=false;this.sitAt=null;this.sitDown(from?.side??1,0)}
    else{this.sitting=false;this.sitAt=null}
  }
  /** Seats of the current car. The trailing cab car is built turned around. */
  private seatsHere(){
    if(this.train.green(this.car))return layout.rows.flatMap(z=>[-1,1].map(side=>({side,z})))
    const flip=this.car===this.train.cars.length-1
    return this.train.seats.map(s=>flip?{side:-s.side,z:-s.z}:s)
  }
  /** Names of train patterns alone do not provide a seat map. Until a validated inventory exists,
   * proxy reserved stock permits standing/walking but not claiming a fictitious place. */
  private seatPermitted(seat:{side:number;z:number}){
    const s=this.sim,type=s.service,run=this.timedRun?.id??s.plan.train?.id??s.plan.service?.id??'scenario'
    const designated=['reserved','limited'].includes(s.plan.service?.id??'')||['S-TRAIN','THライナー'].includes(type)||(s.course.line.code==='C'&&type==='特急')
    const carClass=designated?'reserved':'commuter';const id=[this.car+1,this.deck,seat.side,seat.z].join(':')
    return virtualWallet.canSit({run,line:s.course.line.code,position:s.course.chainage(s.position),carClass,seat:id,occupied:false})
  }
  /** Sit on the seat nearest to `z`, preferring `side`. */
  private sitDown(side:number,z:number){
    const here=this.seatsHere()
    const pick=(list:{side:number;z:number}[])=>list.reduce<{side:number;z:number}|null>(
      (best,s)=>!best||Math.abs(s.z-z)<Math.abs(best.z-z)?s:best,null)
    const seat=pick(here.filter(s=>s.side===side))??pick(here)
    if(!seat||!this.seatPermitted(seat))return false
    this.sitAt=seat;this.sitting=true;this.offset=0;this.seat=0
    return true
  }
  /** Sit where the player stands, on the side they are looking at. */
  sit(){
    if(!this.riding)return false
    const t=this.train
    const base=this.mode==='window'?t.doorPositions(this.car).at(-1)!-.08:t.passenger.z
    const yaw=this.rot.x-(this.mode==='window'?this.aimSide*1.32:0)
    // A positive yaw turns towards -x, so looking right (yaw < 0) means the right-hand bench.
    const side=Math.sin(yaw)<0?1:-1
    const z=base+this.offset
    if(t.green(this.car)&&Math.abs(z)>layout.inner)return false
    if(this.mode==='window')this.switchTo('passenger')
    const ok=this.sitDown(side,z)
    if(ok)this.rot={x:0,y:0}
    return ok
  }
  stand(){
    const z=this.sitAt?.z
    this.sitting=false;this.sitAt=null;this.seat=0
    this.offset=this.train.green(this.car)&&z!==undefined?z-this.train.passenger.z:0
  }
  /** Move along the bench to the next seat; `step` is +1 towards the viewer's right. */
  shiftSeat(step:number){
    if(!this.sitting||!this.sitAt)return false
    const dir=-this.sitAt.side*step
    const row=this.seatsHere().filter(s=>s.side===this.sitAt!.side).sort((a,b)=>a.z-b.z)
    const i=row.findIndex(s=>Math.abs(s.z-this.sitAt!.z)<1e-6)
    const next=row[i+Math.sign(dir)]
    if(!next||!this.seatPermitted(next))return false
    this.sitAt=next
    return true
  }
  /** Walkable range along one car. Cab ends stay closed; the other ends are doorways. */
  private reach(car:number){
    const len=this.train.length,last=this.train.cars.length-1
    return {lo:car===0?-len/2+2.9:-len/2+.9,hi:car===last?len/2-2.92:len/2-.9}
  }
  /** Returns true when the player stepped through a gangway into a neighbouring car. */
  walk(forward:number,across:number):boolean{
    if(!this.riding||this.sitting)return false
    const t=this.train,last=t.cars.length-1
    const base=this.mode==='window'?t.doorPositions(this.car).at(-1)!-.08:t.passenger.z
    const yaw=this.rot.x-(this.mode==='window'?this.aimSide*1.32:0)
    const deltaX=across*Math.cos(yaw)+forward*Math.sin(yaw)
    let z=base+this.offset+forward*Math.cos(yaw)-across*Math.sin(yaw)
    const originX=this.mode==='window'?.12*this.aimSide:t.passenger.x
    const side=this.sim.current.side,door=doorAt(z,t.doorPositions(this.car),this.course.line.train.doorWidth)
    const allowed=door!==undefined&&this.doorIsOpen(side)
    // The original aisle clamp never reached the door sill. Only open door bays extend it.
    const cap=t.width/2-.13,desired=originX+this.seat+deltaX
    if(allowed&&deltaX*side>0&&desired*side>=cap)return this.getOff(z)
    if(Math.abs(originX+this.seat)>.65&&!allowed){z=base+this.offset}
    this.seat=clamp(desired,allowed&&side===-1?-cap:-.56,allowed&&side===1?cap:.58)-originX
    const x=originX+this.seat
    if(t.green(this.car)){
      const previousZ=base+this.offset
      this.deck=stairChoice(this.deck,previousZ,x)
      if(Math.abs(z)>layout.inner&&Math.abs(z)<layout.outer){
        // Lane choice persists once off the vestibule; crossing floors mid-stair is impossible.
        this.seat=(this.deck==='upper'?1:-1)*Math.max(.25,Math.abs(this.seat))
      }else if(Math.abs(z)<=layout.inner)this.seat=clamp(this.seat,-.20,.20)
    }
    const doorway=Math.abs(x)<.27
    let {lo,hi}=this.reach(this.car)
    let moved=false
    if(doorway&&z<lo&&this.car>0){
      this.enterCar(this.car-1);hi=this.reach(this.car).hi;z=hi-.6;moved=true
    }else if(doorway&&z>hi&&this.car<last){
      this.enterCar(this.car+1);lo=this.reach(this.car).lo;z=lo+.6;moved=true
    }else z=clamp(z,lo,hi)
    this.offset=z-base
    return moved
  }
  reset(){
    this.fov=0;this.rot={x:0,y:0};this.offset=0;this.seat=0
  }
  resize(w?:number,h?:number){
    if(!w||!h){w=this.canvas.clientWidth||window.innerWidth;h=this.canvas.clientHeight||window.innerHeight}
    const quality=prefs.quality
    const ratio=Math.min(quality==='high'?2:quality==='low'?1:1.55,devicePixelRatio||1)
    const cap=quality==='high'?4200000:quality==='low'?960000:2500000
    const m=this.resolution.scale*Math.min(ratio,Math.sqrt(cap/(w*h)))
    const width=Math.round(w*m),height=Math.round(h*m)
    this.renderer.setSize(width,height,false);this.film.resize(width,height,quality!=='low',quality==='low'?0:4)
    this.camera.aspect=w/h;this.camera.updateProjectionMatrix()
  }
  updateSettings(){
    this.day=lightingMode(prefs.light)
    if(this.env&&this.course.track.zones.some(([,tunnel])=>!tunnel))this.prepareSky(this.day==='day'?this.kit.sky:this.kit.darkSky)
    this.reflectionAt=-1
    void prepareLighting(prefs.quality)
    configureLighting(prefs.quality,this.kit,this.renderer,this.direct,this.lamp)
    this.resolution.reset()
    this.resize()
  }
  private advance(){
    const c=this.course,st=this.footStation,d=st?.d??this.sim.position,key=Math.floor(d/len)
    const back=Math.ceil((c.halfTrain+105)/len),front=Math.ceil((c.halfTrain+330)/len)
    let lo=key-back,hi=key+front
    if(st?.outside){
      // From an open-air platform the line is in sight far beyond the riding window, and its trains
      // are staged and leave out there (platform-service/stage.ts): lay the track that far.
      const a=approachFor(c,st),far=a.distance+c.halfTrain,ahead=st.half+platformSight(c,st)+2*c.halfTrain
      lo=Math.min(lo,Math.floor((st.d-(a.from<0?far:st.half+c.halfTrain))/len))
      hi=Math.max(hi,Math.floor((st.d+(a.from>0?Math.max(far,ahead):ahead))/len))
      lo=Math.max(lo,Math.floor(-COURSE_REACH/len));hi=Math.min(hi,Math.floor((c.length+COURSE_REACH)/len))
    }
    const section=(i:number)=>{const b=trackSection(c,this.kit,i*len,(i+1)*len);this.track.set(i,b);this.scene.add(b.group)}
    const span=lo+':'+hi
    if(key!==this.core||span!==this.trackSpan){
      this.core=key;this.trackSpan=span
      for(const [i,b] of this.track)if(i<lo||i>hi){b.dispose();this.track.delete(i)}
      for(let i=key-back;i<=key+front;i++)if(!this.track.has(i))section(i)
      this.trackside.update(c,this.kit,this.scene,d,prefs.quality)
      for(const [i,b] of this.stations)if(b.st.d<d-340||b.st.d>d+740){b.dispose();this.stations.delete(i);this.boardPoll.delete(i)}
      for(const s of c.stations)if(s.d>=d-290&&s.d<d+680&&!this.stations.has(s.index)){
        const run=s.index>=this.sim.calls[0].index&&s.index<=this.sim.final.index?
          {type:this.sim.service,destination:this.sim.final.stop,pass:!this.sim.calls.includes(s)}:undefined
        const station=new Station(c,this.kit,s,this.net,this.scene,this.renderer,run,(x,z)=>this.rivers.landscape.surface(x,z))
        this.stations.set(s.index,station)
      }
    }
    // The far sections a few per frame, nearest first.
    for(let k=0,left=3;left>0&&(key-k>=lo||key+k<=hi);k++)for(const i of [key-k,key+k])if(left>0&&i>=lo&&i<=hi&&!this.track.has(i)){section(i);left--}
    let budget=this.sim.elapsed>=this.nextPreparation
    for(const s of this.stations.values()){
      if(s.pending){
        const immediate=!this.loaded||s.st.d-d<435
        if(budget||immediate){
          s.prepare(immediate)
          // Space the canvas uploads out along the approach. The near-field
          // deadline still forces a complete platform even after a jump.
          this.nextPreparation=this.sim.elapsed+.04
          budget=false
        }
      }
      if(!s.pending){
        const at=!this.absent&&s.st.index===this.sim.current.index&&Math.abs(this.sim.position-s.st.d)<1.3
        s.update(at?this.sim.doors:0)
        const tick=Math.floor(this.clockNow)
        if(this.boardPoll.get(s.st.index)!==tick){
          this.boardPoll.set(s.st.index,tick)
          const warn=!this.absent&&(this.sim.passing?.index===s.st.index?'passing':at&&this.sim.final===s.st?'terminus':undefined)
          s.labels.updateBoard(this.boardAt(s.st),this.clockNow,warn||undefined)
        }
      }
    }
    this.city.update(d,this.day,this.preview)
    this.rivers.update(d,this.sim.elapsed,this.day,this.preview)
    this.corridorStreet.update(d,prefs.quality,this.day,this.preview)
  }
  /** Place one consist's cars and contact shadows on the track from its simulation. */
  private poseConsist(t:Train,contacts:T.Mesh[],sim:Simulation,visible:boolean){
    const c=this.course,front=sim.position+c.halfTrain
    const moving=Math.min(1,sim.speed*.12),time=sim.elapsed
    const strength=prefs.shake?moving:0
    for(let i=0;i<t.cars.length;i++){
      const car=t.cars[i],pos=front-t.length*(i+.5),p=c.coach(pos)
      car.visible=visible;contacts[i].visible=visible
      const yaw=p.yaw
      const sway=strength*(Math.sin((time+i*.3)*4.7)*.003+Math.sin(pos*.59)*.0019+Math.sin(pos*.32)*.0015)
      const cant=clamp(c.curvature(pos)*sim.speed**2*.014,-.036,.036)
      car.position.set(p.x,p.y+Math.cos(pos*3.87)*strength*.0017,p.z)
      car.rotation.set(p.pitch+strength*Math.sin(time*3.8)*.0008,yaw,sway-cant,'YXZ')
      const contact=contacts[i]
      contact.position.copy(car.position);contact.position.y+=.034
      contact.rotation.set(p.pitch-PI/2,yaw,0,'YXZ')
    }
    t.update(sim.velocity,sim.notch,sim.left,sim.right,time,sim.stopped?sim.current.stop.name:sim.target.stop.name,sim.stopped,sim.lineSpeed)
  }
  private locate(now=performance.now()){
    this.poseTime=now
    const sim=this.sim,c=this.course,d=sim.position,t=this.train
    const front=d+c.halfTrain
    this.poseConsist(t,this.contacts,sim,!this.absent)
    for(const [g,model] of this.ghosts)this.poseConsist(model.train,model.contacts,g,true)
    updateTrainVisionLcd(t,sim,this.riding?t.carNumber(this.car):undefined,this.net)
    const a=t.cars[this.listenerCar]
    const camera=this.camera,mode=this.mode
    const small=Math.max(0,1.28-camera.aspect)
    camera.fov=cameraFov(viewSettings[mode]+this.fov,camera.aspect)
    camera.updateProjectionMatrix()
    const face=sim.stopped?sim.current.side:mix(sim.current.side,sim.target.side,smoothstep(.24,.76,sim.progress))
    const turn=this.rot.x
    const tilt=this.rot.y
    if(mode==='platform'&&this.walker){
      const {d:along,x:lat,height}=this.walker,h=height+1.55
      this.eyeDistance=along
      const e=c.place(along,lat,h),frame=c.frame(along)
      this.point.set(e.x,e.y,e.z);camera.position.copy(this.point)
      camera.rotation.set(this.rot.y,frame.yaw+this.rot.x,0,'YXZ')
      if(this.preview&&!this.verifiableEntrance)this.preview=undefined
      const preview=this.preview
      if(preview){
        camera.position.set(preview.x,preview.eye,preview.z)
        camera.rotation.set(.09+this.rot.y-preview.startPitch,preview.yaw+this.rot.x-preview.startYaw,0,'YXZ')
      }
    }else if(mode==='exterior'){
      const {x:delta,d:pd,height}=exterior(c,front,face,turn,tilt,small)
      this.eyeDistance=pd
      const p=c.place(pd,delta,height)
      this.point.set(p.x,p.y,p.z)
      const a=c.place(front-1.62,delta*.24,t.height*.5+tilt*.9)
      this.focus.set(a.x,a.y,a.z)
      camera.position.copy(this.point);camera.up.copy(worldUp);camera.lookAt(this.focus)
    }else{
      let yaw=0,pitch=0
      if(mode==='cab'){this.point.copy(t.cab);pitch=-.127}
      if(mode==='front'){this.point.set(0,t.floor+1.36,-t.length/2-.22);pitch=-.046}
      if(mode==='passenger'){
        this.point.copy(t.passenger);pitch=-.089
        if(this.sitting){
          const q=this.sitAt!
          this.point.set(q.side*(t.width/2-.432),t.floor+1.13,q.z)
          yaw=q.side*1.16;pitch=-.012
        }
      }
      if(mode==='window'){this.point.set(.12*this.aimSide,t.floor+1.4,t.doorPositions(this.car).at(-1)!-.08);yaw=-this.aimSide*1.32;pitch=-.04}
      if(this.riding){{const r=this.reach(this.car);this.point.z=clamp(this.point.z+this.offset,r.lo,r.hi)};this.point.x+=this.seat
        if(t.green(this.car)){
          if(this.sitting&&this.sitAt){this.point.x=this.sitAt.side*.57;this.point.z=this.sitAt.z;yaw=0}
          const flat=t.floor,walking=deckFloor(this.point.z,this.deck,flat)
          this.point.y=walking+(this.sitting?1.12:1.50)
        }
      }
      this.eyeDistance=front-(this.listenerCar+.5)*t.length-this.point.z
      camera.position.copy(this.point).applyQuaternion(a.quaternion).add(a.position)
      camera.quaternion.copy(a.quaternion)
      camera.rotateY(yaw+turn)
      camera.rotateX(clamp(pitch+tilt-.0015*sim.accel,-1.46,1.46))
    }
    this.doorwayView.apply(camera,now)
    this.view=this.eyeDistance
  }
  // Bake the already-loaded outdoor sky once per light preset, during setup.
  // Match the 256px station-probe face size and mip/roughness scale. The
  // background still uses the untouched full-resolution panorama.
  private prepareSky(map:T.Texture){
    const ready=this.skyEnvs.get(map);if(ready)return ready
    const cube=new T.WebGLCubeRenderTarget(this.env!.width,{depthBuffer:false})
    try{
      cube.fromEquirectangularTexture(this.renderer,map)
      const baked=this.pmrem!.fromCubemap(cube.texture) as unknown as T.WebGLCubeRenderTarget
      this.skyEnvs.set(map,baked)
      return baked
    }finally{cube.dispose()}
  }
  private lights(probes=true){
    const sim=this.sim,c=this.course,head=sim.position+c.halfTrain
    const camd=this.eyeDistance
    const s=c.nearest(camd),pt=c.frame(camd)
    const underground=c.tunnel(camd)
    const station=1-smoothstep(s.half-2,s.half+19,Math.abs(camd-s.d))
    const light=this.day,nightTime=light==='night',twilight=light==='dusk'
    const sun=nightTime?.028:twilight?.42:1
    // Camera-relative grading also follows a rear passenger still in the
    // tunnel when the cab has already emerged. The sky can be visible long
    // before direct sun reaches the current eye position.
    let outside=underground?0:1,sky=outside
    for(const gate of this.portals){
      const ray=(camd-gate.at)*gate.out
      if(Math.abs(ray)<28)outside=smoothstep(-19,17,ray)
      if(underground&&ray<=1)sky=Math.max(sky,smoothstep(-210,-42,ray))
    }
    if(this.preview){outside=1;sky=1}
    const skyMap=light==='day'?this.kit.sky:this.kit.darkSky
    this.scene.background=sky>0?skyMap:dark
    this.scene.backgroundIntensity=(nightTime?.022:twilight?.72:.64)*sky
    this.scene.backgroundBlurriness=0
    const reflected=reflectedLight(outside,station,light)
    const base=reflected.sky?this.prepareSky(skyMap):this.env!
    this.scene.environment=base.texture
    this.scene.environmentRotation.y=reflected.sky?0:pt.yaw+PI*.25
    this.train.setReflection(reflected.fittings,reflected.cabinReturn)

    const exteriorLight=outside*sun
    this.scene.environmentIntensity=reflected.power
    this.ambient.intensity=.091+.58*station+.99*exteriorLight
    this.direct.position.set(pt.x-12,pt.y+22,pt.z-12)
    this.direct.target.position.set(pt.x,pt.y,pt.z)
    this.direct.intensity=.05+1.42*station+2.46*exteriorLight
    this.direct.color.set(0xf2f8ff).lerp(twilight?sunset:nightTime?moonlit:sunlit,outside)
    const luminaire=(light:T.SpotLight,start:number,end:number,sy:number,ey:number)=>{
      const a=c.frame(start),b=c.frame(end)
      light.position.set(a.x,a.y+sy,a.z);light.target.position.set(b.x,b.y+ey,b.z)
    }
    luminaire(this.lamp,head+.33,head+29,2.6,1.35)
    luminaire(this.fill,head+.53,head+12,1.37,.67)
    this.lamp.intensity=mix(132-74*station,nightTime?124:8,outside)
    this.fill.intensity=mix(63-26*station,nightTime?51:4,outside)
    // Recycle a fitting only where its falloff is zero on BOTH ends.
    const m=Math.floor((camd-1.25)/7.5)
    for(let i=0;i<this.dots.length;i++){
      const light=this.dots[i],n=m+i-1
      const dist=n*7.5+1.25
      const at=c.nearest(dist)
      const inStation=Math.abs(at.d-dist)<at.half
      const side=n%2===0?-1:1
      const x=inStation?(n%2===0?at.side*2.16:-at.side*1.18):side*(isTube(c,dist)?1.94:side>0?gapAt(c,dist)+1.93:1.94)
      const pos=c.place(dist,x,inStation?3.98:2.55)
      light.color.set(inStation?n%2?0xecf5ff:0xffedcb:0xbbd5ff)
      light.position.set(pos.x,pos.y,pos.z)
      light.intensity=(inStation?17.8:3.1)*(c.tunnel(dist)?1:.42)*(1-smoothstep(9,15,Math.abs(dist-camd)))
    }
    const centre=this.train.cars[this.listenerCar].position
    this.bounce.position.copy(centre).y+=this.train.floor+1.82
    this.bounce.intensity=.92+.84*station
    this.fog.color.copy(dark).lerp(inside,station*.65).lerp(nightTime?night:twilight?dusk:skyBlue,outside)
    this.fog.density=mix(.0175-.0057*station,nightTime?.0045:.00116,outside)
    this.film.exposure=mix(.94-.17*station,nightTime?1.01:twilight?.81:.57,outside)
    if(probes&&station>.02&&prefs.quality!=='low'&&this.film.colorSpace==='HDR'){
      if(this.reflectionAt!==s.index)this.captureEnvironment(s.index,s.d)
      if(this.localEnv){
        const blend=smoothstep(.02,.96,station)
        this.scene.environment=this.film.blendProbe(base,this.localEnv,blend,this.scene.environmentRotation.y)
        this.scene.environmentRotation.y=0
        this.scene.environmentIntensity=mix(this.scene.environmentIntensity,.16+.52*station,blend)
      }
    }
  }
  /** A train-free radiance probe so the actual lights and coloured walls of a
   * station are present in the polished paint, steel and cab windows. */
  private captureEnvironment(index:number,d:number){
    const at=this.course.frame(d)
    const target=new T.WebGLCubeRenderTarget(256,{type:T.HalfFloatType})
    const camera=new T.CubeCamera(.2,94,target)
    camera.position.set(at.x,at.y+2.22,at.z)
    const objects=[...this.train.cars,...this.contacts,...[...this.ghosts.values()].flatMap(g=>[...g.train.cars,...g.contacts]),...(this.traffic?.cars??[])]
    const flags=objects.map(o=>o.visible)
    objects.forEach(o=>o.visible=false)
    // Zero power, not visibility. Removing a lamp changes the compiled
    // shader's light count and can force a synchronous driver compilation
    // in the very first reflection face as the train enters each station.
    const localLights=[this.bounce,this.fill,this.lamp,...(this.traffic?[this.traffic.light]:[])]
    const power=localLights.map(light=>light.intensity)
    for(const light of localLights)light.intensity=0
    const shadows=this.renderer.shadowMap.autoUpdate
    this.renderer.shadowMap.autoUpdate=false
    this.renderer.shadowMap.needsUpdate=true
    try{
      camera.update(this.renderer,this.scene)
      // Consecutive station probes have the same format and resolution.
      this.localEnv=this.pmrem!.fromCubemap(target.texture,this.localEnv)
      this.reflectionAt=index
    }finally{
      this.renderer.shadowMap.autoUpdate=shadows
      objects.forEach((o,i)=>o.visible=flags[i])
      localLights.forEach((light,i)=>light.intensity=power[i])
      target.dispose()
    }
  }
  render(now=performance.now()){
    if(!this.loaded||this.closed)return
    if(prefs.quality==='auto'&&this.resolution.sample(now))this.resize()
    // 東京の時刻 follows the clock: dusk and night come while the game is open, to every scene at once.
    if(prefs.light==='real'&&Math.abs(now-this.phaseAt)>20000){this.phaseAt=now;if(lightingMode(prefs.light)!==this.day)this.updateSettings()}
    if(this.commerce&&this.onPlatform){this.commerce.render(this.venue.painter,this.camera.aspect);return}
    if(this.azabudai&&this.onPlatform){this.azabudai.render(this.venue.painter,this.camera.aspect);return}
    if(this.toranomon&&this.onPlatform){this.toranomon.render(this.venue.painter,this.camera.aspect);return}
    if(this.kamata&&this.onPlatform){this.kamata.render(this.venue.painter,this.camera.aspect);return}
    if(this.shibuya&&this.onPlatform){this.shibuya.current.render(this.venue.painter,this.camera.aspect);return}
    if(this.complexTrip&&this.onPlatform){this.complexTrip.current.render(this.venue.painter,this.camera.aspect);return}
    if(this.inArea&&this.onPlatform){this.area!.render(this.venue.painter,this.camera.aspect);return}
    if(this.kanda&&this.onPlatform){this.kanda.render(this.venue.painter,this.camera.aspect);return}
    if(this.surface&&this.onPlatform){this.surface.render(this.venue.painter,this.camera.aspect);return}
    if(this.onPlatform&&this.facilities.active&&this.facilities.view){this.facilities.view.render(this.facilities.active,this.venue.painter,this.camera.aspect,this.rot.x,this.rot.y);return}
    this.advance();this.locate(now);this.lights()
    // Opposite traffic is judged from the camera, not from the own train (which may be far away
    // while the player walks a platform), and runs on the service clock: a simulation's own
    // clock stops at a terminus and restarts from the service clock at every new run.
    this.traffic?.update(this.eyeDistance,this.clockNow-this.clockStart)
    this.crossings.update(this.sim.position,this.sim.elapsed,this.traffic?.consistCentres())
    const ray=this.camera.getWorldDirection(this.viewRay),pos=this.camera.position
    const blur=this.motion.update(now,this.mode,{x:pos.x,y:pos.y,z:pos.z,dx:ray.x,dy:ray.y,dz:ray.z},prefs.povBlur&&!this.reducedMotion.matches)
    this.film.render(this.scene,this.camera,blur)

  }
  dispose(){
    this.ticketBank?.dispose();this.ticketBank=undefined
    if(this.closed)return
    this.commerce?.dispose();this.kamata?.dispose();this.toranomon?.dispose();this.azabudai?.dispose();this.kanda?.dispose();this.shibuya?.dispose();this.complexes.dispose();this.area?.dispose();this.area=undefined;this.closed=true;this.facilities.reset();this.signal.abort();this.surface?.dispose();this.accessScene?.dispose()
    for(const b of this.track.values())b.dispose()
    this.trackside.dispose()
    for(const b of this.stations.values())b.dispose()
    this.track.clear();this.stations.clear()
    this.corridorStreet.dispose();this.crossings.dispose();this.city.dispose();this.rivers.dispose();this.traffic?.dispose();this.train?.dispose();for(const g of this.ghosts.values())g.train.dispose();this.ghosts.clear();this.env?.dispose();for(const t of this.skyEnvs.values())t.dispose();this.skyEnvs.clear();this.pmrem?.dispose()
    this.direct.shadow.dispose();this.lamp.shadow.dispose()
    this.localEnv?.dispose();this.shadowPlane.dispose()
    this.kit.dispose();this.venue.dispose();this.film.dispose();this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.scene.clear()
  }
}
