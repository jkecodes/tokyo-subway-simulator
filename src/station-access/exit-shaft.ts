/** Template exit: encloses the procedural walkable exit flight and carries it to a street
 * housing at the drawn ground level, so neither the climb nor the top of it exposes the
 * outside of the tunnel/station box. The walkable part is untouched: everything here is
 * outside the walk's lateral bounds, above its headroom or beyond its end barrier. */
import type {Batch} from '../scene/geometry.ts'
import type {Course,Platform} from '../course.ts'
import type {ComplexSurvey} from './atlas.ts'
import {stairOpening,stationCeiling,stationStairSpec} from './geometry.ts'
import {stairwellCover} from './canopy.ts'
import {endOfExit,flight} from './walker.ts'
import {archetypeSpecs,exitPalette,exitRef,hash,operatorFamily,primaryExit,stationArchetype,type ExitArchetype,type ExitPalette} from './exit-archetypes.ts'
import {apronParts,emitCourse,ensureExitMaterials,gridPoints,housingParts,plateKey,sampleRelief,slab,slope,span,type Housing,type Part} from './exit-housing.ts'

type Surface=(x:number,z:number)=>number|null
/** Half the walk's floor width (AccessScene draws 2.64 m floors); walls stay outside it. */
export const walkHalf=1.32
const wallIn=1.38,wallOut=1.5
const lining:Record<ExitArchetype,[string,number,string,number]>={
  canopy:['sf-glazed-tile',0xe9e5da,'base',0xd8d6cf],
  glass:['sf-perforated-panel',0xd5d6d2,'exit-anodized',0x9aa0a4],
  building:['sf-terrazzo',0xd6cfc2,'base',0xe2ded5],
  kiosk:['sf-mosaic',0xcfdcd6,'base',0xd9d7cf],
  lift:['exit-enamel',0xdfe3e4,'base',0xd4d8da]
}
export type ExitMode='street'|'shallow'|'closed'
export type TemplatePlan={
  /** Local nosing polyline of walk flight + visual climb. */
  line:[number,number][]
 
  mode:ExitMode;arch:ExitArchetype;pal:ExitPalette;ref:string;escalator:boolean
  /** Local frame origin: d at the top nosing of the last climb, track-right x, rail-relative y. */
  d0:number;x0:number;y0:number
  top:number;landing:number;end:number;climb:number
  parts:Part[];apron:Part[];housing?:Housing;street?:number;low?:number
}
const frameXY=(c:Course,d:number,x:number):[number,number]=>{const p=c.frame(d);return [p.x-p.dz*x,p.z+p.dx*x]}

/** The exit id the template flight's street housing shows (and in-station signs should show). */
export function templateExitRef(c:Course,st:Platform,survey?:ComplexSurvey){
  const s=stationStairSpec(c,st)
  return exitRef(primaryExit(survey,frameXY(c,s.d+s.run+endOfExit,s.x)))
}

/** Nosing polyline of the visual climb from the end barrier to street level, local to its top. */
function climbProfile(climb:number,escalator:boolean){
  const pts:[number,number][]=[]
  if(escalator){
    const run=climb/slope
    pts.push([-run-1.2,-climb],[-run,-climb],[0,0])
    return {pts,length:run+1.2}
  }
  const flights=Math.max(1,Math.ceil(climb/3.04)),rise=climb/flights,steps=Math.max(1,Math.round(rise/flight.riser)),run=steps*flight.tread
  let u=0,y=0
  pts.unshift([0,0])
  for(let f=0;f<flights;f++){
    u-=run;y-=rise;pts.unshift([u,y])
    if(f<flights-1){u-=1.5;pts.unshift([u,y])}
  }
  pts.unshift([u-.2,y])
  return {pts,length:-u+.2,steps,rise}
}

