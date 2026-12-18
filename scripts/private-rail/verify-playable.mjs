// Test through the real map -> route card -> Ride UI, not the isolated studio.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {basename,join} from 'node:path'
const base='http://127.0.0.1:'+(process.env.PORT||5287)
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage','--disable-accelerated-2d-canvas','--disable-gpu-rasterization','--num-raster-threads=1']})
try{
 const tests=[['IN','1000',5,'Inomori'],['SW','101',4,'Koremasa'],['KA','8000',2,'Azuma'],['OT','3000',6,'Yurigaoka'],['KM','3500',4,'Shibamata'],['AP','1000',6,'Haneda Bay']]
 const out=process.env.EVIDENCE;if(out)await mkdir(out,{recursive:true})
 const page=await browser.newPage({viewport:{width:840,height:650},serviceWorkers:'block'});page.setDefaultTimeout(90000)
 await page.addInitScript(()=>localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',muted:true})))
 const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 // A disabled live endpoint must not make practice rides unavailable.
 await page.route('**/api/live',r=>r.fulfill({json:{now:Date.now(),lines:{},feeds:{},trains:[],estimates:[]}}))
 // Optional memory-constrained QA: retain the real rail map and markers;
 // skip only the heavyweight, decorative OpenFreeMap city/background tiles.
 if(process.env.LIGHT_BASEMAP==='1')await page.route('**/data/city*.bin',r=>r.abort())
 if(process.env.QA_MATERIALS)await page.route('**/materials/*',r=>r.fulfill({path:join(process.env.QA_MATERIALS,basename(new URL(r.request().url()).pathname))}))
 await page.goto(base+'/?lang=en',{waitUntil:'domcontentloaded'})
 for(const [code,series,count,name] of tests){
   await page.locator('[data-group=PR]').click();await page.locator('.line-buttons [data-line='+code+']').click()
   assert.match(await page.locator('#choose-line').innerText(),new RegExp(name))
   assert.equal(await page.locator('#card .art-label strong').innerText(),series+' Series')
   assert.equal(await page.locator('#card .art-label span').innerText(),count+' cars')
   const img=page.locator('#card img.train-photo')
   assert.match(await img.getAttribute('src'),new RegExp('/'+code+'\\.webp$'))
   await img.evaluate(async el=>{await el.decode();if(el.naturalWidth!==900||el.naturalHeight!==500)throw Error('Invalid card image size')})
   console.log(code,'900x500 card verified');
   if(out)await page.locator('#card').screenshot({path:out+'/'+code+'-card.png'})
 }
 for(const code of ['IN','AP']){
   await page.locator('.line-buttons [data-line='+code+']').click()
   await page.locator('#card [data-do=ride]').click()
   console.log(code,'boarding requested');
   await page.locator('#view').waitFor({state:'visible',timeout:120000})
   await page.locator('#loading').waitFor({state:'hidden',timeout:120000})
   await page.keyboard.press('Digit2')
   await page.waitForTimeout(1400)
   assert.ok(await page.locator('#view canvas,canvas#view').first().isVisible(),'3D canvas')
   if(out)await page.screenshot({path:out+'/'+code+'-ride.png'})
   const next=await page.locator('#next-name').innerText();assert.ok(next.length)
   console.log(code,'boarded in passenger view, HUD:',next)
   if(!await page.locator('[data-act=exit]:visible').count())await page.keyboard.press('KeyP');await page.locator('[data-act=exit]:visible').first().click()
 }
 assert.deepEqual(errors,[]);console.log('All 6 source-specific route cards and two representative passenger rides passed.')
}finally{await browser.close()}
