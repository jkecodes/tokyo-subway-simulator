/**
 * HUD strip for the free-walk station area (p50): the place name, what to do here (walk, tap at a reader, the
 * street loading, an exit that leads inside), the tap button at a reader, the practice ticket machine where the
 * platform walker had it, and the fast-travel choice (exits from outside the gates, platform stairs from inside).
 */
import {lineName,tr} from '../../i18n.ts'
import type {RailWorld} from '../../scene/world.ts'
import {fareReader,practiceDestination,practiceStop,recentReceipt,showFareStrip} from '../fare-strip.ts'
import {virtualWallet} from '../../fares/adapter.ts'
import {stationMachineLabel} from '../../fares/machine-dialog.ts'

export const areaControls='<label id="area-select" hidden><span></span><select name="area-target"></select></label><button data-act="area-start" hidden></button>'
/** Returns true while the area has the screen (the caller then leaves the strip to it). */
export function showArea(el:HTMLElement,world:RailWorld){
  const sel=el.querySelector<HTMLLabelElement>('#area-select'),start=el.querySelector<HTMLButtonElement>('[data-act=area-start]')
  if(sel)sel.hidden=true;if(start)start.hidden=true
  const a=world.area;if(!world.inArea||!a||!sel||!start)return false
  for(const b of el.querySelectorAll<HTMLElement>('[data-act]'))if(!b.closest('.foot-pad'))b.hidden=true
  for(const l of el.querySelectorAll<HTMLElement>('label'))if(l!==sel)l.hidden=true
  const label=(id:string,text:string)=>{const node=el.querySelector(id)!;if(node.textContent!==text)node.textContent=text}
  const btn=(id:string)=>el.querySelector<HTMLButtonElement>('[data-act='+id+']')!
  const p=a.place,tap=btn('access-tap'),link=btn('access-link'),c=a.complex
  el.dataset.zone=a.onStreet?'area-street':a.walker.paid?'area-paid':'area-unpaid'
  if(a.street){
    label('#foot-zone',tr(p.ja,p.en,p.zh))
    const s=a.street,m=s.model,to=m.target?.exit.label,walk=s.view.walk
    const data=m.data==='urban'?'© OpenStreetMap contributors · ODbL':m.data==='basemap'?'© OpenStreetMap contributors · ODbL · '+tr('簡略地図（建物なし）','simplified map, no buildings','簡化地圖（無建築）'):tr('この付近は歩道データなし','no mapped footways here','此處無步道資料')
    label('#foot-directions',(walk.atEnd?(to?to+tr(' に到着・W で駅へ降りる',' reached · W to go down into the station',' 已抵達・按 W 下樓進站'):tr('地図の歩行範囲の終点','End of the mapped walk','地圖步行範圍終點'))
      :walk.atStart?tr('S で駅へ戻る・W で歩く','S back down into the station · W walk','按 S 回到車站・按 W 前進'):tr('W/S 歩行・A/D 見回す','W/S walk · A/D look','W/S 步行、A/D 環顧')+' · '+Math.round(walk.distance)+' / '+Math.round(walk.length)+' m')+' · '+data)
    link.hidden=!walk.atStart&&!(walk.atEnd&&to);link.disabled=false
    link.textContent=walk.atEnd&&to?tr('駅へ降りる（F）','Go down (F)','下樓進站 (F)'):tr('出口へ戻る（F）','Back down (F)','返回出口 (F)')
    return true
  }
  const w=a.walker,reader=w.atReader
  // p65 (issue #17): at a ticket machine outside the gates, its button (Y), as the platform concourse's kiosk button.
  const kiosk=btn('ticket-machine'),near=a.machine
  kiosk.hidden=!near;if(near){const t=stationMachineLabel(near.kind)+' (Y)';if(kiosk.textContent!==t)kiosk.textContent=t}
  // p65 (Muse p61 QA read the practice wallet's IC ¥0 here): at a reader, the fare ledger's own IC balance, the card the
  // gate actually checks on every line but the practice route (whose strip replaces this line there).
  const balance=fareReader(world)&&practiceStop(world)||world.fares.riding?'':' · '+tr('IC 残額','IC balance','IC 餘額')+' ¥'+virtualWallet.ic
  const hint=reader?(w.permit?tr('タッチ済み・ゲートを通過','Tap accepted · walk through','已刷卡・請通過'):tr('入出場とも IC タッチ（X）が必要','Tap X before crossing in either direction','進出站都需按 X 刷卡'))+balance
    :near?tr('券売機：Y で乗車券・IC チャージ','Ticket machine: Y for tickets and IC top-up','售票機：按 Y 購票或 IC 加值')+' · '+tr('IC 残額','IC balance','IC 餘額')+' ¥'+virtualWallet.ic
    :a.notice==='tap'?tr('改札：レーンに入って IC タッチ（X）','Fare gate: step into a lane and tap (X)','閘門：走進通道按 X 刷卡')
    :a.notice==='loading'?tr('地上の地図を読み込み中…','Loading the street…','載入地面地圖中…')
    :a.notice==='inside'?tr('この出口は建物・地下街などに通じています（内部は未実装）','This exit leads into a building or mall (not modelled)','此出口通往建築或地下街（內部未實作）')
    :tr('WASD で歩く・Shift で走る・マウスで見回す・ホーム階段を下りるとホームへ・出口の階段を上ると地上へ','WASD walk · Shift run · mouse look · down a platform stair to its platform · up an exit stair to the street','WASD 步行・Shift 跑步・滑鼠環顧・下月台樓梯到月台・上出口樓梯到地面')
  tap.hidden=!reader;tap.textContent=tr('IC タッチ（X）','Tap IC (X)','刷卡 (X)')
  const ev=w.event
  link.hidden=!(ev?.kind==='exit'&&a.notice!=='inside');link.disabled=a.notice==='loading';link.textContent=tr('地上へ（F）','Street level (F)','到地面 (F)')
  // The practice ticket machine (G09 ↔ G08) at this line's reader outside the gates, its wallet balance, and the
  // receipt after tapping out at its end: the platform walker's concourse strip (fare-strip.ts), same buttons and texts.
  const machine=btn('fare-machine'),fares=world.fares,available=practiceDestination(world)
  if(!available)fares.open=false
  machine.hidden=!available
  btn('fare-paper').hidden=btn('fare-charge').hidden=!fares.open
  // The strip's texts are collected first, so each node is set once a frame.
  const practice=fareReader(world),strip=new Map<string,string>()
  if(practice)showFareStrip(el,world,practice,(id,text)=>strip.set(id,text))
  label('#foot-zone',strip.get('#foot-zone')??tr(p.ja,p.en,p.zh))
  // p57: away from the reader, the last tap-out's receipt stays ahead of the hint for a while (fare-strip.ts recentReceipt).
  const recent=strip.has('#foot-directions')?undefined:recentReceipt(world,Date.now(),virtualWallet.receipt)
  label('#foot-directions',strip.get('#foot-directions')??(recent?recent+' · ':'')+hint+tr(' · 通路は模式・出口位置は実測',' · corridors schematic, exit positions mapped',' · 通道為示意・出口位置為實測'))
  btn('station-map').hidden=false
  // Fare adjustment and the choice of payment stay where the gate needs them (set by showAccess before this).
  const due=world.extraFare,adjust=btn('fare-adjust');adjust.hidden=due<=0
  const medium=el.querySelector<HTMLElement>('#fare-medium');if(medium)medium.hidden=!world.fareOptions.length
  // Fast travel: outside the gates to an exit, inside to a platform stair of this line (or one joined inside).
  const list=sel.querySelector('select')!,key=c.plan.station+':'+w.paid+':'+(w.run?.line??'')+':'+document.documentElement.lang
  if(list.dataset.source!==key){
    sel.querySelector('span')!.textContent=tr('移動先（U）','Go to (U)','前往 (U)')
    const here=w.run?.line,lines=new Set([here,...a.plan.portals.filter(p=>p.line===here&&p.zone==='paid').map(p=>p.toLine)])
    const opts=w.paid?Object.keys(a.plan.stairTops).filter(f=>lines.has(a.plan.stairTops[f].line)).map(f=>{const x=c.face(f)!;return new Option(lineName(x.code)+' · '+tr(x.towards+'方面','for '+x.towards,'往'+x.towards),'face:'+f)})
      :c.plan.exits.filter(e=>a.plan.exitTops[e.key]).map(e=>new Option(tr('出口 ','Exit ','出口 ')+e.label+(e.detail?' · '+e.detail:''),'exit:'+e.key))
    list.replaceChildren(...opts);list.dataset.source=key
  }
  sel.hidden=!list.options.length;start.hidden=!list.options.length;start.textContent=tr('ここへ移動','Go there','前往')
  return true
}