export function templateExitPlan(c:Course,st:Platform,survey:ComplexSurvey|undefined,surface?:Surface):TemplatePlan|undefined{
  if(st.outside)return
  const spec=stationStairSpec(c,st)
  if(spec.rise<=0)return
  const top=spec.d+spec.run,x0=spec.x,h=spec.floor+spec.rise+.36,h2=h+flight.steps*flight.riser
  const dFlight=top+flight.exit,landing=dFlight+flight.steps*flight.tread,end=top+endOfExit,dc0=end+.45
  const arch=stationArchetype(c.line.code,c.line.stops,st.stop),family=operatorFamily(c.line.code)
  const pal=exitPalette(arch,family,st.stop.name,c.line.color),spec2=archetypeSpecs[arch]
  const ref=exitRef(primaryExit(survey,frameXY(c,end,x0)))
  const ground=(d:number,x:number)=>{const [X,Z]=frameXY(c,d,x);return surface?.(X,Z)??null}
  const fallback=st.ground
  const relief=(d0:number,r:{u0:number;u1:number;v0:number;v1:number})=>
    sampleRelief(gridPoints(r,(u,v)=>frameXY(c,d0+u,x0+v)),surface)??(fallback===undefined?null:{low:fallback,high:fallback})
  const lid=stairwellCover(spec,stairOpening(spec),stationCeiling(c,st),h)
  const walk:[number,number][]=[[dFlight,h],[landing,h2]]
  const close=(why:ExitMode)=>closedPlan(c,st,{arch,pal,ref,top,landing,end,x0,h2,walk,lid,mode:why})
  const probe=ground(end+2,x0)??fallback
  if(probe===undefined||probe===null)return close('closed')
  let climb=probe-c.frame(end).y-h2,mode:ExitMode=climb>.3?'street':'shallow'
  let escalator=false,d0=landing,y0=h2,street=0,low=0,profile:[number,number][]=[]
  if(mode==='street'){
    escalator=climb>14||(climb>7.5&&arch!=='canopy'&&arch!=='kiosk')
    // Fixed point: the climb's length moves the mouth, which moves the ground under it.
    for(let i=0;i<8;i++){
      d0=dc0+climbProfile(climb,escalator).length
      const r=relief(d0,{u0:-spec2.cover-3,u1:spec2.front+6,v0:-walkHalf-8,v1:walkHalf+8})
      if(!r)return close('closed')
      street=r.high+.03;low=r.low
      const next=street-c.frame(d0).y-h2
      if(next<=.3){mode='shallow';break}
      const done=Math.abs(next-climb)<1e-4;climb=next
      if(done)break
    }
    if(mode==='street'){
      const p=climbProfile(climb,escalator);d0=dc0+p.length;y0=h2+climb;profile=p.pts
      // Residual of the iteration (sub-millimetre): the paving takes the housing floor's level.
      street=y0+c.frame(d0).y;low=Math.min(low,street)
    }
  }
  if(mode==='shallow'){
    d0=landing;y0=h2;climb=0;escalator=false
    const r=relief(d0,{u0:-spec2.cover-3,u1:spec2.front+6,v0:-walkHalf-8,v1:walkHalf+8})
    if(!r)return close('closed')
    street=y0+c.frame(d0).y;low=r.low
  }
  const front=mode==='shallow'?end+.35-d0+.3:0
  const local=(d:number,y:number):[number,number]=>[d-d0,y-y0]
  // Walk flight + continuation nosing polyline (local), used for walls, soffit and the back wall.
  const line:[number,number][]=[...walk.map(([d,y])=>local(d,y))]
  if(mode==='street'){line.push(local(dc0,h2));for(const [u,y] of profile)if(u>line.at(-1)![0]+.001)line.push([u,y])}
  // The housing reaches back until the enclosure's ceiling (nosing + 2.87) is at least a paving
  // depth below the street; on a short climb that is over the walk flight itself. Behind that
  // the paving can close over the shaft. Shallow: it covers the whole walk flight.
  const wallDepth=arch==='building'?0:spec2.side
  let cover=spec2.cover
  if(mode==='shallow')cover=landing-dFlight
  else{
    let u=-spec2.cover-wallDepth
    while(u>line[0][0]&&nosingAt(line,u)+2.87+.36>0)u-=.1
    cover=Math.max(spec2.cover,-u-wallDepth)
  }
  const uWall=-cover-wallDepth
  // Back wall sits on the ceiling below it: the concourse's (h+2.86) or the climb's soffit.
  const backBottom=nosingAt(line,uWall)+2.87
  const housing=housingParts(arch,pal,{lane:walkHalf,front,cover,backBottom,seed:hash(st.stop.name+st.stop.code)})
  // Never lay a street over an open track: the whole housing/apron/road span must stay in tunnel.
  const road=6.5
  for(let d=d0+housing.footprint.u0-4;d<=d0+housing.front+spec2.apronFront+road+1;d+=2)if(!c.tunnel(d))return close('closed')
  const parts:Part[]=[]
  // Platform stairwell lid (rail-relative boxes from canopy.ts).
  const [liningKey,liningColor,ceilKey,ceilColor]=lining[arch]
  for(const r of lid)parts.push({key:r.role==='wall'||r.role==='end'?liningKey:ceilKey,color:r.role==='wall'?liningColor:ceilColor,u:r.d-d0,v:r.x-x0,y:r.y-y0,w:r.w,h:r.h,l:r.l,pitch:r.pitch})
  const clipU=uWall+.02
  enclose(parts,line,clipU,liningKey,liningColor,ceilKey,ceilColor)
  if(mode==='street')climbParts(parts,profile,escalator,pal)
  // Under the strip behind the housing: the concourse ceiling (shallow) or the climb's soffit,
  // highest where it meets the housing. Skirts elsewhere stop well above the tunnel box.
  const railAt=c.frame(d0).y,underTop=(mode==='shallow'?h+2.86:nosingAt(line,housing.footprint.u0)+y0+2.87)+railAt
  const apron=apronParts(housing.footprint,{level:street,low,side:spec2.apron,back:2.5,front:spec2.apronFront,road,pal,seed:hash(st.stop.code),mouth:{v0:-1,v1:1},
    deepFloor:railAt+6.5,under:{halfWidth:wallOut+.1,top:underTop,sides:mode==='shallow'}})
  return {line,mode,arch,pal,ref,escalator,d0,x0,y0,top,landing,end,climb,parts:parts.concat(housing.parts),apron,housing,street,low}
}

