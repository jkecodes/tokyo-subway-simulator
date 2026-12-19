import test from 'node:test'
import assert from 'node:assert/strict'
import {TicketPresenter} from '../src/ticket-machine/presenter.ts'
import {localize as t} from '../src/ticket-machine/types.ts'
const l=s=>t(s,s,s)
function fixture(kind='local',opts={}){
 const local={id:'l',category:'local',label:l('ordinary'),products:[{id:'p',label:l('basic'),price:200,seating:'none'}]}
 const exp={id:'x',category:'limited-express',label:l('express'),products:[{id:'r',label:l('specified'),price:800,seating:'reserved',seats:['1A','1B','2A','2B','3A','3B'].map((id,i)=>({id,label:id,available:i!==1}))},{id:'f',label:l('unreserved'),price:500,seating:'free'}]}
 const snap={station:l('東京'),balance:1000,offers:[local,exp],owned:[{id:'t',label:l('ticket'),canChange:true,canRefund:true}],topUps:[500,1000],...opts}
 const calls=[];const adapter={snapshot:()=>snap,dispatch:a=>(calls.push(a),{ok:true,message:l('ok')})}
 const ui=new TicketPresenter(kind,adapter,'zh-Hant')
 const go=async (...ids)=>{for(const id of ids)await ui.activate(id)}
 return {snap,calls,adapter,ui,go}
}
test('local terminal shows only ordinary offers; no simulated purchase before confirmation',async()=>{
 const {ui,go,calls}=fixture();await go('purchase');assert.deepEqual(ui.view().buttons.map(b=>b.id),['o:l'])
 await go('o:x','o:l','p:p');assert.deepEqual(calls,[]);await go('commit','commit');assert.deepEqual(calls,[{type:'purchase',offerId:'l',productId:'p'}])
})
test('recharge previews IC balance; one dispatch across duplicate confirmations while pending',async()=>{
 const {ui,adapter,go}=fixture();let resolve,n=0
 adapter.dispatch=()=>{n++;return new Promise(r=>resolve=r)}
 await go('top-up','a:500');assert.match(ui.view().subtitle,/1,500/)
 const a=ui.activate('commit');await go('back','commit');assert.equal(n,1);assert.equal(ui.view().busy,true)
 resolve({ok:true,message:l('done')});await a;assert.equal(ui.view().busy,false)
})
test('reserved seat selection paginates, ignores occupied seat, rejects changed availability',async()=>{
 const {ui,go,calls,snap}=fixture('reserved');await go('purchase','o:x','p:r','s:1B')
 assert.equal(ui.view().title,'選擇指定座位');await go('next','s:3A')
 snap.offers[1].products[0].seats[4].available=false;await go('commit');assert.equal(calls.length,0)
 await go('back','s:1A','commit');assert.deepEqual(calls[0],{type:'purchase',offerId:'x',productId:'r',seatId:'1A'})
})
test('free seating submits no reserved seat and says unoccupied in eligible car',async()=>{
 const {ui,go,calls}=fixture('reserved');await go('purchase','o:x','p:f');assert.match(ui.view().subtitle,/自由席車廂選擇空位/)
 await go('commit');assert.ok(!('seatId' in calls[0]))
})
test('staffed office separates change/refund, validates current authority on commit',async()=>{
 const {ui,go,calls,snap}=fixture('counter');await go('change','t:t','o:x','p:r','s:2B','commit','home','refund','t:t')
 snap.owned[0].canRefund=false;await go('commit');assert.equal(calls.length,1)
 assert.deepEqual(calls[0],{type:'change',ticketId:'t',offerId:'x',productId:'r',seatId:'2B'})
 snap.owned[0].canRefund=true;await go('commit');assert.deepEqual(calls[1],{type:'refund',ticketId:'t'})
 assert.equal(ui.view().title,'已完成')
})
test('no unauthorized Shinkansen button, empty offers or invalid price cannot issue; locales change',async()=>{
 const {ui,go,calls}=fixture('reserved',{offers:[]});await go('purchase','o:shinkansen','commit')
 assert.equal(calls.length,0);assert.equal(ui.view().buttons[0].disabled,true)
 ui.locale='en';assert.equal(ui.view().kind,'Reserved-seat machine');ui.locale='ja';assert.equal(ui.view().kind,'指定席券売機')
 const {ui:v}=fixture('local',{offers:[{id:'bad',category:'local',label:l('invalid'),products:[{id:'p',price:-2}]}]});assert.ok(v.view().buttons[0].disabled)
})
test('rejected adapter transaction recovers without showing success',async()=>{
 const {ui,adapter,go}=fixture();adapter.dispatch=async()=>{throw Error('out')}
 await go('top-up','a:1000','commit');assert.equal(ui.view().title,'未完成');assert.equal(ui.view().busy,false)
})

test('explicit cancel or leaving a machine discards the draft without charging a wallet',async()=>{
 const {ui,go,calls}=fixture()
 for(const flow of ['cancel','leave']){
   await go('top-up','a:500')
   if(flow==='cancel')await go('cancel');else ui.discardDraft()
   assert.equal(ui.view().title,'請選擇服務');await go('commit');assert.deepEqual(calls,[])
 }
})
