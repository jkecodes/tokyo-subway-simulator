import {localize as t,type LText,type MachineKind,type TicketAction,type TicketAdapter,type TicketOffer} from '../ticket-machine/types.ts'
import type {Line,Stop} from '../lines.ts'
import {FareLedger,gameFare,topUps,type Decision,type FareProduct,type FareStop} from './ledger.ts'
export const virtualWallet=new FareLedger()
export const fareStop=(line:Line,s:Stop):FareStop=>({line:line.code,operator:line.operator,station:s.name,metres:s.d})
const stationLabel=(s:Stop)=>t(s.name,s.en||s.name,s.name)
/** Ticket facilities of a line at a stop. p65 (issue #17): every stop of every line has ordinary ticket machines with IC
 * top-up ('local', as real stations all have 券売機), drawn outside each line's gate in the free-walk station area
 * (area/machines.ts); 東京 JR keeps its reserved-seat machine and staffed counter. Fares are the ledger's (gameFare). */
export const facilitiesAt=(line:Line,stop:Stop):MachineKind[]=>stop.name==='東京'&&line.operator==='東日本旅客鉄道'?['local','reserved','counter']:line.stops.some(s=>s.code===stop.code&&s.name===stop.name)?['local']:[]
/** The machines the platform walker's concourse (fares/station.ts TicketBank) draws by its stair top: only where it drew
 * them before p65 (銀座 G/M/H, 東京 JR). Its one-line concourse has no wall checked for more; the station area has them. */
export const concourseFacilities=(line:Line,stop:Stop):MachineKind[]=>stop.name==='銀座'&&['G','M','H'].includes(line.code)?['local']:stop.name==='東京'&&line.operator==='東日本旅客鉄道'?['local','reserved','counter']:[]
const label=t('普通片道乗車券','Ordinary one-way ticket','普通單程車票'),estimate=t('ゲーム内運賃（実際の運賃ではありません）','Simulated fare, not an operator tariff','模擬票價，非鐵路公司實際票價')
export const errors:Record<Extract<Decision,{ok:false}>['reason'],LText>={choose:t('乗車券またはICを選択してください','Select a ticket or IC card','請選擇要使用的車票或 IC 卡'),funds:t('残高不足','Insufficient virtual balance','虛擬餘額不足'),'wrong-gate':t('この改札・区間では利用できません','Not valid at this gate or for this journey','此票券無法在此閘門或區間使用'),invalid:t('取扱対象外です','Unavailable here','此處未提供'),occupied:t('この席は使用中です','Seat unavailable','此座位已有人使用'),used:t('使用済み・取扱不可','Used or ineligible ticket','已使用或不適用的車票'),topup:t('チャージ額・上限を確認してください','Invalid top-up or IC limit exceeded','無效的加值金額或超過儲值上限'),'wrong-seat':t('指定の座席をご確認ください','Check the assigned seat','請核對指定座位')}
export function makeFareAdapter(wallet:FareLedger,kind:MachineKind,line:Line,from:Stop,dir?:1|-1):TicketAdapter{
 const origin=fareStop(line,from),permitted=facilitiesAt(line,from).includes(kind)
 // The dispatched platform serves just one direction. Do not offer an arbitrary map-only point,
 // cross-company through fare, or an unattested seat inventory for proxy S-TRAIN/TH-Liner stock.
 const start=line.stops.findIndex(s=>s.code===from.code&&s.d===from.d)
 const entries=line.stops.filter((s,i)=>s.name!==from.name&&(!dir||(i-start)*dir>0)).map(stop=>{
   const destination=fareStop(line,stop),price=gameFare(origin,destination),id=[line.code,from.code,stop.code].join('/')
   const product:FareProduct={id,origin,destination,price,type:'ordinary'}
   const offer:TicketOffer={id,label:stationLabel(stop),detail:estimate,category:'local',products:[{id:'ordinary',label,price,seating:'none'}]};return {offer,product}
 })
 const options=permitted&&kind!=='reserved'?entries:[]
 const changeable=(id:string)=>{const q=wallet.tickets.get(id);return !!q&&kind==='counter'&&q.state==='unused'&&q.product.origin.operator===origin.operator&&permitted}
 function dispatch(a:TicketAction){let d:Decision={ok:false,reason:'invalid'}
   if(permitted){
     if(a.type==='top-up'&&kind==='local')d=wallet.topUp(a.amount)
     if(a.type==='refund'&&changeable(a.ticketId))d=wallet.refund(a.ticketId)
     if(a.type==='purchase'||a.type==='change'){
       const item=options.find(x=>x.offer.id===a.offerId&&x.offer.products.some(p=>p.id===a.productId));if(item){if(a.type==='purchase')d=wallet.buy(item.product,a.seatId);else if(changeable(a.ticketId))d=wallet.change(a.ticketId,item.product,a.seatId)}
     }
   }
   return {ok:d.ok,message:d.ok?t('完了（ゲーム内のみ）','Completed with game credits','已完成（僅限遊戲內）'):errors[d.reason]}
 }
 return {snapshot:()=>({station:stationLabel(from),balance:wallet.ic,cash:wallet.cash,offers:options.map(x=>x.offer),topUps:permitted&&kind==='local'?topUps:[],owned:[...wallet.tickets.values()].filter(q=>['entered','unused'].includes(q.state)&&q.product.origin.operator===origin.operator).map(q=>({id:q.id,label:t(q.product.origin.station+' → '+q.product.destination.station,q.product.origin.station+' → '+q.product.destination.station,q.product.origin.station+' → '+q.product.destination.station),detail:estimate,canChange:changeable(q.id),canRefund:changeable(q.id)}))}),dispatch}
}
