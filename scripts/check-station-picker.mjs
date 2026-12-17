// Against npm run dev: PORT=5287 CHROME=/path/to/chromium node scripts/check-station-picker.mjs
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const base='http://127.0.0.1:'+(process.env.PORT||5287)
const browser=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME}:{})
try{
 for(const [width,height,lang] of [[1280,820,'en'],[390,844,'ja']]){
  const page=await browser.newPage({viewport:{width,height},locale:lang,isMobile:width<500,hasTouch:width<500,reducedMotion:'reduce'})
  const errors=[];page.on('pageerror',e=>errors.push(e.message))
  // Observe actual text rasterisation, not just the HTML accessible name. Record
  // pixel changes of both rows only during an explicitly requested test frame.
  await page.addInitScript(()=>{
    const original=CanvasRenderingContext2D.prototype.fillText
    let previous=''
    CanvasRenderingContext2D.prototype.fillText=function(text,x,y,...rest){
      const recording=window.captureNumbers&&['base-map','markers'].includes(this.canvas.id)&&/^(?:[A-Z]{2}|[0-9]{2})$/.test(text)
      if(!recording)return original.call(this,text,x,y,...rest)
      const m=this.getTransform(),p=new DOMPoint(x,y).matrixTransform(m),lx=Math.floor(p.x)-22,ly=Math.floor(p.y)-11
      const before=this.getImageData(lx,ly,44,22).data
      original.call(this,text,x,y,...rest)
      const after=this.getImageData(lx,ly,44,22).data
      let changed=0;for(let i=0;i<before.length;i+=4)if(before[i]!==after[i]||before[i+1]!==after[i+1]||before[i+2]!==after[i+2])changed++
      if(/^[A-Z]/.test(text))previous=changed>=4?text:''
      else if(previous&&changed>=4)window.drawnNumberPairs.add(this.canvas.id+':'+previous+text)
    }
    window.drawnNumberPairs=new Set()
  })
  // Public tiles are decorative for this check; avoid depending on a third-party tile
  // server. The actual interactive station/track canvas and font assets remain local.
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/,r=>r.abort())
  await page.route('**/api/live',r=>r.fulfill({status:503,body:'offline'}))
  await page.goto(base+'/?lang='+lang,{waitUntil:'domcontentloaded'});await page.locator('#choose-line').waitFor()
  const loc=s=>page.locator(s),click=async s=>{const el=loc(s).first();if(width<500)await el.tap();else await el.click()}
  const search=async value=>{await click('#search');await loc('#query').fill(value)}
  const select=async (r,d)=>click('[data-board-route="'+r+'"][data-board-dir="'+d+'"][data-board-service="local"]')
  await search('水天宮前');assert.equal(await loc('#matches [data-board-stop]').count(),1)
  await click('[data-board-stop]');assert.equal(await loc('[data-board-line]').count(),1)
  assert.equal(await loc('[data-board-line]').getAttribute('data-board-line'),'Z')
  assert.ok(await loc('[data-walk="exit-gates"]').count()>0)
  await click('[data-board-line="Z"]');assert.equal(await loc('[data-board-route]').count(),4)
  assert.equal(await loc('[data-board-route="ZD"]').count(),2)
  assert.match(await loc('[data-board-route="ZD"][data-board-dir="-1"]').innerText(),lang==='en'?/rinkan/i:/中央林間/)
  assert.doesNotMatch(await loc('#modal').innerText(),/Suitengu-Denen Through|水天宮・田園直通/)
  await select('ZD',-1);assert.equal(await loc('#choose-line strong').innerText(),lang==='en'?'Suitengu Line':'水天宮線')
  assert.match(await loc('[data-do="directions"].choose').innerText(),lang==='en'?/rinkan/i:/中央林間/)
  assert.match(await loc('.art-label strong').innerText(),/2020/)
  await click('[data-do="formation"]');assert.equal(await loc('[data-stock]').count(),2)
  await click('[data-stock="Z"]');assert.match(await loc('.art-label strong').innerText(),/18000/)
  assert.match(await loc('[data-do="directions"].choose').innerText(),lang==='en'?/rinkan/i:/中央林間/)
  if(width>500){
    // Instantiate the same Three.js vehicle constructor used by RailWorld. A different
    // formation must change actual car meshes, not the through line or the summary only.
    const samples=await page.evaluate(async()=>{
      const {makeTrain}=await import('/src/train/index.ts')
      return ['Z','DT'].map(code=>{
        const a=makeTrain('ZD','中央林間','21S',[],{lowDetail:true},code)
        const out=[a.cars.length,a.cars[0].name,a.width];a.dispose();return out
      })
    })
    assert.deepEqual(samples,[[10,'18000 / 1',2.78],[10,'2020 / 1',2.8]])
  }
  await click('#selected-marker button');await click('[data-board-line="Z"]');await select('Z',1)
  assert.match(await loc('#choose-line').innerText(),lang==='en'?/Suitengu Line/:/水天宮線/)
  await search('九段下');assert.equal(await loc('#matches [data-board-stop]').count(),1)
  await click('[data-board-stop]');assert.equal(await loc('[data-board-line]').count(),3)
  assert.notEqual(await loc('[data-board-line="S"] small').innerText(),await loc('[data-board-line="Z"] small').innerText())
  await click('[data-board-line="S"]');await select('S',1)
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  const p=await loc('#selected-marker').evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y}})
  assert.equal(await page.evaluate(p=>document.elementFromPoint(p.x,p.y)?.id,p),'markers')
  if(width<500)await page.touchscreen.tap(p.x,p.y);else await page.mouse.click(p.x,p.y)
  await loc('[data-board-line]').first().waitFor()
  assert.equal(await loc('[data-board-line]').count(),3,await loc('#dialog-title').innerText()+' '+JSON.stringify(p))
  await click('[data-board-line="T"]');await select('T',-1);assert.match(await loc('#choose-line').innerText(),lang==='en'?/Fukagawa/:/深川/)
  await search('三越前');assert.equal(await loc('#matches [data-board-stop]').count(),2)
  await click('[data-board-stop]');assert.ok(await loc('[data-walk="exit-gates"]').count()>0);await page.keyboard.press('Escape')
  await search('有楽町');await click('[data-board-stop^="Y,"]')
  const publicWalk=loc('[data-walk="public-passage"]').filter({hasText:lang==='en'?'Tokyo':'東京'}).first()
  assert.ok(await publicWalk.isVisible());await publicWalk.click();assert.match(await loc('#dialog-title').innerText(),lang==='en'?/Tokyo/:/東京/)
  await page.keyboard.press('Escape')
  await search('水天宮前');await click('[data-board-stop]');await click('[data-board-line="Z"]');await select('ZD',1)
  await click('[data-do="layers"]');await click('[data-toggle="solo"]');await click('[data-do="layers"]');await click('#selected-marker button');await click('[data-board-line="Z"]')
  assert.equal(await loc('[data-board-route="Z"]').count(),0);assert.equal(await loc('[data-board-route="ZD"]').count(),2)
  await page.keyboard.press('Escape');await click('#choose-line');await click('[data-family="Z"]');assert.equal(await loc('[data-line-mode]').count(),2)
  await click('[data-line-mode="Z"]')
  await click('[data-do="layers"]');await click('[data-toggle="solo"]');await click('[data-do="layers"]')
  await search('九段下');await click('[data-board-stop]');await click('[data-board-line="T"]')
  const across=loc('[data-board-route="TB"][data-board-dir="1"]')
  assert.match(await across.innerText(),lang==='en'?/Tsudanuma/:/津田沼/)
  assert.equal((await across.locator('[data-through-chain]').innerText()).split(' → ').length,3)
  await select('TB',1);assert.equal(await loc('#choose-line strong').innerText(),lang==='en'?'Fukagawa Line':'深川線')
  await search('東陽町');await click('[data-board-stop]');await click('[data-board-line="T"]')
  assert.match(await loc('[data-board-route="T"][data-board-dir="1"][data-board-service="local"]').innerText(),lang==='en'?/Minami-sunamachi/i:/南砂町/)
  assert.match(await loc('[data-board-route="T"][data-board-dir="1"][data-board-service="rapid"]').innerText(),lang==='en'?/Urayasu/i:/浦安/)
  await click('[data-board-route="T"][data-board-dir="1"][data-board-service="rapid"]')
  assert.match(await loc('[data-do="pattern"] b').innerText(),lang==='en'?/rapid/i:/快速/)
  await search('雑司が谷');await click('[data-board-stop]');await click('[data-board-line="F"]')
  await select('F',1);await page.evaluate(()=>window.captureNumbers=true)
  await page.waitForFunction(()=>window.drawnNumberPairs.has('markers:MJ10'),null,{timeout:8000})
  await page.evaluate(()=>{window.captureNumbers=false;window.drawnNumberPairs.clear()})
  await search('九段下');await click('[data-board-stop]')
  for(const [l,code] of [['T','FK07'],['Z','ST06'],['S','YS05']])assert.equal(await loc('[data-board-line="'+l+'"] .badge').getAttribute('aria-label'),code)
  await click('[data-board-line="T"]');await select('T',1)
  await page.evaluate(()=>window.captureNumbers=true);await click('[data-do="in"]');await click('[data-do="in"]')
  await page.waitForFunction(()=>['FK07','ST06','YS05'].every(v=>window.drawnNumberPairs.has('base-map:'+v)),null,{timeout:8000})
  await page.evaluate(()=>window.captureNumbers=false)
  if(process.env.PICKER_PROOF)await page.screenshot({path:process.env.PICKER_PROOF+'-'+width+'.png'})
  assert.deepEqual(errors,[])
  console.log(width+'×'+height+' '+lang+': local/through endpoints, route filter, clustered map click, switch operator, out-of-gate links, MJ10 pixels and three numbered interchange badges, rapid skipping three stops, and mesh-backed formation selection passed')
  await page.close()
 }
}finally{await browser.close()}
