/** Single player's in-memory game credits. No currency, payment services or PII. */
export interface FareStop {line:string;operator:string;station:string;metres:number}
export interface Leg {origin:FareStop;destination:FareStop}
export interface FareProduct extends Leg {id:string;price:number;category?:'local'|'limited-express'|'shinkansen';type:'ordinary'|'free'|'reserved';run?:string;seats?:readonly string[]}
export type Coupon={id:string;product:FareProduct;seat?:string;state:'unused'|'entered'|'used'|'refunded'|'exchanged'}
export type Decision={ok:true}|{ok:false;reason:'funds'|'invalid'|'occupied'|'wrong-gate'|'used'|'topup'|'wrong-seat'|'choose'}
const yes:Decision={ok:true};const no=(reason:Extract<Decision,{ok:false}>['reason']):Decision=>({ok:false,reason})
const equal=(a:FareStop,b:FareStop)=>a.station===b.station&&a.operator===b.operator
const yen=(n:number)=>Number.isSafeInteger(n)&&n>=0
export const topUps=[500,1000,2000,5000]
/** Simulated fare, not published tariff or kilometrage. At unsupported cross-line destinations
 * IC falls back to the medium game fare rather than subtracting unrelated line coordinates. */
export function gameFare(a:FareStop,b:FareStop){if(equal(a,b))return 0;if(a.line!==b.line)return 260;const km=Math.abs(a.metres-b.metres)/1000;return km<=6?180:km<=11?210:km<=19?260:km<=27?300:330}
export interface HighSpeedGate {enter:boolean;access:'public'|'transfer';highSpeed:FareStop;conventional?:FareStop;allowedRuns:readonly string[];ticketId?:string;onwardMedium?:string}
export interface SeatContext {run:string;line:string;position:number;carClass:'commuter'|'free'|'reserved';seat:string;occupied:boolean}
export class FareLedger{
  cash:number;ic:number;private sequence=0;readonly tickets=new Map<string,Coupon>()
  private admitted?:{type:'scenario'}|{type:'ic';origin:FareStop}|{type:'paper'|'high-speed';ticket:string}
  constructor(cash=5000,ic=1000){if(!yen(cash)||!yen(ic)||ic>20000)throw Error('Invalid virtual balance');this.cash=cash;this.ic=ic}
  /** Only the map's already-on-board scenario starts beyond the gates. Transfer restarts keep their admission. */
  scenarioRide(){if(this.admitted&&(this.admitted.type==='paper'||this.admitted.type==='high-speed')){const t=this.tickets.get(this.admitted.ticket);if(t)t.state='used'}this.admitted={type:'scenario'}}
  /** Explicit restart of a *game scenario* on the street; never called on a walked transfer. */
  startAtTicketHall(){if(this.admitted&&(this.admitted.type==='paper'||this.admitted.type==='high-speed')){const old=this.tickets.get(this.admitted.ticket);if(old?.state==='entered')old.state='used'}this.admitted=undefined}
  topUp(amount:number):Decision{if(!topUps.includes(amount)||this.ic+amount>20000)return no('topup');if(this.cash<amount)return no('funds');this.cash-=amount;this.ic+=amount;return yes}
  private live(p:FareProduct,seat?:string,exclude?:string):Decision{
    if(!p.id||!yen(p.price)||p.price<=0||!p.origin.station||!p.destination.station||equal(p.origin,p.destination)||!Number.isFinite(p.origin.metres)||!Number.isFinite(p.destination.metres))return no('invalid')
    if(p.category==='shinkansen'&&(p.type==='ordinary'||p.origin.line!==p.destination.line||p.origin.operator!==p.destination.operator))return no('invalid')
    if(p.type!=='ordinary'&&!p.run)return no('invalid');if(p.type!=='reserved')return seat===undefined?yes:no('invalid')
    if(!seat||!p.seats?.includes(seat))return no('wrong-seat')
    const range=(q:FareProduct)=>[Math.min(q.origin.metres,q.destination.metres),Math.max(q.origin.metres,q.destination.metres)]
    const [a,b]=range(p)
    for(const t of this.tickets.values()){const [c,d]=range(t.product);if(t.id!==exclude&&['unused','entered'].includes(t.state)&&t.product.run===p.run&&t.seat===seat&&a<d&&c<b)return no('occupied')}
    return yes
  }
  available(p:FareProduct,seat:string){return this.live(p,seat).ok}
  private issue(p:FareProduct,seat?:string){const id='T'+ ++this.sequence;this.tickets.set(id,{id,product:structuredClone(p),seat,state:'unused'})}
  buy(p:FareProduct,seat?:string):Decision{const result=this.live(p,seat);if(!result.ok)return result;if(this.cash<p.price)return no('funds');this.cash-=p.price;this.issue(p,seat);return yes}
  change(id:string,p:FareProduct,seat?:string):Decision{const t=this.tickets.get(id);if(t?.state!=='unused')return no('used');const ok=this.live(p,seat,id);if(!ok.ok)return ok;const diff=p.price-t.product.price;if(this.cash<diff)return no('funds');this.cash-=diff;t.state='exchanged';this.issue(p,seat);return yes}
  refund(id:string):Decision{const t=this.tickets.get(id);if(t?.state!=='unused')return no('used');this.cash+=t.product.price;t.state='refunded';return yes}
  /** Gate mutations run at *physical crossing*, never at reader preview. Idempotent on denial. */
  usableFrom(at:FareStop){return [...this.tickets.values()].filter(t=>t.state==='unused'&&t.product.category!=='shinkansen'&&equal(t.product.origin,at))}
  cross(enter:boolean,at:FareStop,medium='auto'):Decision{
    if(enter){if(this.admitted)return no('wrong-gate');const candidates=this.usableFrom(at);if(medium==='auto'&&candidates.length>1)return no('choose');const t=medium==='auto'?candidates[0]:medium==='ic'?undefined:candidates.find(q=>q.id===medium);if(!t&&medium!=='auto'&&medium!=='ic')return no('wrong-gate');if(t){t.state='entered';this.admitted={type:'paper',ticket:t.id};return yes}
      if(this.ic<180)return no('funds');this.admitted={type:'ic',origin:{...at}};return yes}
    const j=this.admitted;if(!j||j.type==='high-speed')return no('wrong-gate')
    if(j.type==='paper'){const t=this.tickets.get(j.ticket);if(!t||t.state!=='entered')return no('used');if(equal(t.product.origin,at)){t.state='unused'}else if(equal(t.product.destination,at)){t.state='used'}else return no('wrong-gate')}
    if(j.type==='ic'){const cost=gameFare(j.origin,at);if(this.ic<cost)return no('funds');this.ic-=cost}
    this.admitted=undefined;return yes
  }
  highSpeedOptions(at:FareStop,allowedRuns:readonly string[]){return [...this.tickets.values()].filter(t=>t.state==='unused'&&t.product.category==='shinkansen'&&t.product.origin.line===at.line&&equal(t.product.origin,at)&&!!t.product.run&&allowedRuns.includes(t.product.run))}
  /** A transfer gate is two fare boundaries but ONE transaction. Ordinary IC is not a
   * Shinkansen entitlement. The caller supplies run IDs from this game's playable inventory. */
  crossHighSpeed(g:HighSpeedGate):Decision{
    const conv=g.conventional,transfer=g.access==='transfer',at=g.highSpeed
    if(!at.line||!at.operator||!at.station||(transfer&&(!conv||conv.station!==at.station||conv.line===at.line)))return no('wrong-gate')
    if(g.enter){
      const options=this.highSpeedOptions(at,g.allowedRuns)
      if(!g.ticketId&&options.length>1)return no('choose')
      const ticket=g.ticketId?options.find(t=>t.id===g.ticketId):options[0]
      if(!ticket||(!transfer&&this.admitted))return no('wrong-gate')
      if(transfer){const end=this.cross(false,conv!);if(!end.ok)return end}
      ticket.state='entered';this.admitted={type:'high-speed',ticket:ticket.id};return yes
    }
    const j=this.admitted
    if(j?.type!=='high-speed'||(g.ticketId&&g.ticketId!==j.ticket))return no('wrong-gate')
    const ticket=this.tickets.get(j.ticket)
    if(ticket?.state!=='entered')return no('used')
    const p=ticket.product,back=equal(at,p.origin)
    if(p.category!=='shinkansen'||p.origin.line!==at.line||(!back&&!equal(at,p.destination)))return no('wrong-gate')
    this.admitted=undefined
    if(transfer){const begin=this.cross(true,conv!,g.onwardMedium);if(!begin.ok){this.admitted=j;return begin}}
    ticket.state=back?'unused':'used';return yes
  }
  canBoardHighSpeed(run:string,line:string){const j=this.admitted,t=j?.type==='high-speed'?this.tickets.get(j.ticket):undefined;return !!t&&t.state==='entered'&&t.product.category==='shinkansen'&&t.product.run===run&&t.product.origin.line===line}
  adjustmentDue(at:FareStop){const j=this.admitted;return j?.type==='ic'?Math.max(0,gameFare(j.origin,at)-this.ic):0}
  adjust(at:FareStop):Decision{const due=this.adjustmentDue(at);if(!due)return no('invalid');if(this.cash<due)return no('funds');this.cash-=due;this.ic+=due;return yes}
  canSit(s:SeatContext):boolean{if(s.occupied)return false;if(s.carClass==='commuter')return true
    const j=this.admitted,t=j&&(j.type==='paper'||j.type==='high-speed')?this.tickets.get(j.ticket):undefined;if(!t||t.state!=='entered')return false
    const p=t.product;if(p.run!==s.run||p.origin.line!==s.line||!Number.isFinite(s.position))return false
    const forward=p.origin.metres<p.destination.metres;if(forward?s.position<p.origin.metres||s.position>=p.destination.metres:s.position>p.origin.metres||s.position<=p.destination.metres)return false
    return s.carClass==='reserved'?p.type==='reserved'&&t.seat===s.seat:p.type==='free'
  }
}
