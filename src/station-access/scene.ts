import {isMusashiKosugiEastJR} from './geometry.ts'
import {tracksFor} from './tracks.ts'
import {publicEnd,ends} from '../azabudai/walk.ts'
import {entrance} from '../commerce/registry.ts'
import {operatorSignStyle} from '../wayfinding/sign-system.ts'
import {visualProfile} from '../station-realism/visual-profile.ts'
import {ginzaGate} from '../station-realism/gate-architecture.ts'
import * as T from 'three'
import type {Course} from '../course.ts'
import {Batch} from '../scene/geometry.ts'
import {canvasMap,type Surfaces} from '../scene/materials.ts'
import {endOfExit,flight,type Walker} from './walker.ts'
import {portalAt} from '../surface-transfer/corridor.ts'
import {paintSign,specKey,type SignSpec} from '../wayfinding/paint.ts'
import {signSizes} from '../wayfinding/sign-system.ts'
import {gateEnterSign,gateExitSign,platformSign,stairEndSign,transferSign} from '../wayfinding/station-signs.ts'

import {drawPassage} from './passage-view.ts'
import type {Platform} from '../course.ts'
import {provisionalHouse} from './exit-street.ts'
import {exitStyle} from './headhouse-style.ts'
import {addHouse,HouseMaterials,outdoorLight,skyDome,type Light} from './exit-scene.ts'
import type {Part} from './headhouse-parts.ts'

/** Lightweight, procedural demonstration of passenger circulation. No real fare system,
 * street, store interiors or claim of surveyed mezzanine/exit geometry. */
