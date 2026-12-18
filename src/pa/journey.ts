import type {Dir,Journey,Network} from '../lines.ts'
import {confirmedSide} from './sides.ts'
import type {Platform} from '../course.ts'
import {throughRoutes} from '../through.ts'
import {displayLine,displayText} from '../identity.ts'
import {serviceEnglish} from '../i18n.ts'
import {graphFor,type StationMarker} from '../station-picker/stations.ts'
import type {AnnounceInfo,AnnounceKind,Names} from '../announce.ts'

type Ride={plan:Journey;current:Platform;target:Platform;final:Platform}
const names=(ja:string,en:string):Names=>({ja,en:en||ja})
const routeNames=(code:string)=>{const l=displayLine(code);return names(l.name,l.en)}
const stockTypes:Record<string,string>={'Fライナー':'F-Liner','S-TRAIN':'S-TRAIN','THライナー':'TH Liner'}
function serviceLabel(plan:Journey){
  // No feed category means unknown, not a local train.
  const raw=(plan.train?plan.train.type:plan.service?.type??'各駅停車')?.normalize('NFKC')
  if(!raw||raw==='種別不明')return
  const ja=stockTypes[raw]?raw:displayText(raw),en=stockTypes[raw]??serviceEnglish(raw)
  return names(ja,en==='Service type unavailable'?ja:en)
}
function hostAt(m:StationMarker|undefined,p:Journey,i:number,d:Dir){
  if(!throughRoutes[p.line.code])return p.line.code
  return m?.boardings.find(b=>b.line.code===p.line.code&&b.index===i&&b.dir===d)?.host.code
}
export function announcementFor(net:Network,s:Ride,event:string){
  const end=s.current.index===s.final.index
  const outside=s.plan.train?.destination?.trim()
  const boundary=!!outside&&outside!==s.final.stop.name
  const kind:AnnounceKind|undefined=event==='depart'?'depart':event==='approach'?'approach':
    event==='arrival'&&end?(boundary?'boundary':'terminus'):undefined
  if(!kind)return
  const shown=event==='arrival'?s.current:s.target
  const p=s.plan,g=graphFor(net),d=p.dir,back=d===1?-1:1
  // At a seam, the arriving and departing edges can belong to different operators.
  // Rolling-stock selection can wrap/copy the route object; the shared station graph owns canonical lines.
  const ref={line:net[p.line.code]??p.line,index:shown.i}
  const m=g.of(ref,back),nextMarker=g.of(ref,d)
  const arriving=hostAt(m,p,shown.i,back),leaving=hostAt(nextMarker,p,shown.i,d)
  const cur=hostAt(g.of({line:p.line,index:s.current.i},d),p,s.current.i,d)
  const ids=new Set<string>()
  const include=(other:StationMarker)=>other.platforms.forEach(b=>ids.add(b.line.code))
  if(m){
    include(m)
    for(const e of g.linksAt(m))if(e.kind==='exit-gates')include(e.a===m?e.b:e.a)
  }
  if(arriving)ids.delete(arriving)
  const continuation=shown.index!==s.final.index&&leaving&&arriving&&leaving!==arriving?leaving:undefined
  if(continuation)ids.delete(continuation)
  const dest=boundary?Object.values(net).flatMap(l=>l.stops).find(st=>st.name===outside):s.final.stop
  const line=routeNames(cur??arriving??p.line.code)
  const info:AnnounceInfo={lineJa:line.ja,lineEn:line.en,nextJa:shown.stop.name,nextEn:shown.stop.en||shown.stop.name,
    destJa:dest?.name||outside||'',destEn:dest?.en||outside||'',last:shown.index===s.final.index&&!boundary,
    skipped:Math.max(0,shown.index-s.current.index-1),
    // Don't promote a representative platform or an arbitrary OSM source flag to a verified door.
    side:confirmedSide(arriving,shown.stop.name,d,shown.side),service:serviceLabel(p),transfers:[...ids].map(routeNames),
    through:continuation?routeNames(continuation):undefined}
  return {kind,info,journey:p,key:kind+':'+shown.index}
}
