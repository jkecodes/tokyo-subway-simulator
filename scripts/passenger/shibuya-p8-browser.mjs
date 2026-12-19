/** P8 integration: real map selection → platform → three continuously walked trips, with production collision, doors, gates and materials.
 * Run from the tested checkout, a Vite dev server already listening on PORT, CHROME set. Single software WebGL instance.
 * Confirmation reads the same live game used by the UI. Test owns frame cadence for reproducibility, never writes traveller/fare/route state. */
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdir,writeFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const root=process.cwd(),req=createRequire(resolve(root,'package.json')), {chromium}=req('playwright')
const {boardTestStation}=await import(pathToFileURL(resolve(root,'scripts/board-test-station.mjs')))
const dir=resolve(process.env.CAPTURE_DIR||'p8-extra-evidence'),sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()
await mkdir(dir,{recursive:true})
const results={sha,port:process.env.PORT,steps:[],failed:null};const log=(label,detail)=>{console.log(label,JSON.stringify(detail));results.steps.push({label,...detail})}
const browser=await chromium.launch({executablePath:process.env.CHROME, args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage','--renderer-process-limit=2','--js-flags=--max-old-space-size=1100']})
const p=await browser.newPage({locale:'en-US',viewport:{width:800,height:480},deviceScaleFactor:1});p.setDefaultTimeout(90000)
const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error('pageerror',e.message)});p.on('crash',()=>console.error('page crashed'))
try{
await p.addInitScript(()=>{Date.now=()=>Date.parse('2026-12-18T10:15:00+09:00');localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',muted:true}));localStorage.setItem('ts:language:v1','en')})
await p.route('**/api/live*',r=>r.fulfill({status:503,body:'{}'}))
await p.route(/\/src\/game\.ts(\?|$)/,async r=>{const res=await r.fetch();await r.fulfill({response:res,body:await res.text()+`
  const open=Game.prototype.begin;Game.prototype.begin=function(){const g=this,update=g.frame;g.frame=()=>{};open.call(g);window.__p8g=g;window.__p8tick=(sec)=>{const draw=g.world.render,raf=window.requestAnimationFrame;try{g.world.render=()=>{};window.requestAnimationFrame=()=>0;for(let i=0;i<Math.ceil(sec*30);i++)update(g.last+1000/30)}finally{g.world.render=draw;window.requestAnimationFrame=raf}}};`})})
const tick=sec=>p.evaluate(s=>window.__p8tick(s),sec)
const move=async(key,s)=>{await p.keyboard.down(key);try{await tick(Math.max(0.035,s))}finally{await p.keyboard.up(key)}}
const snap=()=>p.evaluate(()=>{let g=window.__p8g,w=g?.world,t=w?.shibuya,gw=t?.walk;return {stage:g?.stage,mode:w?.mode,station:w?.footStation?.stop?.code,face:w?.shibuyaFace,offset:w?.shibuyaOffset,side:g?.sim?.current?.side,zone:w?.walker?.positionName,dx:w?.walker?.x,stair:w?.walker?.stair?.x,rot:w?.rot?.x,phase:t?.phase,path:t?.inside?.walk?.path,tripped:t?.target,paid:gw?.paid,reader:gw?.atReader,readers:t?.inside?.walk?.readers,floor:gw?.floor,distance:gw?.distance,length:gw?.length,end:gw?.end,streetReady:t?.streetReady,street:[t?.street?.from,t?.street?.to],streetPoints:t?.street?.walk?.pts?.length,hud:document.querySelector('#foot-zone')?.textContent,detail:document.querySelector('#foot-directions')?.textContent,fares:w?.fares?.ic,ic:w?.ticketLedger?.ic??w?.ledger?.ic}})
const capture=async(basename)=>{await p.evaluate(()=>window.__p8g.world.render(performance.now()));await p.screenshot({path:resolve(dir,basename+'.png'),timeout:90000});log(basename,await snap())}
const getAct=k=>p.locator('[data-act="'+k+'"]:visible').first()
await p.goto('http://127.0.0.1:'+process.env.PORT+'/?photo=0',{waitUntil:'domcontentloaded'});await p.waitForSelector('#card');await p.locator('[data-do="search"]:visible').first().click()
await boardTestStation(p,'Z',0,1);await p.locator('[data-do="ride"]:visible').first().click()
await p.waitForFunction(()=>window.__p8g?.stage==='on',null,{timeout:180000})
const ini=await snap();log('ride origin',ini);await move(ini.side>0?'KeyD':'KeyA',1.95)
let w=await snap();assert.equal(w.face,'B3E');assert.equal(w.zone,'platform')
async function approach(){
 let a=await snap();if(Math.abs(a.offset)>1.25){for(let i=0;i<4;i++){const off=(await snap()).offset; if(Math.abs(off)<1.25)break;const before=await snap();await move(off>0?'KeyW':'KeyS',Math.abs(off)/2.35);let after=await snap();if(Math.abs(after.offset)>.95&&Math.abs(before.offset-after.offset)<1.3){const lateral=(after.dx||0)-(after.stair||0);await move(lateral>=0?'KeyD':'KeyA',1.2)}}}
 a=await snap();assert.ok(Math.abs(a.offset)<=2.1,JSON.stringify(a));assert.ok(await getAct('shibuya-start').isEnabled())
}
async function launch(value){await approach();await p.locator('[name=shibuya-target]').selectOption(value);await getAct('shibuya-start').click();await tick(.10);const a=await snap();assert.equal(a.phase,'inside');return a}
async function transfer(value,dest,label){
 const a=await launch(value);assert(a.path.includes('b4'));assert.equal(a.readers.length,0);assert.equal(a.paid,true)
 let gotB4=false
 for(let i=0;i<90;i++){await move('KeyW',1.4);const b=await snap();if(!gotB4&&b.floor==='B4'){gotB4=true;await capture(label+'-b4')}if(b.end)break}
 const b=await snap();assert.ok(b.end&&b.paid&&gotB4);assert.equal(b.floor,dest.slice(0,2));await capture(label+'-arrive')
 await getAct('access-link').click();await p.waitForFunction(v=>window.__p8g?.stage==='on'&&window.__p8g.world.shibuyaFace===v&&!window.__p8g.world.shibuya,dest,{timeout:180000})
 await tick(.10);assert.equal((await snap()).zone,'platform');await capture(label+'-platform');log(label+' PASS',{metres:b.distance,paid:true,gateCount:0})
}
await transfer('B5S:TQ:1','B5S','shibuya-b3-b5')
await transfer('B3E:Z:1','B3E','shibuya-b5-b3')
const e=await launch('exit:A8');assert.equal(e.readers.length,1);assert(e.path.includes('hkGate'))
await move('KeyW',e.length/2.35+2);let at=await snap();assert.ok(at.paid&&at.reader>0&&!at.end,JSON.stringify(at))
await move('KeyW',2);assert.ok(Math.abs(at.distance-(await snap()).distance)<.01,'reader must hold without tap')
await capture('shibuya-a8-reader-blocked');await getAct('access-tap').click();await move('KeyW',e.length/2.35+2)
at=await snap();assert.ok(at.end&&!at.paid,JSON.stringify(at));await p.waitForFunction(()=>window.__p8g.world.shibuya?.streetReady,null,{timeout:45000});await tick(.15)
await capture('shibuya-a8-exit-top');await getAct('access-link').click();await tick(.15);await move('KeyW',3)
at=await snap();assert.equal(at.phase,'street');assert.deepEqual(at.street,['A8','A6b']);assert.ok(at.distance>6&&at.streetPoints>=3&&at.length>25,JSON.stringify(at));await capture('shibuya-a8-outdoor');log('real exit PASS',{exit:'A8',to:'A6b',metresAfterExit:at.distance,streetPathLength:at.length,gateCount:1});assert.deepEqual(errors,[])
}catch(e){results.failed=String(e.stack||e);console.error(results.failed);try{await p.screenshot({path:resolve(dir,'failure.png'),timeout:10000})}catch{};process.exitCode=1}
finally{await writeFile(resolve(dir,'results.json'),JSON.stringify(results,null,2)+'\n');await browser.close()}
