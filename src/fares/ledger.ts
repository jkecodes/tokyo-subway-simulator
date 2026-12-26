import {icFare} from '../station-access/fares.ts'
/** Single player's in-memory game credits. No currency, payment services or PII. */
export interface FareStop {line:string;operator:string;station:string;metres:number}
export interface Leg {origin:FareStop;destination:FareStop}
export interface FareProduct extends Leg {id:string;price:number;type:'ordinary'|'free'|'reserved';run?:string;seats?:readonly string[]}
export type Coupon={id:string;product:FareProduct;seat?:string;state:'unused'|'entered'|'used'|'refunded'|'exchanged'}
export type Decision={ok:true}|{ok:false;reason:'funds'|'invalid'|'occupied'|'wrong-gate'|'used'|'topup'|'wrong-seat'|'choose'}
const yes:Decision={ok:true};const no=(reason:Extract<Decision,{ok:false}>['reason']):Decision=>({ok:false,reason})
const equal=(a:FareStop,b:FareStop)=>a.station===b.station&&a.operator===b.operator
const yen=(n:number)=>Number.isSafeInteger(n)&&n>=0
export const topUps=[500,1000,2000,5000]
/** Simulated fare, not published tariff or kilometrage. At unsupported cross-line destinations
 * IC falls back to the medium game fare rather than subtracting unrelated line coordinates. */
export function gameFare(a:FareStop,b:FareStop){if(equal(a,b))return 0;if(a.line!==b.line)return 260;const km=Math.abs(a.metres-b.metres)/1000;return km<=6?180:km<=11?210:km<=19?260:km<=27?300:330}
// The verified p8 short sector has its own IC tariff; paper tickets retain gameFare.
export function icCost(a:FareStop,b:FareStop){return a.line==='G'&&b.line==='G'&&a.operator===b.operator&&
  ([a.station,b.station].sort().join('/')==='新橋/銀座')?icFare:gameFare(a,b)}
/** p64: what the last tap-out took (all lines; the p8 practice wallet keeps its own receipt in fares.ts). */
export type LedgerReceipt={kind:'ic';cost:number;balance:number;station:string;at:number}|{kind:'paper';station:string;at:number}
export interface SeatContext {run:string;line:string;position:number;carClass:'commuter'|'free'|'reserved';seat:string;occupied:boolean}
export class FareLedger{
  cash:number;ic:number;private sequence=0;readonly tickets=new Map<string,Coupon>()
  /** The last tap-out's receipt (cleared by the next entry), for the HUD only: it never changes an amount. */
  receipt?:LedgerReceipt
  private admitted?:{type:'scenario'}|{type:'ic';origin:FareStop}|{type:'paper';ticket:string}
  constructor(cash=5000,ic=1000){if(!yen(cash)||!yen(ic)||ic>20000)throw Error('Invalid virtual balance');this.cash=cash;this.ic=ic}
  /** Only the map's already-on-board scenario starts beyond the gates. Transfer restarts keep their admission. */
  scenarioRide(){if(this.admitted?.type==='paper'){const t=this.tickets.get(this.admitted.ticket);if(t)t.state='used'}this.admitted={type:'scenario'}}
  topUp(amount:number):Decision{if(!topUps.includes(amount)||this.ic+amount>20000)return no('topup');if(this.cash<amount)return no('funds');this.cash-=amount;this.ic+=amount;return yes}
  private live(p:FareProduct,seat?:string,exclude?:string):Decision{
    if(!p.id||!yen(p.price)||p.price<=0||!p.origin.station||!p.destination.station||equal(p.origin,p.destination)||!Number.isFinite(p.origin.metres)||!Number.isFinite(p.destination.metres))return no('invalid')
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
  usableFrom(at:FareStop){return [...this.tickets.values()].filter(t=>t.state==='unused'&&equal(t.product.origin,at))}
  cross(enter:boolean,at:FareStop,medium='auto'):Decision{
    if(enter){if(this.admitted)return no('wrong-gate');this.receipt=undefined;const candidates=this.usableFrom(at);if(medium==='auto'&&candidates.length>1)return no('choose');const t=medium==='auto'?candidates[0]:medium==='ic'?undefined:candidates.find(q=>q.id===medium);if(!t&&medium!=='auto'&&medium!=='ic')return no('wrong-gate');if(t){t.state='entered';this.admitted={type:'paper',ticket:t.id};return yes}
      if(this.ic<180)return no('funds');this.admitted={type:'ic',origin:{...at}};return yes}
    const j=this.admitted;if(!j)return no('wrong-gate')
    let receipt:LedgerReceipt|undefined
    if(j.type==='paper'){const t=this.tickets.get(j.ticket);if(!t||t.state!=='entered')return no('used');if(equal(t.product.origin,at)){t.state='unused'}else if(equal(t.product.destination,at)){t.state='used';receipt={kind:'paper',station:at.station,at:Date.now()}}else return no('wrong-gate')}
    if(j.type==='ic'){const cost=icCost(j.origin,at);if(this.ic<cost)return no('funds');this.ic-=cost;receipt={kind:'ic',cost,balance:this.ic,station:at.station,at:Date.now()}}
    this.admitted=undefined;this.receipt=receipt;return yes
  }
  adjustmentDue(at:FareStop){const j=this.admitted;return j?.type==='ic'?Math.max(0,icCost(j.origin,at)-this.ic):0}
  adjust(at:FareStop):Decision{const due=this.adjustmentDue(at);if(!due)return no('invalid');if(this.cash<due)return no('funds');this.cash-=due;this.ic+=due;return yes}
  canSit(s:SeatContext):boolean{if(s.occupied)return false;if(s.carClass==='commuter')return true
    const j=this.admitted,t=j?.type==='paper'?this.tickets.get(j.ticket):undefined;if(!t||t.state!=='entered')return false
    const p=t.product;if(p.run!==s.run||p.origin.line!==s.line||!Number.isFinite(s.position))return false
    const forward=p.origin.metres<p.destination.metres;if(forward?s.position<p.origin.metres||s.position>=p.destination.metres:s.position>p.origin.metres||s.position<=p.destination.metres)return false
    return s.carClass==='reserved'?p.type==='reserved'&&t.seat===s.seat:p.type==='free'
  }
}
