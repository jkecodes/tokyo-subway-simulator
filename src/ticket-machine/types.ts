/** Presentation-only contract. The adapter authorizes each mutation against live inventory. */
export type MachineKind = 'local' | 'reserved' | 'counter'
export type TicketLocale = 'ja' | 'en' | 'zh-Hant'
export type LText = Record<TicketLocale, string>
export interface TicketProduct {
  id: string; label: LText; price: number; seating: 'none' | 'free' | 'reserved'
  seats?: {id:string; label:string; available:boolean}[]
}
export interface TicketOffer {
  id: string; label: LText; detail?: LText; category: 'local' | 'limited-express' | 'shinkansen'; products: TicketProduct[]
}
export interface OwnedTicket {id:string; label:LText; detail?:LText; canChange:boolean; canRefund:boolean}
export interface TicketSnapshot {station:LText; balance:number; cash?:number; offers:TicketOffer[]; owned:OwnedTicket[]; topUps:number[]}
export type TicketAction =
  | {type:'top-up'; amount:number}
  | {type:'purchase'; offerId:string; productId:string; seatId?:string}
  | {type:'change'; ticketId:string; offerId:string; productId:string; seatId?:string}
  | {type:'refund'; ticketId:string}
export interface TicketResult {ok:boolean; message:LText}
export interface TicketAdapter {snapshot():TicketSnapshot; dispatch(action:TicketAction):TicketResult|Promise<TicketResult>}
export const localize = (ja:string,en:string,zh:string):LText => ({ja,en,'zh-Hant':zh})
export const offeredAt = (kind:MachineKind,offer:TicketOffer):boolean =>
  (kind === 'counter' || (kind === 'local' ? offer.category === 'local' : offer.category !== 'local')) && offer.products.some(p => Number.isFinite(p.price) && p.price>=0)

