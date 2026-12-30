import {loadShops} from './shopfronts.ts'
import {entrance} from '../commerce/registry.ts'
import {Course,loadTracks,type Platform} from '../course.ts'
import type {Network} from '../lines.ts'
import {lineName} from '../i18n.ts'
import {unzip} from '../city.ts'
import {terrain} from '../infrastructure/ground.ts'
import type {StreetTile} from '../streets/geometry.ts'
import type {UrbanIndex} from '../streets/urban.ts'
import {stationSurvey} from './atlas.ts'
import {Complex,staysBelow} from './complex.ts'
import {complexPlan,coursesAt,faceAt,handBuilt,landingNear,COMPLEX_RADIUS} from './complex-plan.ts'
import {isThrough} from '../through.ts'
import {ComplexTrip,type ComplexTarget} from './complex-trip.ts'
import {carriageways,cityStreets,exitStreet,groundOf,placeHeadhouse,TrackIndex,urbanNear,cellsNear} from './exit-street.ts'
import {exitName,type RealExit} from './exits.ts'
import {flight,type Walker} from './walker.ts'

/** How close (m along the platform) to the platform stair a transfer walk may start. */
export const TRANSFER_REACH=3
/** World-side owner of the generic complex: builds it for the station the player stands at,
 * offers real exits from the unpaid concourse and transfers from the platform, and loads the
 * street data an exit needs. Stations with hand-built walks (Shibuya, Kanda) are left alone. */
