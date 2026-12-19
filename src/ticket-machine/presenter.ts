import {offeredAt} from './types.ts'
import type {MachineKind,TicketLocale,TicketAdapter,TicketSnapshot,TicketOffer,TicketProduct,TicketResult,TicketAction,LText} from './types.ts'
import {words as w} from './strings.ts'
export type KioskButton={id:string;label:string;detail?:string;disabled?:boolean}
export interface KioskPage {
  title:string;subtitle:string;kind:string;station:string;sim:string;balance:string;cash:string;page:string
  buttons:KioskButton[];nav:KioskButton[];busy:boolean
}
type Stage='home'|'offers'|'products'|'seats'|'amounts'|'owned'|'review'|'result'
const PAGE=4
const yen=(n:number)=>'¥'+Math.round(n).toLocaleString('en-US')
const productOK=(p:TicketProduct)=>Number.isFinite(p.price)&&p.price>=0
export class TicketPresenter {
  private stage:Stage='home'
  private flow:'purchase'|'change'|'refund'|'top-up'='purchase'
  private offset=0
  private offerId='';private productId='';private seatId='';private ownedId='';private amount=0
  private result?:TicketResult
  private pending=false
  readonly kind:MachineKind
  private adapter:TicketAdapter
  locale:TicketLocale
  private changed:()=>void
  constructor(kind:MachineKind,adapter:TicketAdapter,locale:TicketLocale,changed:()=>void=()=>{}){
    this.kind=kind;this.adapter=adapter;this.locale=locale;this.changed=changed
  }
  private go(stage:Stage){this.stage=stage;this.offset=0}
  private home(){this.go('home');this.offerId=this.productId=this.seatId=this.ownedId='';this.amount=0;this.result=undefined}
  discardDraft(){if(!this.pending){this.home();this.changed()}}
  private choices(s:TicketSnapshot){return s.offers.filter(x=>offeredAt(this.kind,x))}
  private selected(s:TicketSnapshot){const o=this.choices(s).find(x=>x.id===this.offerId);const p=o?.products.find(x=>x.id===this.productId&&productOK(x));return {o,p}}
  private previous(){
    switch(this.stage){
      case 'offers':this.go(this.flow==='change'?'owned':'home');break
      case 'products':this.go('offers');break
      case 'seats':this.go('products');break
      case 'review':this.go(this.flow==='refund'?'owned':this.flow==='top-up'?'amounts':this.seatId?'seats':'products');break
      default:this.home()
    }
  }
  private itemAction(s:TicketSnapshot):TicketAction|undefined{
    const t=s.owned.find(x=>x.id===this.ownedId)
    if(this.flow==='top-up')return this.kind==='local'&&s.topUps.includes(this.amount)&&this.amount>0?{type:'top-up',amount:this.amount}:undefined
    if(this.flow==='refund')return this.kind==='counter'&&t?.canRefund?{type:'refund',ticketId:t.id}:undefined
    const {o,p}=this.selected(s)
    if(!o||!p)return
    if(p.seating==='reserved'&&!p.seats?.some(x=>x.id===this.seatId&&x.available))return
    const base={offerId:o.id,productId:p.id,...(p.seating==='reserved'?{seatId:this.seatId}:{})}
    if(this.flow==='change')return this.kind==='counter'&&t?.canChange?{type:'change',ticketId:t.id,...base}:undefined
    return {type:'purchase',...base}
  }
  private offerButtons(offers:TicketOffer[]):KioskButton[]{return offers.map(o=>({id:'o:'+o.id,label:o.label[this.locale],detail:o.detail?.[this.locale]}))}
  view():KioskPage {
    const s=this.adapter.snapshot(), tr=(v:LText)=>v[this.locale], {o,p}=this.selected(s)
    const tc=(id:string,key:keyof typeof w,disabled=false):KioskButton=>({id,label:tr(w[key]),disabled})
    let title=w.home, subtitle=tr(w[this.kind==='counter'?'staff':this.kind==='local'?'localHelp':'reservedHelp'])
    let all:KioskButton[]=[]
    switch(this.stage){
      case 'home':
        all.push(tc('purchase','buy',!this.choices(s).length))
        if(this.kind==='local')all.push(tc('top-up','top',!s.topUps.some(x=>x>0)))
        if(this.kind==='counter')all.push(tc('change','change',!s.owned.some(x=>x.canChange)||!this.choices(s).length),tc('refund','refund',!s.owned.some(x=>x.canRefund)))
        if(this.kind==='reserved'&&!this.choices(s).length)subtitle=tr(w.empty)
        break
      case 'offers':title=w.offers;subtitle=tr(s.station);all=this.offerButtons(this.choices(s));break
      case 'products':title=w.products;subtitle=o?.label[this.locale]??'';all=(o?.products??[]).filter(productOK).map(q=>({id:'p:'+q.id,label:tr(q.label),detail:yen(q.price),disabled:q.seating==='reserved'&&!q.seats?.some(z=>z.available)}));break
      case 'seats':title=w.seats;subtitle=tr(w.reservedHint);all=(p?.seats??[]).map(q=>({id:'s:'+q.id,label:q.label,disabled:!q.available,detail:q.available?undefined:tr(w.sold)}));break
      case 'amounts':title=w.amounts;subtitle=tr(w.balance)+' '+yen(s.balance);all=s.topUps.filter(x=>x>0).map(x=>({id:'a:'+x,label:yen(x)}));break
      case 'owned':title=w.owned;subtitle=tr(w[this.flow==='refund'?'refund':'change']);all=s.owned.filter(q=>this.flow==='refund'?q.canRefund:q.canChange).map(q=>({id:'t:'+q.id,label:tr(q.label),detail:q.detail&&tr(q.detail)}));break
      case 'review':{
        title=w.check
        const owned=s.owned.find(q=>q.id===this.ownedId)
        const summary=this.flow==='refund'?[tr(w.refund),owned&&tr(owned.label)]:this.flow==='top-up'?[tr(w.top),yen(this.amount),tr(w.fund)+' '+yen(s.balance+this.amount)]:[this.flow==='change'?tr(w.change):tr(w.buy),o&&tr(o.label),p&&tr(p.label),p&&yen(p.price),p?.seating==='reserved'?p.seats?.find(q=>q.id===this.seatId)?.label:p?.seating==='free'?tr(w.freeHint):'']
        subtitle=summary.filter(Boolean).join(' · ')
        const valid=!!this.itemAction(s)
        if(!valid)subtitle=tr(w.unavailable)
        all=[tc('commit',this.pending?'loading':'confirm',!valid||this.pending)];break
      }
      case 'result':title=this.result?.ok?w.yes:w.no;subtitle=tr(this.result?.message??w.failed);all=[tc('home','first')];break
    }
    if(all.length===0)subtitle=tr(w.empty)
    const start=Math.min(Math.max(0,Math.ceil(all.length/PAGE)-1)*PAGE,this.offset)
    const nav:KioskButton[]=[]
    if(this.stage!=='home'&&this.stage!=='result')nav.push(tc('back','back',this.pending))
    if(all.length>PAGE)nav.push(tc('prev','prev',!start),tc('next','next',start+PAGE>=all.length))
    if(this.stage!=='home'&&this.stage!=='result')nav.push(tc('cancel','cancel',this.pending))
    return {title:tr(title),subtitle,kind:tr(w[this.kind]),station:tr(s.station),sim:tr(w.sim),balance:tr(w.balance)+' '+yen(s.balance),cash:s.cash===undefined?'':tr(w.cash)+' '+yen(s.cash),page:all.length>PAGE?(start/PAGE+1)+' / '+Math.ceil(all.length/PAGE):'',buttons:all.slice(start,start+PAGE),nav,busy:this.pending}
  }
  async activate(id:string):Promise<void>{
    if(this.pending)return
    const page=this.view()
    if(![...page.buttons,...page.nav].some(b=>b.id===id&&!b.disabled))return
    if(id==='back')this.previous()
    else if(id==='home'||id==='cancel')this.home()
    else if(id==='next')this.offset+=PAGE
    else if(id==='prev')this.offset=Math.max(0,this.offset-PAGE)
    else if(id==='purchase'||id==='top-up'||id==='change'||id==='refund'){
      this.flow=id;this.go(id==='purchase'?'offers':id==='top-up'?'amounts':'owned')
    } else if(id.startsWith('o:')){this.offerId=id.slice(2);this.productId=this.seatId='';this.go('products')}
    else if(id.startsWith('p:')){this.productId=id.slice(2);this.seatId='';this.go(this.selected(this.adapter.snapshot()).p?.seating==='reserved'?'seats':'review')}
    else if(id.startsWith('s:')){this.seatId=id.slice(2);this.go('review')}
    else if(id.startsWith('a:')){this.amount=Number(id.slice(2));this.go('review')}
    else if(id.startsWith('t:')){this.ownedId=id.slice(2);this.go(this.flow==='change'?'offers':'review')}
    else if(id==='commit'){
      const action=this.itemAction(this.adapter.snapshot())
      if(!action)return
      this.pending=true;this.changed()
      try{this.result=await this.adapter.dispatch(action)}catch{this.result={ok:false,message:w.failed}}
      this.pending=false;this.go('result')
    }
    this.changed()
  }
}
