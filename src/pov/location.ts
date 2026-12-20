import {sample as azaSample,length as azaLength,section as azaSection,type PublicWalk} from '../azabudai/walk.ts'
import {sample as toraSample,spine as toraSpine,spurs as toraSpurs,type TransferWalk} from '../toranomon/walk.ts'
import type {Platform,Course} from '../course.ts'
import type {PerspectiveCamera} from 'three'
import {displayCode} from '../identity.ts'
import {stationName,tr} from '../i18n.ts'
import type {ComplexTrip} from '../station-access/complex-trip.ts'
import type {ShibuyaTrip} from '../shibuya/trip.ts'
import type {CommerceWalk} from '../commerce/walk.ts'
import {complexPicture,concoursePicture,shibuyaPicture,type Layer,type Place,type Mark,type WalkPicture} from './walk-maps.ts'
/** `short` is what the inset may print instead when the full name has no free spot (QA #7). */
export type {Place,Mark,Layer}
type Street={camera:PerspectiveCamera;walk:{start:string;pts:readonly (readonly [number,number])[];distance:number;length:number}}
// Optional interfaces allow this independent branch to use station/transfer scenes when installed.
type Vertical={id:'platform-lift'|'A5-lift'|'A6-escalators';floor:0|1;phase:string;aboard:boolean;car:number;s:number;level:number}
type Walker={positionName:string;d:number;x:number;upper:boolean;paid:boolean;stair:{d:number;x:number;run?:number;rise?:number};passageLabel?:string;hub?:string}
export interface PositionSource{
  camera:PerspectiveCamera;mode:string;course:Course;viewDistance:number
  sim?:{calls:readonly Platform[]}
  azabudai?:{camera:PerspectiveCamera;walk:PublicWalk}
  toranomon?:{camera:PerspectiveCamera;walk:TransferWalk}
  kanda?:{camera:PerspectiveCamera;walk:{sample:(d:number)=>Place;metres:number[];distance:number;length:number;from:string;to:string}}
  kamata?:PositionSource['kanda']
  walker?:Walker;footStation?:Platform;surface?:Street
  facilities?:{active?:Vertical;view?:{camera:PerspectiveCamera}}
  /** Guided trips (they render their own scenes; the world camera stays where the trip began). */
  complexTrip?:ComplexTrip;shibuya?:ShibuyaTrip
  commerce?:{walk:CommerceWalk}
}
const zones:Record<string,readonly [string,string,string]>={
  platform:['ホーム','Platform','月台'],'platform-stairs':['ホーム階段','Platform stairs','月台樓梯'],
  'paid-concourse':['改札内','Inside gates','付費區'],'unpaid-concourse':['改札外','Outside gates','非付費區'],
  'public-passage':['地下連絡通路','Underground passage','地下連通道'],
  'exit-stairs':['出口階段','Exit stairs','出口樓梯'],'exit-top':['出口踊り場','Exit landing','出口平台']
}
/** Project local ground metres onto a north-up inset. The world uses +x east and +z south. */
export function project(p:Place,center:Place,k:number,w:number,h:number){return {x:w/2+(p.x-center.x)*k,y:h/2+(p.z-center.z)*k}}
/** Use the active camera, not a train centric feed position. Especially important after alighting. */
export function currentMap(s:PositionSource){
  if(s.mode==='platform'&&s.commerce)return commerceMap(s.commerce.walk,s.course.line.color)
  const street=s.mode==='platform'?s.surface:undefined,w=s.mode==='platform'?s.walker:undefined
  const facility=s.mode==='platform'?s.facilities?.active:undefined
  const kanda=s.mode==='platform'?(s.kamata??s.kanda):undefined
  const tora=s.mode==='platform'?s.toranomon:undefined
  const az=s.mode==='platform'?s.azabudai:undefined
  // A guided trip (Shibuya or any generic complex) draws its own picture: walk, plan, street.
  const trip:WalkPicture|undefined=s.mode!=='platform'||az||tora||kanda?undefined
    :s.shibuya?shibuyaPicture(s.shibuya,s.footStation,140):s.complexTrip?complexPicture(s.complexTrip,s.footStation,140):undefined
  if(trip)return fromPicture(trip,s.course.line.color)
  const camera=az?.camera??tora?.camera??kanda?.camera??street?.camera??(facility?s.facilities?.view?.camera:undefined)??s.camera,{x,z}=camera.position,q=camera.quaternion
  const dx=-2*(q.x*q.z+q.w*q.y),dz=-(1-2*(q.x*q.x+q.y*q.y)),angle=Math.atan2(dx,-dz)
  const c=s.course,d=s.viewDistance,walk=s.mode==='platform',at=s.footStation??c.nearest(d)
  const path:Place[]=[],marks:Mark[]=[],layers:Layer[]=[]
  const mark=(station:Platform)=>({ ...c.frame(station.d),name:displayCode(station.stop.code)})
  let caption='',key='',span=walk?110:1900,railAngle:number|undefined
  let geographic=true
  if(az){
    geographic=false;span=125;key=tr('公共通路模式図','Public passage schematic','公共步道示意圖')
    for(let d=0;d<=azaLength;d+=5)path.push(azaSample(d))
    marks.push({...path[0],name:displayCode('H05')+' · 5'},{...path.at(-1)!,name:displayCode('N05')+' · 4'})
    caption=azaSection(az.walk.along)+' · '+Math.round(az.walk.distance)+' / '+azaLength+' m'
  }else if(tora){geographic=false;span=125;key=tr('地下乗換模式図','Transfer schematic','地下轉乘示意圖')
    path.push(...toraSpine);const t=tora.walk
    marks.push({...toraSample(10),name:displayCode('G07')+' B1'},{...toraSample(460),name:displayCode('H06')+' B2'})
    for(const [id,v] of Object.entries(toraSpurs))marks.push({...toraSample(v.at),name:id==='business'?'B3':tr('アトリウム','Atrium','中庭')})
    caption=t.branch?(t.branch==='business'?tr('ビジネスタワー B3 出口','Business Tower · Exit B3','商業大樓 B3 出口'):tr('ステーションアトリウム B2','Station Atrium B2','車站中庭 B2')):tr('歩行中','Walking','步行中')+' · '+Math.round(t.d)+' m'
  }else if(kanda){
    const w=kanda.walk;span=100;key=s.kamata?tr('蒲田乗換','Kamata transfer','蒲田轉乘'):tr('神田乗換','Kanda transfer','神田轉乘');path.push(...w.metres.map(d=>w.sample(d)));marks.push({...path[0],name:w.from},{...path.at(-1)!,name:w.to});caption=w.from+' → '+w.to+' · '+Math.round(w.distance)+' / '+Math.round(w.length)+' m'
  }else if(facility && s.facilities?.view){
    // This separate cutaway is *not* in Tokyo map coordinates. Never show a north arrow
    // or geographically place its two landings using the previous platform camera.
    geographic=false;span=22;key=tr('設備模式図','Facility schematic','設施示意圖')
    const platform=facility.id==='platform-lift',belt=facility.id==='A6-escalators'
    const lower=platform?'B3':'B1',upper=platform?'B1':'1F'
    const mid=belt?facility.level>0&&facility.level<3.4:facility.phase==='moving'&&facility.aboard
    const where=mid?lower+' ↔ '+upper:((belt?facility.level>=3.4:facility.floor===1)?upper:lower)
    caption=stationName(at.stop)+' · '+(platform?tr('改札内','Inside gates','付費區'):facility.id.slice(0,2))+' · '+where
    // In this schematic the active render camera and authored floor axis are co-located.
    const a=belt?0:-2.4,b=belt?-12.2:0
    path.push({x:0,z:a},{x:0,z:b});marks.push({x:0,z:a,name:belt?lower:where},{x:0,z:b,name:belt?upper:tr('エレベーター','Lift','電梯')})
  }else if(street){
    span=120;key=tr('地上連絡','Street transfer','地面轉乘')
    for(const [x,z] of street.walk.pts)path.push({x,z})
    const start=street.walk.start,end=start==='A4'?'A6':start==='A6'?'A4':tr('出口','Exit','出口')
    marks.push({...path[0],name:start},{...path.at(-1)!,name:end})
    caption=start+' → '+end+' · '+Math.round(street.walk.distance)+' / '+Math.round(street.walk.length)+' m'
  }else if(walk){
    key=tr('構内模式図','Station schematic','站內示意圖')
    const zone=w?.positionName??'platform'
    const floor=zones[zone]
    caption=stationName(at.stop)+' · '+(floor?tr(...floor):tr('構内','Station','站內'))
    if(at.level&&zone==='platform')caption+=' '+at.level
    if(w?.upper){
      // On the concourse: the gate line, the exit stair and the stair down to the platform.
      const q=concoursePicture(w,c,at);path.push(...q.path);marks.push(...q.marks);layers.push(...q.layers)
      if(w.positionName==='public-passage'&&w.passageLabel)caption+=' · '+w.passageLabel
    }else if(w&&w.positionName!=='public-passage'){
      // Mark the walker's actual simulated stair foot. Not a surveyed station floor plan.
      const p=c.place(w.stair.d,w.stair.x);marks.push({...p,name:tr('ホーム階段','Platform stairs','月台樓梯'),short:tr('階段','Stairs','樓梯')})
    }else if(w?.positionName==='public-passage'&&w.passageLabel)caption+=' · '+w.passageLabel
    if(!w?.upper){
      for(let dist=at.d-at.half;dist<at.d+at.half;dist+=6)path.push(c.frame(dist))
      path.push(c.frame(at.d+at.half))
    }
  }else{
    key=displayCode(c.line.code)
    // Nearby markers include pass-throughs; the caption uses actual stops of the chosen service.
    const calls=s.sim?.calls,idx=calls?.findIndex(st=>st.d>d+.5)??-1
    const before=calls?.length?calls[Math.max(0,idx<0?calls.length-1:idx-1)]:c.before(d)
    const after=calls?.length?calls[idx<0?calls.length-1:idx]:c.stations[Math.min(before.index+1,c.stations.length-1)]
    const remain=Math.max(0,Math.round(after.d-d)),to=remain>=1000?(remain/1000).toFixed(1)+' km':remain+' m'
    caption=before===after?stationName(after.stop):stationName(before.stop)+' → '+stationName(after.stop)+' · '+to
    const track=c.frame(d);railAngle=Math.atan2(track.dx,-track.dz)
    // Sample only the local section of the actual selected directional track, never a station chord.
    const lo=Math.max(0,d-span),hi=Math.min(c.length,d+span)
    for(let dist=lo;dist<hi;dist+=25)path.push(c.frame(dist))
    path.push(c.frame(hi))
    for(const st of c.stations)if(Math.abs(st.d-d)<=span)marks.push(mark(st))
  }
  return {center:{x,z},angle,railAngle,span,path,marks,layers,key,caption,geographic,color:c.line.color}
}
/** Heading from the trip's active camera; position from its walk (where that camera renders). */
function fromPicture(p:WalkPicture,color:string){
  const q=p.camera.quaternion,dx=-2*(q.x*q.z+q.w*q.y),dz=-(1-2*(q.x*q.x+q.y*q.y))
  return {center:p.center,angle:Math.atan2(dx,-dz),railAngle:undefined as number|undefined,span:p.span,path:p.path,marks:p.marks,layers:p.layers,
    key:p.key,caption:p.caption,geographic:true,color:p.color??color}
}

