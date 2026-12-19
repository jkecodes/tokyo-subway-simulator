import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import {basename,resolve} from 'node:path'
import {boardTestStation} from '../board-test-station.mjs'

// Run with a Vite server (PORT) and a Chromium executable (CHROME) if needed.
// The instrumentation exposes read-only state and freezes simulation after rendering.
// All actions use DOM click or physical keyboard events, not game methods.
const stationCase=process.argv.includes('--station-access')
const shots=process.env.CAPTURE_DIR||'docs/qa/p10-controls'
await mkdir(shots,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage','--renderer-process-limit=2']})
try{
 const page=await browser.newPage({viewport:process.argv.includes('--help-only')?{width:900,height:620}:{width:600,height:410},locale:'en-US'})
 page.setDefaultTimeout(90000)
 const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error('pageerror',e.message)})
 const shot=name=>page.screenshot({path:shots+'/'+name+'.png',animations:'disabled'})
 const key=k=>page.keyboard.press(k)
 async function language(lang){
   if(await page.locator('html').getAttribute('lang')!==lang)
     await Promise.all([page.waitForURL(u=>u.searchParams.get('lang')===lang,{waitUntil:'domcontentloaded'}),page.locator('[data-lang="'+lang+'"]:visible').first().click()])
   await page.waitForFunction(l=>document.documentElement.lang===l&&!!document.querySelector('#search[data-key-label]'),lang)
 }
 const active=sel=>page.locator(sel+':visible').first()
 await page.route('**/api/live*',r=>r.fulfill({status:503,body:'{}'}))
 if(process.env.WALK_TEXTURE_DIR)await page.route('**/materials/*.jpg',r=>r.fulfill({path:resolve(process.env.WALK_TEXTURE_DIR,basename(new URL(r.request().url()).pathname)),contentType:'image/jpeg'}).catch(()=>r.continue()))
 await page.addInitScript(()=>{localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',muted:true}));localStorage.setItem('ts:language:v1','en')})
 await page.route(/\/src\/game\.ts(\?|$)/,async r=>{
   const response=await r.fetch()
   await r.fulfill({response,body:(await response.text())+`
    const qaBegin=Game.prototype.begin
    Game.prototype.begin=function(){const game=this,tick=this.frame;this.frame=()=>{};qaBegin.call(this);
      Object.defineProperty(window,'__keyState',{configurable:true,get(){return {mode:game.sim.mode,phase:game.sim.phase,notch:game.sim.notch,sit:game.world.sitting,stage:game.stage,view:game.world.mode,side:game.sim.current.side,zone:game.world.walker?.positionName}}})
      {window.__stepQA=seconds=>{const raf=window.requestAnimationFrame,draw=game.world.render;try{window.requestAnimationFrame=()=>0;game.world.render=()=>{};for(let i=0;i<Math.ceil(30*seconds);i++)tick(game.last+1000/30)}finally{window.requestAnimationFrame=raf;game.world.render=draw}draw.call(game.world,performance.now())}}
    };`})
 })
 await page.goto('http://127.0.0.1:'+Number(process.env.PORT||5243)+'/?photo=0',{waitUntil:'domcontentloaded'})
 console.log('DOM loaded:',await page.title());
 await active('#card').waitFor({timeout:35000});console.log('Map is available')
 if(!process.argv.includes('--game-only'))for(const [lang,k] of [['ja','F1'],['en','Shift+Slash'],['zh-Hant','F1']]){
   await language(lang)
   await key(k)
   const dialog=active('#keyboard-shortcuts[open]')
   await dialog.waitFor()
   assert.equal(await page.locator('html').getAttribute('lang'),lang)
   assert.match(await dialog.innerText(),/キーボード操作|ショートカット|Shortcut|快捷鍵/i)
   await shot('keyboard-help-'+lang)
   await key('Escape');await dialog.waitFor({state:'hidden'})
   console.log('PASS locale help',lang,k)
 }
 if(!process.argv.includes('--help-only')){
 await language('en')
 await active('[data-do=search]').click()
 await boardTestStation(page,stationCase?'Z':'G',stationCase?0:8,1)
 await active('[data-do=ride]').click()
 await page.waitForFunction(()=>window.__keyState?.stage==='on',null,{timeout:180000})
 assert(await active('#view').evaluate(el=>el.getContext('webgl2')?.drawingBufferWidth>0))
 const snap=()=>page.evaluate(()=>window.__keyState)
 const locked=()=>page.evaluate(()=>document.pointerLockElement?.id==='view')
 async function grab(){
   const point=await active('#view').evaluate(el=>{
     const r=el.getBoundingClientRect()
     for(const y of [.52,.38,.62,.23,.73,.83])for(const x of [.72,.83,.64,.50,.40,.31,.17,.90]){
       const left=r.left+r.width*x,top=r.top+r.height*y
       if(document.elementFromPoint(left,top)===el)return [left,top]
     }
   })
   assert(point,'uncovered canvas point')
   await page.mouse.click(...point)
   await page.waitForFunction(()=>document.pointerLockElement?.id==='view',null,{timeout:5000})
 }

 if(!stationCase)await grab()
 if(stationCase){
   const out=(await snap()).side>0?'KeyD':'KeyA';console.log('before moving',await snap())
   await page.keyboard.down(out)
   await page.evaluate(()=>window.__stepQA(1.95))
   await page.keyboard.up(out)
   assert.equal((await snap()).zone,'platform',JSON.stringify(await snap()));console.log('Alighted at Shibuya')
   if(!(await locked()))await grab()
   await key('u')
   const stationDialog=active('dialog.access-options-dialog[open]')
   await stationDialog.waitFor()
   await page.waitForFunction(()=>!document.pointerLockElement)
   assert(await stationDialog.locator('select option').count()>1)
   await shot('keyboard-station-options-unlocked')
   await key('Escape')
   await stationDialog.waitFor({state:'hidden'})
   await page.waitForFunction(()=>document.pointerLockElement?.id==='view',null,{timeout:5000})
   await shot('keyboard-station-options-relocked')
   assert.deepEqual(errors,[])
   console.log('PASS Shibuya transfer and exit menu released on U, relocked on Escape')
 }else{
 let s=await snap()
 assert.equal(s.mode,'ride')
 for(const k of ['b','b','e','e']){
   await key(k);const n=await snap();assert.notEqual(n.sit,s.sit,k+' must toggle seating');assert.equal(n.notch,s.notch,k+' cannot alter driving notch');s=n
 }
 await key('b');await shot('keyboard-passenger-B-E-seat');await key('b')
 console.log('PASS ride B and E')
 if(!(await locked()))await grab()
 await key('Semicolon')
 await active('#hub').waitFor()
 await page.waitForFunction(()=>!document.pointerLockElement)
 await shot('keyboard-map-unlocked')
 await key('g')
 await active('#view').waitFor()
 await page.waitForFunction(()=>document.pointerLockElement?.id==='view',null,{timeout:5000})
 await shot('keyboard-map-relocked')
 console.log('PASS map releases/restores pointer lock via keyboard')
 await key('p')
 await active('#pause-layer').waitFor({timeout:5000})
 await page.waitForFunction(()=>!document.pointerLockElement,null,{timeout:5000})
 await key('p')
 await active('#pause-layer').waitFor({state:'hidden',timeout:5000})
 await page.waitForFunction(()=>document.pointerLockElement?.id==='view',null,{timeout:5000})
 await shot('keyboard-manual-pause-relocked')
 console.log('PASS P pause releases/restores pointer lock')

 await key('c')
 s=await snap();assert.equal(s.mode,'drive')
 if(s.phase==='open'){await key('Space');await page.evaluate(()=>window.__stepQA(4))}
 await page.waitForFunction(()=>['closed','driving'].includes(window.__keyState.phase),null,{timeout:10000})
 s=await snap()
 await key('b')
 const d=await snap()
 assert(d.notch===-9&&d.notch!==s.notch,'B must apply emergency when at starting dwell')
 assert.equal(d.sit,false)
 await key('e');assert.deepEqual(await snap(),d,'E cannot sit or release emergency in drive mode')
 await shot('keyboard-driver-B-emergency')
 assert.deepEqual(errors,[])
 console.log('PASS drive B emergency and E no-op')
 }
 }
}finally{await browser.close()}
