// Drive the normal line picker/game; probes read real RailWorld entities only.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const base='http://127.0.0.1:'+(process.env.PORT||5784),out=process.env.SHINK_QA||'/tmp/shinkansen-qa'
await mkdir(out,{recursive:true});const b=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
for(const code of (process.env.LINES||'BX,NX').split(',')){
 const p=await b.newPage({viewport:{width:840,height:540}}),errors=[]
 p.on('console',m=>{if(m.type()==='error'||m.text().startsWith('GAME '))console.log('JS:',m.text().slice(0,450))});p.on('pageerror',e=>{errors.push(e.message);console.warn('page error',e.message)})
 await p.addInitScript(()=>localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',light:'day',muted:true})))
 await p.route('**/api/live',r=>r.fulfill({status:503,body:'offline'}))
 await p.goto(base);await p.locator('#choose-line').click();await p.locator('dialog button[data-family="'+code+'"]').click()
 await p.evaluate(async()=>{const {RailWorld}=await import('/src/scene/world.ts');const open=RailWorld.prototype.open;RailWorld.prototype.open=function(...a){window.qa=this;return open.apply(this,a).catch(e=>{console.error('GAME '+e.stack);throw e})}})
 console.log(code,'user-facing ride',await p.locator('#card').innerText())
 await p.locator('[data-do="ride"]:visible').first().evaluate(b=>b.click())
 for(let t=0;t<22;t++){await p.waitForTimeout(5000);const state=await p.evaluate(()=>({world:!!window.qa,ready:window.qa?.loaded,ui:document.querySelector('#loading')?.textContent,toast:document.querySelector('#toast')?.textContent}));console.log('Boot:',JSON.stringify(state));if(state.ready)break}
 await p.waitForFunction(()=>window.qa?.loaded||document.querySelector('#loading')?.innerText?.includes('Error'),null,{timeout:220000})
 await p.locator('#loading').waitFor({state:'hidden',timeout:120000})
 const before=await p.evaluate(()=>{
  const w=window.qa,t=w.train,s=w.sim,c=w.course
  const car=c.line.code==='BX'?4:2,i=t.cars.findIndex((_,i)=>t.carNumber(i)===car)
  w.passengerChoice(i,false);w.locate();w.render()
  const markers=[];t.cars[i].traverse(o=>{if(o.userData.seatId)markers.push(o.userData.seatId)})
  return {stock:c.line.train.series,car,markers,carCount:t.cars.length,number:s.plan.service?.id,platforms:c.stations.map(p=>[p.stop.name,p.platform,p.level]),projection:t.cars[i].name}
 })
 console.log(code,JSON.stringify(before));assert.equal(before.markers.length,20);assert.equal(before.carCount,code==='BX'?16:10)
 await p.screenshot({path:out+'/'+code+'-saloon.png'})
 await p.evaluate(()=>{window.qa.switchTo('exterior');window.qa.locate();window.qa.render()})
 await p.screenshot({path:out+'/'+code+'-outside.png'})
 assert.deepEqual(errors,[]);await p.close()
}
}finally{await b.close()}

