/**
 * The practice ticket machine and its receipt on the HUD strip (p8 practice wallet, fares.ts: G09 ↔ G08 only), shared
 * by the platform walker's concourse (panel.ts) and the free-walk station area (area/panel.ts), so both show the same
 * buttons, texts, wallet balance and tap-out receipt. Only the HUD: the fares themselves are fares.ts's and the gate
 * check is RailWorld.crossGate's, unchanged.
 */
import {stationName,tr} from '../i18n.ts'
import type {RailWorld} from '../scene/world.ts'
import {charge,destination,icFare,paperFare} from './fares.ts'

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
    const result=fares.receipt.paper?tr('きっぷ回収済み','Ticket collected','已回收車票')
      :'IC −¥'+icFare+' · '+tr('残額','Balance','餘額')+' ¥'+fares.ic
    label('#foot-directions',result)
  }else if(w.paid&&fares.riding&&!w.permit){
    label('#foot-directions',fares.riding.to!==code?tr('練習区間外','Outside practice route','超出練習區間'):ticket?tr('きっぷで出場','Exit with ticket','持票出站'):'IC −¥'+icFare)
  }
}
