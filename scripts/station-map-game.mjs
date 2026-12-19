/** The station map opened from inside the game (key ' or the visible button): paused behind it, real position as "you are here", Esc resumes.
 * Run from this checkout with a Vite dev server on PORT and CHROME set. Software WebGL; the test owns frame cadence like scripts/passenger/shibuya-p8-browser.mjs. */
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const root=process.cwd(),req=createRequire(resolve(root,'package.json')),{chromium}=req('playwright')
const {boardTestStation}=await import(pathToFileURL(resolve(root,'scripts/board-test-station.mjs')))
const dir=resolve(process.env.CAPTURE_DIR||'station-map-game');await mkdir(dir,{recursive:true})
const code=process.env.LINE||'Z',index=Number(process.env.STOP||0),trip=process.env.TRIP||''
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']})
const p=await browser.newPage({locale:'en-US',viewport:{width:1100,height:700},deviceScaleFactor:1});p.setDefaultTimeout(120000)
const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error('pageerror',e.message)})
try{
await p.addInitScript(()=>{Date.now=()=>Date.parse('2026-12-18T10:15:00+09:00');localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',muted:true}));localStorage.setItem('ts:language:v1','en')})
await p.route('**/api/live*',r=>r.fulfill({status:503,body:'{}'}))
await p.route(/\/src\/game\.ts(\?|$)/,async r=>{const res=await r.fetch();await r.fulfill({response:res,body:await res.text()+`
  const open=Game.prototype.begin;Game.prototype.begin=function(){const g=this,update=g.frame;g.frame=()=>{};open.call(g);window.__g=g;window.__tick=(sec)=>{const draw=g.world.render,raf=window.requestAnimationFrame;try{window.requestAnimationFrame=()=>0;g.world.render=()=>{};for(let i=0;i<Math.ceil(sec*30);i++)update.call(g,g.last+1000/30)}finally{g.world.render=draw;window.requestAnimationFrame=raf}draw.call(g.world,performance.now())}}`})})
const tick=s=>p.evaluate(s=>window.__tick(s),s)
const move=async(key,s)=>{await p.keyboard.down(key);try{await tick(Math.max(.035,s))}finally{await p.keyboard.up(key)}}
const snap=()=>p.evaluate(()=>{const g=window.__g,w=g.world;const c=w.camera.position;return {stage:g.stage,mode:w.mode,station:w.footStation?.stop?.name,cam:[c.x,c.y,c.z].map(v=>Math.round(v*10)/10),trip:!!(w.shibuya||w.complexTrip)}})
await p.goto('http://127.0.0.1:'+process.env.PORT+'/?photo=0',{waitUntil:'domcontentloaded'});await p.waitForSelector('#card');await p.locator('[data-do="search"]:visible').first().click()
await boardTestStation(p,code,index,1);await p.locator('[data-do="ride"]:visible').first().click()
await p.waitForFunction(()=>window.__g?.stage==='on',null,{timeout:180000})
const ini=await p.evaluate(()=>window.__g.world.sim?.current?.side??1)
await move(ini>0?'KeyD':'KeyA',1.95)
let s=await snap();console.log('walking',JSON.stringify(s));assert.equal(s.mode,'platform')
if(trip==='shibuya'){for(let i=0;i<4;i++){const off=await p.evaluate(()=>window.__g.world.shibuyaOffset);if(Math.abs(off)<1.25)break;await move(off>0?'KeyW':'KeyS',Math.abs(off)/2.35)}
  await p.locator('[name=shibuya-target]').selectOption('exit:A8');await p.locator('[data-act="shibuya-start"]:visible').first().click();await tick(.1);for(let i=0;i<14;i++)await move('KeyW',1.4);s=await snap();console.log('in trip',JSON.stringify(s))}
await p.screenshot({path:resolve(dir,'1-walking.png')})
// the visible button exists and is reachable
const button=p.locator('[data-act="station-map"]:visible').first();assert.equal(await button.count(),1,'visible station map button')
const before=await p.evaluate(()=>window.__g.world.clockNow)
await p.keyboard.press('Quote');await p.waitForSelector('#station-map',{timeout:60000});await p.waitForFunction(()=>document.documentElement.dataset.stationMap==='ready',null,{timeout:120000})
assert.equal((await snap()).stage,'station-map')
const info=await p.evaluate(()=>{const u=window.stationMap.ui;return {station:u.model.station,player:u.view.player,floors:u.model.floors}})
console.log('map',JSON.stringify(info))
await tick(2);const during=await p.evaluate(()=>window.__g.world.clockNow);assert.equal(during,before,'the game is paused behind the map')
await p.waitForTimeout(800);await p.screenshot({path:resolve(dir,'2-map-3d.png')})
await p.keyboard.press('v');await p.waitForTimeout(2500);await p.screenshot({path:resolve(dir,'3-map-2d.png')})
await p.keyboard.press('Escape');await p.waitForFunction(()=>!document.querySelector('#station-map'));
assert.equal((await snap()).stage,'on');console.log('closed, game resumed')
await p.keyboard.press('Quote');await p.waitForSelector('#station-map');await p.click('[data-close]');await p.waitForFunction(()=>!document.querySelector('#station-map'));assert.equal((await snap()).stage,'on');console.log('✕ closes too')
await move('KeyW',.5);console.log('walks again',JSON.stringify(await snap()))
assert.deepEqual(errors,[]);console.log('PASS')
}catch(e){console.error(e.stack||e);try{await p.screenshot({path:resolve(dir,'failure.png'),timeout:10000})}catch{};process.exitCode=1}
finally{await browser.close()}
