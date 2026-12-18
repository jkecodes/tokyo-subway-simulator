import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const base='http://127.0.0.1:'+(process.env.PORT||5287)
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage']})
try{
 const p=await browser.newPage({viewport:{width:640,height:400}}),errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 await p.goto(base+'/scripts/green-view.html')
 await p.waitForFunction(()=>typeof window.greenSample==='function',undefined,{timeout:90000})
 const at={}
 for(const phase of ['initial','upper','vestibule','lower']){
   at[phase]=await p.evaluate(s=>window.greenSample(s),phase);console.log(phase,at[phase])
   assert.equal(at[phase].car,4);assert.equal(at[phase].doors.length,2);assert.ok(at[phase].draws>0)
   if(process.env.GREEN_DIR){await mkdir(process.env.GREEN_DIR,{recursive:true});await p.locator('canvas').screenshot({path:process.env.GREEN_DIR+'/green-'+phase+'.png'})}
 }
 assert.ok(at.upper.height-at.lower.height>1.7,JSON.stringify(at));assert.ok(Math.abs(at.initial.height-at.vestibule.height)<.23,JSON.stringify(at))
 assert.equal(at.upper.deck,'upper');assert.equal(at.lower.deck,'lower');assert.deepEqual(errors,[])
}finally{await browser.close()}
