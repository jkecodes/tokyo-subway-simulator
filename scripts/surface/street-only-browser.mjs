/** Independent GPU / route diagnostic. Does not replace the station entry/gate test. */
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']})
try{
 const page=await browser.newPage({viewport:{width:640,height:400}}),errors=[]
 page.on('pageerror',e=>errors.push(String(e)))
 for(const start of ['A4','A6']){
  await page.goto('http://127.0.0.1:'+(process.env.PORT||5287)+'/scripts/surface/street-fixture.html?manualClock&from='+start)
  await page.waitForFunction(()=>!!window.streetQA)
  const move=async(key,sec)=>{await page.keyboard.down(key);const result=await page.evaluate(t=>window.streetQA.advance(t),sec);await page.keyboard.up(key);return result}
  const mid=await move('KeyW',40);assert(mid.distance>90&&mid.distance<100)
  assert(await page.evaluate(()=>{const gl=window.streetQA.renderer.getContext();return !gl.isContextLost()&&window.streetQA.renderer.info.render.triangles>100}))
  if(process.env.CAPTURE_DIR){await mkdir(process.env.CAPTURE_DIR,{recursive:true});await page.screenshot({path:process.env.CAPTURE_DIR+'/'+start+'-mid.png'})}
  const end=await move('KeyW',120);assert.equal(end.distance,end.length);assert.equal(end.start,start)
  if(process.env.CAPTURE_DIR)await page.screenshot({path:process.env.CAPTURE_DIR+'/'+start+'-destination.png'})
  const back=await move('KeyS',125);assert.equal(back.distance,0);console.log('PASS:',start,'street view rendered in WebGL; keys walked',end.length.toFixed(1),'m each way; no endpoint overshoot')
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
