import {boardTestStation} from '../board-test-station.mjs'
// Dev-server acceptance, through the actual UI. Seeking the simulation clock is
// test-only; production does not publish a debug/global API.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
const folder=process.env.CROSSING_EVIDENCE
if(folder)mkdirSync(folder,{recursive:true})
const browser=await chromium.launch({...(process.env.CHROME?{executablePath:process.env.CHROME}:{}),args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({viewport:{width:512,height:340}})
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',muted:true,light:'day',shake:false})))
 await page.goto('http://127.0.0.1:'+(process.env.PORT??5287)+'/?photo=0',{waitUntil:'domcontentloaded'})
 await page.waitForSelector('#card')
 await page.evaluate(async()=>{
   const {RailWorld}=await import('/src/scene/world.ts')
   const open=RailWorld.prototype.open
   RailWorld.prototype.open=function(...args){
     this.sim.position=212 // Stage just before this SG crossing before scene streaming.
     return open.apply(this,args)
   }
   const render=RailWorld.prototype.render
   RailWorld.prototype.render=function(...args){
     if(this.loaded&&!window.testWorld){window.testWorld=this;window.holdCrossingFrame=true;return render.apply(this,args)}
     if(!window.holdCrossingFrame)return render.apply(this,args)
   }
   window.drawCrossingView=(w)=>render.call(w)
 })
 await page.locator('[data-do="search"]:visible').first().click()
 await page.locator('#query').fill('三軒茶屋')
 await boardTestStation(page,'SG',0)
 await page.locator('[data-do="ride"]:visible').first().click()
 await page.waitForSelector('#loading',{state:'hidden',timeout:150000})
 await page.waitForFunction(()=>!!window.testWorld,null,{timeout:120000})
 const summary=await page.evaluate(async()=>{
   const w=window.testWorld;window.holdCrossingFrame=true
   const {sitesFor}=await import('/src/crossings.ts')
   const s=sitesFor(w.course).find(s=>s.d>0&&s.gate)
   if(!s)throw Error('missing SG crossing')
   window.crossingCase=s
   const poses=[]
   for(const offset of [-210,-90,-25,0,27,125]){
     w.crossings.update(s.d+offset,2.5,[])
     poses.push(w.crossings.active.get(s.id).arms[0].rotation.z)
   }
   return {id:s.id,d:s.d,poses}
 })
 assert.ok(summary.poses[0]>1.4&&summary.poses[1]<1.4&&summary.poses[1]>.05)
 assert.equal(summary.poses[2],0);assert.equal(summary.poses[3],0);assert.ok(summary.poses[5]>1.4)
 console.log('SG mapped crossing and gate animation:',summary)
 for(const mode of ['cab','passenger']){
   const pixels=await page.evaluate((mode)=>{
     const w=window.testWorld,s=window.crossingCase
     w.switchTo(mode==='passenger'?'window':mode)
     w.sim.position=s.d-(mode==='cab'?w.course.halfTrain+15:w.course.halfTrain-w.course.lengthOfCar/2-w.train.doors.at(-1))
     w.sim.elapsed=4;w.sim.speed=0
     if(mode==='passenger')w.aimSide=-1
     window.drawCrossingView(w)
     const group=w.scene.getObjectByName('Crossing '+s.id)
     if(!group)throw Error('crossing not mounted')
     // Isolate visible crossing pixels, excluding the car and all fixed scenery.
     const ctx=w.renderer.getContext(), {drawingBufferWidth:width,drawingBufferHeight:height}=ctx
     const read=()=>{
       w.film.render(w.scene,w.camera)
       const buf=new Uint8Array(width*height*4)
       ctx.readPixels(0,0,width,height,ctx.RGBA,ctx.UNSIGNED_BYTE,buf)
       return buf
     }
     const withSite=read();group.visible=false;const without=read();group.visible=true;read()
     let changed=0
     for(let i=0;i<withSite.length;i+=4)
       if(Math.abs(withSite[i]-without[i])+Math.abs(withSite[i+1]-without[i+1])+Math.abs(withSite[i+2]-without[i+2])>30)changed++
     return {changed,image:w.renderer.domElement.toDataURL()}
   },mode)
   console.log(mode,'visible crossing pixels',pixels.changed)
   if(folder)writeFileSync(folder+'/sg-'+mode+'.png',Buffer.from(pixels.image.split(',')[1],'base64'))
   assert.ok(pixels.changed>30,mode+' view crossing not visible')
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