/** Height of a nosing polyline at u (clamped to its ends). */
export function nosingAt(line:[number,number][],u:number){
  if(u<=line[0][0])return line[0][1]
  for(let i=1;i<line.length;i++){const [ua,ya]=line[i-1],[ub,yb]=line[i];if(u<=ub)return ub-ua<1e-6?yb:ya+(yb-ya)*(u-ua)/(ub-ua)}
  return line.at(-1)![1]
}
/** Side walls, ceiling and lamps along a nosing polyline, up to clipU (local u). */
function enclose(parts:Part[],line:[number,number][],clipU:number,lk:string,lc:number,ck:string,cc:number){
  for(let i=1;i<line.length;i++){
    let [ua,ya]=line[i-1],[ub,yb]=line[i]
    if(ua>=clipU)break
    if(ub>clipU){yb=ya+(yb-ya)*(clipU-ua)/(ub-ua);ub=clipU}
    if(ub-ua<.01)continue
    const lo=Math.min(ya,yb),hi=Math.max(ya,yb)
    for(const s of [-1,1])parts.push(span(lk,lc,ua-.06,ub+.06,s*wallIn,s*wallOut,lo-.8,hi+2.98))
    if(Math.abs(yb-ya)<.005)parts.push(span(ck,cc,ua-.03,ub+.03,-wallOut,wallOut,ya+2.75,ya+2.87))
    else{
      const p=slab(ck,cc,ua,ya+2.75,ub,yb+2.75,-wallOut,wallOut,.12)
      // slab() hangs below its line; a soffit sits above it.
      p.u-=Math.sin(p.pitch!)*.12;p.y+=Math.cos(p.pitch!)*.12;p.l+=.04;parts.push(p)
    }
    for(let u=ua+1.2;u<ub-.3;u+=3.1){
      const y=ya+(yb-ya)*(u-ua)/(ub-ua)
      parts.push(span('lamp',0xffffff,u-.5,u+.5,-.07,.07,y+2.71,y+2.75))
    }
  }
}

