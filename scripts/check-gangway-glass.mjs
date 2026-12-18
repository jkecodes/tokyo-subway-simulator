// npm run dev; optional CHROME/PORT and GANGWAY_DIR. The actual two neighboring
// player-car meshes are used; no helper geometry is drawn into the window.
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const url='http://127.0.0.1:'+(process.env.PORT||5287)
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage']})
try{
  const page=await browser.newPage({viewport:{width:800,height:500}})
  const errors=[];page.on('pageerror',e=>errors.push(e.message))
  await page.goto(url+'/scripts/gangway-view.html')
  await page.waitForFunction(()=>window.gangwayCheck!==undefined,undefined,{timeout:120000})
  for(const d of [1,-1]){
    const result=await page.evaluate(dir=>window.gangwayCheck(dir),d)
    assert.equal(result.opaque,0,JSON.stringify(result))
    assert.ok(result.panes>=2,JSON.stringify(result))
    assert.ok(result.changedPixels>200,JSON.stringify(result))
    if(process.env.GANGWAY_DIR){await mkdir(process.env.GANGWAY_DIR,{recursive:true});await page.locator('canvas').screenshot({path:process.env.GANGWAY_DIR+'/gangway-'+d+'.png'})}
    console.log('Gangway '+d+':',JSON.stringify(result))
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
