/** Walkable, bounded *station-side thresholds*, not indoor plans or through routes.
 * The catalog remains the provenance ledger, not a list of magically connected stores. */
export interface Evidence {
 id:string;facility:string;relationship:string;sources:string[];publicHours:{open:string;close:string;zone:string}|null
 endpoints:{station:string;rideCode:string|null;groupId:string;exitLabel:string|null;level:string|null;fareSide:string|null;rideStatus:string}[]
}
export interface Landing{
 id:string;name:string;station:string;code:string;side:'inside'|'outside';exit:string|null;floor:string|null;source:string
 hours:readonly [number,number]|null;key:string
}
// Dedicated cases have independent destination geometry and should not acquire a bypass.
const dedicated=new Set(['azabudai-central-walk','toranomon-hills','marunouchi-oazo','coredo-muromachi-1',
 'forum-tokyo','shinjuku-subnade','newoman-shinjuku','takashimaya-shinjuku','shimbashi-shiodome','shiodome-city','solamachi','hibiya-fort-tower'])
export const normal=(s:string)=>s.normalize('NFKC').replace(/ケ/g,'ヶ')
export function clockMinute(s:string){if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(s))throw Error('Invalid local passage time: '+s)
 const [h,m]=s.split(':').map(Number);return h*60+m}
const endpointFacts:Record<string,{floor:string;source:string}>={
 'kyobashi-edogrand':{floor:'B1',source:'https://www.edogrand.tokyo/rental-space/'},
 'tokyo-square-garden':{floor:'B1',source:'https://tokyo-sg.com/?p=3963'},
}
export function derive(records:readonly Evidence[]){
 const result:Landing[]=[]
 for(const r of records){
  if(dedicated.has(r.id)||!['direct-endpoints','station-facility'].includes(r.relationship)||
   !r.sources.length||!r.sources.every(s=>s.startsWith('https://'))||new Set(r.endpoints.map(e=>e.groupId)).size!==1)continue
  for(const [n,e] of r.endpoints.entries()){
   // A numbered exit is not a floor. Refuse generic same-name, side-unknown and street walks.
   if(!e.rideCode||e.rideStatus!=='verified-stop'||(e.fareSide!=='inside'&&e.fareSide!=='outside')||!(e.exitLabel||e.level))continue
   const f=endpointFacts[r.id];const h=r.publicHours;if(h&&h.zone!=='Asia/Tokyo')continue
   result.push({id:r.id,key:r.id+':'+n,name:r.facility,station:normal(e.station),code:e.rideCode,side:e.fareSide,exit:e.exitLabel,floor:f?.floor??e.level,
    source:r.sources[0],hours:h?[clockMinute(h.open),clockMinute(h.close)]:null})
  }
 }
 return result
}
export const jstMinute=(seconds:number)=>Math.floor(((((seconds+32400)%86400)+86400)%86400)/60)
export function accessible(p:Landing,clock:number){
 if(!p.hours)return true // Only the station-side threshold is walkable; unknown shop hours stay unknown.
 if(!Number.isFinite(clock))return false
 const [a,b]=p.hours,m=jstMinute(clock);return a<=b?m>=a&&m<b:m>=a||m<b
}
export const docking=(paid:boolean)=>paid?2.15:10.55
export const bay={outer:.99,door:.62,far:4.75,halfWidth:.89}
export function endings(stops:readonly Landing[],stop:{code:string;name:string}|undefined){
 if(!stop)return [];return stops.filter(e=>e.code===stop.code&&e.station===normal(stop.name))
}
export class LandingAccess{
 readonly options:readonly Landing[];private choice={inside:0,outside:0}
 constructor(available:readonly Landing[]){this.options=available}
 list(paid:boolean){return this.options.filter(e=>e.side===(paid?'inside':'outside'))}
 current(paid:boolean){const side=paid?'inside':'outside';return this.list(paid)[this.choice[side]]}
 choose(key:string,paid:boolean,u:number,lat:number){if(Math.abs(u-docking(paid))>1.15||Math.abs(lat)>bay.outer+.001)return false
  const n=this.list(paid).findIndex(p=>p.key===key);if(n<0)return false;this.choice[paid?'inside':'outside']=n;return true}
 contains(paid:boolean,u:number,lat:number){return this.current(paid)!==undefined&&lat>bay.outer+.001&&Math.abs(u-docking(paid))<=bay.halfWidth+.001}
 step(paid:boolean,u:number,lat:number,du:number,dx:number,clock:number){
  const p=this.current(paid);if(!p)return
  const at=docking(paid),inside=this.contains(paid,u,lat),next=lat+dx
  if(!inside&&(next<=bay.outer||Math.abs(u+du-at)>bay.door||!accessible(p,clock)))return
  const clamp=(v:number,max:number)=>Math.max(-max,Math.min(max,v))
  // A narrow mouth, sealed back, and solid sidewalls. Already-inside players may always exit after closing.
  const targetU=at+clamp(u+du-at,next<=1.40?bay.door:bay.halfWidth)
  return {u:targetU,lat:Math.max(-bay.outer,Math.min(next,bay.far))}
 }
}
