/** Musashi-Kosugi: real map selection → platform → exit or paid/public transfer, with production collision, doors, gates and materials.
 * Run from the tested checkout, a Vite dev server already listening on PORT, CHROME set. Single software WebGL instance.
 * Confirmation reads the same live game used by the UI. Test owns frame cadence for reproducibility, never writes traveller/fare/route state. */
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve,basename} from 'node:path'
import {mkdir,writeFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const root=process.cwd(),req=createRequire(resolve(root,'package.json')), {chromium}=req('playwright')
const {boardTestStation}=await import(pathToFileURL(resolve(root,'scripts/board-test-station.mjs')))
const dir=resolve(process.env.CAPTURE_DIR||'musashi-kosugi-evidence'),sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()
await mkdir(dir,{recursive:true})
const results={sha,port:process.env.PORT,steps:[],failed:null};const log=(label,detail)=>{console.log(label,JSON.stringify(detail));results.steps.push({label,...detail})}
const browser=await chromium.launch({executablePath:process.env.CHROME, args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage','--renderer-process-limit=2','--js-flags=--max-old-space-size=1100']})
const p=await browser.newPage({locale:'en-US',viewport:{width:620,height:400},deviceScaleFactor:1});p.setDefaultTimeout(90000)
const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error('pageerror',e.message)});p.on('crash',()=>console.error('page crashed'))
try{
await p.addInitScript(()=>{Date.now=()=>Date.parse('2026-12-18T10:15:00+09:00');localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',muted:true}));localStorage.setItem('ts:language:v1','en')})
if(process.env.WALK_TEXTURE_DIR)await p.route('**/materials/*.jpg',r=>r.fulfill({path:resolve(process.env.WALK_TEXTURE_DIR,basename(new URL(r.request().url()).pathname)),contentType:'image/jpeg'}))
await p.route('**/api/live*',r=>r.fulfill({status:503,body:'{}'}))
await p.route(/\/src\/game\.ts(\?|$)/,async r=>{const res=await r.fetch();await r.fulfill({response:res,body:await res.text()+`
  const open=Game.prototype.begin;Game.prototype.begin=function(){const g=this,update=g.frame;g.frame=()=>{};open.call(g);window.__p8g=g;window.__p8tick=(sec)=>{const draw=g.world.render,raf=window.requestAnimationFrame;try{g.world.render=()=>{};window.requestAnimationFrame=()=>0;for(let i=0;i<Math.ceil(sec*30);i++)update(g.last+1000/30)}finally{g.world.render=draw;window.requestAnimationFrame=raf}}};`})})
const tick=sec=>p.evaluate(s=>window.__p8tick(s),sec)
const move=async(key,s)=>{await p.keyboard.down(key);try{await tick(Math.max(0.035,s))}finally{await p.keyboard.up(key)}}
const snap=()=>p.evaluate(()=>{let g=window.__p8g,w=g?.world,t=w?.shibuya,gw=t?.walk;return {stage:g?.stage,mode:w?.mode,station:w?.footStation?.stop?.code,face:w?.shibuyaFace,offset:w?.shibuyaOffset,side:g?.sim?.current?.side,zone:w?.walker?.positionName,dx:w?.walker?.x,stair:w?.walker?.stair?.x,rot:w?.rot?.x,phase:t?.phase,path:t?.inside?.walk?.path,tripped:t?.target,paid:gw?.paid,reader:gw?.atReader,readers:t?.inside?.walk?.readers,floor:gw?.floor,distance:gw?.distance,length:gw?.length,end:gw?.end,streetReady:t?.streetReady,street:[t?.street?.from,t?.street?.to],streetPoints:t?.street?.walk?.pts?.length,hud:document.querySelector('#foot-zone')?.textContent,detail:document.querySelector('#foot-directions')?.textContent,fares:w?.fares?.ic,ic:w?.ticketLedger?.ic??w?.ledger?.ic}})
const capture=async(basename)=>{await p.evaluate(()=>window.__p8g.world.render(performance.now()));await p.screenshot({path:resolve(dir,basename+'.png'),timeout:90000});log(basename,await snap())}
const getAct=k=>p.locator('[data-act="'+k+'"]:visible').first()
const state=()=>p.evaluate(()=>{let g=window.__p8g,w=g?.world,a=w?.walker,t=w?.complexTrip,gw=t?.walk, c=w?.complexes;return {stage:g?.stage,mode:w?.mode,station:w?.footStation?.stop?.code,face:c?.face,side:g?.sim?.current?.side,zone:a?.positionName,d:a?.d,x:a?.x,u:a?.u,stair:a?.stair,top:a?.top,atReader:a?.atReader,paid:a?.paid,y:a?.height,rot:w?.rot?.x,phase:t?.phase,target:t?.target,gwPaid:gw?.paid,reader:gw?.atReader,readers:gw?.readers,path:gw?.path,floor:gw?.floor,distance:gw?.distance,length:gw?.length,end:gw?.end,streetReady:t?.streetReady,hud:document.querySelector('#foot-zone')?.textContent}})
const shown=async(name)=>{await p.evaluate(()=>window.__p8g.world.render(performance.now()));await p.screenshot({path:resolve(dir,name+'.png')});log(name,await state())}
const [code='JS',goal='exit']=process.argv.slice(2)
const rail=JSON.parse(await (await import('node:fs/promises')).readFile(resolve(root,'public/data/rail.json'),'utf8'))
const st=rail[code].stops.findIndex(x=>x.name==='武蔵小杉')
await p.goto('http://127.0.0.1:'+process.env.PORT+'/?photo=0',{waitUntil:'domcontentloaded'});await p.waitForSelector('#card');await p.locator('[data-do="search"]:visible').first().click()
await boardTestStation(p,code,st,1);await p.locator('[data-do="ride"]:visible').first().click()
await p.waitForFunction(()=>window.__p8g?.stage==='on',null,{timeout:180000})
const pre=await state();log('ride',pre)
await move(pre.side>0?'KeyD':'KeyA',1.95)
let a=await state();assert.equal(a.station,rail[code].stops[st].code)
assert.equal(a.zone,'platform');assert.ok(a.stair.rise<0)
await p.keyboard.press('KeyR');await tick(.1)
a=await state()
for(let i=0;i<10;i++){
 a=await state();if(a.zone==='platform-stairs')break
 const target=a.stair.d-1.3
 if(Math.abs(a.d-target)>0.5){
   await move(target>a.d?'KeyW':'KeyS',Math.min(Math.abs(target-a.d)/2.35,35))
   const moved=await state()
   if(Math.abs(a.d-moved.d)<.45){
     const off=moved.x-moved.stair.x
     await move(off<0?'KeyA':'KeyD',.7)
   }
   continue
 }
 const diff=a.stair.x-a.x
 if(Math.abs(diff)>.24){await move(diff>0?'KeyD':'KeyA',Math.abs(diff)/2.35);continue}
 await move('KeyW',2.1)
}
await shown(code+'-descending')
a=await state();assert.equal(a.zone,'platform-stairs');assert.ok(a.y<a.stair.floor)
await move('KeyW',20)
a=await state();assert.ok(a.atReader&&a.paid,a.zone)
await shown(code+'-paid-gate')
const select=p.locator('[name=complex-target]:visible');const start=getAct('complex-start')
if(goal==='exit'){
 await p.keyboard.press('KeyX');await tick(.12);await move('KeyW',2);a=await state();assert.ok(!a.paid)
 const options=await select.locator('option').evaluateAll(o=>o.map(x=>[x.textContent,x.value]))
 const target=options.find(x=>x[0].includes('New South Gate'));assert.ok(target,JSON.stringify(options))
 await select.selectOption(target[1]);await start.click();await tick(.10)
 a=await state();assert.equal(a.phase,'inside');assert.equal(a.readers.length,0)
 await move('KeyW',a.length/2.35+2)
 a=await state();assert.ok(a.end&&!a.gwPaid);await p.waitForFunction(()=>window.__p8g?.world?.complexTrip?.streetReady,null,{timeout:70000});await tick(.2)
 await getAct('access-link').click();await tick(.25);await move('KeyW',3)
 a=await state();assert.equal(a.phase,'street');assert.ok(a.distance>5)
 await shown(code+'-new-south-street')
}else{
 const options=await select.locator('option').evaluateAll(o=>o.map(x=>[x.textContent,x.value]))
 const target=options.find(x=>x[1].startsWith('face:'+goal));assert.ok(target,JSON.stringify(options))
 await select.selectOption(target[1]);await start.click();await tick(.1)
 a=await state();assert.equal(a.gwPaid,true);assert.ok(a.path[0].startsWith('K:'))
 const gates=goal==='JN'?0:2;assert.equal(a.readers.length,gates)
 for(let i=0;i<gates;i++){await move('KeyW',a.length/2.35+2);const before=await state();assert.ok(!before.end&&before.reader!==undefined);await move('KeyW',1);assert.equal((await state()).distance,before.distance);await shown(code+'-'+goal+'-reader-'+i);await p.keyboard.press('KeyX');await tick(.1)}
 await move('KeyW',a.length/2.35+2);a=await state();assert.ok(a.end&&a.gwPaid);await shown(code+'-'+goal+'-arrived')
 await getAct('access-link').click();await p.waitForFunction(goal=>window.__p8g?.stage==='on'&&window.__p8g.world.footStation?.stop?.code?.startsWith(goal)&&!window.__p8g.world.complexTrip,goal,{timeout:180000})
 await tick(.1);await shown(code+'-'+goal+'-platform')
}
assert.deepEqual(errors,[])
}catch(e){results.failed=String(e.stack||e);console.error(results.failed);try{await p.screenshot({path:resolve(dir,'failure.png'),timeout:10000})}catch{};process.exitCode=1}
finally{await writeFile(resolve(dir,'results.json'),JSON.stringify(results,null,2)+'\n');await browser.close()}
