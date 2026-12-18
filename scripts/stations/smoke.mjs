import {boardTestStation} from '../board-test-station.mjs'
// Local Chromium / Playwright acceptance: use actual game controls and WebGL, not a component mock.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const base='http://127.0.0.1:'+Number(process.env.PORT||5287)
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--in-process-gpu','--disable-dev-shm-usage']})
try{
  for(const [query,line,index,name] of [['Ginza','G',8,'銀座'],['Shibuya','J',19,'渋谷']]){
    const page=await browser.newPage({viewport:{width:800,height:525}})
    const errs=[];page.on('pageerror',e=>errs.push(String(e)))
    await page.route('**/api/live',r=>r.fulfill({status:503,body:'{}'}))
    await page.addInitScript(()=>{
      localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',muted:true}));
      window.drawnAreas=[];const proto=CanvasRenderingContext2D.prototype,paint=proto.fillText
      proto.fillText=function(t,...args){if(String(t).includes('駅周辺図 / Station area'))window.drawnAreas.push(t);return paint.call(this,t,...args)}
    })
    const action=s=>page.locator('[data-do="'+s+'"]:visible').first().click()
    await page.goto(base+'/?photo=0',{waitUntil:'domcontentloaded'});await page.waitForSelector('#card')
    await action('search');await page.locator('#query').fill(query);await boardTestStation(page,line,index)
    await action('ride');await page.waitForSelector('#view',{timeout:90000})
    await page.waitForSelector('#loading',{state:'hidden',timeout:180000})
    await page.waitForFunction(s=>window.drawnAreas.some(v=>v.startsWith(s+'　')),name,{timeout:90000})
    assert(await page.locator('#view').evaluate(c=>c.getContext('webgl2')?.drawingBufferWidth>0))
    if(process.env.CAPTURE_DIR)await page.screenshot({path:process.env.CAPTURE_DIR+'/station-'+line+index+'.png'})
    assert.deepEqual(errs,[]);console.log(name,': playable WebGL scene and station-specific atlas board painted');await page.close()
  }
}finally{await browser.close()}