/** Visual stair (or escalator + stair) beyond the end barrier. Never walkable. */
function climbParts(parts:Part[],line:[number,number][],escalator:boolean,pal:ExitPalette){
  for(let i=1;i<line.length;i++){
    const [ua,ya]=line[i-1],[ub,yb]=line[i]
    if(Math.abs(yb-ya)<.005){parts.push(span('sf-granite',pal.floor,ua,ub,-wallIn,wallIn,ya-.32,ya-.02));continue}
    if(escalator){
      parts.push(slab('steel',0x3c4246,ua,ya-.05,ub,yb-.05,-wallIn,-.1,.9))
      parts.push(slab('sf-ribbed-metal',0x9ba1a3,ua,ya,ub,yb,-1.2,-.22,.05))
      for(const v of [-1.25,-.15]){
        const g=slab('glass',pal.glass,ua,ya+.95,ub,yb+.95,v-.015,v+.015,.9);parts.push(g)
        parts.push(slab('rubber',0x16181a,ua,ya+1.02,ub,yb+1.02,v-.05,v+.05,.07))
      }
    }
    const n=Math.max(1,Math.round((yb-ya)/flight.riser)),r=(yb-ya)/n,t=(ub-ua)/n,v0=escalator?-.08:-wallIn+.02
    for(let j=0;j<n;j++){
      const top=ya+(j+1)*r,a=ua+j*t
      parts.push(span('sf-granite',pal.floor,a,a+t,v0,wallIn-.02,top-.45,top))
      parts.push(span('paint',0xd9b446,a+.01,a+.05,v0+.05,wallIn-.07,top,top+.008))
    }
    parts.push(slab('steel',0xc4c7c5,ua,ya+.88,ub,yb+.88,wallIn-.1,wallIn-.04,.05))
  }
}

/** No terrain/ground estimate or the street would sit over open track: end the walk in a
 * closed, lit landing hall with an end wall instead of an open void. */
function closedPlan(c:Course,st:Platform,o:{arch:ExitArchetype;pal:ExitPalette;ref:string;top:number;landing:number;end:number;x0:number;h2:number;walk:[number,number][];lid:ReturnType<typeof stairwellCover>;mode:ExitMode}):TemplatePlan{
  const d0=o.landing,y0=o.h2,parts:Part[]=[]
  const [lk,lc,ck,cc]=lining[o.arch]
  for(const r of o.lid)parts.push({key:r.role==='wall'||r.role==='end'?lk:ck,color:r.role==='wall'?lc:cc,u:r.d-d0,v:r.x-o.x0,y:r.y-y0,w:r.w,h:r.h,l:r.l,pitch:r.pitch})
  const line:[number,number][]=[...o.walk.map(([d,y]):[number,number]=>[d-d0,y-y0]),[o.end+.6-d0,0]]
  enclose(parts,line,Infinity,lk,lc,ck,cc)
  const e=o.end+.5-d0
  parts.push(span(lk,lc,e,e+.14,-wallOut,wallOut,-.8,2.98))
  parts.push(span('gloom',0x020509,e-.01,e,-.9,.9,0,2.2))
  parts.push({key:'paint',color:o.pal.plate,u:e-.02,v:0,y:2.5,w:1.6,h:.4,l:1,plane:Math.PI})
  void c;void st
  return {line,mode:'closed',arch:o.arch,pal:o.pal,ref:o.ref,escalator:false,d0,x0:o.x0,y0,top:o.top,landing:o.landing,end:o.end,climb:0,parts,apron:[]}
}

/** Build the template exit into a station batch. */
export function templateExit(b:Batch,st:Platform,survey:ComplexSurvey|undefined,surface?:Surface){
  const plan=templateExitPlan(b.course,st,survey,surface)
  if(!plan)return
  ensureExitMaterials(b.kit)
  const key=plateKey(b,plan.arch,plan.pal,{ref:plan.ref,station:st.stop.name})
  if(key)for(const p of plan.parts)if(p.plane!==undefined&&p.key==='paint'&&p.color===plan.pal.plate){p.key=key;p.color=0xffffff}
  emitCourse(b,plan.parts.concat(plan.apron),plan.d0,plan.x0,plan.y0)
  return plan
}
