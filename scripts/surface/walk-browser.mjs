// Actual map → Ride → Game.key/frame → RailWorld/WebGL. Use deterministic frame time in software
// Chromium so slow shader compilation cannot consume the 5-second starting dwell before input.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import {basename,resolve} from 'node:path'
const oedo=process.argv.includes('--oedo')
const base='http://127.0.0.1:'+Number(process.env.PORT||5287)
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage','--in-process-gpu']})
try{
  const page=await browser.newPage({viewport:{width:640,height:400},locale:'en-US'}),errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('503'))console.log('console',m.text().slice(0,150))})
  // Optional constrained CI: only reduce inherited material JPEG resolution. No station/corridor
  // geometry, input, fare logic, street artwork or application JavaScript is replaced.
  if(process.env.STREET_TEST_TEXTURE_DIR)await page.route('**/materials/*.jpg',r=>r.fulfill({path:resolve(process.env.STREET_TEST_TEXTURE_DIR,basename(new URL(r.request().url()).pathname)),contentType:'image/jpeg'}))
  await page.route('**/api/live*',r=>r.fulfill({status:503,body:'{}'}))
  await page.addInitScript(()=>{localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',muted:true}));localStorage.setItem('ts:language:v1','en')})
  if(process.argv.includes('--flat-station'))await page.route(/\/src\/scene\/post\.ts(\?|$)/,async r=>{
    const response=await r.fetch(),body=await response.text()
    await r.fulfill({response,body:body+`
      const __flatMaterial=new T.MeshBasicMaterial({color:0x89a4b1})
      Film.prototype.prepare=async()=>{}
      Film.prototype.render=function(scene,camera){
        const previous=scene.overrideMaterial;scene.overrideMaterial=__flatMaterial
        try{this.renderer.setRenderTarget(null);this.renderer.render(scene,camera)} finally{scene.overrideMaterial=previous}
      }
    `})
  })
  await page.route(/\/src\/game\.ts(\?|$)/,async r=>{
    const resp=await r.fetch(),body=await resp.text()
    await r.fulfill({response:resp,body:body+`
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
  await page.goto(base+'/?photo=0',{waitUntil:'domcontentloaded'})
  const act=v=>page.locator('[data-do="'+v+'"]:visible').first().click()
  await page.waitForSelector('#card');await act('search');await page.locator('#query').fill('Kuramae')
  await page.locator(oedo?'[data-stop="E,11"]':'[data-stop="A,16"]').click();await act('ride')
  await page.waitForFunction(()=>window.__ride?.stage==='on',null,{timeout:180000})
  assert(await page.locator('#view').evaluate(el=>el.getContext('webgl2')?.drawingBufferWidth>0))
  console.log('Ride started at Kuramae',oedo?'E11':'A17')
  const snap=()=>page.evaluate(()=>{const {sim:s,world:k}=window.__ride,w=k.walker
    return {street:k.surface&&{distance:k.surface.walk.distance,length:k.surface.walk.length,start:k.surface.walk.start,atEnd:k.surface.walk.atEnd},streetState:k.streetState,mode:k.mode,phase:s.phase,side:s.current.side,elapsed:s.elapsed,rot:k.rot.x,seat:k.seat,station:k.footStation?.stop.code,zone:w?.positionName,d:w?.d,x:w?.x,paid:w?.paid,permit:w?.permit,notice:w?.notice,stair:w?.stair,gate:w?.top+4.6,top:w?.top,lat:w?.lateral,hub:w?.hub,visited:w?.publicTrail,branch:w?.top+8.2}})
  const tick=s=>page.evaluate(n=>window.__tick(n),s)
  const move=async(code,s)=>{await page.keyboard.down(code);await tick(s);await page.keyboard.up(code)}
  const capture=async(name)=>{if(process.env.CAPTURE_DIR){await mkdir(process.env.CAPTURE_DIR,{recursive:true});await page.locator('#view').screenshot({path:process.env.CAPTURE_DIR+'/'+name+'.png',timeout:90000})}}
  let w=await snap();await move(w.side>0?'KeyD':'KeyA',2);w=await snap();assert.equal(w.zone,'platform')
  async function go(d,x){let w=await snap()
    if(x!==undefined&&Math.abs(x-w.x)>.035)await move(x>w.x?'KeyD':'KeyA',Math.abs(x-w.x)/2.35)
    w=await snap();if(d!==undefined&&Math.abs(d-w.d)>.035)await move(d>w.d?'KeyW':'KeyS',Math.abs(d-w.d)/2.35)}
  await go(w.stair.d-1);await go(undefined,w.stair.x);await go(w.gate+.5)
  assert((await snap()).paid,'no street access before tap-out');await page.keyboard.press('KeyF');assert(!(await snap()).street)
  await page.keyboard.press('KeyE');await go(w.top+23)
  w=await snap();assert(!w.paid);assert.equal(w.zone,'exit-top');await page.waitForFunction(()=>window.__ride.world.streetState==='ready')
  await page.keyboard.press('KeyF');await tick(.1);w=await snap();assert.equal(w.street.start,oedo?'A6':'A4')
  console.log('Street loaded from gate/landing:',w.street.start)
  await capture(oedo?'A6-start':'A4-start')
  await move('KeyW',40);w=await snap();assert(w.street.distance>85&&w.street.distance<100)
  await page.keyboard.press('KeyE');await page.keyboard.press('KeyF');assert(!((await snap()).paid));assert((await snap()).street)
  await capture('street-mid');await move('KeyW',85);w=await snap();assert(w.street.atEnd)
  assert(await page.locator('#foot-directions').textContent().then(t=>t.includes('No onward platform connection')))
  await capture('other-exit');await page.keyboard.press('KeyF');assert((await snap()).street,'cannot teleport at destination')
  await move('KeyS',114);w=await snap();assert.equal(w.street.distance,0);await page.keyboard.press('KeyF');assert(!(await snap()).street)
  await go(w.gate-.9);assert(!(await snap()).paid);await page.keyboard.press('KeyE');await go(w.stair.d-1.2)
  assert.equal((await snap()).zone,'platform');assert((await snap()).paid);assert.deepEqual(errors,[])
  console.log('PASS',oedo?'A6 → A4 → A6':'A4 → A6 → A4','~260 m each way: real Ride/WASD, paid gate denial/tap, road start, middle, terminal, cannot warp, reverse, retap to original platform.')
}finally{await browser.close()}
