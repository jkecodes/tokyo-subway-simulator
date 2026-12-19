/** p22/p23: ride to a stop on the given line (args: line, target line, station name; default JJ JK 日暮里), walk onto the platform and take the transfer walk; capture mid-walk. PORT, CHROME, CAPTURE_DIR as for the other browser scripts. */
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
const [code='JJ',goalLine='JK',name='日暮里']=process.argv.slice(2)
const rail=JSON.parse(await (await import('node:fs/promises')).readFile(resolve(root,'public/data/rail.json'),'utf8'))
const st=rail[code].stops.findIndex(x=>x.name===name)
await p.goto('http://127.0.0.1:'+process.env.PORT+'/?photo=0',{waitUntil:'domcontentloaded'});await p.waitForSelector('#card');await p.locator('[data-do="search"]:visible').first().click()
await boardTestStation(p,code,st,1);await p.locator('[data-do="ride"]:visible').first().click()
await p.waitForFunction(()=>window.__p8g?.stage==='on',null,{timeout:180000})
let a=await state();await move(a.side>0?'KeyD':'KeyA',1.95)
a=await state();log('platform',a)
// A transfer starts on the platform at the foot of the stairs (TRANSFER_REACH 3 m from stair.d-1).
for(let i=0;i<10;i++){
 a=await state();const target=a.stair.d-1.3
 if(Math.abs(a.d-target)<=.5)break
 await move(target>a.d?'KeyW':'KeyS',Math.min(Math.abs(target-a.d)/2.35,35))
}
a=await state();await tick(.2);a=await state();log('at-stairs',a)
await p.waitForFunction(()=>(window.__p8g.world.complexes?.complex?.plan?.faces?.length??0)>1,null,{timeout:60000}).catch(()=>{});log('ctl',await p.evaluate(()=>{const w=window.__p8g.world,c=w.complexes,k=w.walker;return {has:!!c,face:c?.face,canT:c?.canTransfer?.(k),near:c?.nearTransfer?.(k),n:c?.transfers?.().length,faces:c?.complex?.plan?.faces?.map(f=>f.id+'/'+f.line),upper:k?.upper,paid:k?.paid,onPlatform:w.onPlatform,mode:w.mode,keys:Object.keys(w).filter(x=>/walk|complex|plat/i.test(x))}}));const select=p.locator('[name=complex-target]:visible'),start=getAct('complex-start')
await tick(.5);log('panel',{html:(await p.evaluate(()=>document.querySelector('#complex-select')?.outerHTML?.slice(0,600)))})
const options=await select.locator('option').evaluateAll(o=>o.map(x=>[x.textContent,x.value]))
log('options',{options})
const target=options.find(x=>x[1].startsWith('face:'+goalLine));assert.ok(target,JSON.stringify(options))
await select.selectOption(target[1]);await start.click();await tick(.1)
a=await state();log('walk-start',a)
const len=a.length||60
await move('KeyW',Math.max(2,len/2.35*0.45))
await shown(code+'-to-'+goalLine+'-midway')
a=await state();log('midway',a)
assert.deepEqual(errors,[])
}catch(e){results.failed=String(e.stack||e);console.error(results.failed);try{await p.screenshot({path:resolve(dir,'failure.png'),timeout:10000})}catch{};process.exitCode=1}
finally{await writeFile(resolve(dir,'results.json'),JSON.stringify(results,null,2)+'\n');await browser.close()}
