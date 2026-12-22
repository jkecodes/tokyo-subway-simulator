import {ends,other,length,section} from '../azabudai/walk.ts'
import {toraControls,showTora} from '../toranomon/panel.ts'
import {kamataControls,showKamata} from '../kamata/panel.ts'
import {stationMachineLabel} from '../fares/station.ts'
import {gateName,siteName,type Name3} from '../commerce/public-links.ts'
import {isSiteOpen} from '../commerce/registry.ts'
import {kandaControls,showKanda} from '../kanda/panel.ts'
import {shibuyaControls,showShibuya} from '../shibuya/panel.ts'
import {complexControls,showComplex} from './complex-panel.ts'
import {areaControls,showArea} from './area/panel.ts'
import type {RailWorld} from '../scene/world.ts'
import {plateTime} from '../platform-service/dispatch.ts'
import {isEnglish,tr} from '../i18n.ts'
import {stationName} from '../i18n.ts'
import {markSvg} from '../identity.ts'
import {hudSign,passageName,type HudSign} from '../wayfinding/hud.ts'
import {streetPortals} from '../surface-transfer/corridor.ts'
import {facilityButtons,facilityPanel,facilityDirections} from '../station-facilities/panel.ts'
import {destination,charge,icFare,paperFare} from './fares.ts'
import {trackLabel,tracksFor} from './tracks.ts'
import {boardingHint} from './boarding-text.ts'
import './panel.css'

