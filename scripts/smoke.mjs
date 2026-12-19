// Run against the local production build or the dev server. No live feed required.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
// Compare the line menu against the game's own line list (src/lines.ts), never a fixed number.
const {lineMenuCodes,operatorGroup}=await import('../src/lines.ts')
const {privateCodes}=await import('../src/private-rail/catalog.ts')
const menuGroups=['G','A','J','TQ',...privateCodes]
const menuRows=lineMenuCodes().filter(c=>menuGroups.some(g=>c===g||operatorGroup(c)===g)).length
const base='http://127.0.0.1:' + Number(process.env.PORT||5287)
const browser=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME}:
  existsSync(chromium.executablePath())?{}:{channel:'chrome'})
try {
  const page=await browser.newPage({viewport:{width:1366,height:812},locale:'ja-JP',timezoneId:'Asia/Tokyo'})
  const errors=[]
  if(process.argv.includes('--offline')){
    await page.route('**/*',route=>{
      const url=new URL(route.request().url())
      if(url.origin!==base){
        errors.push('Blocked external request')
        return route.abort()
      }
      return url.pathname==='/api/live'?route.abort():route.continue()
    })
  }
  page.on('pageerror',err=>errors.push(err.message))
  page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),new URL(r.url()).pathname])})
  const action=async label=>page.locator('[data-do="'+label+'"]:visible').first().click()
  await page.goto(base+'/?photo=0',{waitUntil:'domcontentloaded'})
  await page.waitForSelector('#card')
  await page.locator('.train-photo').evaluate(img=>img.decode())
  assert.match(await page.locator('#card').innerText(),/青山線/)
  assert.match(await page.locator('#card').innerText(),/AY09/)
  await action('lines')
  // One row button per line, each carrying one route badge (both have data-family).
  assert.ok(menuRows>0)
  assert.equal(await page.locator('#modal button[data-family]').count(),menuRows)
  assert.equal(await page.locator('#modal [data-family]').count(),2*menuRows)
  assert.doesNotMatch(await page.locator('#modal').innerText(),/東京メトロ|都営地下鉄|銀座線|大江戸線/)
  await page.keyboard.press('Escape')
  const language=async code=>{
    await page.locator('[data-lang="'+code+'"]').click()
    assert.equal(await page.locator('html').getAttribute('lang'),code)
  }
  await language('en')
  assert.match(await page.locator('#card').innerText(),/Aoyama Line/)
  await action('search')
  await page.locator('#query').fill('Ginza Station')
  await page.locator('[data-board-stop="G,8"]').click()
  await page.locator('[data-board-line="G"]').click()
  await page.locator('[data-board-route="G"][data-board-dir="1"][data-board-service="local"]').click()
  await action('ride')
  await page.waitForSelector('#view',{timeout:60000})
  await page.waitForSelector('#loading',{state:'hidden',timeout:120000})
  assert.match(await page.locator('#heads-up').innerText(),/Aoyama Line/)
  if(process.env.STATION_CAPTURE_DIR)await page.screenshot({path:process.env.STATION_CAPTURE_DIR+'/ride-ginza.png'})
  const canvas=await page.locator('#view').elementHandle()
  await page.keyboard.press('Semicolon')
  await language('ja')
  await page.locator('#continue').click()
  assert.ok(await canvas.evaluate(el=>el===document.querySelector('#view')))
  assert.match(await page.locator('#heads-up').innerText(),/青山線/)
  await page.keyboard.press('Semicolon')
  await language('en')
  await page.keyboard.press('KeyG')
  await page.waitForSelector('#heads-up')
  assert.match(await page.locator('#heads-up').innerText(),/Aoyama Line/)
  await page.keyboard.press('Digit4')
  await page.waitForSelector('[data-view="exterior"][aria-pressed="true"]')
  await page.waitForFunction(()=>Number(document.querySelector('#kmh')?.textContent)>2,null,{timeout:60000})
  await page.keyboard.press('KeyC')
  await page.waitForSelector('#game[data-mode="drive"]')
  assert.match(await page.locator('#heads-up').innerText(),/Brake assist/)
  await page.keyboard.press('KeyN')
  await page.keyboard.press('KeyP')
  await page.locator('[data-act="exit"]:visible').click()
  await page.waitForSelector('#card')
  assert.deepEqual(errors,[])
  console.log('Map, search, boarding, language change during a ride, acceleration, camera, driving and exit passed.')
} finally { await browser.close() }
