import {lineName,tr} from '../i18n.ts'
import {faces,type Face} from './walk.ts'
import type {RailWorld} from '../scene/world.ts'
const t=tr
export const kandaControls='<label id="kanda-select" hidden><span></span><select name="kanda-platform"></select><select name="kanda-mode" aria-label="JR vertical circulation"></select></label><button data-act="kanda-start" hidden></button>'
const title=(id:Face)=>{const f=faces.find(x=>x.id===id)!;return lineName(f.code)+' · '+f.towards+' · '+id.slice(1)+t('番線',' track',' 號月台')}
export function showKanda(el:HTMLElement,w:RailWorld){
  const sel=el.querySelector<HTMLLabelElement>('#kanda-select')!,start=el.querySelector<HTMLButtonElement>('[data-act=kanda-start]')!
  start.hidden=sel.hidden=true
  const face=w.kandaFace;if(!face||!w.walker)return false
  const trip=w.kanda?.walk
  const list=sel.querySelector('select')!,btn=(id:string)=>el.querySelector<HTMLButtonElement>('[data-act=access-'+id+']')!
  const visible=!w.walker.upper&&w.walker.paid
  if(!visible)return false
  if(trip){
    for(const b of el.querySelectorAll<HTMLElement>('[data-act]:not([data-act=fare-adjust])'))b.hidden=true
    el.dataset.zone='kanda-transfer'
    el.querySelector('#foot-zone')!.textContent='神田 · '+trip.floor+' · '+(trip.paid?t('改札内','Inside gates','付費區'):t('改札外','Outside gates','非付費區'))+' → '+title(trip.to)
    const equipmentHint=trip.cabin?t('エレベーター移動中','Riding lift','電梯運行中'):trip.needsLift?t('X で乗って移動','Press X to take lift','按 X 搭電梯'):undefined
    const m=Math.round(trip.distance)+' / '+Math.round(trip.length)+' m'
    el.querySelector('#foot-directions')!.textContent=m+' · '+(equipmentHint??(trip.end?t('到着：Fでホームへ','Arrived: F to join platform','已抵達：按 F 走上月台'):trip.atReader!==undefined?t('IC タッチ（X）して通過','Tap IC (X), then walk through','按 X 刷卡，再步行通過'):t('W/S 歩行・A/D 見回す','W/S walk · A/D look','W/S 步行、A/D 環顧')))+' · © OpenStreetMap'
    const tap=btn('tap'),link=btn('link');tap.hidden=trip.atReader===undefined&&!trip.needsLift;tap.textContent=trip.needsLift?t('エレベーター (X)','Take lift (X)','搭電梯 (X)'):t('IC タッチ（X）','Tap IC (X)','刷卡 (X)')
    link.hidden=!trip.end&&trip.distance>.05;link.disabled=false;link.textContent=trip.end?t('ホームへ（F）','Join platform (F)','走上月台 (F)'):t('戻る（F）','Back (F)','返回 (F)')
    return true
  }
  sel.hidden=start.hidden=false
  const key=face+':'+document.documentElement.lang
  if(list.dataset.source!==key){
    sel.querySelector('span')!.textContent=t('乗換先 ','Transfer to ','轉乘至 ')
    const modeSel=sel.querySelector<HTMLSelectElement>('[name=kanda-mode]')!
    modeSel.replaceChildren(...[['stairs',t('JR 階段','JR stairs','JR 樓梯')],['lift',t('JR エレベーター','JR lift','JR 電梯')],['escalator',t('JR エスカレーター','JR escalator','JR 手扶梯')]].map(([v,label])=>new Option(label,v)))
    list.replaceChildren(...faces.filter(f=>f.id!==face).sort((a,b)=>Number(a.id[0]===face[0])-Number(b.id[0]===face[0])).map(f=>new Option(title(f.id),f.id)));list.dataset.source=key
  }
  const delta=w.kandaOffset
  start.disabled=Math.abs(delta)>2.1
  start.textContent=start.disabled?t('乗換通路','Transfer walk','轉乘通道')+' '+(delta>0?'↑':'↓')+' '+Math.round(Math.abs(delta))+' m':t('乗換通路へ（F）','Walk transfer (F)','走轉乘通道 (F)')
  return false
}
