// Browser smoke test using only real keyboard controls in the production map.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
const base='http://127.0.0.1:'+Number(process.env.PORT||5287)
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--disable-gpu','--disable-dev-shm-usage','--renderer-process-limit=2']})
try {
 const page=await browser.newPage({viewport:{width:720,height:540},locale:'en-US'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.request().url().includes('/api/live')?r.fulfill({status:503,body:'{}'}):r.continue():r.abort())
 await page.route('**/data/city*.bin',r=>r.fulfill({status:404,body:''}));
 await page.addInitScript(()=>localStorage.setItem('ts:language:v1','en'))
 await page.goto(base+'/?photo=0',{waitUntil:'domcontentloaded'})
 await page.locator('#card').waitFor()
 const shot=async name=>{if(!process.env.CAPTURE_DIR)return;await mkdir(process.env.CAPTURE_DIR,{recursive:true});await page.screenshot({path:resolve(process.env.CAPTURE_DIR,name+'.png')})}
 const palette=page.locator('#keyboard-shortcuts[open]')
 async function viaNumber(locator,name){
   await locator.waitFor()
   const number=await locator.getAttribute('data-key-number')
   assert.match(number??'',/^\d+$/)
   await page.keyboard.press('F2')
   await palette.waitFor()
   const option=palette.locator('ol button').nth(Number(number)-1)
   assert.match(await option.innerText(),new RegExp('^'+number+' · '))
   if(name)await shot(name)
   await page.keyboard.type(number)
   await page.keyboard.press('Enter')
   await palette.waitFor({state:'hidden'})
 }
 const firstQuery=page.locator('#query')
 await viaNumber(page.locator('#search'),'keyboard-f2-map-actions')
 await firstQuery.waitFor()
 await page.keyboard.type('?')
 assert.equal(await firstQuery.inputValue(),'?')
 assert.equal(await palette.count(),0,'Typing ? in search does not open help')
 await firstQuery.fill('Shibuya')
 const result=page.locator('#matches button:visible').filter({hasText:/Shibuya/i}).first()
 await result.waitFor()
 await page.waitForFunction(()=>document.querySelector('#matches button[data-key-number]'))
 const badge=await result.getAttribute('data-key-label')
 assert.match(badge??'',/^F2·\d+$/,'Dynamic search result gets a visible action badge')
 assert.ok(await result.evaluate(el=>getComputedStyle(el,'::after').content.includes(el.dataset.keyLabel)),'Dynamic result renders its badge')
 await shot('keyboard-f2-dynamic-result-badge')
 await viaNumber(result,'keyboard-f2-dynamic-result')
 await firstQuery.waitFor({state:'hidden'})
 // Close the newly selected modal, then choose Traditional Chinese via the map palette.
 await page.keyboard.press('Escape')
 await viaNumber(page.locator('[data-lang="zh-Hant"]:visible').first())
 assert.equal(await page.locator('html').getAttribute('lang'),'zh-Hant')
 await page.keyboard.press('F1')
 await palette.waitFor()
 assert.match(await palette.innerText(),/鍵盤快捷鍵/)
 await shot('keyboard-f2-language-hant')
 assert.deepEqual(errors,[])
 console.log('PASS F2 map→search→dynamic result; literal ? in textbox; active visual badge; F2 language→繁中 F1')
} finally {await browser.close()}