export class AccessScene{
  private shell:Batch;private paddle:T.Mesh<T.BoxGeometry,T.MeshBasicMaterial>
  private publicHall?:Batch;private hallKey=''
  /** What the top of the exit stair opens onto: the flight continuing up to street level, the
   * headhouse over its top, the sky, and the light coming down (exit-scene.ts). Scenery only:
   * the walk still ends at the landing (walker.ts is unchanged). */
  private top?:{group:T.Group;mats:HouseMaterials;disposables:{dispose():void}[]}
  private w:Walker
  constructor(privateCourse:Course,kit:Surfaces,scene:T.Scene,w:Walker,stop?:{name:string;code:string},light:Light='day',st?:Platform){
    this.w=w
    w.onChoice=()=>this.update(w)
    const b=this.shell=new Batch(privateCourse,kit,'Passenger concourse'),s=w.stair,x=s.x,d=w.top,atGrade=s.rise<0,h=s.floor+s.rise+(atGrade?0:.36)
    const at=b.coord(d,x,h);if(kit.passageOrigin instanceof T.Vector3)kit.passageOrigin.set(Math.round(at.x/24)*24,Math.round(at.y/24)*24,Math.round(at.z/24)*24)
    const floor=(a:number,z:number,y:number)=>b.box('passage-floor',d+(a+z)/2,x,y-.09,2.64,.18,z-a,0xc4c3b6)
    // Shared sign grammar, styled by this platform's operator; Japanese / English / zh-Hant rows
    // are fitted by size and wrap, never squeezed or cut (src/wayfinding).
    const code=stop?.code??privateCourse.line.code
    const {w:sw,h:sh}=signSizes.placard
    const placard=(spec:SignSpec,distance:number,height:number,direction:number,width=2.1)=>{
      const key=specKey(spec)
      if(!kit.has(key))kit.sign(key,canvasMap(sw,sh,(ctx,w,h)=>{paintSign(ctx,w,h,spec)},true),1)
      b.ownSign(key);b.face(key,distance,x,height,width,width*sh/sw,direction)
    }
    // Exit number only where the street walk starting at this stair is verified (Kuramae A4/A6).
    const eastJR=!!stop&&isMusashiKosugiEastJR(stop)
    const exitRef=stop?portalAt(stop.code,privateCourse.dir):undefined
    const jrExit=eastJR?{ja:'1F 新南改札（横須賀線口）',en:'1F New South Gate',zh:'1F 新南改札（橫須賀線口）'}:undefined
    // The first decision point is the platform stair mouth, before the player is committed
    // to the flight. Never put a street name on the reverse sign pointing back to the platform.
    if(jrExit)placard({...gateExitSign(code),text:jrExit,key:{type:'arrow',arrow:'↓'}},s.d-.48,s.floor+2.24,0,2.35)
    // Three shallow treads bring the landing above the roof slab.
    if(atGrade)floor(-.16,1.2,h);else for(let i=0;i<3;i++)floor(.4*i,.4*(i+1),h-.24+.12*i)
    floor(1.2,flight.exit,h)
    b.box('passage-ceiling',d+flight.exit/2,x,h+2.8,2.73,.12,flight.exit,0xe0ded4)
    for(let i=1;i<flight.exit;i+=2.4)b.box('strip',d+i,x,h+2.72,.18,.035,1.8,0xe8f1ec)
    b.box('base',d+flight.gate,x,h+2.29,2.21,.54,.14,0x18272b)
    placard(jrExit?{...gateExitSign(code),text:jrExit}:gateExitSign(code,exitRef),d+flight.gate-.081,h+2.29,0)
    placard(gateEnterSign(code),d+flight.gate+.081,h+2.29,Math.PI)
    // Reviewed transfers only (station-picker evidence). Hung between two ceiling light strips,
    // above head height; it is scenery and adds nothing to the walker's collision limits.
    const transfer=stop&&transferSign(stop.name,stop.code)
    if(transfer){
      const at=d+2.2,hy=h+2.25
      b.box('base',at,x,hy,2.21,.52,.14,0x18272b)
      for(const dx of [-.8,.8])b.box('steel',at,x+dx,(hy+.26+h+2.74)/2,.03,h+2.74-hy-.26,.03,0x8a8f8d)
      placard(transfer,at-.081,hy,0)
      placard(platformSign(code,st?tracksFor(privateCourse.line,st.i,privateCourse.dir):[]),at+.081,hy,Math.PI)
    }
    // Low rails, bright handrails and tactile guidance lead to the same gate plane used by collision.
    const az=publicEnd(stop?.code),cp=entrance(stop?.code)
    if(az){
      placard({...gateExitSign(code,ends[az].exit),text:{ja:'麻布台ヒルズ',en:'Azabudai Hills · public walk',zh:'麻布台 Hills 公共步道'}},d+flight.branch+1.04,h+2.18,0)
      b.box('passage-floor',d+flight.branch,x+1.67,h-.065,.99,.13,2.16,0xc8beac)
      b.box('passage-ceiling',d+flight.branch,x+1.67,h+2.69,.99,.10,2.16,0xddd3bb)
    }else if(cp){
      // Public passage plaque in the shared sign grammar (public-walkway style, no operator art).
      const zh=(cp.site as {zh?:string}).zh??cp.site.title
      placard({kind:'direction',style:operatorSignStyle('public'),text:{ja:cp.site.title+'　連絡通路',en:cp.site.en+' · public walk',zh:zh+'　公共通道'},key:{type:'arrow',arrow:'→'}},d+flight.branch+1.04,h+2.18,0)
      b.box('passage-floor',d+flight.branch,x+1.67,h-.065,.99,.13,2.16,0xc8beac)
      b.box('passage-ceiling',d+flight.branch,x+1.67,h+2.69,.99,.10,2.16,0xddd3bb)
    }
    for(const dir of [-1,1]){
      const xx=x+dir*1.28
      for(const [a,z] of [[0,flight.branch-1.1],[flight.branch+1.1,flight.exit]]){
        b.box('passage-wall',d+(a+z)/2,xx,h+1.34,.12,2.68,z-a,0xc5c7bf)
        b.pipe('steel',d+a,d+z,xx,h+1.04,.035,0x979b98)
      }
      if(dir<0||(!w.hub&&!az&&!cp))b.box('passage-wall',d+flight.branch,xx,h+1.34,.12,2.68,2.2,0xc5c7bf)
      if(!b.model('gate',d+flight.gate,x+dir*.83,h+.5175,.50,1.035,1.68)){
        b.box('steel',d+flight.gate,x+dir*.83,h+.47,.50,.94,1.68,0xc1c5c7)
        b.box('rubber',d+flight.gate,x+dir*.83,h+.98,.49,.11,1.62,0x273333)
      }
      for(const side of [-1,1]){
        b.box('light',d+flight.gate+side*.56,x+dir*.83,h+1.043,.32,.018,.28,0x309ec4)
        b.box('paint',d+flight.gate+side*.56,x+dir*.83,h+1.056,.16,.015,.10,0xf5f8fb)
      }
    }
    b.box('paint',d+flight.gate-1.1,x,h+.003,1.1,.01,.12,0xffc64d)
    b.box('paint',d+flight.gate+1.1,x,h+.003,1.1,.01,.12,0xffc64d)
    if(atGrade)floor(flight.exit,endOfExit+.30,h)
    else for(let i=0;i<flight.steps;i++){
      const y=(i+1)*flight.riser,cd=d+flight.exit+(i+.5)*flight.tread
      b.box('passage-tread',cd,x,h+y/2,2.64,y,flight.tread+.01,0xbfb6a3)
      b.box('paint',cd-flight.tread*.43,x,h+y+.006,2.53,.012,.033,0xe9b956)
    }
    const h2=h+(atGrade?0:flight.steps*flight.riser),start=d+flight.exit,end=start+flight.steps*flight.tread
    for(const dir of [-1,1])b.rod('steel',b.coord(start,x+dir*1.22,h+.96),b.coord(end,x+dir*1.22,h2+.96),.04,0xc6c9c6)
    floor(end-d,endOfExit+.30,h2)
    b.box('steel',d+endOfExit+.20,x,h2+.48,2.66,.96,.10,0x5d716d)
    b.box('strip',d+endOfExit+.13,x,h2+.86,2.3,.05,.029,0xffcd68)
    placard(stairEndSign(code,atGrade,exitRef),d+endOfExit+.12,h2+.72,0,1.8)
    const profile=stop&&visualProfile(stop)
    if(profile?.gate&&profile.accent)ginzaGate(b,d+flight.gate,x,h,profile.gate,profile.accent)
    if(stop)this.top=exitTop(b,scene,w,h2,stop,light,st)
    scene.add(b.finish().group)
    const p=this.paddle=new T.Mesh(new T.BoxGeometry(.99,.49,.08),new T.MeshBasicMaterial({color:0xb04c47}));scene.add(p)
    p.position.copy(b.coord(d+flight.gate,x,h+.63));p.rotation.y=b.frame(d+flight.gate).yaw
  }
  update(w:Walker){
    this.paddle.visible=!w.permit
    if(!w.hub)return
    const key=w.publicTrail.length+':'+w.hub+'>'+ (w.destination??'')
    if(this.hallKey===key)return
    this.hallKey=key;this.publicHall?.dispose()
    const b=this.publicHall=new Batch(this.shell.course,this.shell.kit,'Public underground connection • schematic')
    drawPassage(b,w,w.destination?[...w.publicTrail,w.destination]:w.publicTrail)
    this.shell.group.parent?.add(b.finish().group)
  }
  dispose(){if(this.top){this.top.group.removeFromParent();this.top.disposables.forEach(d=>d.dispose());this.top.mats.dispose()};this.w.onChoice=undefined;this.publicHall?.dispose();this.shell.dispose();this.paddle.removeFromParent();this.paddle.geometry.dispose();this.paddle.material.dispose()}
}

