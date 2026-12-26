/**
 * The practice ticket machine and its receipt on the HUD strip (p8 practice wallet, fares.ts: G09 ↔ G08 only), shared
 * by the platform walker's concourse (panel.ts) and the free-walk station area (area/panel.ts), so both show the same
 * buttons, texts, wallet balance and tap-out receipt. Only the HUD: the fares themselves are fares.ts's and the gate
 * check is RailWorld.crossGate's, unchanged.
 */
import {stationName,tr} from '../i18n.ts'
import type {RailWorld} from '../scene/world.ts'
import {charge,destination,icFare,paperFare,type FareWallet} from './fares.ts'
import type {LedgerReceipt} from '../fares/ledger.ts'

/** A walker at a fare gate's reader, as far as the strip reads it (the platform Walker or the area's AreaWalker). */
export interface FareReader{readonly atReader:unknown;readonly paid:boolean;readonly permit:unknown}

/** The walker standing at a reader of the practice wallet's own line (the course's line at this stop), or undefined.
 * In the station area that is the gate of the line the player came in on: another line's gate there is not the
 * practice product's gate (RailWorld.crossGate sends it to the fare ledger). */
export function fareReader(world:RailWorld):FareReader|undefined{
  if(world.inArea){
    const a=world.area;if(!a||a.onStreet)return
    const w=a.walker,g=w.atReader;if(!g)return
    return a.complex.plan.faces.find(f=>f.line===g.line)?.code===world.course.line.code?w:undefined
  }
  const w=world.walker;return w?.atReader?w:undefined
}
/** p65: at 銀座 G09 / 新橋 G08 on the 銀座線 the practice wallet's strip speaks for the gate; elsewhere the HUD shows the fare
 * ledger's own IC balance at a reader. */
export function practiceStop(world:Pick<RailWorld,'course'|'footStation'>){return world.course.line.code==='G'&&['G08','G09'].includes(world.footStation?.stop.code??'')}
/** Where the practice ticket machine at this reader sells to (outside the gates, before a tap), or undefined. */
export function practiceDestination(world:RailWorld){
  const st=world.footStation
  if(!st||world.commerce||world.kanda||world.shibuya||world.complexTrip||world.surface||world.facilities.active)return
  const w=fareReader(world);if(!w||w.paid||w.permit)return
  return destination(st.stop.code,world.course.dir)
}
/**
 * At a reader of the practice line: the machine's button text and, while it is open, the 普通券 / IC チャージ buttons;
 * the practice wallet's balance before the tap; the receipt after tapping out at its end; the fare to come inside the
 * gates. `label` sets a text node only when it changed.
 */
export function showFareStrip(el:HTMLElement,world:RailWorld,w:FareReader,label:(id:string,text:string)=>void){
  const st=world.footStation;if(!st)return
  const btn=(id:string)=>el.querySelector<HTMLButtonElement>('[data-act='+id+']')!
  const tap=btn('access-tap'),machine=btn('fare-machine'),paper=btn('fare-paper'),topUp=btn('fare-charge')
  const fares=world.fares,code=st.stop.code,to=practiceDestination(world)
  const ticket=w.paid?fares.riding?.paper:fares.ticket?.from===code
  if(ticket)tap.textContent=tr('きっぷを通す（X）','Insert ticket (X)','插入車票（X）')
  if(!w.permit&&!w.paid&&to){
    if(fares.open)label('#foot-zone',tr('普通券・IC チャージ','Tickets & IC top-up','普通券與 IC 加值')+' · '+stationName(st.stop))
    const dest=to==='G09'?tr('銀座','Ginza','銀座'):tr('新橋','Shimbashi','新橋')
    machine.textContent=fares.open?tr('閉じる','Close','關閉'):tr('券売機','Ticket machine','售票機')
    const done=fares.done&&Date.now()-fares.done.at<2500?fares.done.kind:undefined
    const ok=done==='paper'?'✓ '+tr('普通券を購入 −¥','Single bought −¥','已購普通券 −¥')+paperFare+' · '
      :done==='charge'?'✓ '+tr('IC チャージ +¥','IC topped up +¥','IC 已加值 +¥')+charge+' · ':''
    label('#foot-directions',ok+tr('練習用現金','Practice cash','模擬現金')+' ¥'+fares.cash+' · IC ¥'+fares.ic+' · → '+dest+' '+(ticket?tr('購入済み','Ticket ready','已購票'):fares.ic>=icFare?'IC ¥'+icFare:tr('無料プレイ可','Free play available','可免費遊玩')))
    if(fares.open){
      tap.hidden=true
      paper.disabled=!!fares.ticket||fares.cash<paperFare
      topUp.disabled=fares.cash<charge
      paper.textContent=tr('普通券','Single','普通券')+' ¥'+paperFare
      topUp.textContent=tr('IC チャージ','Top up IC','IC 加值')+' ¥'+charge
    }
  }else if(!w.paid&&!w.permit&&fares.receipt?.to===code){
    label('#foot-directions',receiptText(fares)!)
  }else if(w.paid&&fares.riding&&!w.permit){
    label('#foot-directions',fares.riding.to!==code?tr('練習区間外','Outside practice route','超出練習區間'):ticket?tr('きっぷで出場','Exit with ticket','持票出站'):'IC −¥'+icFare)
  }
}

