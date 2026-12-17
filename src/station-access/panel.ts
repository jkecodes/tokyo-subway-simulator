import type {RailWorld} from '../scene/world.ts'
import {tr} from '../i18n.ts'
import {stationName} from '../i18n.ts'
import {passageNodes} from './passages.ts'
import {facilityButtons,facilityPanel,facilityDirections} from '../station-facilities/panel.ts'
import './panel.css'

export function accessPanelHtml(){return `<section id="foot" class="glass" hidden><b id="foot-zone"></b><small id="foot-directions"></small><div>
<button data-act="access-door"></button><button data-act="access-tap"></button><button data-act="access-link"></button>${facilityButtons}
</div><div class="foot-pad">${[['KeyA','←'],['KeyW','↑'],['KeyS','↓'],['KeyD','→']].map(([k,label])=>`<button data-foot="${k}" aria-label="${k.slice(-1)}">${label}</button>`).join('')}</div></section>`}
export function showAccess(root:HTMLElement,world:RailWorld){
  root.dataset.walking=String(world.onPlatform)
  const el=root.querySelector<HTMLElement>('#foot');if(!el)return
  const w=world.walker,s=world.sim,st=world.footStation
  const door=el.querySelector<HTMLButtonElement>('[data-act=access-door]')!,tap=el.querySelector<HTMLButtonElement>('[data-act=access-tap]')!,link=el.querySelector<HTMLButtonElement>('[data-act=access-link]')!
  el.hidden=s.mode!=='ride'||(!w&&(!world.riding||s.doors<.99||s.phase!=='open'));if(el.hidden)return
  if(facilityPanel(el,world))return
  const label=(id:string,text:string)=>{const node=el.querySelector(id)!;if(node.textContent!==text)node.textContent=text}
  const zone=w?.positionName??'car';el.dataset.zone=zone
  const names:Record<string,string>={car:tr('車内','On board'),platform:tr('ホーム','Platform'),'platform-stairs':tr('ホーム階段','Platform stairs'),'paid-concourse':tr('改札内','Inside gates'),'unpaid-concourse':tr('改札外','Outside gates'),'exit-stairs':tr('出口階段','Exit stairs'),'exit-top':tr('出口・歩行範囲の終点','Exit landing · walk boundary'),'public-passage':tr('地下連絡通路（模式）','Public passage · schematic')}
  label('#foot-zone',(st?stationName(st.stop)+' · ':'')+names[zone])
  const diff=w?w.stair.d-w.d:0,dx=w?w.stair.x-w.x:0
  let hint=tr('開いたドアに向かって歩く（WASD）','Walk through the open doorway (WASD)')
  if(w){
    if(!w.upper)hint=tr('階段入口：','Stair foot: ')+(diff>=0?'↑':'↓')+Math.abs(diff).toFixed(1)+' m · '+(dx>=0?'→':'←')+Math.abs(dx).toFixed(1)+' m '+tr('（進行方向基準）','(relative to track)')
    else if(w.nearJunction||w.inPassage)hint=w.passageLabel+(w.destination?' → '+passageNodes[w.destination].label:'')+tr('（模式通路・来た道を戻れます）',' · schematic; retrace to return')
    else if(w.positionName==='exit-top')hint=tr('ここから先の地上は未実装です。振り返って戻れます。','Street ends here. Turn around to return.')
    else hint=w.atReader?(w.permit?tr('タッチ済み・ゲートを通過','Tap accepted · cross now'):tr('入出場とも IC タッチ（E）が必要','Tap E before crossing in either direction')):tr('階段と改札に沿って進んでください','Follow the stairs and fare gate')
  }
  const facilities=facilityDirections(world)
  label('#foot-directions',facilities?hint+' · '+facilities:hint)
  door.hidden=!!w&&w.upper;door.textContent=w?tr('乗車（G）','Board (G)'):tr('降車（G）','Alight (G)')
  tap.hidden=!w?.atReader;tap.textContent=tr('IC タッチ（E）','Tap IC (E)')
  link.hidden=!w?.nearJunction||w.options.length<2;link.textContent=tr('通路を選ぶ（F）','Select passage (F)')
}
