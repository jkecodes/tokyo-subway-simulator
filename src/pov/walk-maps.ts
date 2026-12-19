import type {PerspectiveCamera} from 'three'
import type {ComplexTrip} from '../station-access/complex-trip.ts'
import type {ShibuyaTrip} from '../shibuya/trip.ts'
import type {GuidedWalk,WalkNet} from '../station-access/guided-walk.ts'
import type {Way,Footprint} from '../shibuya/footways.ts'
import type {Course,Platform} from '../course.ts'
import {shibuyaNet,shibuyaExits,shibuyaFaces,type ShibuyaExit} from '../shibuya/plan.ts'
import {exitShelter} from '../shibuya/street.ts'
import {flight,endOfExit} from '../station-access/walker.ts'
import {displayCode} from '../identity.ts'
import {stationName,tr} from '../i18n.ts'

/** "You are here" pictures for every walking mode that is not the plain platform walker
 * (docs/pov-map.md). Pure: the same inputs always give the same picture, no canvas. */
export type Place={x:number;z:number}
export type Mark=Place&{name:string;short?:string}
/** Background line work under the walk path. `width` (m) only for roads. */
export type Layer={kind:'corridor'|'platform'|'road'|'footway'|'building'|'house';pts:Place[];closed?:boolean;width?:number}
export interface WalkPicture{
  /** Where the active view stands and the camera it renders with (heading only). */
  center:Place;camera:PerspectiveCamera
  span:number;path:Place[];marks:Mark[];layers:Layer[];key:string;caption:string;color?:string
}
type Walker={positionName:string;d:number;x:number;upper:boolean;paid:boolean;stair:{d:number;x:number;run?:number;rise?:number};passageLabel?:string;hub?:string}

const floorName=(f:number)=>f<0?'B'+(-f):(f+1)+'F'
const shorten=(s:string)=>[...s].length>9?[...s].slice(0,7).join('')+'…':undefined
const m=(v:number)=>Math.round(v)
/** Layers and marks are kept only near the view: the inset never shows more than `span`. */
function near(c:Place,r:number){return (p:Place)=>Math.abs(p.x-c.x)<=r&&Math.abs(p.z-c.z)<=r}
function streetLayers(ways:readonly Way[],buildings:readonly Footprint[],c:Place,r:number):Layer[]{
  const ok=near(c,r),out:Layer[]=[]
  for(const b of buildings){if(b.ring.length<3)continue;const pts=b.ring.map(([x,z])=>({x,z}));if(pts.some(ok))out.push({kind:'building',pts,closed:true})}
  for(const w of ways){const pts=w.path.map(([x,z])=>({x,z}));if(pts.length>1&&pts.some(ok))out.push({kind:w.width>2?'road':'footway',pts,width:w.width})}
  return out
}
/** The walk being followed, the stairs and escalators on it, and its fare gates. */
function walkMarks(walk:GuidedWalk,net:WalkNet,gateName:(node:string)=>string){
  const path=walk.path.map(id=>({x:net.nodes[id][0],z:net.nodes[id][1]}))
  const marks:Mark[]=[]
  for(let i=0;i<walk.readers.length;i++){
    const node=walk.path.find((_,k)=>k>0&&Math.abs(walk.metres[k]-walk.readers[i])<.01)??''
    const name=gateName(node);marks.push({...walk.sample(walk.readers[i]),name,short:name===tr('改札','Fare gates','閘門')?undefined:tr('改札','Gates','閘門')})
  }
  for(let i=1;i<walk.path.length;i++){
    const a=net.nodes[walk.path[i-1]][2],b=net.nodes[walk.path[i]][2];if(a===b)continue
    const belt=walk.equipment.find(e=>e.i===i-1&&e.kind==='escalator')
    const floors=floorName(a)+'→'+floorName(b)
    marks.push({...path[i-1],name:(belt?tr('エスカレーター','Escalator','電扶梯'):tr('階段','Stairs','樓梯'))+' '+floors,short:floors})
  }
  return {path,marks}
}
const edgesOf=(net:WalkNet):Layer[]=>net.edges.map(([a,b])=>({kind:'corridor',pts:[{x:net.nodes[String(a)][0],z:net.nodes[String(a)][1]},{x:net.nodes[String(b)][0],z:net.nodes[String(b)][1]}]}))
const zone=(paid:boolean)=>paid?tr('改札内','Inside gates','付費區'):tr('改札外','Outside gates','非付費區')
const progress=(d:number,l:number)=>m(d)+' / '+m(l)+' m'

