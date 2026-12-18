// End-to-end coverage check: navigate the real station picker and ride, then
// check actual rendered instance bounds in the window-camera scene. For the old
// baseline, point BASE_URL at the unmodified version and set EXPECT=before.
// No fabricated geometry/camera pose. Staging the distance skips waiting for
// the timetable and between-station travel; normal ride setup remains intact.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {join,basename} from 'node:path'
import {boardTestStation} from './board-test-station.mjs'

const url=process.env.BASE_URL||'http://127.0.0.1:'+(process.env.PORT||5398)
const cases=[{code:'JC',stop:7,distance:14390}]
const b=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
 for(const sample of cases){
  const page=await b.newPage({viewport:{width:540,height:360},deviceScaleFactor:1})
  page.setDefaultTimeout(180000)
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error('Page error:',e.message)})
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
  const record=await page.evaluate(async()=>{
    const w=window.streetWorld, renderer=w.renderer,x=-7542,z=-2856
    window.streetRender.call(w)
    const lookup=new Map()
    for(const g of w.scene.children)if(g.name.startsWith('City '))for(const m of g.children){
      if(!m.isInstancedMesh)continue
      const a=m.instanceMatrix.array
      for(let i=0;i<m.count;i++){
        const n=16*i,u=a[n+12],v=a[n+14],key=u+','+v,lo=a[n+13]-Math.abs(a[n+5])/2
        lookup.set(key,Math.min(lookup.get(key)??Infinity,lo))
      }
    }
    const surface=w.rivers.landscape.surface.bind(w.rivers.landscape)
    const target=lookup.get(x+','+z)
    const nearby=[]
    for(const [key,bottom] of lookup){
      const [u,v]=key.split(',').map(Number),d=Math.hypot(u-x,v-z)
      if(d>200||!d)continue
      const h=surface(u,v)
      if(h!==null&&bottom<h+.01)nearby.push({x:u,z:v,bottom,ground:h})
    }
    const ctx=renderer.getContext(),width=ctx.drawingBufferWidth,height=ctx.drawingBufferHeight
    const snap=()=>{w.film.render(w.scene,w.camera);const b=new Uint8Array(width*height*4)
      ctx.readPixels(0,0,width,height,ctx.RGBA,ctx.UNSIGNED_BYTE,b);return b}
    const targetParts=[]
    for(const g of w.scene.children)if(g.name.startsWith('City '))for(const m of g.children){
      if(!m.isInstancedMesh)continue
      const a=m.instanceMatrix.array
      for(let i=0;i<m.count;i++)if(a[i*16+12]===x&&a[i*16+14]===z)targetParts.push([m,i,a.slice(i*16,i*16+16)])
    }
    let distinct=0,changed=0,screenshot=null
    for(const side of [1,-1]){
      w.aimSide=side;window.streetRender.call(w)
      const pixels=snap(),full=renderer.domElement.toDataURL(),colors=new Set()
      for(let i=0;i<pixels.length;i+=64)colors.add((pixels[i]<<16)|(pixels[i+1]<<8)|pixels[i+2])
      distinct=Math.max(distinct,colors.size)
      for(const [m,i] of targetParts){m.instanceMatrix.array.fill(0,i*16,i*16+12);m.instanceMatrix.needsUpdate=true}
      const off=snap();let n=0
      for(let i=0;i<pixels.length;i+=4)if(Math.abs(off[i]-pixels[i])+Math.abs(off[i+1]-pixels[i+1])+Math.abs(off[i+2]-pixels[i+2])>15)n++
      for(const [m,i,original] of targetParts){m.instanceMatrix.array.set(original,i*16);m.instanceMatrix.needsUpdate=true}
      if(screenshot===null||n>changed){screenshot=full;changed=n}
    }
    return {target:target??null,centreGround:surface(x,z),groundedWithin200m:nearby.length,sample:nearby[0],
      eye:w.camera.position.toArray(),mode:w.mode,d:w.sim.position,course:w.course.line.code,distinct,affectedTargetPixels:changed,screenshot}
  })
  const old=process.env.EXPECT==='before'
  if(old)assert.ok(record.target>48.78&&record.target<48.80);else assert.equal(record.target,null)
  assert.ok(record.groundedWithin200m>10)
  assert.ok(record.distinct>15&&record.mode==='window'&&record.course==='JC')
  if(process.env.EVIDENCE){await mkdir(process.env.EVIDENCE,{recursive:true});await writeFile(join(process.env.EVIDENCE,(old?'before':'after')+'.png'),Buffer.from(record.screenshot.split(',')[1],'base64'))}
  const {screenshot,...summary}=record
  console.log(JSON.stringify({...summary,errors}))
  assert.deepEqual(errors,[])
  await page.close()
 }
}finally{await b.close()}
