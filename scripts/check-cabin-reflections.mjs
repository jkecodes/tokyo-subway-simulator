import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']})
try {
 const page=await browser.newPage({viewport:{width:480,height:300}})
 const errors=[];page.on('pageerror',e=>{console.error(e);errors.push(e.message)})
 page.on('console',msg=>{if(/shader error|GL_INVALID|out of memory/i.test(msg.text())){errors.push(msg.text());console.log(msg.text())}})
 await page.goto((process.env.BASE_URL||'http://127.0.0.1:5287')+'/scripts/cabin-reflections.html')
 await page.waitForFunction(()=>!!window.sampleCabin,undefined,{timeout:180000})
 const frames=[]
 for(const [distance,day] of [[4550,'day'],[5700,'day'],[5700,'day'],[5700,'night']]){
  const sample=await page.evaluate(([d,t])=>window.sampleCabin(d,t),[distance,day])
  console.log(day,sample);frames.push(sample)
  if(process.env.FRAMES){await mkdir(process.env.FRAMES,{recursive:true});await page.locator('canvas').screenshot({path:process.env.FRAMES+'/'+distance+'-'+day+'.png'})}
 }
 assert.equal(frames[0].under,true);assert.equal(frames[1].under,false);assert.equal(frames[0].nightStationMap,true)
 assert.equal(frames[1].nightStationMap,Boolean(process.env.BASELINE));assert.equal(frames[1].base,frames[2].base)
 if(!process.env.BASELINE){assert.equal(frames[3].nightStationMap,false);assert.ok(frames[3].power<frames[1].power/4)}
 assert.deepEqual(errors,[])
}finally{await browser.close()}
