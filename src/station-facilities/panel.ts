import {tr} from '../i18n.ts'
import type {RailWorld} from '../scene/world.ts'
import {entries} from './model.ts'
const t=(ja:string,en:string,tw:string)=>typeof document!=='undefined'&&document.documentElement.lang==='zh-Hant'?tw:tr(ja,en)
export const facilityButtons='<button data-act="facility-lift" hidden></button><button data-act="facility-escalator" hidden></button>'
/** Accessible DOM equivalents of O/I; native signs retain their station floor numbers. */
export function facilityPanel(el:HTMLElement,k:RailWorld):boolean{
  const lift=el.querySelector<HTMLButtonElement>('[data-act=facility-lift]')!,es=el.querySelector<HTMLButtonElement>('[data-act=facility-escalator]')!
  lift.hidden=es.hidden=true
  const w=k.walker,st=k.footStation,v=k.facilities.active
  if(k.surface||!w||!st)return false
  if(!v){
    const e=entries(st.stop.code,st.stop.name,w)
    const p=e['platform-lift']!==undefined,l=e['A5-lift']!==undefined
    lift.hidden=!(p||l);lift.textContent=(p?'B3 ⇄ B1':'A5 · B1 ⇄ 1F')+' '+t('エレベーター','lift','電梯')+' (O)'
    es.hidden=e['A6-escalators']===undefined;es.textContent='A6 '+t('階段・エスカレーター','stairs / escalators','樓梯／手扶梯')+' (I)'
    return false
  }
  for(const b of el.querySelectorAll<HTMLButtonElement>('[data-act^=access-]'))b.hidden=true
  lift.hidden=v.endpoint===undefined&&!v.liftAction
  const from=v.id==='platform-lift'?['B3','B1']:['B1','1F']
  lift.textContent=v.endpoint!==undefined?t('駅に戻る','Join station','回到車站')+' (O)':v.liftAction==='call'?t('呼ぶ','Call lift','呼叫電梯')+' (O)':from[v.floor===0?1:0]+' (O)'
  el.dataset.zone=v.id;el.querySelector('#foot-zone')!.textContent=st.stop.name+' · '+(v.id==='platform-lift'?'B3 ⇄ B1':v.id==='A5-lift'?'A5 · B1 ⇄ 1F':'A6 · B1 ⇄ 1F')
  const hint=v.escalator?t('上りの踏段に乗り、踊り場で右側へ。反対側は固定階段。','Stand on the ascending steps; cross right at the middle landing. Fixed stairs run alongside.','站上手扶梯會自動上行，中途平台往右換乘。旁邊的固定樓梯可上下。'):
    v.phase==='moving'||v.phase==='closing'||v.phase==='opening'?t('お待ちください','Wait for doors to open','請等候電梯停妥、開門'):
    v.aboard?t('行先階を選ぶか、開いた扉から後ろに降りてください。','Select a floor, or walk backwards out of the open car.','選擇樓層，或在門開啟時往後走出電梯。'):
    v.phase==='open'?t('Wで乗る／Sで乗り場へ','Walk forward to board; walk back to the landing.','向前走進電梯，或往後走到樓層平台。'):
    t('扉の前で O を押す','Walk to the doors and press O to call.','走到門前按 O 呼叫電梯。')
  const extra=v.id==='A5-lift'&&v.floor===1&&!v.aboard?t(' A5地上。A6へはつながりません。',' A5 street landing, not the A6 transfer.',' 這是 A5 地面層，不連接 A6 轉乘。'):''
  el.querySelector('#foot-directions')!.textContent=hint+extra
  return true
}

export function facilityDirections(k:RailWorld):string{
  const w=k.walker
  if(!w||k.footStation?.stop.code!=='E11'||k.footStation.stop.name!=='蔵前'||w.inPassage||w.atReader)return ''
  if(!w.upper)return t('階段の手前にB3エレベーター（O）','B3 lift (O) just before the stair foot','樓梯入口前有 B3 電梯（O）')
  if(w.paid)return t('改札の手前：ホーム行エレベーター（O）','Platform lift (O) before the gate','閘門內：搭電梯（O）往月台')
  if(w.positionName==='exit-top')return t('A6：階段（I）で戻れます','A6: use I for the return stairs','A6：按 I 可走樓梯下樓')
  return t('出口階段の手前：A5エレベーター（O）／A6エスカレーター（I）','Before the exit stairs: A5 lift (O) / A6 escalator (I)','出口樓梯前：A5 電梯（O）／A6 手扶梯（I）')
}
