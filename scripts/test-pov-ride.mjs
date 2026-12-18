// Reaches the feature via the game's public settings and Ride button. No source interception.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {join,basename} from 'node:path'
const base=process.env.BASE_URL??'http://127.0.0.1:5287'
const b=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--no-zygote','--disable-dev-shm-usage','--disable-background-networking','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
 const page=await b.newPage({viewport:{width:680,height:440},locale:'en-US'})
 page.setDefaultTimeout(180000)
 await page.route('https://**',r=>r.abort())
 await page.route('**/api/live',r=>r.fulfill({status:503,body:'offline'}))
 if(process.env.POV_TEST_TEXTURE_DIR)await page.route('**/materials/*',r=>{
   const file=join(process.env.POV_TEST_TEXTURE_DIR,basename(new URL(r.request().url()).pathname))
   return existsSync(file)?r.fulfill({path:file}):r.continue()
 })
 await page.goto(base)
 await page.locator('[data-lang="en"]').click()
 await page.locator('[data-do="settings"]').first().click()
 await page.locator('[data-pref="quality"][data-val="low"]').click()
 for(const name of ['povMap','povBlur']){
   for(const val of ['false','true']){
     const pref=page.locator('[data-pref="'+name+'"][data-val="'+val+'"]');await pref.click()
     assert.equal(await pref.getAttribute('aria-pressed'),'true')
     assert.equal(await page.evaluate(k=>JSON.parse(localStorage.getItem('ts:prefs:v1'))[k],name),val==='true')
   }
 }
 await page.locator('[data-do=dismiss]').click()
 await page.locator('[data-do=ride]').click()
 const map=page.locator('#heads-up .pov-map');await map.waitFor();console.log('Boarded:',await map.innerText())
 assert.ok((await map.locator('figcaption').innerText()).trim())
 const pause=page.locator('#pause-layer')
 async function running(){if(await pause.isVisible())await page.keyboard.press('p')}
 await running();await page.keyboard.press('m');await map.waitFor({state:'hidden'})
 await running();await page.keyboard.press('m');await map.waitFor()
 if(process.env.SCREENSHOTS)await page.screenshot({path:join(process.env.SCREENSHOTS,'ride.png')})
 console.log('Game-entry ride, saved graphic controls and HUD/minimap restoration passed.')
}finally{await b.close()}
