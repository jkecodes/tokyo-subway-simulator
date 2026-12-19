import {ticketButtonKeys,ticketNavKeys} from '../controls/scopes.ts'
import {createMachineModel,schemes} from './model.ts'
import {TicketPresenter} from './presenter.ts'
import type {MachineKind,TicketAdapter,TicketLocale} from './types.ts'
/** Create once per facility. Mount only while interacting; unmount before returning pointer lock. */
export function createTicketMachineView(kind:MachineKind,adapter:TicketAdapter,locale:TicketLocale){
  const model=createMachineModel(kind)
  let root:HTMLElement|undefined,disposed=false
  const presenter=new TicketPresenter(kind,adapter,locale,refresh)
  function refresh(){
    if(disposed)return
    const p=presenter.view();model.paintPage(p)
    if(!root)return
    const heldFocus=root.contains(document.activeElement)
    const active=heldFocus?(document.activeElement as HTMLElement|undefined)?.dataset.action:undefined
    const el=(tag:string,text?:string)=>{const q=document.createElement(tag);q.textContent=text??'';return q}
    root.lang=presenter.locale;root.setAttribute('aria-label',p.kind);root.setAttribute('aria-busy',String(p.busy))
    const label=el('header',p.kind+' · '+p.station);label.className='tm-header'
    const heading=el('h2',p.title);heading.tabIndex=-1
    const hint=el('p',p.subtitle);hint.className='tm-hint';hint.setAttribute('aria-live','polite')
    const cards=el('div');cards.className='tm-cards';const nav=el('nav');nav.className='tm-nav'
    let index=0
    const keys=ticketButtonKeys
    for(const [parent,buttons] of [[cards,p.buttons],[nav,p.nav]] as const){
      for(const b of buttons){const button=document.createElement('button');button.type='button';button.dataset.action=b.id;button.disabled=!!b.disabled
        button.append(el('strong',b.label));if(b.detail)button.append(el('small',b.detail))
        const key=keys[index++]
        if(key){button.dataset.ticketKey=key;button.setAttribute('aria-keyshortcuts',key);const badge=el('kbd',key);badge.setAttribute('aria-hidden','true');button.append(badge)}
        button.onclick=()=>{void presenter.activate(b.id)};parent.append(button)}
    }
    if(p.page)nav.append(el('span',p.page))
    const footer=el('footer',[p.balance,p.cash,p.sim].filter(Boolean).join(' · '))
    const style=el('style',`
.ticket-machine-dialog{box-sizing:border-box;width:min(100%,38rem);padding:0;overflow:auto;max-height:90dvh;line-height:1.4;background:#f4f7f3;color:#132823;border-radius:12px;text-align:start;font:500 16px/1.4 "Noto Sans JP Variable",system-ui,sans-serif;box-shadow:0 10px 35px #15252250}
.ticket-machine-dialog .tm-header{background:var(--tm-ink);color:white;padding:14px 20px;font-weight:700;letter-spacing:.025em}
.ticket-machine-dialog h2{font:700 1.38rem/1.25 inherit;font-size:1.38rem;margin:16px 20px 5px;color:#152924}
.ticket-machine-dialog .tm-hint{color:#344e45;margin:0 20px 14px;min-height:1.5em}
.ticket-machine-dialog .tm-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding:0 16px}
.ticket-machine-dialog button{font:inherit;cursor:pointer;color:#18352b;text-align:start;padding:10px 13px;background:white;border:1px solid #abc0b3;border-inline-start:5px solid var(--tm-ink);border-radius:6px;min-height:52px;overflow-wrap:anywhere}
.ticket-machine-dialog button strong,.ticket-machine-dialog button small{display:block}.ticket-machine-dialog button small{font-weight:500}
.ticket-machine-dialog button:disabled{color:#5b665f;background:#e4e9e5;border-color:#b4bdb7;cursor:default}
.ticket-machine-dialog button:focus-visible{outline:3px solid #b46200;outline-offset:1px}
.ticket-machine-dialog .tm-nav{display:flex;gap:5px;align-items:center;padding:12px 16px;flex-wrap:wrap}
.ticket-machine-dialog .tm-nav button{min-height:44px;padding:6px 10px;border:1px solid #b4c9ba;background:#eff5f0}
.ticket-machine-dialog kbd{float:inline-end;background:#e4eee8;color:#18352b;border:1px solid #a6b9ae;border-radius:4px;padding:0 .3em}
.ticket-machine-dialog footer{background:#203b31;color:#fff;padding:10px 20px;font-size:.85rem}
@media(max-width:420px){.ticket-machine-dialog .tm-cards{gap:6px;padding:0 10px}.ticket-machine-dialog h2,.ticket-machine-dialog .tm-hint{margin-inline:12px}}
`);root.replaceChildren(style,label,heading,hint,cards,nav,footer)
    if(heldFocus){const target=[...root.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')].find(b=>b.dataset.action===active);(target??heading).focus({preventScroll:true})}
  }
  refresh()
  // Canvas-generated glyphs are a bitmap: repaint if a webfont finishes loading after first draw.
  void document.fonts?.ready.then(()=>{if(!disposed)refresh()})
  let life=new AbortController()
  const unmount=()=>{life.abort();life=new AbortController();root?.remove();root=undefined;presenter.discardDraft()}
  function activateKey(e:KeyboardEvent){
    if(!root||e.defaultPrevented||e.isComposing||e.metaKey||e.altKey||e.ctrlKey||e.repeat)return
    const buttons=[...root.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
    if(ticketNavKeys.some(k=>k===e.key)&&buttons.length){
      e.preventDefault();e.stopPropagation()
      const from=buttons.indexOf(document.activeElement as HTMLButtonElement)
      buttons[(from<0?0:(from+(e.key==='ArrowLeft'||e.key==='ArrowUp'?-1:1)+buttons.length)%buttons.length)].focus()
      return
    }
    const target=buttons.find(b=>b.dataset.ticketKey===e.key.toUpperCase())
    if(target){e.preventDefault();e.stopPropagation();target.click()}
  }
  return {group:model.group,screen:model.screen,refresh,unmount,
    activateUV(u:number,v:number){const id=model.hit(u,v);if(id&&!disposed)void presenter.activate(id)},
    mount(host:HTMLElement){if(disposed)return;unmount();root=document.createElement('section');root.className='ticket-machine-dialog';root.setAttribute('role','region');root.style.setProperty('--tm-ink',schemes[kind].accent);host.append(root);root.addEventListener('keydown',activateKey);host.addEventListener('keydown',activateKey,{signal:life.signal});refresh()},
    setLocale(l:TicketLocale){presenter.locale=l;refresh()},dispose(){if(!disposed){disposed=true;unmount();model.dispose()}}}
}
