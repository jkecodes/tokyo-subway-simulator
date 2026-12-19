import {tr} from '../i18n.ts'
import type {RailWorld} from '../scene/world.ts'
import {floorLabel} from './profiles.ts'
const t=tr
export const stationControls='<label id="shink-walk" hidden><span></span><select name="shink-route"></select><select name="shink-equipment"></select></label><button data-act="shink-start" hidden></button>'
export function stationPanel(el:HTMLElement,world:RailWorld){
 const row=el.querySelector<HTMLElement>('#shink-walk')!,start=el.querySelector<HTMLButtonElement>('[data-act=shink-start]')!;row.hidden=start.hidden=true
 const zone=el.querySelector('#foot-zone')!,hint=el.querySelector('#foot-directions')!,btn=(s:string)=>el.querySelector<HTMLButtonElement>('[data-act='+s+']')!
 const view=world.shinkView
 if(view){
   for(const node of el.querySelectorAll<HTMLElement>('button[data-act], #kanda-select'))node.hidden=true
   const w=view.walk,sign=w.inbound?1:-1,gate=w.access==='transfer'?w.sheet.transferGate:w.sheet.publicGate
   el.dataset.zone='shinkansen-transfer';el.dataset.fareZone=w.zone;el.dataset.shinkDistance=w.position.toFixed(2)
   zone.textContent=w.sheet.station+' · '+w.floor+' · '+(w.zone==='shinkansen'?t('新幹線改札内','Shinkansen paid area','新幹線付費區'):w.zone==='public'?t('改札外','Public concourse','非付費區'):t('在来線改札内','JR paid area','在來線付費區'))
   const note=w.denied?(w.denied==='no-service'?t('この版では乗車できる列車なし','No playable departure in this build','此版本沒有可搭班次'):w.denied==='no-wallet'?t('乗車券機能が未接続','Ticket system not connected','尚未連接票務系統'):t('この改札に有効な乗車券が必要です','Valid ticket for this gate and train required','需持適用本站、車次與區間的票券')):w.needsLift?t('Eでエレベーターに乗る','E: board lift','按 E 搭電梯'):w.cabin?t('エレベーター移動中','Lift moving','電梯運行中'):w.atReader?(w.armed?t('続けて通過','Walk through now','請步行通過'):t('Eで乗車券を読み取り','E: present ticket','按 E 感應車票')):w.reached?t('Fで歩行を続ける','F: continue at landing','按 F 走上抵達的月台或大廳'):t('W/S 歩く · A/D 横移動','W/S walk · A/D sidestep','W/S 步行、A/D 側移')
   hint.textContent=(gate??'')+' · '+Math.round(sign>0?w.position:w.length-w.position)+' / '+Math.round(w.length)+' m · '+note
   const tap=btn('access-tap'),link=btn('access-link');tap.hidden=!w.needsLift&&!w.atReader;tap.disabled=false;tap.textContent=w.needsLift?t('エレベーター（E）','Lift (E)','搭電梯 (E)'):t('乗車券（E）','Ticket (E)','感應票券 (E)')
   link.hidden=!w.reached&&!w.returned;link.disabled=false;link.textContent=w.reached?t('到着（F）','Continue (F)','抵達 (F)'):t('戻る（F）','Back (F)','返回 (F)')
   return true
 }
 delete el.dataset.fareZone;delete el.dataset.shinkDistance
 const list=world.shinkOptions;if(!list.length)return false
 const route=row.querySelector<HTMLSelectElement>('[name=shink-route]')!,mode=row.querySelector<HTMLSelectElement>('[name=shink-equipment]')!
 row.hidden=start.hidden=false
 const key=list.map(v=>v.id).join('|')+document.documentElement.lang
 if(key!==route.dataset.key){route.dataset.key=key;row.querySelector('span')!.textContent=t('新幹線乗換','Shinkansen transfer','新幹線轉乘')
   route.replaceChildren(...list.map(c=>new Option(c.preview?t('乗換口を見学：','Inspect gate: ','參觀轉乘閘門：')+c.sheet.transferGate:c.label,c.id)))
   mode.replaceChildren(...[['stairs',t('階段','Stairs','樓梯')],['escalator',t('エスカレーター','Escalator','手扶梯')],['lift',t('エレベーター','Lift','電梯')]].map(([v,k])=>new Option(k,v)))
 }
 const dx=world.shinkOffset;start.disabled=Math.abs(dx)>2.05
 const item=list.find(x=>x.id===route.value)??list[0]
 start.textContent=start.disabled?t('通路入口 ','Walk to approach ','步行至通道口 ')+(dx>=0?'↑':'↓')+Math.abs(dx).toFixed(1)+' m':t('乗換通路を歩く (F)','Walk concourse (F)','走轉乘通道 (F)')+' · '+floorLabel(item.inbound?item.sheet.gateFloor:item.sheet.platformFloor)
 return false
}
