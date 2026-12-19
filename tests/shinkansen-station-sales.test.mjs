import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {networkFrom} from '../src/lines.ts'
import {sheets} from '../src/shinkansen-stations/profiles.ts'
import {stationSale,ticketDayStart,departureEpoch} from '../src/shinkansen-stations/sales.ts'
import {FareLedger} from '../src/fares/ledger.ts'
import {makeFareAdapter,facilitiesAt,fareStop} from '../src/fares/adapter.ts'
import {choices,validation} from '../src/shinkansen-stations/connection.ts'
import {installHighSpeedGateBridge} from '../src/fares/high-speed-bridge.ts'
const net=networkFrom(JSON.parse(readFileSync(new URL('../public/data/rail.json',import.meta.url))))
test('each real station machine offers only reachable remaining dated calls; no retired, green, hidden or map-only seats',()=>{
 for (const sh of sheets){const jr=net[sh.conventional[0]],stop=jr.stops.find(s=>s.name===sh.station),ledger=new FareLedger(),ctx={net,now:ticketDayStart}
  assert(stop,sh.station);assert(facilitiesAt(jr,stop).includes('reserved'));const sale=stationSale(jr,stop,ctx,ledger)
  assert(sale.offers.some(o=>o.id.includes('/'+sh.stop+'/')),sh.stop)
  for(const o of sale.offers)for(const p of o.products){assert(p.price>0);for(const s of p.seats??[])assert.match(s.id,/^[246]:[4-7][A-E]$/)}
  assert.equal(stationSale(jr,stop,{net,now:()=>departureEpoch('23:55')},ledger).offers.length,0)
  const hasNew=makeFareAdapter(ledger,'local',jr,stop,1,ctx).snapshot().offers.some(o=>o.category==='shinkansen');assert(!hasNew)
 }
})
test('two tickets on one train require explicit selection; physical ticket validation governs boarding, seat, segment and exit',()=>{
 const jr=net.J,stop=jr.stops.find(s=>s.name==='東京'),ctx={net,now:ticketDayStart},l=new FareLedger(),a=makeFareAdapter(l,'reserved',jr,stop,1,ctx)
 l.startAtTicketHall();const id='2026-12-19:BX:21A:1',o=a.snapshot().offers.find(q=>q.id==='shink/'+id+'/BX01/BX02');assert(o)
 const act=s=>({type:'purchase',offerId:o.id,productId:'reserved',seatId:s});assert(a.dispatch(act('4:4A')).ok);assert(!a.dispatch(act('4:4A')).ok);assert(a.dispatch(act('4:4B')).ok)
 const ch=choices('J','東京',true,net,0,ticketDayStart()).find(c=>c.id===id);assert(ch)
 const pass={enter:true,access:'public',sheet:ch.sheet,track:ch.track},target=new EventTarget(),sig=new AbortController()
 installHighSpeedGateBridge(target,sig.signal,()=>true,l)
 assert.equal(validation(pass,ch,jr,net,ticketDayStart(),undefined,target).reason,'choose');assert(!l.canBoardHighSpeed(id,'BX'))
 const selected=[...l.tickets.values()].find(t=>t.seat==='4:4B');assert(validation(pass,ch,jr,net,ticketDayStart(),selected.id,target).ok);assert(l.canBoardHighSpeed(id,'BX'));assert(!l.canBoardHighSpeed(id.replace('21A','24A'),'BX'))
 const pos=net.BX.stops[0].d,can=seat=>l.canSit({run:id,line:'BX',position:pos,carClass:'reserved',seat,occupied:false});assert(!can('4:4A'));assert(can('4:4B'))
 const dest=choices('BX','品川',false,net,23,ticketDayStart()).find(c=>c.access==='public');assert(dest)
 assert(validation({enter:false,access:'public',sheet:dest.sheet,track:23},dest,net.BX,net,departureEpoch('09:37'),undefined,target).ok)
 assert.equal(selected.state,'used');assert(!l.canBoardHighSpeed(id,'BX'))
 assert(!validation(pass,ch,jr,net,departureEpoch('09:30'),undefined,target).ok);sig.abort()
})