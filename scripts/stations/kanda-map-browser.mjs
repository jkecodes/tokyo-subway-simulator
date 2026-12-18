import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try {
 for(const viewport of [{width:1160,height:780},{width:390,height:844}]){
  const page=await browser.newPage({viewport,locale:'zh-TW'})
  await page.addInitScript(()=>{localStorage.setItem('ts:language:v1','zh-Hant')})
  await page.route('**/api/live*',r=>r.fulfill({status:503,body:'{}'}))
  await page.goto('http://127.0.0.1:'+Number(process.env.PORT||5287)+'/',{waitUntil:'domcontentloaded'})
  await page.locator('[data-do=search]:visible').first().click();await page.locator('#query').fill('G13');await page.locator('#matches button[data-board-stop]').first().click()
  await page.locator('[data-kanda-map]').click();const canvas=page.locator('#kanda-sheet')
  await page.waitForFunction(()=>{const c=document.querySelector('#kanda-sheet');return c&&c.getContext('2d').getImageData(10,10,1,1).data[3]===255})
  assert((await page.locator('#modal').innerText()).includes('B1'))
  assert((await canvas.boundingBox()).width<=viewport.width)
  if(process.env.CAPTURE_DIR){await mkdir(process.env.CAPTURE_DIR,{recursive:true});await canvas.screenshot({path:process.env.CAPTURE_DIR+'/map-'+viewport.width+'.png'})}
  await page.locator('[data-kanda-zoom]').click();assert((await canvas.boundingBox()).width>=1000);await page.locator('[data-kanda-zoom]').click();assert((await canvas.boundingBox()).width<=viewport.width)
  await page.locator('[data-map-back]').click();assert(await page.locator('[data-board-line=G]').isVisible())
  const link=page.locator('[data-walk=exit-gates]');assert.equal(await link.count(),1);await link.click()
  for(const code of ['J','JK','JC'])assert(await page.locator('[data-board-line="'+code+'"]').isVisible())
  console.log('PASS Kanda area sheet, sources, four service choices and correct gate groups',viewport)
  await page.close()
 }
}finally {await browser.close()}
