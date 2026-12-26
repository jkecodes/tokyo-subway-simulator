/**
 * The ticket machine's dialog (the touch screen as HTML) and its labels, shared by the platform concourse's TicketBank
 * (fares/station.ts) and the free-walk station area's machines (area/control.ts, p65). DOM only at call time.
 */
import {isEnglish,isTraditionalChinese,tr} from '../i18n.ts'
import type {MachineKind,TicketLocale} from '../ticket-machine/types.ts'
export const ticketLanguage=():TicketLocale=>isEnglish()?'en':isTraditionalChinese()?'zh-Hant':'ja'
export const stationMachineLabel=(k:MachineKind)=>k==='local'?tr('券売機・ICチャージ','Tickets / IC top-up','自動售票機／IC 加值'):k==='reserved'?tr('指定席券売機','Reserved-seat machine','指定席售票機'):tr('みどりの窓口','Staffed ticket counter','綠色窗口（人工）')
/** What the dialog needs of a machine's view (ticket-machine/controls.ts createTicketMachineView). */
export interface MachineScreen{setLocale(l:TicketLocale):void;mount(host:HTMLElement):void;unmount():void}
/** One machine dialog at a time: opened over `root`, the pointer released (`suspend`) until it is closed. */
export class MachineDialog{
  private dialog?:HTMLDialogElement
  get openNow(){return !!this.dialog?.open}
  open(root:HTMLElement,kind:MachineKind,view:MachineScreen,suspend:()=>()=>void=()=>()=>{}){
    if(this.dialog?.open)return false
    const resume=suspend()
    const d=this.dialog=document.createElement('dialog');d.setAttribute('aria-label',stationMachineLabel(kind));d.style.cssText='position:fixed;inset:0;margin:auto;width:min(94vw,38rem);max-height:94dvh;overflow:auto;padding:8px;background:#152e28;color:white;border:1px solid #64847b;border-radius:14px;z-index:9999'
    const done=document.createElement('button');done.type='button';done.textContent=tr('窓口を閉じる（Esc）','Leave machine (Esc)','離開售票處（Esc）');done.style.cssText='padding:8px 15px;margin:0 0 6px;border-radius:6px'
    let closed=false
    const close=(restore:boolean)=>{if(closed)return;closed=true
      d.close();view.unmount();d.remove();this.dialog=undefined
      if(!restore||!root.isConnected)return
      root.querySelector<HTMLElement>('[data-act=ticket-machine]')?.focus({preventScroll:true})
      resume()
    }
    done.onclick=()=>close(true);d.append(done);root.append(d)
    view.setLocale(ticketLanguage());view.mount(d)
    d.addEventListener('cancel',e=>{e.preventDefault();close(true)})
    d.addEventListener('close',()=>close(false),{once:true})
    d.showModal();done.focus();return true
  }
  dispose(){this.dialog?.close();this.dialog?.remove();this.dialog=undefined}
}
