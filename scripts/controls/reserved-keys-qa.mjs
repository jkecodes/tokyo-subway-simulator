// Independent renderer check, NOT proof of a playable Shinkansen ticket.
// Vite serves the real kiosk view; only the adapter data and account are fixtures.
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir=process.env.CAPTURE_DIR||'docs/qa/p10-controls/reserved-fixture'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--disable-dev-shm-usage','--disable-gpu']})
try{
 for(const touch of [false,true]){
  const mode=touch?'touch':'mouse',page=await browser.newPage({hasTouch:touch,viewport:touch?{width:390,height:844}:{width:800,height:600}})
  await page.route('**/__reserved_qa__',r=>r.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width, initial-scale=1"><title>Ticket keyboard QA</title><main></main>'}))
  await page.goto('http://127.0.0.1:'+(process.env.PORT||5243)+'/__reserved_qa__')
  await page.evaluate(async()=>{
   const {createTicketMachineView}=await import('/src/ticket-machine/controls.ts')
   const t=s=>({ja:s,en:s,'zh-Hant':s})
   const seats=['2A','2B','2C','2D','3A','3B'].map(id=>({id,label:id,available:id!=='2B'}))
   const products=[{id:'free',label:t('Unreserved'),price:100,seating:'free'},{id:'reserved',label:t('Reserved'),price:100,seating:'reserved',seats},{id:'sold',label:t('Sold out'),price:100,seating:'reserved',seats:[]}]
   const snap={station:t('QA fixture (not a playable fare)'),offers:[{id:'fixture',label:t('QA limited express'),category:'limited-express',products}],balance:1000,owned:[],topUps:[]}
   window.__issued=[];const u=createTicketMachineView('reserved',{snapshot:()=>snap,dispatch:a=>{window.__issued.push(a);return {ok:true,message:t('Verified fixture action')}}},'zh-Hant');u.mount(document.querySelector('main'))
  })
  const b=id=>page.locator('button[data-action="'+id+'"]'),click=async id=>{const el=b(id);assert(!await el.isDisabled());if(touch)await el.tap();else await el.click()}
  const image=async name=>page.screenshot({path:dir+'/'+mode+'-'+name+'.jpg',type:'jpeg',quality:78})
  await click('purchase');await click('cancel');assert.equal(await b('purchase').count(),1)
  await click('purchase');await click('o:fixture')
  assert(await b('p:sold').isDisabled());await image('products')
  await click('p:free');await click('back');await click('p:reserved')
  assert(await b('s:2B').isDisabled());assert(await b('prev').isDisabled());await image('seats-1')
  for(const id of ['2A','2C','2D','3A','3B']){
    if(id.startsWith('3'))await click('next')
    if(id==='3A'){assert(await b('next').isDisabled());await image('seats-2');await click('prev');await click('next')}
    await click('s:'+id)
    assert.match(await page.locator('.tm-hint').innerText(),new RegExp(id))
    if(id==='3B')await click('commit');else await click('back')
  }
  assert.deepEqual(await page.evaluate(()=>window.__issued),[{type:'purchase',offerId:'fixture',productId:'reserved',seatId:'3B'}])
  await image('receipt');await click('home')
  await page.close()
  console.log('PASS '+mode+' reserved fixture: every available product/seat, sold out disabled, both page controls, back, confirm and home')
 }
}finally{await browser.close()}

