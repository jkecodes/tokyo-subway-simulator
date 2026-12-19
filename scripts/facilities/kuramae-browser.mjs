import {boardTestStation} from '../board-test-station.mjs'
// Actual map → Ride → Game.key/frame → RailWorld/WebGL. Use deterministic frame time in software
// Chromium so slow shader compilation cannot consume the 5-second starting dwell before input.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {basename,resolve} from 'node:path'
import {mkdir} from 'node:fs/promises'
const base='http://127.0.0.1:'+Number(process.env.PORT||5287)
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage','--renderer-process-limit=2','--js-flags=--max-old-space-size=640']})
try{
  const page=await browser.newPage({viewport:{width:520,height:400},locale:'en-US'}),errors=[]
  page.setDefaultTimeout(90000)
  page.on('requestfailed',r=>{if(r.url().includes('127.0.0.1')&&r.failure()?.errorText!=='net::ERR_ABORTED')console.log('request failed',r.url(),r.failure()?.errorText)})
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('503'))console.log('console',m.text().slice(0,150))})
  if(process.env.FACILITY_TEST_TEXTURE_DIR)await page.route('**/materials/*.jpg',r=>r.fulfill({path:resolve(process.env.FACILITY_TEST_TEXTURE_DIR,basename(new URL(r.request().url()).pathname)),contentType:'image/jpeg'}))
  if(process.argv.includes('--flat-station'))await page.route(/\/src\/scene\/post\.ts(\?|$)/,async r=>{
    const response=await r.fetch(),body=await response.text()
    await r.fulfill({response,body:body+`
      const flat=new T.MeshBasicMaterial({color:0x89a4b1});Film.prototype.prepare=async()=>{};
      Film.prototype.render=function(scene,camera){const prev=scene.overrideMaterial;scene.overrideMaterial=flat;try{this.renderer.setRenderTarget(null);this.renderer.render(scene,camera)}finally{scene.overrideMaterial=prev}}`})
  })
  await page.route('**/api/live*',r=>r.fulfill({status:503,body:'{}'}))
  await page.addInitScript(()=>{localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',muted:true}));localStorage.setItem('ts:language:v1','en')})
  await page.route(/\/src\/game\.ts(\?|$)/,async r=>{
    const resp=await r.fetch(),body=await resp.text()
    await r.fulfill({response:resp,body:body+`
    const __open=Game.prototype.open
    Game.prototype.open=async function(){try{return await __open.call(this)}catch(e){console.error('Ride open failed',e);throw e}}
    const __originalBegin=Game.prototype.begin
    Game.prototype.begin=function(){
      window.__ride=this;const tick=this.frame,game=this
      this.frame=()=>{} // tester owns frame cadence, not game state
      __originalBegin.call(this)
      window.__tick=(seconds)=>{
        const draw=game.world.render, raf=window.requestAnimationFrame;
        try{
          window.requestAnimationFrame=()=>0;game.world.render=()=>{}
          for(let i=0;i<Math.ceil(seconds*30);i++)tick(game.last+1000/30)
        } finally{game.world.render=draw;window.requestAnimationFrame=raf}
        draw.call(game.world,performance.now())
      }
    };`})
  })
  // Optional low-memory CI mode: no rail-world shaders/probes. Production route, train,
  // station geometry, fare logic, game keys and the WHOLE facility renderer remain real.
  if(process.argv.includes('--facility-render-only')){
    await page.route(/\/src\/scene\/post\.ts(\?|$)/,async r=>{
      const resp=await r.fetch();await r.fulfill({response:resp,body:(await resp.text())+'\nFilm.prototype.prepare=async()=>{};Film.prototype.render=()=>{};'})
    })
    await page.route(/\/src\/scene\/world\.ts(\?|$)/,async r=>{
      const resp=await r.fetch();await r.fulfill({response:resp,body:(await resp.text())+'\nconst realDraw=RailWorld.prototype.render;RailWorld.prototype.render=function(now){if(this.facilities.active)realDraw.call(this,now)}'})
    })
  }
  await page.goto(base+'/?photo=0',{waitUntil:'domcontentloaded'})
  const act=v=>page.locator('[data-do="'+v+'"]:visible').first().click()
  await page.waitForSelector('#card');console.log('map ready');await act('search');await page.locator('#query').fill('Kuramae')
  await boardTestStation(page,'E',11);await act('ride');console.log('selected ride at E11')
  const stageLog=setInterval(()=>page.evaluate(()=>[document.querySelector('#loading-message')?.textContent,document.querySelector('dialog[open]')?.innerText?.slice(0,150)]).then(v=>console.log('loading',v)).catch(()=>{}),4000)
  try{await page.waitForFunction(()=>window.__ride?.stage==='on',null,{timeout:120000})}finally{clearInterval(stageLog)}
  assert(await page.locator('#view').evaluate(el=>el.getContext('webgl2')?.drawingBufferWidth>0))
  const snap=()=>page.evaluate(()=>{const {world:k}=window.__ride,w=k.walker,v=k.facilities.active
    return {mode:k.mode,side:k.sim.current.side,phase:k.sim.phase,zone:w?.positionName,d:w?.d,x:w?.x,paid:w?.paid,permit:w?.permit,stair:w?.stair,top:w?.top,s:v?.s,px:v?.x,floor:v?.floor,car:v?.car,door:v?.door,ride:v?.phase,level:v?.level,kind:v?.id,aboard:v?.aboard,end:v?.endpoint}})
  const tick=s=>page.evaluate(n=>window.__tick(n),s)
  const move=async(code,s)=>{await page.keyboard.down(code);await tick(s);await page.keyboard.up(code)}
  const press=async key=>{await page.keyboard.press(key);await tick(.12)}
  const go=async(d,x)=>{let w=await snap()
    if(x!==undefined&&Math.abs(x-w.x)>.035)await move(x>w.x?'KeyD':'KeyA',Math.abs(x-w.x)/2.35)
    w=await snap();if(d!==undefined&&Math.abs(d-w.d)>.035)await move(d>w.d?'KeyW':'KeyS',Math.abs(d-w.d)/2.35)
  }
  const capture=async name=>{if(process.env.CAPTURE_DIR){await mkdir(process.env.CAPTURE_DIR,{recursive:true});await page.locator('#view').screenshot({path:process.env.CAPTURE_DIR+'/'+name+'.png',timeout:90000})}}
  let w=await snap();const out=w.side>0?'KeyD':'KeyA',back=w.side>0?'KeyA':'KeyD'
  await move(back,.6);assert.equal((await snap()).mode,'passenger','wrong-side train door stays solid')
  await move(out,1.9);assert.equal((await snap()).zone,'platform')
  await move(back,.5);assert.equal((await snap()).mode,'passenger','open doorway allows ordinary reboarding')
  await move(out,1.2);w=await snap();assert.equal(w.zone,'platform')
  await go(w.stair.d-1.3);await go(undefined,w.stair.x)
  await press('KeyI');assert(!(await snap()).kind,'paid platform cannot enter unpaid escalator')
  await press('KeyO');w=await snap();console.log('platform lift entry',w.kind);assert.equal(w.kind,'platform-lift')
  // Doors block the empty shaft even when the input spans several metres.
  await move('KeyW',1);assert(!(await snap()).aboard)
  const rideLift=async(up,seconds=8)=>{
    let v=await snap()
    if(v.ride==='shut'){await press('KeyO');await tick(seconds);v=await snap()}
    assert.equal(v.ride,'open');await move('KeyW',1.6);assert((await snap()).aboard)
    await press('KeyO');await tick(1.4);let mid=await snap();assert.equal(mid.ride,'moving');assert(mid.car>0&&mid.car<1)
    await move('KeyS',1);assert((await snap()).aboard,'moving car remains enclosed')
    await tick(seconds);mid=await snap();assert.equal(mid.ride,'open');assert.equal(mid.floor,up?1:0)
    await move('KeyS',1.8);assert(!(await snap()).aboard)
  }
  await rideLift(true);await capture('B1-paid-lift');await press('KeyO')
  w=await snap();assert.equal(w.zone,'paid-concourse');await go(w.top+8);assert((await snap()).paid)
  await press('KeyI');assert(!(await snap()).kind);await press('KeyX');await go(w.top+10)
  assert(!(await snap()).paid);await press('KeyO');assert.equal((await snap()).kind,'A5-lift')
  await rideLift(true);await capture('A5-street');await press('KeyO');assert.equal((await snap()).kind,'A5-lift','A5 must not link into A6')
  await rideLift(false);await press('KeyO');assert.equal((await snap()).zone,'unpaid-concourse')
  await press('KeyI');assert.equal((await snap()).kind,'A6-escalators')
  await move('KeyW',.8);const low=(await snap()).level;await tick(10);w=await snap()
  assert(w.level>low&&w.level===1.7,'untouched controls ride the first belt')
  await capture('A6-mid-landing');await move('KeyW',.45);await move('KeyD',.85);await move('KeyW',1.2)
  await tick(10);await move('KeyW',.8);assert.equal((await snap()).end,1);await press('KeyO')
  w=await snap();assert.equal(w.zone,'exit-top');assert(!w.paid)
  // Return from A6 using fixed stairs beside both verified ascending lanes.
  await press('KeyI');await move('KeyS',3.15);await move('KeyD',1);await move('KeyS',4);assert.equal((await snap()).end,0)
  await press('KeyO');w=await snap();await go(w.top+2);assert(!((await snap()).paid),'entry gate also denies untapped crossing')
  await press('KeyX');await go(w.top+2);assert((await snap()).paid)
  await press('KeyO');await rideLift(false);await press('KeyO');assert.equal((await snap()).zone,'platform')
  w=await snap();await go(w.top+2);assert.equal((await snap()).zone,'paid-concourse','original platform stair remains walkable')
  await go(w.stair.d-1.1);assert.equal((await snap()).zone,'platform');assert.equal((await snap()).phase,'driving')
  assert.deepEqual(errors,[]);console.log('PASS: Kuramae E11 B3 to paid B1 and back; IC denial and tap both ways; A5 B1/1F round trip, protected doors, separate A5 landing; both ascending A6 belts and two fixed stairs back; actual WebGL renders.')
}finally{await browser.close()}
