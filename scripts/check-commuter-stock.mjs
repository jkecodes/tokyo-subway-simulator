// Start npm run dev first. Optional: CHROME=/path/to/chrome STOCK_PNG_DIR=/tmp/stock
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
const base='http://127.0.0.1:'+Number(process.env.PORT||5287)
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--no-sandbox','--enable-unsafe-swiftshader',...(process.env.STOCK_CHROME_ARGS||'').split(' ').filter(Boolean)]})
try{
  const codes=process.argv.slice(2)
  for(const code of codes.length?codes:['J','JQ','TQ','DT','SG','KD']){
    const page=await browser.newPage({viewport:{width:840,height:560},deviceScaleFactor:1})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await page.goto(base+'/scripts/commuter-stock-view.html?line='+encodeURIComponent(code))
    assert.equal(await page.evaluate(async()=>{
      window.stock=await window.stockReady
      return window.stock.lcd
    }),2,code+' both LCD meshes must bind and paint')
    for(const view of ['exterior','interior']){
      await page.evaluate(view=>window.stock[view](),view)
      const bytes=await page.locator('canvas').screenshot(process.env.STOCK_PNG_DIR?
        (await mkdir(process.env.STOCK_PNG_DIR,{recursive:true}),{path:process.env.STOCK_PNG_DIR+'/'+code+'-'+view+'.png'}):{})
      assert.ok(bytes.length>6000,code+' blank '+view)
    }
    assert.deepEqual(errors,[],code)
    await page.evaluate(()=>window.stock.dispose())
    await page.close()
    console.log(code+' exterior, interior and both LCD mounts rendered')
  }
}finally{await browser.close()}
