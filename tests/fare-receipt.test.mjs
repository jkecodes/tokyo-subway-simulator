// p64 (JKE 2026-12-26: 「所有線刷出時都顯示扣了多少」): every tap-out through the fare ledger (every line but the p8
// practice route) leaves a receipt of the fare it took and the IC balance left, for the HUD's toast and 「直近」 line.
// The amounts are the ledger's own (gameFare / icCost); nothing here changes a fare.
import {test} from 'node:test';import assert from 'node:assert/strict'
Object.defineProperty(globalThis,'navigator',{value:{languages:['ja'],language:'ja'},configurable:true})
const {FareLedger,gameFare,icCost}=await import('../src/fares/ledger.ts')
const {ledgerReceiptText,recentReceipt,RECEIPT_RECENT_MS}=await import('../src/station-access/fare-strip.ts')
const {FareWallet}=await import('../src/station-access/fares.ts')
const shinjuku={line:'OH',operator:'小田急電鉄',station:'新宿',metres:0},odawara={...shinjuku,station:'小田原',metres:82459.36}
const ueno={line:'KS',operator:'京成電鉄',station:'京成上野',metres:0},funabashi={...ueno,station:'京成船橋',metres:25040}
test('an IC tap-out records the fare charged and the balance left, at the exit station; the next entry clears it',()=>{
  const w=new FareLedger(5000,1000)
  assert.ok(w.cross(true,shinjuku).ok);assert.equal(w.receipt,undefined)
  assert.ok(w.cross(false,odawara).ok)
  assert.equal(gameFare(shinjuku,odawara),330);assert.equal(w.ic,670)
  assert.deepEqual({...w.receipt,at:0},{kind:'ic',cost:330,balance:670,station:'小田原',at:0})
  assert.equal(ledgerReceiptText(w.receipt),'IC −¥330 · 残額 ¥670')
  assert.ok(w.cross(true,ueno).ok);assert.equal(w.receipt,undefined,'a new entry clears the old receipt')
  assert.ok(w.cross(false,funabashi).ok);assert.equal(ledgerReceiptText(w.receipt),'IC −¥'+icCost(ueno,funabashi)+' · 残額 ¥'+(670-icCost(ueno,funabashi)))
})
test('a refused tap-out (short balance) and a scenario ride leave no receipt; a paper ticket says it was collected',()=>{
  const low=new FareLedger(0,180);assert.ok(low.cross(true,shinjuku).ok);assert.ok(!low.cross(false,odawara).ok);assert.equal(low.receipt,undefined);assert.equal(low.ic,180)
  const ride=new FareLedger();ride.scenarioRide();assert.ok(ride.cross(false,odawara).ok);assert.equal(ride.receipt,undefined)
  const p=new FareLedger(1000,0),product={id:'OH/01/47',origin:shinjuku,destination:odawara,price:330,type:'ordinary'}
  assert.ok(p.buy(product).ok);assert.ok(p.cross(true,shinjuku).ok);assert.ok(p.cross(false,odawara).ok)
  assert.equal(p.receipt.kind,'paper');assert.equal(ledgerReceiptText(p.receipt),'きっぷ回収済み');assert.equal(p.cash,670)
})
test('「直近」 shows the ledger receipt at its station for RECEIPT_RECENT_MS, and the practice receipt still comes first',()=>{
  const w=new FareLedger(5000,1000);w.cross(true,shinjuku);w.cross(false,odawara)
  const world=(name,code)=>({fares:new FareWallet(),footStation:{stop:{name,code}}}),now=w.receipt.at
  assert.equal(recentReceipt(world('小田原','OH47'),now,w.receipt),'直近：IC −¥330 · 残額 ¥670')
  assert.equal(recentReceipt(world('新宿','OH01'),now,w.receipt),undefined,'another station')
  assert.equal(recentReceipt(world('小田原','OH47'),now+RECEIPT_RECENT_MS+1,w.receipt),undefined,'too old')
  const practice=world('銀座','G09');practice.fares.ic=1000;practice.fares.cross('G08',1,true);practice.fares.cross('G09',1,false)
  assert.equal(recentReceipt(practice,practice.fares.receiptAt,{...w.receipt,station:'銀座'}),'直近：IC −¥178 · 残額 ¥822')
})
