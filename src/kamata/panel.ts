import {tr} from '../i18n.ts'
import type {RailWorld} from '../scene/world.ts'
import {targets,type Face} from './walk.ts'
const t=tr
const title=(p:Face)=>p==='JK'?t('蒲田 JR 京浜東北線','JR Kamata · Keihin-Tōhoku','JR 蒲田 · 京濱東北線'):p==='TM'?t('蒲田 東急多摩川線','Tokyu Kamata · Tamagawa','東急蒲田 · 多摩川線'):p==='IK'?t('蒲田 東急池上線','Tokyu Kamata · Ikegami','東急蒲田 · 池上線'):t('京急蒲田 空港線','Keikyu Kamata · Airport','京急蒲田 · 機場線')
export const kamataControls='<label hidden data-kamata-controls><span></span><select name="kamata-platform"></select><select name="kamata-direction" aria-label="JR direction"></select><select name="kamata-way" aria-label="West deck access"></select></label><button hidden data-act="kamata-start"></button>'
export function showKamata(el:HTMLElement,w:RailWorld){
 const controls=el.querySelector<HTMLElement>('[data-kamata-controls]')!,start=el.querySelector<HTMLButtonElement>('[data-act=kamata-start]')!,face=w.kamataFace
 controls.hidden=start.hidden=true;if(!face||!w.walker||w.walker.upper||!w.walker.paid)return false
 const route=w.kamata?.walk,btn=(k:string)=>el.querySelector<HTMLButtonElement>('[data-act=access-'+k+']')!
 if(route){for(const b of el.querySelectorAll<HTMLElement>('[data-act]:not([data-act=fare-adjust])'))b.hidden=true
  const tap=btn('tap'),link=btn('link');tap.hidden=route.atReader===undefined&&!route.liftReady;tap.disabled=false
  tap.textContent=route.liftReady?t('エレベーター E','Call lift (E)','搭電梯 (E)'):t('ICタッチ E','Tap IC (E)','刷卡 (E)')
  link.hidden=!route.end&&route.distance>.05;link.disabled=false;link.textContent=route.end?t('ホームへ F','Join platform (F)','走上月台 (F)'):t('戻る F','Back (F)','返回 (F)')
  el.dataset.zone='kamata-transfer';el.querySelector('#foot-zone')!.textContent=title(route.from)+' → '+title(route.to)+' · '+route.sample().floor+' · '+(route.paid?t('改札内','Inside gates','付費區'):t('改札外','Outside gates','非付費區'))
  el.querySelector('#foot-directions')!.textContent=Math.round(route.distance)+' / '+Math.round(route.length)+' m · '+(route.lifting?t('昇降中','Lift moving','電梯運行中'):route.end?link.textContent:!tap.hidden?tap.textContent:t('W/S 歩行 · A/D 見回す','W/S walk · A/D look','W/S 步行 · A/D 環顧'))+' · © OpenStreetMap';return true}
 controls.hidden=start.hidden=false
 const sel=controls.querySelector<HTMLSelectElement>('[name=kamata-platform]')!,dir=controls.querySelector<HTMLSelectElement>('[name=kamata-direction]')!,way=controls.querySelector<HTMLSelectElement>('[name=kamata-way]')!
 const key=face+':'+document.documentElement.lang
 if(sel.dataset.key!==key){controls.querySelector('span')!.textContent=t('乗換先 ','Transfer to ','轉乘至 ')
 sel.replaceChildren(...targets(face).map(v=>new Option(title(v),v)));sel.dataset.key=key
 dir.replaceChildren(new Option(t('南行：横浜方面','Southbound · Yokohama','南行 · 橫濱方向'),'1'),new Option(t('北行：大宮方面','Northbound · Ōmiya','北行 · 大宮方向'),'-1'))
 way.replaceChildren(new Option(t('西口エスカレーター','West deck escalator','西口手扶梯'),'escalator'),new Option(t('西口エレベーター','West deck lift','西口電梯'),'lift'))}
 dir.hidden=sel.value!=='JK';way.hidden=face!=='AP'&&sel.value!=='AP'
 const d=w.kamataOffset;start.disabled=Math.abs(d)>2.1;start.textContent=t('乗換通路','Transfer walk','轉乘通道')+(start.disabled?' '+(d>0?'↑':'↓')+' '+Math.round(Math.abs(d))+' m':' (F)')
 return false
}