/** Generic station complex trip (any station with real exits / transfers, Musashi-Kosugi included). */
export function complexPicture(trip:ComplexTrip,at:Platform|undefined,span:number):WalkPicture{
  const c=trip.complex,plan=c.plan,station=at?stationName(at.stop):plan.station
  const exitName=(label:string)=>tr('出口 ','Exit ','出口 ')+label
  if(trip.phase==='street'&&trip.street){
    const v=trip.street,model=v.model,p=v.walk.sample(),center={x:p.x,z:p.z}
    const layers=streetLayers(model.ways,model.buildings,center,span)
    for(const h of [model.house,model.target?.house])if(h&&h.ring.length>=3)layers.push({kind:'house',pts:h.ring.map(([x,z])=>({x,z})),closed:true})
    const marks:Mark[]=[{x:model.exit.x,z:model.exit.z,name:exitName(model.exit.label),short:model.exit.label}]
    if(model.target)marks.push({x:model.target.exit.x,z:model.target.exit.z,name:exitName(model.target.exit.label),short:model.target.exit.label})
    const ok=near(center,span/2)
    for(const e of plan.exits)if(e.key!==model.exit.key&&e.key!==model.target?.exit.key&&ok(e))marks.push({x:e.x,z:e.z,name:e.label,short:shorten(e.label)})
    return {center,camera:v.camera,span,path:v.walk.pts.map(([x,z])=>({x,z})),marks,layers,
      key:tr('出口周辺','Around the exit','出口周邊'),color:'#d8a23a',
      caption:exitName(model.exit.label)+' · '+tr('地上','street','地面')+' · '+progress(v.walk.distance,v.walk.length)}
  }
  const view=trip.phase==='return'&&trip.back?trip.back:trip.inside,walk=view.walk
  const s=walk.sample(),center={x:s.x,z:s.z},ok=near(center,span)
  const gate=(node:string)=>{const f=plan.faces.find(q=>'G:'+q.line===node);return f?displayCode(f.code)+' '+tr('改札','gates','閘門'):tr('改札','Fare gates','閘門')}
  const {path,marks:onWalk}=walkMarks(walk,c.net,gate)
  const layers:Layer[]=edgesOf(c.net).filter(l=>l.pts.some(ok))
  // Schematic platform slab around each face landing, as the guided view draws it (60 × 7 m).
  for(const f of plan.faces){
    const px=f.az,pz=-f.ax,L=30,W=3.5,pts=[[-L,-W],[L,-W],[L,W],[-L,W]].map(([a,b])=>({x:f.x+f.ax*a+px*b,z:f.z+f.az*a+pz*b}))
    if(pts.some(ok))layers.push({kind:'platform',pts,closed:true})
  }
  const marks:Mark[]=[],end=walk.path.at(-1)!,start=walk.path[0]
  const faceMark=(id:string):Mark|undefined=>{const f=c.face(id);return f&&{x:f.x,z:f.z,name:displayCode(f.code)+' '+f.towards+tr('方面',' side','方向'),short:displayCode(f.code)+' '+floorName(f.floor)}}
  const exitMark=(key:string):Mark|undefined=>{const e=c.exit(key);return e&&{x:e.x,z:e.z,name:exitName(e.label),short:shorten(e.label)??e.label}}
  const node=(id:string)=>id.startsWith('P:')?faceMark(id.slice(2)):id.startsWith('E:')?exitMark(id.slice(2)):undefined
  for(const id of [end,start]){const q=node(id);if(q)marks.push(q)}
  marks.push(...onWalk)
  // Other transfer targets and the station's other exits that fall inside the view.
  for(const f of plan.faces)if('P:'+f.id!==start&&'P:'+f.id!==end&&ok(f))marks.push({x:f.x,z:f.z,name:displayCode(f.code)+' '+floorName(f.floor)})
  for(const e of plan.exits)if('E:'+e.key!==start&&'E:'+e.key!==end&&ok(e))marks.push({x:e.x,z:e.z,name:e.label,short:shorten(e.label)})
  if(trip.model&&walk.end)for(const h of [trip.model.house])if(h.ring.length>=3)layers.push({kind:'house',pts:h.ring.map(([x,z])=>({x,z})),closed:true})
  return {center,camera:view.camera,span,path,marks,layers,key:tr('構内図','Station plan','站內圖'),
    caption:station+' · '+walk.floor+' · '+zone(walk.paid)+' · '+progress(walk.distance,walk.length)}
}

