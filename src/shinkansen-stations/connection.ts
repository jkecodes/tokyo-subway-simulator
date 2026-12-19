import type {Line,Network} from '../lines.ts'
import {sheetAt,type Sheet} from './profiles.ts'
import {type Result,type Pass} from './walk.ts'
export interface Run {id:string;number:string;label:string;dir:1|-1;stock:string;track:number;time:string}
type Catalogue={boardableRunsAt?:(c:string,s:string)=>Run[]}
// Independent features: no manufacture of services if core wasn't integrated.
const catalogue=Object.values(import.meta.glob<Catalogue>('../shinkansen/catalog.ts',{eager:true}))[0]
export type Choice={id:string;sheet:Sheet;access:'transfer'|'public';track:number;inbound:boolean;line:string;dir:1|-1;label:string;run?:Run;preview?:boolean}
export interface Landing {shinkansen:{station:string;line:string;public:boolean;track:number;run?:string};at:number}
export function choices(code:string,station:string,publicSide:boolean,net:Network,currentTrack?:number,available=(c:string,s:string)=>catalogue?.boardableRunsAt?.(c,s)??[]){
 const result:Choice[]=[]
 for(const sheet of sheetAt(code,station)){
   if(sheet.code===code){
     if(publicSide||!currentTrack||!sheet.tracks.includes(currentTrack))continue
     for(const jr of sheet.conventional){const line=net[jr],i=line?.stops.findIndex(s=>s.name===station)??-1;if(!line||i<0)continue
       for(const d of [1,-1] as const){if(i+d<0||i+d>=line.stops.length)continue
          result.push({id:jr+':'+d,sheet,access:'transfer',track:currentTrack,inbound:false,line:jr,dir:d,label:'JR '+line.name+' · '+line.stops[i+d].name+'方面'})}
     }
     const jr=sheet.conventional.find(c=>net[c]?.stops.some(s=>s.name===station))
     if(sheet.publicGate&&jr){const i=net[jr].stops.findIndex(s=>s.name===station);result.push({id:'exit:'+sheet.stop,sheet,access:'public',track:currentTrack,inbound:false,line:jr,dir:i+1<net[jr].stops.length?1:-1,label:sheet.publicGate+' · 出口'})}
     continue
   }
   if(publicSide&&!sheet.publicGate)continue
   const runs=net[sheet.code]?available(sheet.code,sheet.stop).filter(r=>sheet.tracks.includes(r.track)):[]
   for(const r of runs)result.push({id:r.id,sheet,access:publicSide?'public':'transfer',track:r.track,inbound:true,line:sheet.code,dir:r.dir,run:r,label:r.time+' '+r.label+' · '+r.track+'番線'})
   if(!runs.length)result.push({id:'inspect:'+sheet.stop,sheet,access:publicSide?'public':'transfer',track:sheet.tracks[0],inbound:true,line:sheet.code,dir:1,label:(publicSide?sheet.publicGate:sheet.transferGate)+' · 見学 / Gate only',preview:true})
 }
 return result
}
const at=(l:Line|undefined,n:string)=>{const s=l?.stops.find(s=>s.name===n);return l&&s?{line:l.code,operator:l.operator,station:n,metres:s.d}:undefined}
/** The actual fare owner responds synchronously; absent service, invalid location, refused
 * ticket or missing feature keeps the traveller on the side where they already stood. */
export function validation(p:Pass,ch:Choice,source:Line,net:Network,target:EventTarget=window):Result{
 if(ch.preview)return {ok:false,reason:'no-service'}
 const sh=at(net[p.sheet.code],p.sheet.station),jr=at(ch.inbound?source:net[ch.line],p.sheet.station)
 if(!sh||p.access==='transfer'&&!jr)return {ok:false,reason:'wrong-gate'}
 const allowed=p.enter?(ch.run?[ch.run.id]:(catalogue?.boardableRunsAt?.(p.sheet.code,p.sheet.stop)??[]).filter(r=>r.track===ch.track).map(r=>r.id)):[]
 if(p.enter&&!allowed.length)return {ok:false,reason:'no-service'}
 let answer:Result={ok:false,reason:'no-wallet'}
 target.dispatchEvent(new CustomEvent('rail:shinkansen-validation',{detail:{gate:{enter:p.enter,access:p.access,highSpeed:sh,conventional:jr,allowedRuns:allowed},respond:(d:Result)=>{answer=d}}}))
 return answer
}
