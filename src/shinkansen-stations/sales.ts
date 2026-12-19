import {localize as t,type TicketOffer,type TicketProduct} from '../ticket-machine/types.ts'
import {gameFare,type FareLedger,type FareProduct,type FareStop} from '../fares/ledger.ts'
import {availableSeatIds,boardableRunsAt,sampleFor,seatPolicy,serviceDate} from '../shinkansen/catalog.ts'
import {sheetAt} from './profiles.ts'
import type {Line,Network,Stop} from '../lines.ts'
export interface SaleContext{net:Network;now:()=>number}
const fareStop=(l:Line,s:Stop):FareStop=>({line:l.code,operator:l.operator,station:s.name,metres:s.d})
export const departureEpoch=(time:string)=>Date.parse(serviceDate+'T'+time+':00+09:00')/1000
export const ticketDayStart=()=>departureEpoch('06:15')
export function stationSale(line:Line,stop:Stop,ctx:SaleContext|undefined,wallet:FareLedger){
 const offers:TicketOffer[]=[],products=new Map<string,FareProduct>()
 if(!ctx)return {offers,products}
 for(const sheet of sheetAt(line.code,stop.name)){
  const train=ctx.net[sheet.code];if(!train)continue
  const i=train.stops.findIndex(s=>s.code===sheet.stop&&s.name===stop.name);if(i<0)continue
  for(const run of boardableRunsAt(sheet.code,sheet.stop)){
   if(departureEpoch(run.time)<=ctx.now()||ctx.now()<ticketDayStart()-15*60)continue
   const s=sampleFor(sheet.code,run.dir,run.number);if(!s||s.number!==run.number||!sheet.tracks.includes(run.track))continue
   for(let j=i+run.dir;j>=0&&j<train.stops.length;j+=run.dir){
    const to=train.stops[j],id=['shink',run.id,sheet.stop,to.code].join('/'),o=fareStop(train,train.stops[i]),d=fareStop(train,to)
    const items:TicketProduct[]=[],free=new Set<number>(),reserved:string[]=[]
    for(let car=1;car<=16;car++){const p=seatPolicy(s,car),ids=availableSeatIds(s,car);if(!ids.length)continue
      if(p==='free')free.add(car);else if(p==='reserved')reserved.push(...ids)}
    const base=gameFare(o,d)+500
    if(free.size){const product:FareProduct={id:id+'/free',category:'shinkansen',type:'free',run:run.id,origin:o,destination:d,price:base}
      products.set(product.id,product);items.push({id:'free',label:t('自由席 '+[...free].join('・')+'号車','Non-reserved · car '+[...free].join(', '),'自由席 · '+[...free].join('、')+' 號車'),price:base,seating:'free'})}
    if(reserved.length){const product:FareProduct={id:id+'/reserved',category:'shinkansen',type:'reserved',run:run.id,origin:o,destination:d,price:base+300,seats:reserved}
      products.set(product.id,product);items.push({id:'reserved',label:t('指定席（座席を選択）','Reserved · choose seat','指定席 · 選擇座位'),price:base+300,seating:'reserved',seats:reserved.map(a=>({id:a,label:a.replace(':',' · '),available:wallet.available(product,a)}))})}
    if(items.length)offers.push({id,category:'shinkansen',label:t(run.time+' '+s.label+' → '+to.name,run.time+' '+s.en+' → '+to.en,run.time+' '+s.label+' → '+to.name),detail:t(serviceDate+' · '+run.track+'番線 · ゲーム運賃',serviceDate+' · track '+run.track+' · virtual fare',serviceDate+' · '+run.track+' 號月台 · 模擬票價'),products:items})
   }
  }
 }
 return {offers,products}
}