/** The view up from the exit landing: the stair goes on, beyond the end of the walk, to street
 * level (the station's ground height, at most 16 m up), under a headhouse of the station's
 * operator, with the sky and daylight (or the street light at night) coming down it. */
function exitTop(b:Batch,scene:T.Scene,w:Walker,h2:number,stop:{name:string;code:string},light:Light,st?:Platform):{group:T.Group;mats:HouseMaterials;disposables:{dispose():void}[]}|undefined{
  const c=b.course,s=w.stair,x=s.x,dEnd=w.top+endOfExit+.3,f=b.frame(dEnd)
  const ground=st?.ground??c.surfaceLevel(dEnd),rel=ground-f.y
  // An elevated station's landing is above the street: its walk boundary stays as it was.
  if(rel-h2< -1.5)return
  const rise=Math.min(16,Math.max(0,rel-h2))>.6?Math.min(16,rel-h2):0
  const n=Math.ceil(rise/.16),riser=n?rise/n:0,tread=.29,d0=dEnd+.05,d1=d0+n*tread,yTop=h2+rise
  // The flight: treads, side walls up to just under the street, the ceiling (the street slab once
  // the stair is near the top, then open to the headhouse) and its light strips.
  for(let i=0;i<n;i++){
    const ty=h2+(i+1)*riser,cd=d0+(i+.5)*tread
    b.box('passage-tread',cd,x,ty-.17,2.64,.34,tread+.01,0xbfb6a3)
    b.box('paint',cd-tread*.43,x,ty+.006,2.53,.012,.033,0xe9b956)
    const wallTop=Math.min(ty+3.3,yTop-.03)
    for(const dir of [-1,1]){if(wallTop>ty-.3)b.box('passage-wall',cd,x+dir*1.38,(wallTop+ty-.3)/2,.12,wallTop-ty+.3,tread+.02,0xc5c7bf);b.box('steel',cd,x+dir*1.22,ty+.92,.05,.05,tread+.02,0xc6c9c6)}
    if(ty+2.3<yTop-.4){const cy=Math.min(ty+3,yTop-.4);b.box('passage-ceiling',cd,x,cy+.08,2.9,.16,tread+.02,0xe0ded4);if(i%8===4)b.box('strip',cd,x,cy-.01,1.8,.035,.18,0xe8f1ec)}
  }
  // Street level beyond the top of the flight (rise 0: the landing is already at street level).
  const dDoor=n?d1:dEnd+2.1,dx=f.dx,dz=f.dz
  const pave=n?d1:dEnd;b.box('passage-floor',(pave+dDoor+7)/2,x,yTop-.09,6,.18,dDoor+7-pave,0xb7ae9e)
  const p=b.coord(dDoor,x,yTop),fd=b.frame(dDoor)
  const exit={x:p.x,z:p.z},house=provisionalHouse(exit,[-fd.dx,-fd.dz],n>0)
  const style=exitStyle({exit:{key:stop.code+':'+c.dir+':landing',id:'',connects:'street'},code:stop.code,rises:n>0,house})
  const group=new T.Group(),disposables:{dispose():void}[]=[],mats=new HouseMaterials({light,fog:true})
  // Nothing of the headhouse may stand in the flight or on the landing (the walker's own space).
  const probes:{x:number;y:number;z:number}[]=[]
  for(let dd=w.top+flight.exit;dd<=dDoor+2;dd+=.4){const yy=dd<d0?h2:dd>d1?yTop:h2+(dd-d0)/tread*riser;for(const hh of [.25,1.2,2.1]){const q=b.coord(dd,x,yy+hh);probes.push({x:q.x,y:q.y,z:q.z})}}
  const blocks=(part:Part)=>probes.some(q=>{const ex=q.x-part.x,ez=q.z-part.z,si=Math.sin(part.yaw),co=Math.cos(part.yaw);return Math.abs(ex*co-ez*si)<part.w/2+.1&&Math.abs(ex*si+ez*co)<part.d/2+.1&&Math.abs(q.y-part.y)<part.h/2})
  addHouse(group,{exit,house,style,label:{title:'出口',sub:stop.name}},()=>p.y,mats,{where:'inside',skip:blocks},disposables)
  // Underground, the sky beyond the opening is drawn here (the world's own sky is not in view).
  if(n)group.add(skyDome(light,{x:p.x,y:p.y,z:p.z},70,disposables))
  const lit=outdoorLight(light),spot=new T.SpotLight(lit.spot.color,lit.spot.i*1.4,rise*2.4+24,.7,.65,1.1)
  spot.position.set(p.x+dx*1.2,p.y+2.7,p.z+dz*1.2);const q=b.coord(w.top+endOfExit,x,h2);spot.target.position.copy(q);group.add(spot,spot.target)
  scene.add(group)
  return {group,mats,disposables}
}