/** The commerce site and end that `line`'s gate at this complex's station opens on (commerce/registry.ts entrance), if any. */
export function shopEntrance(net:Network,c:Complex,line:string){
  const f=c.plan.faces.find(x=>x.line===line),code=f&&net[f.code]?.stops.find(s=>s.name===c.plan.station)?.code
  return code?entrance(code):undefined
}
export class ComplexControl{
  complex?:Complex;face?:string;trip?:ComplexTrip
  private key='';private courses=new Map<string,Course|null>()
  private urban?:Promise<UrbanIndex|null>;private packs=new Map<string,Promise<Record<string,StreetTile>|null>>()
  private city?:Promise<Int16Array|null>
  private dead=false
  /** Build the complex for this stop (async: other lines' courses need the track data). */
  async prepare(net:Network,course:Course,st:Platform){
    const key=course.line.code+course.dir+':'+st.stop.code
    if(this.key===key||handBuilt.has(st.stop.name)){if(handBuilt.has(st.stop.name)){this.complex=undefined;this.face=undefined;this.key=key}return}
    this.key=key;this.complex=undefined;this.face=undefined;this.net=net;this.done.clear()
    let tracks
    try{tracks=await loadTracks()}catch{return}
    if(this.dead||this.key!==key)return
    // p65 (Muse p61 QA: one 新宿 exit read 「南西側 約390m」 on the station map and 「約90m」 in the game): the complex's centre is
    // the station's first stop in network order (within COMPLEX_RADIUS), as the station map and the headless audits
    // build it, not the stop the player arrived at. Unnumbered exit names (their side and distance from the centre) and
    // the set of exits then no longer depend on which line the player came in on.
    const own={x:st.stop.x,y:st.stop.y}
    const first=Object.values(net).flatMap(l=>l.stops).find(s=>s.name===st.stop.name&&Math.hypot(s.x-own.x,s.y-own.y)<=COMPLEX_RADIUS)
    const centre=first?{x:first.x,y:first.y}:own,ground=(x:number,z:number)=>terrain?.at(x,z)??null
    const survey=stationSurvey({name:st.stop.name,x:centre.x,y:centre.y})
    let current:{course:Course;st:Platform}[]=[]
    const build=(courses:{course:Course;st:Platform}[])=>{
      current=courses
      const plan=complexPlan({name:st.stop.name,centre,courses,origin:{course,st},survey,ground})
      if(this.orient.size)plan.inward=Object.fromEntries(this.orient)
      this.complex=new Complex(plan);this.face=faceAt(course,st,ground).id
    }
    // Exits first (they need only this course); other lines' courses follow, one per frame,
    // so stepping off at a big interchange never freezes the game.
    this.orient.clear()
    build([])
    // (Their street data loads meanwhile; they are turned once every line is in, so where a headhouse stands never depends
    // on how far the loading had come: the same station has the same plan each time, p59.)
    let linesIn!:()=>void;const lines=new Promise<void>(r=>{linesIn=r})
    void this.orientExits(key,lines,()=>[{course,st},...current],build).finally(()=>{if(this.key===key)this.done.add('orient')})
    const wanted:[string,1|-1][]=[]
    for(const [code,line] of Object.entries(net))if(!isThrough(code)&&line.stops.some(s=>s.name===st.stop.name&&Math.hypot(s.x-centre.x,s.y-centre.y)<=COMPLEX_RADIUS))for(const dir of [1,-1] as const)wanted.push([code,dir])
    for(const [code,dir] of wanted){
      const k=code+dir
      if(this.courses.has(k)||(code===course.line.code&&dir===course.dir))continue
      await new Promise(r=>setTimeout(r,0))
      if(this.dead||this.key!==key)return
      this.courses.set(k,tracks[code]&&net[code]?new Course(net[code],dir,tracks):null)
    }
    const make=(code:string,dir:1|-1)=>code===course.line.code&&dir===course.dir?course:this.courses.get(code+dir)??undefined
    build(coursesAt(net,st.stop.name,centre,make))
    this.done.add('courses');linesIn()
  }
  /** Which parts of the complex for the current stop are in: every line's course ('courses'), the exits turned to
   * their street data ('orient'). Until both, the complex is rebuilt as they come (a new Complex each time). */
  private done=new Set<'courses'|'orient'>()
  /** The complex for this stop is final: every line in, every exit turned (no further rebuild). */
  get settled(){return !!this.complex&&this.done.has('courses')&&this.done.has('orient')}
  /** Exit key → direction of its stair, chosen once from the street data (the same placement the
   * street walk uses: the mapped shelter outline, else a surround clear of buildings, avenues and
   * train envelopes), so the stair the player climbs is the stair the headhouse covers. */
  private orient=new Map<string,[number,number]>()
  private async orientExits(key:string,lines:Promise<void>,courses:()=>{course:Course;st:Platform}[],build:(c:{course:Course;st:Platform}[])=>void){
    const c=this.complex;if(!c)return
    const ground=groundOf((x,z)=>terrain?.at(x,z)??null,0)
    const found:{e:RealExit;data:Awaited<ReturnType<ComplexControl['streetData']>>}[]=[]
    for(const e of c.plan.exits){
      if(staysBelow(e)||e.connects!=='street'&&e.connects!=='building'&&e.connects!=='pedestrian_deck'&&e.connects!=='other')continue
      try{found.push({e,data:await this.streetData(e.x,e.z)})}catch{break}
      if(this.dead||this.key!==key)return
    }
    await lines
    if(this.dead||this.key!==key)return
    for(const {e,data} of found){
      const now=this.complex!,inward=now.inward.get(e.key)??[1,0],rises=(now.net.nodes['F:'+e.key]?.[2]??0)<0
      const tracks=new TrackIndex(courses().map(q=>q.course),{x:e.x,z:e.z,r:60})
      const h=placeHeadhouse(e,inward,rises,data.buildings,tracks,ground,carriageways(data.ways))
      if(h.kind!=='none'||h.osm!==undefined||h.doorway)this.orient.set(e.key,[h.ux,h.uz])
    }
    if(this.orient.size&&!this.dead&&this.key===key)build(courses().slice(1))
  }
  get originFace(){return this.face?this.complex?.face(this.face):undefined}
  /** Other lines' departing platforms. */
  transfers(){const f=this.originFace;return f?this.complex!.plan.faces.filter(x=>x.line!==f.line):[]}
  /** The exits the unpaid concourse's menu offers: every exit of the station, as the free-walk area lists them (p67:
   * 新宿's platform walk, from the lines that reach its commerce sites, offered JR's nearest 43 of the 82). */
  exits():RealExit[]{return this.complex?.plan.exits??[]}
  /** Platform distance of the landing a transfer starts from: the platform stair foot. */
  startD(w:Walker){return w.stair.d-1}
  get eastKosugi(){const f=this.originFace;return this.complex?.plan.station==='武蔵小杉'&&(f?.line==='JS'||f?.line==='JO')}
  atPaidTransfer(w:Walker){return this.eastKosugi&&w.upper&&w.positionName==='paid-concourse'}
  canTransfer(w:Walker|undefined){return !!w&&!this.trip&&(!w.upper||this.atPaidTransfer(w))&&w.paid&&this.transfers().length>0}
  nearTransfer(w:Walker){return this.atPaidTransfer(w)||Math.abs(this.startD(w)-w.d)<=TRANSFER_REACH}
  canExit(w:Walker|undefined){
    return !!w&&!this.trip&&w.upper&&!w.paid&&!w.inPassage&&this.exits().length>0&&w.u>flight.gate+.9&&!w.nearJunction
  }
  begin(target:ComplexTarget,w:Walker,ctx:ConstructorParameters<typeof ComplexTrip>[3]){
    const c=this.complex,f=this.originFace;if(!c||!f||this.trip)return false
    if(target.kind==='face'){
      if(!this.canTransfer(w)||!this.nearTransfer(w)||!c.face(target.face)||c.face(target.face)!.line===f.line)return false
      this.trip=new ComplexTrip(c,this.atPaidTransfer(w)?'K:'+f.line:'P:'+f.id,target,ctx)
    }else{
      if(!this.canExit(w)||!c.exit(target.exit))return false
      this.trip=new ComplexTrip(c,'U:'+f.line,target,ctx)
      void this.prepareStreet(this.trip)
    }
    return true
  }
  end(){this.trip?.dispose();this.trip=undefined}
  /** Street line work, buildings and nearby track envelopes for the trip's exit. */
  private async prepareStreet(trip:ComplexTrip){
    const e=trip.exit,c=trip.complex;if(!e||trip.sealed)return
    const got=await this.streetModel(e,c,q=>c.inward.get(q.key)??[1,0],()=>this.dead||this.trip!==trip)
    if(!got||this.dead||this.trip!==trip)return
    trip.inside.addShops(got.shops)
    trip.model=got.model
  }
  /** The street walk model of exit `e` (map data, buildings, headhouse, nearby track envelopes) and the station's
   * shops; undefined when the data cannot be loaded or `stale()` turns true while loading. `inward` gives each
   * exit's direction into the station (its stair). Shared by the guided exit walk and the free-walk station area. */
  async streetModel(e:RealExit,c:Complex,inward:(q:RealExit)=>[number,number],stale:()=>boolean=()=>this.dead){
    try{
      const [tracks,data,shops]=await Promise.all([loadTracks(),this.streetData(e.x,e.z),loadShops(c.plan.station)])
      if(stale())return
      // Every course with a stop within 2 km: its envelope near the exit must stay clear.
      const near:Course[]=[]
      for(const [code,line] of Object.entries(this.net??{}))if(line.stops.some(s=>Math.hypot(s.x-e.x,s.y-e.z)<2000))for(const dir of [1,-1] as const){
        const k=code+dir
        if(!this.courses.has(k)){await new Promise(r=>setTimeout(r,0));if(stale())return;this.courses.set(k,tracks[code]?new Course(line,dir,tracks):null)}
        const course=this.courses.get(k);if(course)near.push(course)
      }
      const index=new TrackIndex(near,{x:e.x,z:e.z,r:600})
      const ground=groundOf((x,z)=>terrain?.at(x,z)??null,0)
      const model=exitStreet({exit:e,others:c.plan.exits,ways:data.ways,buildings:data.buildings,data:data.data,tracks:index,ground,shops,
        inward,rises:q=>!staysBelow(q)&&(c.net.nodes['F:'+q.key]?.[2]??0)<0,
        code:q=>c.plan.faces.find(f=>f.line===c.exitLine.get(q.key))?.code??'G'})
      return {model,shops}
    }catch{return undefined/* the panel keeps reporting that the street is loading */}
  }
  net?:Network
  private async streetData(x:number,z:number,radius=260){
    this.urban??=fetch('/data/urban/index.json').then(r=>r.ok?r.json() as Promise<UrbanIndex>:null).catch(()=>null)
    const idx=await this.urban
    const packs=new Set<string>()
    if(idx)for(const k of cellsNear(x,z,radius))for(const [pack,keys] of Object.entries(idx.packs))if(keys.includes(k))packs.add(pack)
    if(packs.size){
      const cells:Record<string,StreetTile>={}
      for(const p of packs){
        let load=this.packs.get(p)
        if(!load){load=unzip('/data/urban/'+p+'.bin').then(b=>JSON.parse(new TextDecoder().decode(b)) as Record<string,StreetTile>).catch(()=>null);this.packs.set(p,load)}
        Object.assign(cells,await load??{})
      }
      const {ways,buildings}=urbanNear(cells,x,z,radius)
      if(ways.length)return {ways,buildings,data:'urban' as const}
    }
    this.city??=unzip('/data/city13.bin').then(b=>new Int16Array(b)).catch(()=>null)
    const city=await this.city
    const ways=city?cityStreets(city,x,z,radius):[]
    return {ways,buildings:[],data:ways.length?'basemap' as const:'none' as const}
  }
  faceIdAt(course:Course,st:Platform){return faceAt(course,st,(x,z)=>terrain?.at(x,z)??null).id}
  /** Platform landing for a face after a transfer restarts the run on the other line. */
  landing(course:Course,st:Platform){
    const f=faceAt(course,st,(x,z)=>terrain?.at(x,z)??null)
    return landingNear(course,st,f.x,f.z)
  }
  dispose(){this.dead=true;this.end()}
  /** Signs for the free-walk station area (area/view.ts): platform stairs, exits, gates and transfer doorways. */
  static areaSigns(net:Network,c:Complex){
    const g=ComplexControl.signs(net,c)
    return {
      face:(id:string)=>g.label({kind:'face',face:id}),
      exit:(e:RealExit)=>g.label({kind:'exit',exit:e.key}),
      gate:g.gate,exitLabel:g.exitLabel,
      // `way`: a doorway pair within the line's own paid side (area/view.ts) leads to its gates or to its platforms.
      portal:(line:string,paid:boolean,way?:'gate'|'platform')=>{
        if(line==='passage')return {ja:'地下連絡通路',en:'Underground passage',accent:'#6d7b84'}
        // p69 (新宿): a doorway into the commerce site the line's gate opens on (サブナード, 西口地下広場, 高島屋 2階 JR 口).
        if(line.startsWith('shop:')){const e=shopEntrance(net,c,line.slice(5));return e?{ja:e.site.title+'　方面',en:'To '+e.site.en,accent:'#6d7b84'}:{ja:'地下街　方面',en:'To the underground mall',accent:'#6d7b84'}}
        if(line.startsWith('exit:')){const e=c.exit(line.slice(5));return {ja:'出口 '+(e?exitName(e,'ja'):'')+'　方面',en:'To exit '+(e?exitName(e,'en'):''),accent:'#d8a23a'}}
        const f=c.plan.faces.find(x=>x.line===line),name=f?lineName(f.code):line,accent=f?net[f.code]?.color??'#888888':'#888888'
        if(paid&&way==='gate')return {ja:name+'　改札方面',en:'To the '+name+' gates',accent}
        if(paid&&way==='platform')return {ja:name+'　のりば',en:name+' · platforms',accent}
        return paid?{ja:name+'　のりかえ',en:'Transfer · '+name,accent}:{ja:name+'　改札方面',en:'To the '+name+' gates',accent}
      },
    }
  }
  /** Signs for the guided view. */
  static signs(net:Network,c:Complex){
    return {
      label:(t:ComplexTarget)=>{
        if(t.kind==='face'){const f=c.face(t.face)!;return {ja:lineName(f.code)+'　'+f.towards+'方面',en:lineName(f.code)+' · for '+f.towards,accent:net[f.code]?.color??'#888888'}}
        const e=c.exit(t.exit)!;return {ja:'出口 '+exitName(e,'ja')+(e.detail?'　'+e.detail:''),en:'Exit '+exitName(e,'en')+(e.detail?' · '+e.detail:''),accent:'#d8a23a'}
      },
      gate:(line:string)=>{const f=c.plan.faces.find(x=>x.line===line);return {ja:(f?lineName(f.code):line)+'　改札',en:(f?lineName(f.code):line)+' · fare gates',accent:f?net[f.code]?.color??'#888888':'#888888'}},
      exitLabel:(e:RealExit)=>({title:e.label,sub:c.plan.station+(e.detail?' · '+e.detail:'')}),
    }
  }
}
