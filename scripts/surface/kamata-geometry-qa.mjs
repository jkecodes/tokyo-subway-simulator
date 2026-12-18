/** Geometry/shader diagnostic, separate from the full station-panel/tap/lift test. */
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const url='http://127.0.0.1:'+(process.env.PORT??5359)
const b=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']})
try{
 const page=await b.newPage({viewport:{width:810,height:480}}),errors=[]
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('favicon'))errors.push(m.text())})
 await page.goto(url+'/scripts/surface/kamata-fixture.html');await page.waitForFunction(()=>!!window.kamataStreetQA)
 const dir=process.env.CAPTURE_DIR
 if(dir)await mkdir(dir,{recursive:true})
 for(const [name,pos,rev] of [['JR-east',10,-1],['poplar-sidewalk',130,1],['five-chome',300,1],['asuto-entrance',525,1],['asuto-inside',620,1],['west-deck',767,1],['asuto-reverse',560,-1]]){
   const r=await page.evaluate(([m,r])=>window.kamataStreetQA.show(m,r),[pos,rev])
   assert(r.triangles>1500&&r.context&&!r.error&&!r.lost,name+JSON.stringify(r))
   if(dir)await page.screenshot({path:dir+'/'+name+'.png'})
   console.log('PASS '+name,JSON.stringify(r))
 }
 assert.deepEqual(errors.filter(x=>!x.includes('404 (Not Found)')),[])
}finally{await b.close()}