export function accessPanelHtml(){return `<section id="foot" class="glass" hidden><b id="foot-zone"></b><small id="foot-directions"></small><div id="foot-sign" class="foot-sign" hidden></div><div>
<label id="foot-commerce-choice" hidden><span></span><select name="commerce-choice"></select></label><button data-act="access-options" hidden></button><button data-act="ticket-machine" hidden></button><label id="fare-medium" hidden><span></span><select></select></label><button data-act="fare-adjust" hidden></button><button data-act="access-exterior" hidden></button><button data-act="station-map" hidden></button><button data-act="access-wait" hidden></button><button data-act="access-door"></button><button data-act="access-tap"></button><button data-act="fare-machine" hidden></button><button data-act="fare-paper" hidden></button><button data-act="fare-charge" hidden></button><button data-act="access-link"></button>${facilityButtons}${kandaControls}${shibuyaControls}${complexControls}${areaControls}${toraControls}${kamataControls}
</div><div class="foot-pad">${[['KeyA','←'],['KeyW','↑'],['KeyS','↓'],['KeyD','→'],['ShiftLeft','»']].map(([k,label])=>`<button data-foot="${k}" aria-label="${k==='ShiftLeft'?tr('走る','Run','跑步'):k.slice(-1)}">${label}</button>`).join('')}</div></section>`}
export function showAccess(root:HTMLElement,world:RailWorld){
  root.dataset.walking=String(world.onPlatform)
  const el=root.querySelector<HTMLElement>('#foot');if(!el)return
  const choices=el.querySelector<HTMLButtonElement>('[data-act=access-options]')!
  choices.textContent=tr('駅の選択肢（U）','Station choices (U)','車站選項（U）')
  queueMicrotask(()=>{choices.hidden=!Array.from(el.querySelectorAll<HTMLSelectElement>('label:not([hidden]) select:not([hidden])')).some(select=>!select.disabled&&select.options.length>0)})
  const routeLabel=el.querySelector<HTMLLabelElement>('#foot-commerce-choice')!,routeSelect=routeLabel.querySelector('select')!
  routeLabel.hidden=true
  const w=world.walker,s=world.sim,st=world.footStation
  const door=el.querySelector<HTMLButtonElement>('[data-act=access-door]')!,tap=el.querySelector<HTMLButtonElement>('[data-act=access-tap]')!,link=el.querySelector<HTMLButtonElement>('[data-act=access-link]')!
  el.hidden=s.mode!=='ride'||(!w&&(!world.riding||s.doors<.99||(s.phase!=='open'&&!(s.phase==='end'&&world.atKamataTerminal))));if(el.hidden)return
  const sign=el.querySelector<HTMLElement>('#foot-sign')!
  sign.hidden=true
  const wait=el.querySelector<HTMLButtonElement>('[data-act=access-wait]')!
  const mapButton=el.querySelector<HTMLButtonElement>('[data-act=station-map]')!
  mapButton.hidden=!world.onPlatform||!st
  if(!mapButton.hidden)mapButton.textContent=tr('駅マップ（\'）','Station map (\')','車站地圖（\'）')
  const exhibit=el.querySelector<HTMLButtonElement>('[data-act=access-exterior]')!
  const site=world.verifiableEntrance
  exhibit.hidden=!site
  if(site)exhibit.textContent=world.exteriorPreview?tr('出口踊り場に戻る','Back to landing','回到出口平台'):tr('出口外観を見る：','View entrance: ','查看出口外觀：')+site.tag
  const kiosk=el.querySelector<HTMLButtonElement>('[data-act=ticket-machine]')!,near=world.ticketBank?.nearest
  kiosk.hidden=!!world.commerce||!near||!!world.kanda||!!world.surface||!!world.facilities.active;if(near)kiosk.textContent=stationMachineLabel(near.kind)+' (Y)'
  const chooser=el.querySelector<HTMLLabelElement>('#fare-medium')!,sel=chooser.querySelector('select')!,options=world.fareOptions
  chooser.hidden=!options.length
  const key=document.documentElement.lang+':'+options.map(q=>q.id).join('/')
  if(chooser.dataset.choices!==key){chooser.dataset.choices=key;world.fareMedium='auto';chooser.querySelector('span')!.textContent=tr('改札の支払方法 ','Gate payment ','過閘方式 ');const def=options.length===1?'→ '+options[0].product.destination.station:tr('選択してください','Choose payment','請選擇');sel.replaceChildren(new Option(def,'auto'),new Option('IC','ic'),...options.map(q=>new Option(q.id+' → '+q.product.destination.station,q.id)));sel.onchange=()=>{world.fareMedium=sel.value}}
  const adjust=el.querySelector<HTMLButtonElement>('[data-act=fare-adjust]')!,due=world.extraFare;adjust.hidden=due<=0;if(due)adjust.textContent=tr('不足額をチャージ','Pay virtual fare adjustment','以遊戲現金補足車資')+' ¥'+due
  const machine=el.querySelector<HTMLButtonElement>('[data-act=fare-machine]')!
  const paper=el.querySelector<HTMLButtonElement>('[data-act=fare-paper]')!
  const topUp=el.querySelector<HTMLButtonElement>('[data-act=fare-charge]')!
  const fares=world.fares
  const available=!world.commerce&&w?.atReader&&!w.paid&&!w.permit&&st&&!world.kanda&&!world.shibuya&&!world.complexTrip&&!world.surface&&!world.facilities.active
    ?destination(st.stop.code,world.course.dir):undefined
  if(!available)fares.open=false
  machine.hidden=!available
  paper.hidden=topUp.hidden=!fares.open
  wait.hidden=true
  // The guided panels hide every button of the strip; the station map stays reachable from all of them.
  const keepMap=()=>{mapButton.hidden=!world.onPlatform||!st;return true}
  if(showArea(el,world))return
  if(showTora(el,world)||showKamata(el,world)||showKanda(el,world))return keepMap()
  if(showShibuya(el,world))return keepMap()
  if(showComplex(el,world))return keepMap()
  if(facilityPanel(el,world))return
  const label=(id:string,text:string)=>{const node=el.querySelector(id)!;if(node.textContent!==text)node.textContent=text}
  const az=world.azabudai?.walk,entrance=world.azabudaiEntrance
  if(az||entrance){
    const target=az?.target??other(entrance!),dest=ends[target]
    el.dataset.zone=az?'azabudai-public-walk':'unpaid-concourse'
    label('#foot-zone',az?'麻布台ヒルズ · '+section(az.along):ends[entrance!].station+' · '+ends[entrance!].exit+'番出口')
    label('#foot-directions',tr('改札外の公共通路','Public walk outside the gates','閘外公共通道')+' → '+dest.station+' '+dest.exit+tr('番出口',' Exit',' 號出口')+(az?' · '+Math.round(az.distance)+' / ≈'+length+' m':''))
    door.hidden=true;tap.hidden=true;link.hidden=!!az&&!az.atStart&&!az.atEnd;link.disabled=false
    link.textContent=!az?tr('麻布台ヒルズへ（F）','Enter Azabudai Hills (F)','走進麻布台 Hills（F）'):az.atEnd?tr('駅改札外へ（F）','Enter station concourse (F)','進入站內閘外大廳（F）'):tr('駅へ戻る（F）','Return to station (F)','回到車站（F）');return
  }
  const cw=world.commerce?.walk,cp=world.commerceEntrance
  if(cw||cp){
    const site=cw?.site??cp!.site,end=cw?.near
    const local=(n:Name3)=>tr(n.ja,n.en,n.zh)
    const place=cw?.place,open=isSiteOpen(site,world.clockNow),lift=world.commerceLift
    const opts:{key:string;name:string}[]=[]
    if(cw&&end)opts.push({key:'station',name:local(gateName(end))})
    for(const target of world.commercialChoices)opts.push({key:target.key,name:local(target.name)})
    const choiceKey=document.documentElement.lang+':'+opts.map(o=>o.key).join('/')
    if(routeSelect.dataset.key!==choiceKey){routeSelect.dataset.key=choiceKey;routeSelect.replaceChildren(...opts.map(o=>new Option(o.name,o.key)))}
    routeLabel.hidden=!!lift||opts.length<2;routeLabel.querySelector('span')!.textContent=tr('行き先（U）','Destination (U)','目的地（U）')
    el.dataset.zone=cw?'commerce-public-walk':'unpaid-concourse'
    const streetName=local(siteName(site))
    const nearby=place?tr(place.ja,place.en,place.zh??place.ja):(cp?local(gateName(cp.end)):'')
    label('#foot-zone',streetName+(nearby?' · '+nearby:''))
    const names=site.ends.map(e=>local(gateName(e))).join(' ↔ ')
    label('#foot-directions',(lift?tr('エレベーター移動中','Elevator in motion','電梯運行中')+' → '+local(lift.name):tr('改札外の公共通路','Public walk outside the gates','閘外公共步道')+(names?' · '+names:''))+(cw?' · '+Math.round(cw.travel)+' m':''))
    door.hidden=true;tap.hidden=true;link.hidden=!!cw&&!opts.length;link.disabled=!!lift||(!cw&&!open)
    link.textContent=cw?(routeSelect.selectedOptions[0]?.text??'')+' (F)':tr('公共通路へ（F）','Enter public passage (F)','進入公共通道（F）')
    if(!cw&&!open)link.textContent=tr('通行時間外','Passage closed','目前非開放時段')
    // p52: a stair head, lift door or escalator landing a few metres off is named before it is in reach, with the
    // way to it; the button stays disabled until the walker stands in its zone (then F as above).
    const ahead=cw&&!opts.length?world.commercialApproach:undefined
    if(ahead){
     const way={ahead:tr('↑ 前方','↑ ahead','↑ 前方'),right:tr('→ 右','→ right','→ 右側'),left:tr('← 左','← left','← 左側'),behind:tr('↓ 後方','↓ behind','↓ 後方')}[ahead.bearing]
     link.hidden=false;link.disabled=true
     link.textContent=local(ahead.name)+' · '+way+' '+Math.max(1,Math.round(ahead.metres))+tr(' m（近づいて F）',' m (walk up, then F)',' m（走近後按 F）')
    }
    return
  }
  const street=world.surface?.walk
  if(street){
    const start=street.start,end=streetPortals[start].target
    el.dataset.zone='surface-transfer'
    label('#foot-zone','蔵前 '+start+' → '+end+' · '+tr('地上乗換（改札外）','Public street transfer'))
    label('#foot-directions',(street.atEnd
      ?end+tr(' 到着・Fで改札外の入口へ。Sで戻る。',' reached. Enter the unpaid landing with F, or walk back.')
      :tr('W/Sで歩く・A/Dで見回す','W/S walk · A/D look')+' · '+Math.round(street.distance)+' / '+Math.round(street.length)+' m')+' · © OpenStreetMap contributors · ODbL')
    tap.hidden=true;door.hidden=true;link.hidden=!street.atStart&&!street.atEnd;link.disabled=false;link.textContent=street.atEnd?tr('入口へ（F）','Enter landing (F)'):tr('元の出口へ戻る（F）','Return to original landing (F)');return
  }
  link.disabled=false
  const zone=w?.positionName??'car';el.dataset.zone=zone
  const names:Record<string,string>={car:tr('車内','On board'),platform:tr('ホーム','Platform'),'platform-stairs':tr('ホーム階段','Platform stairs'),'paid-concourse':tr('改札内','Inside gates'),'unpaid-concourse':tr('改札外','Outside gates'),'exit-stairs':tr('出口階段','Exit stairs'),'exit-top':tr('出口・歩行範囲の終点','Exit landing · walk boundary'),'public-passage':tr('地下連絡通路（模式）','Public passage · schematic')}
  // The real 番線 of this route and direction at the surveyed stations (station-access/tracks.ts).
  const tracks=st&&(zone==='platform'||zone==='platform-stairs'||zone==='car')?tracksFor(world.course.line,st.i,world.course.dir):[]
  label('#foot-zone',(st?stationName(st.stop)+' · ':'')+names[zone]+(tracks.length?' · '+tr(trackLabel(tracks,'ja'),trackLabel(tracks,'en'),trackLabel(tracks,'zh')):''))
  const diff=w?w.stair.d-w.d:0,dx=w?w.stair.x-w.x:0
  let hint=tr('開いたドアに向かって歩く（WASD）','Walk through the open doorway (WASD)')
  if(w){
    if(!w.upper)hint=tr('階段入口：','Stair foot: ')+(diff>=0?'↑':'↓')+Math.abs(diff).toFixed(1)+' m · '+(dx>=0?'→':'←')+Math.abs(dx).toFixed(1)+' m '+tr('（進行方向基準）','(relative to track)')
    else if(w.nearJunction||w.inPassage)hint=(w.hub?passageName(w.hub):'')+(w.destination?' → '+passageName(w.destination):'')+tr('（模式通路・来た道を戻れます）',' · schematic; retrace to return')
    else if(w.positionName==='exit-top')hint=tr('ここから先の地上は未実装です。振り返って戻れます。','Street ends here. Turn around to return.')
    else hint=w.atReader?(w.permit?tr('タッチ済み・ゲートを通過','Tap accepted · cross now'):tr('入出場とも IC タッチ（X）が必要','Tap X before crossing in either direction')):tr('階段と改札に沿って進んでください','Follow the stairs and fare gate')
    // On the platform floor: where the nearest door is and what boarding still needs (the G key's own test).
    const b=!w.upper?world.boarding:undefined
    if(b)hint=boardingHint(b)+' · '+hint
  }
  if(w&&!w.upper&&w.paid){
    const r=world.upcoming
    if(r&&!world.timedRun){
      wait.hidden=false;wait.disabled=r.arr-40-world.clockNow<=1
      wait.textContent=tr('次の接近まで待つ','Wait until approach')+' '+plateTime(r.dep)+' (J)'
    }
  }
  // Operator-styled exit / transfer chip. An exit number only where this stair's street walk is
  // verified (Kuramae); a documented entrance view is NOT evidence of where the stair leads.
  showSign(sign,world.exteriorPreview||!st?undefined:hudSign(zone,st.stop,world.streetPortal||undefined,isEnglish()))
  if(site)hint=tr('確認済みの出口外観・周辺（徒歩移動ではありません）','Documented entrance view, not a walking link','已核對的出口外觀，非步行連通道')+' · © OpenStreetMap contributors · ODbL'
  const facilities=facilityDirections(world)
  const held=fares.ticket??fares.riding
  const tag=held?(held.paper?tr('きっぷ','Ticket','車票'):'IC')+' '+held.from+' → '+held.to:''
  label('#foot-directions',[hint,facilities,tag].filter(Boolean).join(' · '))
  door.hidden=!!w&&w.upper;door.textContent=w?tr('乗車（G）','Board (G)'):tr('降車（G）','Alight (G)')
  tap.hidden=!w?.atReader;tap.textContent=tr('乗車券／IC（X）','Use ticket / IC (X)','使用車票／IC（X）')
  if(w?.atReader&&st){
    const code=st.stop.code,to=available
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
  if(world.streetPortal&&w?.positionName==='exit-top'&&!w.paid){
    const p=world.streetPortal
    label('#foot-zone','蔵前 · '+tr('出口踊り場（模式）','Exit landing (schematic)'))
    label('#foot-directions',tr('実測経路の地上ビューへ切替：','Open mapped street walk: ')+p+' → '+streetPortals[p].target)
    link.hidden=false;link.disabled=world.streetState!=='ready';link.textContent=world.streetState==='unavailable'?tr('地図データなし','Street data unavailable'):tr('地上を歩く（F）','Walk the street (F)');return
  }
  link.hidden=!w?.nearJunction||w.options.length<2;link.textContent=tr('通路を選ぶ（F）','Select passage (F)')
}

const escapeHtml=(t:string)=>t.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
/** Rebuild only when the sign changes; the HUD loop calls this every frame. */
function showSign(el:HTMLElement,sign:HudSign|undefined){
  const id=sign?[sign.kind,sign.style.id,sign.title,sign.ref??'',sign.marks.map(m=>m.code).join('+'),sign.note??''].join('|'):''
  el.hidden=!sign
  if(el.dataset.sign===id)return
  el.dataset.sign=id
  if(!sign){el.replaceChildren();return}
  el.dataset.kind=sign.kind;el.dataset.family=sign.style.family;el.dataset.stripe=sign.style.shape.stripe
  for(const [k,v] of Object.entries(sign.vars))el.style.setProperty(k,v)
  el.innerHTML=`<span class="foot-sign-key" aria-hidden="true">${sign.key}</span><b>${escapeHtml(sign.title)}</b>`
    +(sign.ref?`<span class="foot-sign-ref">${escapeHtml(sign.ref)}</span>`:'')
    +sign.marks.map(m=>markSvg(m.code,m.color)).join('')
    +(sign.note?`<small>${escapeHtml(sign.note)}</small>`:'')
}
