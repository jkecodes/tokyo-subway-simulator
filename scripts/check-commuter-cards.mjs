// Run against npm run dev; tests the actual picker and browser-decoded image.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {commuterRenders} from '../src/train/commuter-card.ts'
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']})
try{
  const page=await browser.newPage({viewport:{width:1280,height:860}})
  await page.route('**/api/live',r=>r.fulfill({status:503,body:'offline fixture'}))
  await page.goto('http://127.0.0.1:'+(process.env.PORT||5287))
  const subset=process.argv.slice(2)
  let n=0
  for(const [code,[series,cars]] of Object.entries(commuterRenders)){
    if(subset.length&&!subset.includes(code))continue
    await page.locator('#choose-line').click()
    await page.locator('dialog button[data-family="'+code+'"]').click()
    const choose=page.locator('dialog[open] [data-line-mode="'+code+'"]');if(await choose.count())await choose.click()
    const el=page.locator('#card img.train-photo')
    await el.evaluate(image=>image.decode())
    assert.deepEqual(await el.evaluate(img=>[img.getAttribute('src'),img.naturalWidth,img.naturalHeight]),['/art/train-cards/'+code+'.webp',900,500])
    const label=await page.locator('#card .art-label').innerText()
    assert.ok(label.includes(series)&&label.includes(String(cars)),code+': '+label);n++;console.log(code,series,cars)
  }
  console.log(n+' images decoded via actual public route picker; series and formation labels match.')
}finally{await browser.close()}
