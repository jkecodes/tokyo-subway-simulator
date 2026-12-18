// Start npm run dev. Use CHROME=/usr/bin/chromium when not using bundled Chromium.
// PA_TEST_NO_SCENE=1 skips scenery *only* on constrained software GPUs; Game, the
// route picker, Simulation, actual audio scheduling, Web Speech API and HUD still run.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const base='http://127.0.0.1:'+Number(process.env.PORT||5287)
const lightweight=process.env.PA_TEST_NO_SCENE==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:[
  '--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader','--autoplay-policy=no-user-gesture-required'
]})
try{
  const page=await browser.newPage({viewport:{width:800,height:600},locale:'en-US',serviceWorkers:'block'})
  page.setDefaultTimeout(60000)
  await page.route('**/api/live',r=>r.fulfill({status:503,body:'offline'}))
  await page.route('https://**',r=>r.abort())
  await page.route(/\/src\/game\.ts(\?|$)/,async r=>{
    const resp=await r.fetch()
    await r.fulfill({response:resp,body:(await resp.text())+`
const beginForPA=Game.prototype.begin
Game.prototype.begin=function(){this.frame=()=>{};beginForPA.call(this);window.paRide=this}
`})
  })
  if(lightweight)await page.route(/\/src\/scene\/world\.ts(\?|$)/,async r=>{
    await r.fulfill({contentType:'text/javascript',body:`export class RailWorld {
      constructor(_c,_s,_n,mode){this.mode=mode;this.listenerCar=0;this.car=0;this.facilities={}} get onPlatform(){return this.mode==='platform'}
      async open(){} releasePov(){} render(){} dispose(){} resize(){} refreshLanguage(){} updateSettings(){}
    }`})
  })
  const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error('page:',e.message)})
  if(process.env.PA_DEBUG){page.on('console',m=>console.log('console:',m.type(),m.text()));page.on('requestfailed',r=>console.log('failed:',r.url(),r.failure()?.errorText));page.on('response',r=>{if(r.status()>=400)console.log('http:',r.status(),r.url())})}
  await page.addInitScript(()=>{
    localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',muted:false,volume:.6}))
    window.paLog={speech:[],tones:0,ended:0}
    const speak=SpeechSynthesis.prototype.speak
    SpeechSynthesis.prototype.speak=function(u){window.paLog.speech.push([u.lang,u.text,u.volume]);return speak.call(this,u)}
    const start=OscillatorNode.prototype.start
    OscillatorNode.prototype.start=function(...a){window.paLog.tones++;this.addEventListener('ended',()=>window.paLog.ended++);return start.apply(this,a)}
  })
  await page.goto(base+'/?lang=en',{waitUntil:'domcontentloaded'})
  console.log('Opened network map');await page.locator('[data-do=ride]:visible').first().click();console.log('Boarding selected')
  await page.waitForFunction(()=>!!window.paRide,undefined,{timeout:125000})
  console.log('Game ready');const state=()=>page.evaluate(()=>structuredClone(window.paLog))
  const advance=event=>page.evaluate(event=>{
    const s=window.paRide.sim,old=s.events;let k=0
    s.events=n=>{if(n===event)k++;old(n)}
    try{for(let i=0;i<7200&&!k;i++)s.step(.1)}finally{s.events=old}
    return k
  },event)
  assert.equal(await advance('depart'),1)
  const first=await state();assert.equal(first.tones,1);assert.equal(first.speech.length,2)
  assert.ok(first.speech.every(u=>Math.abs(u[2]-.6)<1e-5));assert.match(first.speech[1][1],/The next station is Kyobashi/)
  assert.match(await page.locator('.pa-caption').innerText(),/Kyobashi/)
  await page.evaluate(()=>window.paRide.sim.events('depart'))
  assert.equal((await state()).tones,1)
  await page.waitForFunction(()=>window.paLog.ended===1)
  await page.locator('#heads-up [data-do=sound],#heads-up [data-act=sound]').first().evaluate(el=>el.click())
  assert.equal(await advance('approach'),1)
  assert.equal((await state()).speech.length,2);assert.equal((await state()).tones,1)
  assert.match(await page.locator('.pa-caption').innerText(),/arriving at Kyobashi/)
  await page.keyboard.press('h');assert.ok(await page.locator('.pa-caption').isHidden())
  await page.keyboard.press('h');assert.ok(await page.locator('.pa-caption').isVisible())
  await page.keyboard.press('p');assert.equal(await page.locator('.pa-caption').count(),0)
  await page.keyboard.press('p')
  await page.locator('#heads-up [data-do=sound],#heads-up [data-act=sound]').first().evaluate(el=>el.click())
  assert.equal(await advance('depart'),1)
  // The game port alone can run in JA/EN; setting the standard document lang
  // exercises the same renderer contract as the zh-Hant shell branch.
  await page.evaluate(()=>document.documentElement.lang='zh-Hant')
  assert.equal(await advance('approach'),1)
  assert.match(await page.locator('.pa-caption').innerText(),/即將抵達日本橋.*轉乘.*日本橋線/)
  const zh=await state();assert.equal(zh.speech.at(-1)[0],'zh-TW')
  await page.evaluate(()=>{window.paRide.world.mode='platform';window.paRide.playAudio()})
  assert.equal(await advance('depart'),1);assert.equal(await page.locator('.pa-caption').count(),0)
  assert.equal((await state()).speech.length,zh.speech.length)
  // A real schedule runs on the browser audio thread, not just a call-count assertion.
  const energies=await page.evaluate(async()=>{
    const {attentionCue}=await import('/src/pa/passenger-pa.ts')
    const off=new OfflineAudioContext(1,24000,48000)
    const facade={state:'running',currentTime:0,destination:off.destination,
      createGain:()=>off.createGain(),createOscillator:()=>off.createOscillator()}
    attentionCue(facade,.6)
    const x=(await off.startRendering()).getChannelData(0)
    const peak=(a,b)=>x.slice(a,b).reduce((m,v)=>Math.max(m,Math.abs(v)),0)
    return [peak(0,5400),peak(6200,6750),peak(7000,12000),peak(15000,23500)]
  })
  assert.ok(energies[0]>.035&&energies[1]===0&&energies[2]>.035&&energies[3]===0,JSON.stringify(energies))
  assert.deepEqual(errors,[])
  console.log('Player ride PA: native TTS submitted JA/EN, next call, dedup, volume/mute, caption/HUD/pause and two PCM cue pulses verified.',JSON.stringify({lightweight,energies,voices:await page.evaluate(()=>speechSynthesis.getVoices().length)}))
}finally{await browser.close()}
