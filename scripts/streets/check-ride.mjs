// End-to-end coverage check: navigate the real station picker and ride, then
// compare actual window-camera framebuffer with/without sourced meshes.
// No fabricated geometry/camera pose. Staging the distance skips waiting for
// the timetable and between-station travel; normal ride setup remains intact.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import {existsSync} from 'node:fs'
import {join,basename} from 'node:path'
import {boardTestStation} from '../board-test-station.mjs'

const url=process.env.BASE_URL||'http://127.0.0.1:'+(process.env.PORT||5398)
const cases=process.env.CASES?JSON.parse(process.env.CASES):[
  {code:'DT',stop:7,distance:10300},
  {code:'SG',stop:4,distance:1800}
]
const oldNear=JSON.parse(gunzipSync(await readFile(new URL('../../public/data/buildings.bin',import.meta.url))))
const oldFar=JSON.parse(gunzipSync(await readFile(new URL('../../public/data/sky.bin',import.meta.url))))
const b=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
 for(const sample of cases){
  const page=await b.newPage({viewport:{width:540,height:360},deviceScaleFactor:1})
  page.setDefaultTimeout(180000)
  const errors=[],requests=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(r.url().includes('/data/streets/')&&!r.ok())requests.push([r.status(),r.url()])})
  page.on('crash',()=>console.error('Browser tab crashed',sample.code))
  await page.route('https://**',r=>r.abort())
  await page.route('**/api/live',r=>r.fulfill({status:503,body:'offline'}))
  if(process.env.LOW_TEXTURE_DIR)await page.route('**/materials/**',r=>{
    const p=join(process.env.LOW_TEXTURE_DIR,basename(new URL(r.request().url()).pathname))
    return existsSync(p)?r.fulfill({path:p}):r.continue()
  })
  await page.addInitScript(()=>localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',muted:true,light:'day',shake:false,povBlur:false})))
  await page.goto(url+'/?photo=0',{waitUntil:'domcontentloaded'})
  await page.waitForSelector('#card')
  await page.evaluate(sample=>{
    window.streetSample=sample
  },sample)
  await page.evaluate(async()=>{
    const {RailWorld}=await import('/src/scene/world.ts')
    const s=window.streetSample
    const open=RailWorld.prototype.open
    RailWorld.prototype.open=function(...args){
      const st=this.course.stations.find(st=>st.stop===this.course.line.stops[s.stop]||st.i===s.stop)
        ?? this.course.stations[this.course.travelIndex(s.stop)]
      this.sim.position=s.distance??st.d+(s.offset??0)
      this.sim.phase='driving';this.sim.speed=0;this.sim.doors=0
      // Real ride setup, staged in outdoor track away from station roofs.
      assertOutdoor(this.course,this.sim.position)
      return open.apply(this,args)
    }
    function assertOutdoor(c,d){if(c.tunnel(d))throw Error('QA distance must be outside the tunnel')}
    // Hold the QA chainage/time; the engine still draws the real ride scene.
    RailWorld.prototype.stepService=function(){}
    const render=RailWorld.prototype.render
    RailWorld.prototype.render=function(...args){
      if(!this.loaded)return render.apply(this,args)
      // Keep software WebGL from continuously drawing/blurring during
      // asynchronous tile arrival and the pixel comparison.
      if(!window.streetWorld){window.streetWorld=this;window.streetRender=render;return render.apply(this,args)}
    }
  })
  await page.locator('[data-do="search"]:visible').first().click()
  await boardTestStation(page,sample.code,sample.stop,sample.dir??1)
  await page.locator('[data-do="ride"]:visible').first().click()
  console.log('Boarding',sample)
  await page.waitForFunction(()=>!!window.streetWorld,null,{timeout:180000})
  // Use the player's ordinary Window view; never transplant its camera.
  if(await page.locator('#pause-layer').isVisible())await page.keyboard.press('p')
  await page.locator('[data-view="window"]').click()
  await page.waitForFunction(()=>window.streetWorld?.mode==='window')
  await page.waitForFunction(()=>{
    const w=window.streetWorld
    let road=false,building=false
    w.scene.traverse(o=>{if(o.name.startsWith('Surveyed streets')) road=true;if(o.name.startsWith('Surveyed buildings')) building=true})
    // Let the real world update process arriving tiles, without replacing data.
    const stream=w.corridorStreet
    // Drain the bounded tile queue to avoid A/B comparing partial scenery.
    stream?.update(w.sim.position,'low',w.day)
    const complete=stream?.wanted.size>0&&[...stream.wanted].every(k=>stream.sectors.has(k)||stream.failed.has(k))
    return road&&building&&complete
  },null,{timeout:90000,polling:400})
  const record=await page.evaluate(()=>{
    const w=window.streetWorld,c=w.course,rr=w.renderer,ctx=rr.getContext(),d=w.sim.position
    // Freeze the rendered scene between each image. All comparisons use the
    // same eye position, same geometry, shadows, light and simulated time.
    const lists=[[],[]]
    w.scene.traverse(o=>{if(o.name.startsWith('Surveyed streets'))lists[0].push(o);if(o.name.startsWith('Surveyed buildings'))lists[1].push(o)})
    const stats=lists.map(items=>({objects:items.length,vertices:items.reduce((sum,o)=>{let n=0;o.traverse(child=>n+=child.geometry?.attributes?.position?.count??0);return sum+n},0)}))
    const visible=items=>items.filter(o=>o.visible)
    const {drawingBufferWidth:width,drawingBufferHeight:height}=ctx
    const render=()=>{
      w.film.render(w.scene,w.camera)
      const p=new Uint8Array(width*height*4)
      ctx.readPixels(0,0,width,height,ctx.RGBA,ctx.UNSIGNED_BYTE,p)
      return {pixels:p,screenshot:rr.domElement.toDataURL()}
    }
    const changed=(a,b)=>{let t=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>21)t++;return t}
    const samples=[]
    // Default camera first, then normal opposite-side window angle. Both
    // are the built-in window viewpoint calculated by RailWorld.locate.
    for(const side of [w.aimSide,-w.aimSide]){
      w.aimSide=side
      window.streetRender.call(w)
      const full=render()
      const diffs=[]
      for(const l of lists){
        const v=visible(l)
        v.forEach(o=>o.visible=false)
        const off=render()
        v.forEach(o=>o.visible=true)
        diffs.push(changed(full.pixels,off.pixels))
      }
      samples.push({side,diffs,screenshot:full.screenshot,eye:w.camera.position.toArray()})
    }
    const p=c.frame(d)
    return {code:c.line.code,mode:w.mode,d,eyeDistance:w.eyeDistance,point:[p.x,p.z],outside:!c.tunnel(w.eyeDistance),stats,samples,width,height}
  })
  const [x,z]=record.point,i=Math.floor(x/176),j=Math.floor(z/176)
  const previousNear=oldNear.filter(([x,z])=>Math.abs(Math.floor(x/176)-i)<=3&&Math.abs(Math.floor(z/176)-j)<=3).length
  const previousFar=oldFar.filter(([u,v])=>(x-u)**2+(z-v)**2<=2480**2).length
  console.log(JSON.stringify({...record,previousNear,previousFar,samples:record.samples.map(({screenshot,...s})=>s),requests,errors},null,2))
  assert.equal(record.code,sample.code)
  assert.equal(record.mode,'window')
  assert.ok(record.outside,'window eye still in tunnel')
  assert.ok(record.stats.every(s=>s.vertices>0),'street or building meshes empty')
  assert.ok(record.samples.some(s=>s.diffs[0]>=35),'no road pixels visible from either window')
  assert.ok(record.samples.some(s=>s.diffs[1]>=35),'no building pixels visible from either window')
  if(process.env.EVIDENCE){await mkdir(process.env.EVIDENCE,{recursive:true});for(const s of record.samples)await writeFile(join(process.env.EVIDENCE,sample.code+'-window-'+s.side+'.png'),Buffer.from(s.screenshot.split(',')[1],'base64'))}
  assert.deepEqual(requests,[])
  assert.deepEqual(errors,[])
  await page.close()
 }
}finally{await b.close()}
