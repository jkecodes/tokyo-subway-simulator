// Diagnostic probes wrap the real game instance only for this local Playwright run.
// No production debug globals, separate renderer or mock car geometry.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const base='http://127.0.0.1:'+(process.env.PORT||5287)
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage']})
try{
  const page=await browser.newPage({viewport:{width:1024,height:670}})
  const errors=[];page.on('pageerror',err=>errors.push(err.message))
  await page.addInitScript(()=>localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',light:'day',muted:true})))
  await page.route('**/api/live',r=>r.fulfill({status:503,body:'offline'}))
  await page.goto(base);await page.locator('#choose-line').click()
  await page.locator('dialog button[data-family="JT"]').click()
  await page.evaluate(async()=>{
    const {RailWorld}=await import('/src/scene/world.ts')
    const initial=RailWorld.prototype.open
    RailWorld.prototype.open=function(...args){window.testWorld=this;return initial.apply(this,args)}
  })
  await page.locator('[data-do="ride"]:visible').first().evaluate(b=>b.click())
  console.log('Started regular JT ride')
  await page.waitForFunction(()=>window.testWorld?.train?.cars?.length,undefined,{timeout:150000})
  await page.locator('#loading').waitFor({state:'hidden',timeout:150000})
  for(let i=0;i<3;i++)await page.locator('[data-act="next-car"]').evaluate(b=>b.click())
  assert.match(await page.locator('#car-id').textContent(),/4.*(Green|グリーン)/)
  const heights=await page.evaluate(()=>{
    const w=window.testWorld,t=w.train
    if(!t.green(w.car)||t.carNumber(w.car)!==4)throw Error('wrong valid Green car')
    const height=()=>{w.locate();return t.cars[w.car].worldToLocal(w.camera.position.clone()).y}
    const transit=(x,dir)=>{for(let i=0;i<24;i++)w.walk(0,x*.03);for(let i=0;i<112;i++)w.walk(.04*dir,0)}
    const origin=height();transit(1,-1)
    const upper=height();if(!w.sit())throw Error('upper seat unreachable');w.stand()
    // Return to the SAME entrance before choosing the descending staircase.
    for(let i=0;i<120;i++)w.walk(.04,0)
    const vestibule=height();transit(-1,-1)
    const lower=height();if(!w.sit())throw Error('lower seat unreachable');w.stand()
    return {origin,upper,vestibule,lower,doors:t.doorPositions(w.car)}
  })
  assert.ok(heights.upper-heights.lower>1.7,JSON.stringify(heights))
  assert.ok(Math.abs(heights.origin-heights.vestibule)<.2,JSON.stringify(heights))
  assert.equal(heights.doors.length,2)
  console.log('Real JT ride: car 4, upstairs → vestibule → downstairs, sit/stand; rail-relative standing heights:',JSON.stringify(heights))
  assert.deepEqual(errors,[])
}finally{await browser.close()}
