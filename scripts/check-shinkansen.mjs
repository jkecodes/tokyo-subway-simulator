// Drive the normal line picker/game; probes read real RailWorld entities only.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
const base='http://127.0.0.1:'+(process.env.PORT||5784),out=process.env.SHINK_QA||'/tmp/shinkansen-qa'
await mkdir(out,{recursive:true});const b=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
for(const choice of (process.env.LINES||'BX,NX,601E').split(',')){
 const code=choice==='601E'?'NX':choice
 const p=await b.newPage({viewport:{width:840,height:540}}),errors=[]
 p.setDefaultTimeout(120000);await p.bringToFront();p.on('console',m=>{if(m.type()==='error'||m.text().startsWith('GAME '))console.log('JS:',m.text().slice(0,450))});p.on('pageerror',e=>{errors.push(e.message);console.warn('page error',e.message)})
 await p.addInitScript(()=>localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',light:'day',muted:true})))
 await p.route('**/api/live',r=>r.fulfill({status:503,body:'offline'}))
 await p.goto(base);await p.locator('#choose-line').evaluate(b=>b.click());await p.locator('dialog button[data-family="'+code+'"]').evaluate(b=>b.click())
 if(choice==='601E'){await p.locator('[data-do="pattern"]:visible').evaluate(b=>b.click());await p.locator('[data-run="601E"]').evaluate(b=>b.click());await p.locator('#apply-run').evaluate(b=>b.click())}
 await p.evaluate(async()=>{const {RailWorld}=await import('/src/scene/world.ts');const open=RailWorld.prototype.open;RailWorld.prototype.open=function(...a){window.qa=this;return open.apply(this,a).catch(e=>{console.error('GAME '+e.stack);throw e})}})
 console.log(code,'user-facing ride',await p.locator('#card').innerText())
 await p.locator('[data-do="ride"]:visible').first().evaluate(b=>b.click())
 for(let t=0;t<22;t++){await p.waitForTimeout(5000);const state=await p.evaluate(()=>({world:!!window.qa,ready:window.qa?.loaded,ui:document.querySelector('#loading')?.textContent,toast:document.querySelector('#toast')?.textContent}));console.log('Boot:',JSON.stringify(state));if(state.ready)break}
 await p.waitForFunction(()=>window.qa?.loaded||document.querySelector('#loading')?.innerText?.includes('Error'),null,{timeout:220000})
 await p.locator('#loading').waitFor({state:'hidden',timeout:120000})
 const before=await p.evaluate(()=>{
  const w=window.qa,t=w.train,s=w.sim,c=w.course
  const car=c.line.code==='BX'?4:c.line.train.series==='E7'?6:2,i=t.cars.findIndex((_,i)=>t.carNumber(i)===car)
  w.passengerChoice(i,false);w.locate();w.render()
  const markers=[];t.cars[i].traverse(o=>{if(o.userData.seatId)markers.push(o.userData.seatId)})
  const current=w.highSpeedRunId,seat=car+':4A',other=car+':4B'
  w.highSpeedAccess='paid';let num=0
  w.highSpeedFare={canBoard:run=>run===current,canSit:ctx=>{num++;return ctx.seat===seat&&ctx.run===current&&!ctx.occupied}}
  assertProbe(!w.tryShinkansenSeat(other)&&w.tryShinkansenSeat(seat)&&!w.tryShinkansenSeat('99:4A')&&num>=2,'exact coupon')
  w.stand();w.highSpeedFare={canBoard:()=>false,canSit:()=>true};assertProbe(!w.tryShinkansenSeat(seat),'wrong train')
  const target=t.cars[i].getObjectByName('seat '+seat);target.userData.occupied=true
  w.highSpeedFare={canBoard:()=>true,canSit:()=>true};assertProbe(!w.tryShinkansenSeat(seat),'occupied');target.userData.occupied=false
  w.highSpeedAccess='practice';assertProbe(!w.tryShinkansenSeat(seat),'no paid entitlement from practice')
  function assertProbe(v,msg){if(!v)throw Error(msg)}
  return {stock:c.line.train.series,car,markers,carCount:t.cars.length,number:s.plan.service?.id,platforms:c.stations.map(p=>[p.stop.name,p.platform,p.level]),projection:t.cars[i].name}
 })
 console.log(code,JSON.stringify(before));assert.equal(before.markers.length,20);assert.equal(before.carCount,code==='BX'?16:choice==='601E'?12:10)
 for(const mode of ['passenger','exterior']){
   const pixels=await p.evaluate(mode=>{const w=window.qa;w.switchTo(mode);w.locate();w.render();return w.renderer.domElement.toDataURL('image/png').split(',')[1]},mode)
   await writeFile(out+'/'+choice+'-'+mode+'.png',Buffer.from(pixels,'base64'))
 }
 assert.deepEqual(errors,[]);await p.close()
}
}finally{await b.close()}

