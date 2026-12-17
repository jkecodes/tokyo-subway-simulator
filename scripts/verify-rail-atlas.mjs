/** Start npm run dev, then: node scripts/verify-rail-atlas.mjs http://127.0.0.1:5287
 * CHROMIUM_PATH can identify a system Chromium installation; otherwise use Playwright's install.
 */
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const b=await chromium.launch({headless:true,args:['--renderer-process-limit=2','--use-angle=swiftshader','--enable-unsafe-swiftshader'],...process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}})
try{
 const page=await b.newPage({viewport:{width:1180,height:800}})
  const errors=[];page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/api/live',r=>r.fulfill({status:503,body:'{}'}))
  await page.goto(process.argv[2]||'http://127.0.0.1:5287',{waitUntil:'domcontentloaded'})
 for(const [width,height] of [[1180,800],[390,844]]){
  await page.setViewportSize({width,height})
  await page.locator('[data-do="layers"]').click()
  await page.locator('[data-do="rail-atlas"]').click()
  const atlas=page.locator('dialog.rail-atlas')
  await atlas.locator('[data-line] option').nth(76).waitFor({state:'attached'})
  assert.equal(await atlas.locator('[data-station] option').count(),658)
  if(process.env.ATLAS_SCREENSHOTS)await atlas.screenshot({path:process.env.ATLAS_SCREENSHOTS+'/rail-atlas-overview-'+width+'.png'})
  const scoped=atlas.locator('[data-line]')
  const keio=await scoped.locator('option').filter({hasText:'京王電鉄 / 相模原線'}).getAttribute('value')
  await scoped.selectOption(keio)
  assert.equal(await atlas.locator('[data-station] option').count(),10)
  await atlas.locator('[data-scope]').selectOption('whole')
  const stations=atlas.locator('[data-station]')
  assert.equal(await stations.locator('option').count(),13)
  const hashimoto=await stations.locator('option',{hasText:'橋本'}).getAttribute('value')
  await stations.selectOption(hashimoto)
  assert.match(await atlas.locator('[role="status"]').innerText(),/橋本.*35\./)
  await page.waitForFunction(()=>{
    const c=document.querySelector('.rail-atlas canvas');if(!c||!c.width)return false
    const p=c.getContext('2d').getImageData(0,0,c.width,c.height).data
    let highlighted=0;for(let i=0;i<p.length;i+=4)if(p[i]===255&&p[i+1]===212&&p[i+2]===118)highlighted++
    return highlighted>10
  })
  if(process.env.ATLAS_SCREENSHOTS)await atlas.screenshot({path:process.env.ATLAS_SCREENSHOTS+'/rail-atlas-'+width+'.png'})
  assert.equal(await atlas.evaluate(d=>d.scrollWidth<=d.clientWidth+1),true)
  await atlas.locator('[data-close]').click()
  await atlas.waitFor({state:'detached'})
  assert.deepEqual(errors,[])
  console.log('Tokyo real rail atlas OK',width+'x'+height)
 }
}finally{await b.close()}
