// Run against npm run dev. Uses the real on-screen controls, camera canvas and browser Pointer Lock.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const base=process.env.BASE_URL??'http://127.0.0.1:5287'
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--in-process-gpu']})
try{
  for(const mobile of [false,true]){
    const ctx=await browser.newContext({locale:'ja-JP',viewport:mobile?{width:390,height:844}:{width:1280,height:800},hasTouch:mobile,isMobile:mobile})
    await ctx.route('**/api/live',r=>r.fulfill({status:503,body:'offline fixture'}))
    await ctx.route('https://**',r=>r.abort())
    await ctx.addInitScript(()=>{if(!localStorage.getItem('ts:prefs:v1'))localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',muted:true,mascon:'slider',powerKey:'down'}))})
    const p=await ctx.newPage();p.setDefaultTimeout(30000)
    const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
    await p.goto(base,{waitUntil:'domcontentloaded'})
    await p.locator('[data-lang="zh-Hant"]').click()
    assert.equal(await p.locator('html').getAttribute('lang'),'zh-Hant')
    await p.goto(base,{waitUntil:'domcontentloaded'});await p.locator('[data-do=ride]').waitFor()
    assert.equal(await p.locator('[data-lang="zh-Hant"]').getAttribute('aria-pressed'),'true')
    assert.equal(await p.locator('[data-do=ride]').textContent(),'搭乘')
    assert.equal(await p.locator('html').getAttribute('lang'),'zh-Hant')
    const languages=await p.locator('.languages').boundingBox();assert.ok(languages.x>=0&&languages.x+languages.width<=await p.evaluate(()=>innerWidth)+1)
    await p.locator('[data-do=settings]').first().click();assert.match(await p.locator('#modal').innerText(),/主控制器[\s\S]+煞車輔助/)
    await p.locator('#modal [data-do=help]').click();assert.match(await p.locator('#modal').innerText(),/按 M（或 H）/);await p.locator('[data-do=dismiss]').click()
    await p.locator('#search').click();await p.locator('#query').fill('MJ10');await p.locator('#query').press('m');assert.match(await p.locator('#query').inputValue(),/m$/);await p.locator('[data-do=dismiss]').click()
    // Explicit font load verifies the bundled fallback can be fetched/decoded even on machines with TC system fonts.
    assert.ok(await p.evaluate(async()=>{const f=await document.fonts.load('400 16px "Taiwan UI"','煞車輔助與閘門');return f.length>0&&f.every(x=>x.status==='loaded')}))
    await p.locator('[data-do=ride]').click();await p.locator('#loading').waitFor({state:'hidden',timeout:180000});await p.locator('#heads-up').waitFor()
    const canvas=p.locator('#view'),hud=p.locator('#heads-up'),locked=()=>p.evaluate(()=>document.pointerLockElement?.id??'')
    const closePause=async()=>{const resume=p.locator('[data-act=resume]');if(await resume.isVisible())await resume.click()}
    await closePause()
    console.log(mobile?'mobile':'desktop','map, help, search and fallback font verified; boarding complete');const original=await p.evaluate(()=>JSON.parse(localStorage.getItem('ts:prefs:v1')).muted)
    await p.keyboard.press('m');await hud.waitFor({state:'hidden'});assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('ts:prefs:v1')).muted),original)
    await p.keyboard.press('m');await hud.waitFor();await p.keyboard.press('h');await hud.waitFor({state:'hidden'});await p.locator('#capture-credit').click();await hud.waitFor()
    await p.keyboard.press('u');assert.notEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('ts:prefs:v1')).muted),original)
    const box=await canvas.boundingBox(),x=Math.floor(box.width*.5),y=Math.floor(box.height*.45)
    if(mobile){await p.touchscreen.tap(x,y);assert.equal(await locked(),'');console.log('mobile: zh-Hant persisted; settings/help/font; M/H/credit restoration, U, touch without capture')}
    else{
      await p.mouse.move(x,y);assert.equal(await locked(),'')
      await p.mouse.click(x,y);await p.waitForFunction(()=>document.pointerLockElement?.id==='view')
      console.log('explicit POV pointer capture acquired');await p.mouse.move(x+35,y+17);await p.keyboard.press('p');await p.waitForFunction(()=>!document.pointerLockElement);await closePause()
      await p.mouse.click(x,y);await p.waitForFunction(()=>document.pointerLockElement?.id==='view')
      await p.keyboard.press('l');await p.waitForFunction(()=>!document.pointerLockElement);await p.locator('[data-act=route-close]').last().click()
      // Press Escape with a captured view: game should pause/unlock even when automation doesn't send a native OS escape gesture.
      await p.mouse.click(x,y);await p.waitForFunction(()=>document.pointerLockElement?.id==='view');await p.keyboard.press('Escape');await p.waitForFunction(()=>!document.pointerLockElement);await closePause()
      // G is alight/board in passenger view. Use a cab view in Drive mode for the full map.
      await p.keyboard.press('c');await p.mouse.click(x,y);await p.waitForFunction(()=>document.pointerLockElement?.id==='view')
      await p.keyboard.press('g');await p.locator('#continue').waitFor();await p.waitForFunction(()=>!document.pointerLockElement)
      await p.locator('#continue').click();await closePause()
      await p.mouse.click(x,y);await p.waitForFunction(()=>document.pointerLockElement?.id==='view')
      await p.evaluate(()=>window.dispatchEvent(new Event('blur')));await p.waitForFunction(()=>!document.pointerLockElement)
      // The rejection path is tested without user/browser permission to capture, not by synthesizing a lock.
      await p.evaluate(()=>{document.querySelector('#view').requestPointerLock=()=>Promise.reject(new DOMException('denied','NotAllowedError'))})
      await p.mouse.click(x,y);assert.equal(await locked(),'');console.log('desktop: zh-Hant persisted; settings/help/font; M/H/credit restoration, U, capture on click only, pause/route/map/Escape/blur release and lock rejection')
    }
    assert.deepEqual(errors,[]);await ctx.close()
  }
}finally{await browser.close()}