/** Free pedestrian movement, not a prescribed router. Give the mini-map the same
 * polygons (including holes), position and forward axis as the active walk view.
 * Site-local metres may be rotated and schematic, so these maps have no true north. */
function commerceMap(w:CommerceWalk,color:string){
  const site=w.site,center={x:w.x,z:w.z},at=w.place
  const title=tr(site.title,site.en,site.zh??site.en)
  const label=(p:CommerceWalk['place'])=>tr(p.ja,p.en,p.zh??p.en)
  const gate=(e:CommerceWalk['origin'])=>tr(e.gate,e.gateEn??e.gate,e.gateZh??e.gateEn??e.gate)
  const span=98
  const layers:Layer[]=site.floor.flatMap(rings=>rings.filter(r=>r.length>=3).map((ring,i)=>({
    kind:i===0?'corridor':'footway',closed:true,pts:ring.map(([x,z])=>({x,z}))
  })))
  // No guide path: it would imply a route that a free walker can take, potentially
  // across a shop hole. The boundary outlines show the physical exclusions instead.
  const marks:Mark[]=[...site.points.filter(p=>p.kind!=='hall').map(p=>({x:p.at[0],z:p.at[1],name:label(p)})),
    ...site.ends.map(e=>({x:e.point[0],z:e.point[1],name:displayCode(e.code)+' '+gate(e),short:displayCode(e.code)}))]
  return {center,angle:-w.look,railAngle:undefined as number|undefined,span,path:[] as Place[],marks,layers,
    key:tr('歩行エリア模式図','Pedestrian layout','步行區示意圖'),caption:title+(at?' · '+label(at):''),geographic:false,color}
}