/** Shibuya interchange trip (hand-built: OSM platforms and exits A8 / A6b). */
export function shibuyaPicture(trip:ShibuyaTrip,at:Platform|undefined,span:number):WalkPicture{
  const station=at?stationName(at.stop):'渋谷'
  const exitName=(e:ShibuyaExit)=>tr('出口 ','Exit ','出口 ')+e
  const exitAt=(e:ShibuyaExit)=>{const [x,z]=shibuyaNet.nodes[shibuyaNet.exits[e]];return {x,z}}
  if(trip.phase==='street'&&trip.street){
    const v=trip.street,model=v.model,p=v.walk.sample(),center={x:p.x,z:p.z}
    const layers=streetLayers(model.ways,model.buildings,center,span)
    for(const e of [v.from,v.to]){const b=exitShelter(model.buildings,e);if(b)layers.push({kind:'house',pts:b.ring.map(([x,z])=>({x,z})),closed:true})}
    return {center,camera:v.camera,span,path:v.walk.pts.map(([x,z])=>({x,z})),layers,color:'#d8a23a',
      marks:[{...exitAt(v.from),name:exitName(v.from),short:v.from},{...exitAt(v.to),name:exitName(v.to),short:v.to}],
      key:tr('出口周辺','Around the exit','出口周邊'),
      caption:exitName(v.from)+' · '+tr('地上','street','地面')+' · '+progress(v.walk.distance,v.walk.length)}
  }
  const view=trip.phase==='return'&&trip.back?trip.back:trip.inside,walk=view.walk
  const s=walk.sample(),center={x:s.x,z:s.z},ok=near(center,span)
  const gate=(node:string)=>{const e=shibuyaExits.find(x=>shibuyaNet.gateFor[x.id]===node);return e?tr(e.gate,e.gateEn,e.gate):tr('改札','Fare gates','閘門')}
  const {path,marks:onWalk}=walkMarks(walk,shibuyaNet,gate)
  const layers:Layer[]=edgesOf(shibuyaNet).filter(l=>l.pts.some(ok))
  for(const p of trip.platforms)if(p.level==='-3'||p.level==='-5'){const pts=p.ring.map(([x,z])=>({x,z}));if(pts.some(ok))layers.push({kind:'platform',pts,closed:true})}
  const marks:Mark[]=[]
  const faceName=(id:string)=>{const f=shibuyaFaces.find(q=>q.id===id);return f&&{name:f.level+' '+f.towards+tr('方面',' side','方向'),short:f.level}}
  for(const id of [walk.to,walk.from]){
    const exit=shibuyaExits.find(e=>shibuyaNet.exits[e.id]===id),f=faceName(id),[x,z]=shibuyaNet.nodes[id]
    if(exit)marks.push({x,z,name:exitName(exit.id),short:exit.id});else if(f)marks.push({x,z,...f})
  }
  marks.push(...onWalk)
  for(const e of shibuyaExits)if(e.id!==walk.to&&e.id!==walk.from&&ok(exitAt(e.id)))marks.push({...exitAt(e.id),name:e.id})
  return {center,camera:view.camera,span,path,marks,layers,key:tr('構内図','Station plan','站內圖'),
    caption:station+' · '+walk.floor+' · '+zone(walk.paid)+' · '+progress(walk.distance,walk.length)}
}

/** Platform walker that has climbed to its concourse (`upper`): the stair it came up, the gate
 * line and the exit stair, in the walker's own (schematic) layout along the platform axis. */
export function concoursePicture(w:Walker,c:Course,at:Platform){
  const s=w.stair,run=s.run??0,top=s.d+run,path:Place[]=[],marks:Mark[]=[],layers:Layer[]=[]
  const place=(d:number,x:number)=>{const p=c.place(d,x);return {x:p.x,z:p.z}}
  for(const d of [s.d,top,top+flight.gate,top+flight.exit,top+endOfExit])path.push(place(d,s.x))
  // The platform below / above, as an outline along the track (schematic width).
  const left:Place[]=[],right:Place[]=[]
  for(let d=at.d-at.half;d<=at.d+at.half+.01;d+=6){left.push(place(Math.min(d,at.d+at.half),s.x-2.5));right.push(place(Math.min(d,at.d+at.half),s.x+2.5))}
  layers.push({kind:'platform',pts:[...left,...right.reverse()],closed:true})
  marks.push({...place(s.d,s.x),name:tr('ホームへ','To platform','往月台'),short:tr('階段','Stairs','樓梯')})
  marks.push({...place(top+flight.gate,s.x),name:tr('改札','Fare gates','閘門')})
  if((s.rise??0)>=0)marks.push({...place(top+endOfExit,s.x),name:tr('出口','Exit','出口')})
  if(w.hub){
    const a=place(top+flight.branch,s.x),b=place(top+flight.branch,s.x+1.24+18)
    layers.push({kind:'corridor',pts:[a,b]})
    if(w.passageLabel)marks.push({...b,name:w.passageLabel,short:shorten(w.passageLabel)})
  }
  return {path,marks,layers}
}