/**
 * p57 (QA kept missing the tap-out receipt at 新橋: the strip shows it only while the walker stands in the gate lane at the
 * reader, about a second after the tap, and the station area's place-name toast came up as the walker left the gate).
 * Three ways the same receipt now stays readable, none of them touching a fare (the amounts are fares.ts's, the balance
 * the wallet's own):
 * - a toast of the receipt for RECEIPT_TOAST_MS when the wallet makes it (ReceiptToast, called by Game every frame on
 *   foot), held: the place-name toast that follows waits behind it (ui.ts toast 'hold' / 'yield');
 * - the strip line 「直近：IC −¥178 · 残額 ¥822」 ahead of the walking hint, at the receipt's station, for
 *   RECEIPT_RECENT_MS after the tap-out or until the next crossing clears the receipt (recentReceipt);
 * - at the reader, the receipt as before.
 */
export const RECEIPT_TOAST_MS=6000
export const RECEIPT_RECENT_MS=60000
/** The receipt of the last tap-out at the practice route's end (paper ticket collected, or the IC fare and balance). */
export function receiptText(fares:Pick<FareWallet,'receipt'|'ic'>):string|undefined{
  const r=fares.receipt;if(!r)return
  return r.paper?tr('きっぷ回収済み','Ticket collected','已回收車票'):'IC −¥'+icFare+' · '+tr('残額','Balance','餘額')+' ¥'+fares.ic
}
/** p64: the receipt of any other tap-out (the fare ledger, every line): the fare it took and the IC balance left, or the
 * paper ticket collected. Amounts are the ledger's own (ledger.ts icCost / gameFare), shown, never changed. */
export function ledgerReceiptText(r:LedgerReceipt|undefined):string|undefined{
  if(!r)return
  return r.kind==='paper'?tr('きっぷ回収済み','Ticket collected','已回收車票'):'IC −¥'+r.cost+' · '+tr('残額','Balance','餘額')+' ¥'+r.balance
}
/** 「直近：…」 while the player is still at the station of a tap-out made less than RECEIPT_RECENT_MS ago (the practice
 * wallet's at G08/G09, else the fare ledger's, p64). */
export function recentReceipt(world:Pick<RailWorld,'fares'|'footStation'>,now=Date.now(),ledger?:LedgerReceipt):string|undefined{
  const f=world.fares,r=f.receipt
  if(r&&f.receiptAt!==undefined&&now-f.receiptAt<=RECEIPT_RECENT_MS&&world.footStation?.stop.code===r.to)return tr('直近：','Last: ','最近一筆：')+receiptText(f)
  if(ledger&&now-ledger.at<=RECEIPT_RECENT_MS&&world.footStation?.stop.name===ledger.station)return tr('直近：','Last: ','最近一筆：')+ledgerReceiptText(ledger)
}
/** Toasts each new receipt once, when the wallet makes it (not one already there when the watch starts). */
export class ReceiptToast{
  private last?:object;private primed=false
  check(fares:Pick<FareWallet,'receipt'|'ic'>,show:(text:string,ms:number)=>void){
    const r=fares.receipt
    if(this.primed&&r&&r!==this.last){const t=receiptText(fares);if(t)show(t,RECEIPT_TOAST_MS)}
    this.last=r;this.primed=true
  }
}
