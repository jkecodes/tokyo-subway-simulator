import {directRows,keyName,local,contextName} from './labels.ts'
import {prefs,escape} from '../ui.ts'
import type {BindingContext} from './bindings.ts'
import {helpKeys,paletteKey,numberForIndex} from './scopes.ts'
import './shortcuts.css'

const controls='button,a[href],select,input:not([type="hidden"]),[role="slider"],canvas[tabindex="0"]'
const visible=(el:HTMLElement)=>!!el.getClientRects().length&&(!el.checkVisibility||el.checkVisibility({checkVisibilityCSS:true}))
const titleText=(e:HTMLElement)=>e.getAttribute('aria-label')||e.title||e.innerText.trim()||e.id||e.tagName
const numbered=()=>local('番号で操作|Action number|操作編號')
const guide=()=>local('キーボード操作|Keyboard shortcuts|鍵盤快捷鍵')
const tip=()=>local('F2 → 番号 → Enter で画面の操作を実行。|F2 → number → Enter activates a visible control.|按 F2，輸入按鈕編號，再按 Enter 執行。')
function activeScope():HTMLElement{
 const focus=document.activeElement?.closest<HTMLElement>('dialog[open]')
 return focus??[...document.querySelectorAll<HTMLElement>('dialog[open]')].at(-1)??document.querySelector<HTMLElement>('#loading:not([hidden]), #game:not([hidden]) #pause-layer:not([hidden]), #game:not([hidden]) #route-layer:not([hidden])')??document.body
}
const listIn=(scope:HTMLElement)=>[...scope.querySelectorAll<HTMLElement>(controls)].filter(e=>visible(e)&&!e.closest('[inert]'))
const isText=(e:EventTarget|null)=>e instanceof HTMLElement&&(e.isContentEditable||e.matches('input:not([type="range"]),textarea,[role=textbox]'))
const keyGlyph=(code:string)=>keyName(code)
export function enablePanelKeys(getContext:()=>BindingContext,pausePointer:()=>()=>void){
 let dialog:HTMLDialogElement|undefined, restore:(()=>void)|undefined
 let items:HTMLElement[]=[], previous:Element|null=null
 function dismiss(){
   if(!dialog)return
   document.documentElement.classList.remove('key-numbers')
   dialog.close();dialog.remove();dialog=undefined
   if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true})
   previous=null;restore?.();restore=undefined;refresh()
 }
 function snapshot(){
   const scope=activeScope(), tc=!!scope.querySelector('.ticket-machine-dialog')
   const v=listIn(scope), context=getContext(), rows=directRows(prefs.powerKey).filter(r=>r.contexts.includes(context))
   v.forEach((el,i)=>{
     const act=el.dataset.act??el.dataset.do??'', view=el.dataset.view
     const key=el.dataset.ticketKey||(tc&&el.matches('button:not([data-action])')?'Esc':'')||
        (scope===document.body?rows.find(r=>r.id===(view?'view-'+(['cab','passenger','window','exterior','front'].indexOf(view)+1):act==='chart'&&context!=='drive'?'game-map':act))?.keys.map(keyGlyph).join('/'):'')
     // Real keys stay on the button; palette numbers only show while the F2 list is open (Gemini QA p14).
     const badge=key||(el.dataset.foot?keyGlyph(el.dataset.foot):'F2·'+numberForIndex(i))
     if(key||el.dataset.foot)delete el.dataset.keyNumbered;else el.dataset.keyNumbered=''
     if(el.dataset.keyLabel!==badge)el.dataset.keyLabel=badge
     if(el.dataset.keyNumber!==String(i+1))el.dataset.keyNumber=String(i+1)
     if(el.matches('input,select,canvas,[role=slider]')){
       const label=el.nextElementSibling
       if(label?.className==='control-field-key'){if(label.textContent!==badge)label.textContent=badge}
       else{const b=document.createElement('small');b.className='control-field-key';b.ariaHidden='true';b.textContent=badge;el.after(b)}
     }
   })
   return v
 }
 let scheduled=false
 function refresh(){if(scheduled||dialog)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;if(!dialog)snapshot()})}
 // Refresh on control/scene transitions only, not the numerical HUD every animation frame.
 new MutationObserver(changes=>{
   for(const c of changes){
     if(c.type==='attributes'){if(c.oldValue!==(c.target as Element).getAttribute(c.attributeName!)){refresh();break}}
     else if([...c.addedNodes,...c.removedNodes].some(n=>n instanceof Element&&(n.matches(controls+',dialog')||n.querySelector(controls)))){refresh();break}
   }
 }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeOldValue:true,attributeFilter:['hidden','open','disabled','aria-disabled','inert']})
 window.addEventListener('resize',refresh);window.addEventListener('focus',refresh);document.addEventListener('focusin',refresh)
 function show(overview:boolean){
   if(dialog){dismiss();return}
   items=snapshot();document.documentElement.classList.add('key-numbers')
   const ctx=getContext();previous=document.activeElement;restore=pausePointer()
   const d=dialog=document.createElement('dialog');d.className='control-keyboard';d.id='keyboard-shortcuts'
   d.setAttribute('aria-labelledby','shortcut-title')
   d.innerHTML='<header><h2 id="shortcut-title">'+(overview?guide():numbered())+'</h2><button type="button" data-close>× <kbd>Esc</kbd></button></header><p>'+tip()+'</p>'
   const form=document.createElement('form'),input=document.createElement('input')
   input.type='text';input.inputMode='numeric';input.autocomplete='off';input.ariaLabel=numbered()
   input.placeholder=local('番号|Number|編號');const go=document.createElement('button');go.type='submit';go.textContent=local('実行|Activate|執行')+' ↵'
   form.append(input,go);d.append(form)
   const error=document.createElement('output');error.setAttribute('aria-live','polite');d.append(error)
   const run=(n:number)=>{
     const el=items[n-1]
     if(!el||!el.isConnected||el.matches(':disabled,[aria-disabled=true]')||!visible(el)){error.textContent=local('この操作は利用できません|Action unavailable|目前無法執行');return}
     dismiss()
     el.focus({preventScroll:true})
     if(el.matches('button,a[href],input[type=checkbox],input[type=radio]'))el.click()
   }
   form.onsubmit=e=>{e.preventDefault();run(Number(input.value))}
   if(overview){
     const meta=document.createElement('section')
     const extra=[
       ['? / F1',guide()],['F2 → 1… → Enter',numbered()],
       ['Tab / Shift+Tab · Enter / Space',local('フォーカス移動・決定|Focus next / previous; activate|移至上一／下一項、確認')],
       ['↑ ↓ ← → · + − · Home · [ ] · Enter · Del',local('地図にフォーカス：移動・拡大・全体・マーカー・選択・解除|Focused map: pan, zoom, fit, cycle markers, pick, clear|地圖焦點：平移、縮放、全圖、切換標記、選取、取消')],
       ['1–9 / 0 / A–Z · ↑↓ · Esc',local('券売機：表示キー、移動、閉じる|Ticket machine: displayed keys, focus, close|售票機：按畫面標記操作、移動焦點、關閉')],
     ]
     meta.innerHTML='<h3>'+local('操作一覧|Key reference|按鍵一覽')+'</h3>'+extra.map(([k,t])=>'<div><kbd>'+escape(k)+'</kbd><span>'+escape(t)+'</span></div>').join('')+
       directRows(prefs.powerKey).map(r=>'<div><kbd>'+escape(r.display)+'</kbd><span>'+escape(r.label)+' <small>'+escape(r.contexts.map(contextName).join(' / '))+'</small></span></div>').join('')
     d.append(meta)
   }
   const list=document.createElement('ol')
   items.forEach((el,i)=>{
     const li=document.createElement('li'),b=document.createElement('button');b.type='button';b.disabled=el.matches(':disabled,[aria-disabled=true]')
     b.textContent=String(i+1)+' · '+titleText(el);b.onclick=()=>run(i+1);li.append(b);list.append(li)
   })
   const h=document.createElement('h3');h.textContent=numbered()+' · '+contextName(ctx);d.append(h,list)
   d.querySelector<HTMLButtonElement>('[data-close]')!.onclick=dismiss
   d.oncancel=e=>{e.preventDefault();dismiss()}
   d.onclose=()=>{if(dialog===d)dismiss()}
   document.body.append(d);d.showModal();input.focus()
   // When opening help above a native panel, the original modal stays mounted.
 }
 window.addEventListener('keydown',e=>{
   if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing||e.repeat)return
   if(e.key===helpKeys[0]||e.key===paletteKey||(e.key===helpKeys[1]&&!isText(e.target))){
     e.preventDefault();e.stopImmediatePropagation();show(e.key!==paletteKey)
   }else if(dialog&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();dismiss()}
 },{capture:true})
 refresh()
}

