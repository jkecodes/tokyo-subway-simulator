import {preview} from '../preview.mjs'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
const dir='outputs/light'
await mkdir(dir,{recursive:true})
const server=await preview('dist',0)
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--enable-gpu']})
try{
  const results={}
  for(const quality of ['low','auto','high']){
    const page=await browser.newPage({viewport:{width:844,height:390},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'ja-JP',timezoneId:'Asia/Tokyo'})
    const errors=[],responses=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.text().includes('Shader Error'))errors.push(m.text())})
    page.on('response',r=>{if(r.url().endsWith('/models/station-ao.bin'))responses.push(r.status())})
    await page.addInitScript(q=>localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:q,light:'day',muted:true,mascon:'slider'})),quality)
    await page.route('**/api/live',r=>r.abort())
    await page.goto('http://127.0.0.1:'+server.address().port+'/?photo=0')
    await page.waitForSelector('#card')
    await page.locator('[data-lang="en"]').click()
    await page.locator('[data-do="search"]:visible').first().click()
    await page.locator('#query').fill('Ginza Station')
    await page.locator('[data-board-stop="G,8"]').click()
    await page.locator('[data-board-line="G"]').click()
    await page.locator('[data-board-route="G"][data-board-dir="1"][data-board-service="local"]').click()
    await page.locator('[data-do="ride"]:visible').first().click()
    await page.waitForSelector('#view',{timeout:60000})
    await page.waitForSelector('#loading',{state:'hidden',timeout:120000})
    results[quality]=await page.evaluate(async()=>{
      const canvas=document.querySelector('#view')
      const times=[]
      for(let i=0;i<211;i++)times.push(await new Promise(requestAnimationFrame))
      const ms=times.slice(31).map((t,i)=>t-times[i+30]).sort((a,b)=>a-b)
      return {width:canvas.width,height:canvas.height,fps:180000/ms.reduce((a,b)=>a+b),median:ms[90],p95:ms[170]}
    })
    console.log(quality,results[quality],responses)
    await page.screenshot({path:dir+'/ride-'+quality+'.png'})
    await page.close()
    assert.deepEqual(errors,[])
    assert.deepEqual(responses,quality==='low'?[]:[200])
  }
  await writeFile(dir+'/ride.json',JSON.stringify(results,null,2))
}finally{await browser.close();server.close()}
