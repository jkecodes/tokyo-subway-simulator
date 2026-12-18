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
  // This game automatically pauses backgrounded or GPU-stalled tabs. Exercise
  // the ordinary Resume and view controls atomically to avoid an intervening
  // focus/pause event intercepting a click in software-rendered test sessions.
  const chooseView=async view=>{
   await page.bringToFront()
   await page.evaluate(v=>{
    const layer=document.querySelector('#pause-layer')
    if(layer&&!layer.hidden){const resume=layer.querySelector('[data-act="resume"]');if(!resume)throw Error('Cannot resume completed ride');resume.click()}
    const btn=document.querySelector('[data-view="'+v+'"]');if(!btn)throw Error('Missing view '+v);btn.click()
   },view)
   await page.waitForFunction(v=>window.streetWorld?.mode===v,view)
  }
  const errors=[],requests=[]
  if(process.env.FACADE_COMPARE)page.on('console',m=>{if(/GL_INVALID|shader error|VALIDATE_STATUS/i.test(m.text())){console.error(m.text());errors.push(m.text())}})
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
  await chooseView('window')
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
  if(process.env.FACADE_COMPARE){
   try{await (await import('./face-probe.mjs')).compareFacades(page,chooseView,sample)}
   catch(error){
    // A diagnostic of the visible UI is useful even if we never reached a
    // valid nighttime frame. Label it as a failure; never count it as a pass.
    if(process.env.EVIDENCE){
     await mkdir(process.env.EVIDENCE,{recursive:true})
     const stem=join(process.env.EVIDENCE,sample.code+'-failure')
     const state=await page.evaluate(()=>{
      const w=window.streetWorld
      return {mode:w?.mode,lighting:w?.day,distance:w?.sim.position,requestedCells:w?.corridorStreet?.wanted.size,
       activeCells:w?.corridorStreet?.sectors.size,modal:document.querySelector('#modal')?.open}
     }).catch(()=>null)
     await writeFile(stem+'.json',JSON.stringify({sample,state,errors,requests,error:String(error?.stack??error)},null,2))
     await page.screenshot({path:stem+'.png',timeout:15000}).catch(()=>{})
    }
    throw error
   }
  }
  if(process.env.DENSE_COMPARE){
   for(const view of ['window','exterior']){
    await chooseView(view)
    await page.waitForFunction(v=>window.streetWorld?.mode===v,view)
    const result=await page.evaluate(async()=>{
     const w=window.streetWorld,stream=w.corridorStreet
     // Rebuild the parent branch's original surveyed cells at precisely the
     // same camera, with the same traffic, hardware, time and original assets.
     const before=[],after=[...stream.sectors.values()].map(e=>e.group)
     for(const k of stream.wanted)if(stream.base.has(k)){
      const response=await fetch('/data/streets/'+k.replace(',','_')+'.json')
      if(!response.ok)throw Error('Missing baseline cell '+k)
      const old=stream.make(k,await response.json(),w.day);old.group.visible=false;before.push(old)
     }
     window.streetRender.call(w)
     const rr=w.renderer,ctx=rr.getContext(),width=ctx.drawingBufferWidth,height=ctx.drawingBufferHeight
     const read=()=>{
      w.film.render(w.scene,w.camera)
      const pixels=new Uint8Array(width*height*4);ctx.readPixels(0,0,width,height,ctx.RGBA,ctx.UNSIGNED_BYTE,pixels)
      return {pixels,image:rr.domElement.toDataURL()}
     }
     const full=read()
     let checkedWalls=0,gap=-Infinity
     for(const {walls} of stream.sectors.values()){
      if(!walls)continue
      const a=walls.geometry.attributes.position
      for(let i=0;i<a.count;i+=6){
       checkedWalls++
       for(let n=0;n<=8;n++){
        const f=n/8,x=a.getX(i)*(1-f)+a.getX(i+1)*f,z=a.getZ(i)*(1-f)+a.getZ(i+1)*f
        const ground=stream.landscape.surface(x,z)
        if(ground!==null)gap=Math.max(gap,a.getY(i)-ground)
       }
      }
     }
     for(const g of after)g.visible=false
     for(const e of before)e.group.visible=true
     const orig=read();let changed=0
     for(let i=0;i<full.pixels.length;i+=4)if(Math.abs(full.pixels[i]-orig.pixels[i])+Math.abs(full.pixels[i+1]-orig.pixels[i+1])+Math.abs(full.pixels[i+2]-orig.pixels[i+2])>21)changed++
     for(const e of before)stream.drop(e)
     for(const g of after)g.visible=true
     return {width,height,changed,checkedWalls,maxSkirtAboveGroundM:gap,activeCells:after.length,oldCells:before.length,full:full.image,before:orig.image,view:w.mode}
    })
    console.log('DENSE-COMPARE',JSON.stringify({code:sample.code,...result,full:undefined,before:undefined}))
    assert.ok(result.checkedWalls>0&&result.maxSkirtAboveGroundM<.01,'generated wall foundations must actually intersect the rendered ground')
    assert.ok(result.changed>=150,'actual train camera must see more features than published streets branch')
    if(process.env.EVIDENCE){
     await mkdir(process.env.EVIDENCE,{recursive:true});for(const stage of ['full','before'])await writeFile(join(process.env.EVIDENCE,[sample.code,view,stage].join('-')+'.png'),Buffer.from(result[stage].split(',')[1],'base64'))
    }
   }
   await chooseView('window')
   await page.waitForFunction(()=>window.streetWorld?.mode==='window')
  }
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
  // Close street-facing houses can physically occlude both low window views.
  // Require an actual ground-road signal in an ordinary exterior view then.
  if(!record.samples.some(s=>s.diffs[0]>=35)){
   await chooseView('exterior')
   await page.waitForFunction(()=>window.streetWorld?.mode==='exterior')
   const outside=await page.evaluate(()=>{
    const w=window.streetWorld;window.streetRender.call(w)
    const r=w.renderer,gl=r.getContext(),roads=[]
    w.scene.traverse(o=>{if(o.name==='Surveyed streets'&&o.visible)roads.push(o)})
    const pix=()=>{w.film.render(w.scene,w.camera);const b=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,b);return b}
    const a=pix();roads.forEach(o=>o.visible=false);const b=pix();roads.forEach(o=>o.visible=true)
    let n=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>21)n++
    return n
   })
   console.log('EXTERIOR-ROAD-PIXELS',record.code,outside)
   if(outside<35){
    // Diagnostic, *not* a claim that the rider can see through a house:
    // confirm the street really is present beneath the visual obstruction.
    await chooseView('window')
    await page.waitForFunction(()=>window.streetWorld?.mode==='window')
    const unoccluded=await page.evaluate(()=>{
     const w=window.streetWorld,rr=w.renderer,gl=rr.getContext(),roads=[],builds=[]
     w.scene.traverse(o=>{if(o.name==='Surveyed streets'&&o.visible)roads.push(o);if(o.name==='Surveyed buildings'&&o.visible)builds.push(o)})
     const render=()=>{w.film.render(w.scene,w.camera);const pixels=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels);return pixels}
     const sides=[];builds.forEach(o=>o.visible=false)
     for(const side of [-1,1]){
      w.aimSide=side;window.streetRender.call(w)
      const a=render();roads.forEach(o=>o.visible=false);const b=render();roads.forEach(o=>o.visible=true)
      let n=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>21)n++
      sides.push(n)
     }
     builds.forEach(o=>o.visible=true);return sides
    })
    console.log('ROAD-OCCLUDED-BY-FOOTPRINTS',record.code,unoccluded)
    assert.ok(unoccluded.some(n=>n>=35),'road not present even behind the street-facing housing')
   }
  }
  assert.ok(record.samples.some(s=>s.diffs[1]>=35),'no building pixels visible from either window')
  if(process.env.EVIDENCE){await mkdir(process.env.EVIDENCE,{recursive:true});for(const s of record.samples)await writeFile(join(process.env.EVIDENCE,sample.code+'-window-'+s.side+'.png'),Buffer.from(s.screenshot.split(',')[1],'base64'))}
  assert.deepEqual(requests,[])
  assert.deepEqual(errors,[])
  await page.close()
 }
}finally{await b.close()}
