import * as T from 'three'
import type {Course} from '../course.ts'
import type {CorridorLandscape} from '../infrastructure/landscape.ts'
import type {Skyline} from '../scene/cityscape.ts'
import type {LightMode} from '../scene/materials.ts'
import {arakawa} from '../scene/riverside.ts'
import {drape,roadEdges,roadPatches,footprintLevels,type StreetIndex,type StreetTile} from './geometry.ts'
import {UrbanPacks,type UrbanIndex} from './urban.ts'
import {chooseSkin,gable,polygonArea} from './skin-profile.ts'
import {StreetSkins} from './skins.ts'
import {StreetFurniture,furniturePlan,TRACK_KEEP} from './furniture.ts'
const key=(x:number,z:number)=>x+','+z
type SiteTile=StreetTile&{p?:[number,number[]][]}
type SiteData={sites:Record<string,Record<string,SiteTile>>}
type Entry={group:T.Group;walls?:T.Mesh}
const ground=(col:number)=>new T.MeshStandardMaterial({color:col,roughness:.96,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
/** Bounded offline stream for surveyed street scenery. One mesh per material per
 * tile, one tile upload per frame, no collision/controls/route alterations. */
export class StreetCorridor{
 private scene:T.Scene
 private course:Course
 private landscape:CorridorLandscape
 private skyline:Skyline
 private asphalt=ground(0x41474b)
 private skins=new StreetSkins()
 private furniture=new StreetFurniture();private quality='auto'
 private zones:Record<string,Record<number,number>>={}
 private colours:Record<string,Record<number,number>>={}
 private foot=ground(0xbeb8b0)
 private siteData?:SiteData
 private requested=false
 private selected?:number
 private base=new Set<string>();private packs=new UrbanPacks();
 private available=new Set<string>();private wanted=new Set<string>()
 private sectors=new Map<string,Entry>();private inflight=new Map<string,AbortController>()
 private ready=new Map<string,StreetTile>();private failed=new Set<string>()
 private ordered:string[]=[];private previous='';private mode?:LightMode;private dead=false
 private tracks=new Map<string,{x:number;z:number;dx:number;dz:number;alt:number}[]>()
 constructor(scene:T.Scene,c:Course,surface:CorridorLandscape,city:Skyline){
  this.scene=scene;this.course=c;this.landscape=surface;this.skyline=city
 }
 async load(){
  if(!this.course.track.zones.some(([,tube])=>!tube)&&!this.course.stations.some(p=>p.stop.name==='銀座'||p.stop.name==='神田'))return
  try{
   const [idx,dense,colours]=await Promise.all([
    fetch('/data/streets/index.json').then(r=>r.ok?r.json() as Promise<StreetIndex>:null).catch(()=>null),
    fetch('/data/urban/index.json').then(r=>r.ok?r.json() as Promise<UrbanIndex>:null).catch(()=>null),
    fetch('/data/urban/facade-colours.json').then(r=>r.ok?r.json() as Promise<{version:number;cells:Record<string,Record<number,number>>;zones:Record<string,Record<number,number>>}>:null).catch(()=>null)
   ])
   if(this.dead)return
   this.base=new Set(idx?.version===1&&idx.tileSize===256?idx.tiles:[])
   this.colours=colours?.version===1?colours.cells:{}
   this.zones=colours?.version===1?colours.zones??{}:{}
   this.packs=new UrbanPacks(dense??undefined)
   this.available=new Set([...this.base,...this.packs.cells.keys()])
   for(let d=0;d<=this.course.length;d+=10){
    if(this.course.tunnel(d))continue
    const p=this.course.frame(d),id=key(Math.floor(p.x/64),Math.floor(p.z/64)),list=this.tracks.get(id)??[]
    list.push({x:p.x,z:p.z,dx:p.dx,dz:p.dz,alt:p.y});this.tracks.set(id,list)
   }
  }catch{ /* absent optional scenery must never interrupt boarding */ }
 }
 private roadBlocked(x:number,z:number,height:number,halfWidth:number){
  const i=Math.floor(x/64),j=Math.floor(z/64)
  for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++)for(const p of this.tracks.get(key(a,b))??[]){
   const dx=x-p.x,dz=z-p.z
   // At surface rails retain the existing ballasted tracks, station structure
   // and the independently modelled level-crossing road deck (16 m approaches).
   // A surveyed surface road can remain underneath an actual high viaduct.
   if(Math.abs(dx*p.dx+dz*p.dz)<7&&Math.abs(dx*p.dz-dz*p.dx)<20+halfWidth&&height>p.alt-4.6)return true
  }
  return false
 }
 private geometry(pos:number[],uv?:number[],skin?:number[],paint?:number[]){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  if(skin)g.setAttribute('skinKey',new T.Uint8BufferAttribute(skin,1))
  if(paint)g.setAttribute('skinPaint',new T.Uint8BufferAttribute(paint,4,true))
  g.computeVertexNormals();g.computeBoundingSphere();return g
 }
 private make(id:string,data:SiteTile,mode:LightMode,origin:'corridor'|'entrance'='corridor'):Entry{
  const [a,b]=id.split(',').map(Number),x0=a*256,z0=b*256
  const group=new T.Group();group.name='Corridor tile '+id
  const road:number[]=[],walls:number[]=[],uv:number[]=[],tops:number[]=[],roofUV:number[]=[],wallKeys:number[]=[],roofKeys:number[]=[],wallPaint:number[]=[],roofPaint:number[]=[]
  const sample=(x:number,z:number)=>this.landscape.surface(x,z)
  for(const [width,line] of data.r){
   const edges=roadEdges(line,width,x0,z0)
   for(const patch of roadPatches(edges,(x,z)=>{const h=sample(x,z);return h===null||this.roadBlocked(x,z,h,width*.5)}))
    road.push(...drape(patch,sample))
  }
  const foot:number[]=[]
  for(const [width,line] of data.p??[]){
    for(const q of roadPatches(roadEdges(line,width,x0,z0),()=>false)){
      const v=drape(q,sample);for(let j=1;j<v.length;j+=3)v[j]+=.023;foot.push(...v)
    }
  }
  if(foot.length){const m=new T.Mesh(this.geometry(foot),this.foot);m.name='Public approach pavement';group.add(m)}
  if(road.length){const m=new T.Mesh(this.geometry(road),this.asphalt);m.name='Surveyed streets';m.receiveShadow=true;group.add(m)}
  for(const [index,[reported,...src]] of data.b.entries()){
   const rings=src.map(r=>{
    const p:T.Vector2[]=[];for(let i=0;i+1<r.length;i+=2){const q=new T.Vector2(r[i]+x0,r[i+1]+z0);if(!p.at(-1)?.equals(q))p.push(q)}
    if(p.length>1&&p[0].equals(p.at(-1)!))p.pop();return p
   })
   if(!rings.length||rings.some(r=>r.length<3))continue
   const outer=rings[0],minX=Math.min(...outer.map(p=>p.x)),maxX=Math.max(...outer.map(p=>p.x)),
    minZ=Math.min(...outer.map(p=>p.y)),maxZ=Math.max(...outer.map(p=>p.y)),cx=(minX+maxX)*.5,cz=(minZ+maxZ)*.5
   const levels=footprintLevels(rings,sample);if(!levels)continue
   const lo=levels.bottom,top=levels.base+(reported>0?reported:6.2)
   if(lo>=top-.1||this.skyline.clashes(cx,cz,maxX-minX,maxZ-minZ,lo))continue
   const area=polygonArea(outer)-rings.slice(1).reduce((v,hole)=>v+polygonArea(hole),0)
   // Entries are indexed by the source tile row, not location alone. Entrance
   // survey rings have a different row order; never borrow an unrelated tag.
   const mapped=origin==='corridor'?this.colours[id]?.[index]:undefined
   const colour=mapped===undefined?undefined:new T.Color(mapped)
   const paint=colour?[Math.round(colour.r*255),Math.round(colour.g*255),Math.round(colour.b*255),255]:[0,0,0,0]
   const {style,variant}=chooseSkin(cx,cz,reported,area,origin==='corridor'?this.zones[id]?.[index]:undefined),key=16*variant+style
   // Normalise winding before selecting opposing ridge ends.
   if(!T.ShapeUtils.isClockWise(outer))outer.reverse()
   const pitched=variant===3?null:gable(outer,rings.length>1,top-levels.base,style),eave=top-(pitched?.rise??0)
   const floorH=(eave-levels.base)/Math.max(1,Math.round((eave-levels.base)/3.1))
   // Outward-facing wall triangles incl. inner courtyards; roofs preserve holes.
   for(const [k,path] of rings.entries()){
    if(T.ShapeUtils.isClockWise(path)!==(k===0))path.reverse()
    for(let j=0;j<path.length;j++){
     const p=path[j],q=path[(j+1)%path.length],u=Math.max(.5,Math.round(p.distanceTo(q)/7.4*2)/2),v=(eave-levels.base)/floorH,foot=(lo-levels.base)/floorH
     walls.push(p.x,lo,p.y,q.x,lo,q.y,q.x,eave,q.y,p.x,lo,p.y,q.x,eave,q.y,p.x,eave,p.y)
     uv.push(0,foot,u,foot,u,v,0,foot,u,v,0,v);wallKeys.push(key,key,key,key,key,key);for(let n=0;n<6;n++)wallPaint.push(...paint)
    }
   }
   // Keep original footprint and maximum height. For simple four-sided plans
   // draw a modest ridge, not a pyramid spanning holes or neighbouring houses.
   if(pitched){
    const [a,b,c,d]=Array.from({length:4},(_,n)=>outer[(pitched.first+n)%4])
    const endA=a.clone().lerp(b,.5),endB=d.clone().lerp(c,.5)
    const hip=variant===1, r=endA.clone().lerp(endB,hip?.22:0),t=endB.clone().lerp(endA,hip?.22:0)
    const along=endB.clone().sub(endA).normalize()
    const corner=(p:T.Vector2,h:number,wall=false,u=0)=>{
     tops.push(p.x,h,p.y);roofKeys.push(key+(wall?0:6));roofPaint.push(...paint)
     if(wall)roofUV.push(u,(h-levels.base)/floorH)
     else roofUV.push(((p.x-cx)*along.x+(p.y-cz)*along.y)/8,((p.x-cx)*-along.y+(p.y-cz)*along.x)/8)
    }
    const tri=(a:T.Vector2,ay:number,b:T.Vector2,by:number,c:T.Vector2,cy:number)=>{
     corner(a,ay);corner(b,by);corner(c,cy)
    }
    tri(a,eave,r,top,t,top);tri(a,eave,t,top,d,eave)
    tri(r,top,b,eave,c,eave);tri(r,top,c,eave,t,top)
    for(const [p,q,ridge] of [[a,b,r],[c,d,t]]){
     if(hip){tri(p,eave,q,eave,ridge,top);continue}
     corner(p,eave,true);corner(q,eave,true,p.distanceTo(q)/7.4);corner(ridge,top,true,p.distanceTo(q)/14.8)
    }
    continue
   }
   const pts=rings.flat()
   for(const face of T.ShapeUtils.triangulateShape(outer,rings.slice(1))){
    const [u,v,w]=face.map(i=>pts[i]);const cross=(v.x-u.x)*(w.y-u.y)-(v.y-u.y)*(w.x-u.x)
    for(const p of cross<0?[u,v,w]:[u,w,v]){tops.push(p.x,top,p.y);roofUV.push((p.x-cx)/8,(p.y-cz)/8);roofKeys.push(key+6);roofPaint.push(...paint)}
   }
  }
  // Utility poles and street trees (none at low quality); kept clear of the railway and buildings.
  const level=this.quality==='low'?0:this.quality==='high'?2:1
  const plan=furniturePlan(data.r,data.b.map(b=>b[1] as number[]),x0,z0,sample,(x,z)=>this.nearTrack(x,z)||this.skyline.clashes(x,z,.8,.8,sample(x,z)??0),level)
  if(plan.poles.length||plan.trees.length)group.add(this.furniture.build(plan))
  const entry:Entry={group}
  if(walls.length||tops.length){
   const blocks=new T.Group();blocks.name='Surveyed buildings'
   if(walls.length){entry.walls=new T.Mesh(this.geometry(walls,uv,wallKeys,wallPaint),this.skins.material(mode));entry.walls.receiveShadow=true;blocks.add(entry.walls)}
   if(tops.length)blocks.add(new T.Mesh(this.geometry(tops,roofUV,roofKeys,roofPaint),this.skins.material(mode)));group.add(blocks)
  }
  this.scene.add(group);return entry
 }
 /** Within TRACK_KEEP (+ opposite track and sample spacing) of the open course centreline. */
 private nearTrack(x:number,z:number){
  const i=Math.floor(x/64),j=Math.floor(z/64),r=TRACK_KEEP+5
  for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++)for(const p of this.tracks.get(key(a,b))??[])if((x-p.x)**2+(z-p.z)**2<r*r)return true
  return false
 }
 private drop(e:Entry){e.group.removeFromParent();e.group.traverse(m=>{if(m.userData.shared)(m as T.InstancedMesh).dispose();else if(m instanceof T.Mesh||m instanceof T.LineSegments)m.geometry.dispose()})}
 update(d:number,quality:string,mode:LightMode,streetEye?:{x:number;z:number;node:number}){
  if(this.dead)return
  if(quality!==this.quality){this.quality=quality;for(const e of this.sectors.values())this.drop(e);this.sectors.clear();this.previous=''}
  if(streetEye&&!this.requested){
    this.requested=true
    void fetch('/data/stations/entrance-blocks-odbl.json').then(r=>r.ok?r.json():null).then(a=>{
      if(!this.dead&&a?.sites){this.siteData=a;this.previous=''}
    }).catch(()=>{})
  }
  const site=streetEye&&this.siteData?.sites[streetEye.node]
  const node=site?streetEye?.node:undefined
  if(this.selected!==node){
    const old=this.siteData?.sites[this.selected??0]??{}
    for(const id of new Set([...Object.keys(old),...Object.keys(site??{})])){
      const e=this.sectors.get(id);if(e){this.drop(e);this.sectors.delete(id)}
    }
    this.selected=node;this.previous=''
  }
  if(!this.available.size&&!site)return
  const c=this.course,p=streetEye??c.frame(d),i=Math.floor(p.x/256),j=Math.floor(p.z/256)
  const active=(!!streetEye||!c.tunnel(d)||!c.tunnel(d+260)||!c.tunnel(d-260))&&!arakawa(c,d),radius=quality==='low'?1:2
  const state=key(i,j)+':'+active+':'+radius
  if(this.previous!==state){
   this.previous=state;const near:{id:string;dist:number}[]=[]
   if(active)for(let a=i-radius;a<=i+radius;a++)for(let b=j-radius;b<=j+radius;b++){
    const id=key(a,b);if(this.available.has(id)||site?.[id])near.push({id,dist:(a+.5-p.x/256)**2+(b+.5-p.z/256)**2})
   }
   near.sort((a,b)=>a.dist-b.dist);this.ordered=near.map(n=>n.id);this.wanted=new Set(this.ordered)
   for(const [id,e] of this.sectors)if(!this.wanted.has(id)){this.drop(e);this.sectors.delete(id)}
   for(const [id,request] of this.inflight)if(!this.wanted.has(id))request.abort()
   for(const id of this.ready.keys())if(!this.wanted.has(id))this.ready.delete(id)
  }
  if(mode!==this.mode){this.mode=mode;if(this.sectors.size)this.skins.material(mode)}
  let uploaded=false
  for(const id of this.ordered){
   if(this.sectors.has(id)||!site?.[id]&&(this.failed.has(id)||this.inflight.has(id)))continue
   const data=site?.[id]??this.ready.get(id)
   if(data){if(!uploaded){this.sectors.set(id,this.make(id,data,mode,site?.[id]?'entrance':'corridor'));this.ready.delete(id);uploaded=true}continue}
   if(this.inflight.size>=3)continue
   const req=new AbortController();this.inflight.set(id,req)
   Promise.all([
    this.base.has(id)?fetch('/data/streets/'+id.replace(',','_')+'.json',{signal:req.signal})
     .then(r=>{if(!r.ok)throw Error('Street tile '+r.status);return r.json() as Promise<StreetTile>}):null,
    this.packs.read(id,req.signal).catch(()=>({r:[],b:[]} as StreetTile))
   ]).then(([base,more])=>base?{r:base.r.concat(more.r),b:base.b.concat(more.b)}:more)
   .then(tile=>{if(!this.dead&&this.wanted.has(id))this.ready.set(id,tile)})
   .catch(()=>{if(!req.signal.aborted)this.failed.add(id)})
   .finally(()=>this.inflight.delete(id))
  }
 }
 dispose(){this.dead=true;this.packs.dispose();for(const q of this.inflight.values())q.abort();for(const e of this.sectors.values())this.drop(e)
  this.ready.clear();this.sectors.clear();this.foot.dispose();this.asphalt.dispose();this.skins.dispose();this.furniture.dispose()}
}
