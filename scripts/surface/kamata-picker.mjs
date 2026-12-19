// Exercise the public search and the grouped transfer sheet, not stationGraph internals.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const brow=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{for(const [language,width] of [['ja',1040],['en',1024],['zh-Hant',393]]){
 const p=await brow.newPage({locale:language==='zh-Hant'?'zh-TW':language,viewport:{width,height:width<500?824:650},isMobile:width<500,hasTouch:width<500}),errors=[]
 p.setDefaultTimeout(120000);p.on('pageerror',e=>errors.push(e.message));await p.route('**/api/live*',r=>r.fulfill({status:503,body:'{}'}))
 await p.goto('http://127.0.0.1:'+(process.env.PORT||5642)+'/?photo=0&lang='+language)
 await p.locator('[data-do=search]:visible').first().click();await p.locator('#query').fill('JK17');await p.locator('#matches [data-board-stop]').first().click()
 const modal=p.locator('#dialog-content'),lines=()=>modal.locator('[data-board-line]').evaluateAll(es=>es.map(e=>e.dataset.boardLine).sort())
 assert.deepEqual(await lines(),['JK']);const street=modal.locator('[data-walk=public-street]');assert.match(await street.innerText(),/12/);await street.click();assert.deepEqual(await lines(),['AP'])
 await modal.locator('[data-walk=public-street]').click();assert.deepEqual(await lines(),['JK']);await modal.locator('[data-walk=exit-gates]').click();assert.deepEqual(await lines(),['IK','TM'])
 if(process.env.CAPTURE_DIR){await mkdir(process.env.CAPTURE_DIR,{recursive:true});await p.screenshot({timeout:120000,path:process.env.CAPTURE_DIR+'/picker-'+language+'.png'})}
 for(const code of ['IK','TM']){await modal.locator('[data-board-line="'+code+'"]').click();assert.equal(await modal.locator('[data-board-route="'+code+'"][data-board-dir="-1"]').count(),1);await modal.locator('[data-board-back]').click()}
 assert.deepEqual(errors,[]);console.log('PASS: '+language+' '+width+'px JR ⇄ AP street + JR ⇄ Tokyu gates + separated native boarding choices');await p.close()
}}finally{await brow.close()}
