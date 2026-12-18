import {boardTestStation} from '../board-test-station.mjs'
// Actual picker -> Ride -> verified 3D scenery, with test-only clock/distance
// staging. No debug globals in production and no artificial visible landmarks.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try {
 const cases=(process.env.CASES||'DT,JV,JC,JJ').split(',')
 for(const code of cases){
   const page=await browser.newPage({viewport:{width:540,height:360},deviceScaleFactor:1})
   page.on('console',m=>{if(m.type()==='error')console.warn('Browser:',m.text().slice(0,130))})
   const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('crash',()=>console.error('Tab crashed',code))
   if(process.env.LOW_TEXTURE_DIR)await page.route('**/materials/**',async r=>{
     const name=new URL(r.request().url()).pathname.split('/').at(-1)
     if(name?.endsWith('.jpg'))try{await r.fulfill({path:process.env.LOW_TEXTURE_DIR+'/'+name});return}catch{}
     await r.continue()
   })
   await page.addInitScript(()=>localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',muted:true,light:'day',shake:false})))
   await page.goto('http://127.0.0.1:'+(process.env.PORT||5384)+'/?photo=0',{waitUntil:'domcontentloaded'})
   await page.waitForSelector('#card');console.log(code,'map')
   await page.evaluate(async code=>{
     const {RailWorld}=await import('/src/scene/world.ts')
     const open=RailWorld.prototype.open
     RailWorld.prototype.open=function(...args){
       const r=this.course.track.infra
       let at=code==='JJ'?(r.truss[0][0]+r.truss[0][1])/2:code==='JV'?r.bridge[0]-12:code==='DT'?((m)=>m?(m[0]+m[1])/2:this.course.stations.find(s=>s.stop.name==='二子新地').d-210)(r.water.find(row=>row[0]>9500&&row[0]<9600)):this.course.stations.find(s=>s.stop.name==='御茶ノ水').d-120
       this.sim.position=at-this.course.halfTrain
       return open.apply(this,args)
     }
     const render=RailWorld.prototype.render
     RailWorld.prototype.render=function(...args){
       if(!this.loaded)return render.apply(this,args)
       if(!window.infraWorld){window.infraWorld=this;return render.apply(this,args)}
     }
   },code)
   const option={DT:['二子新地',7],JC:['御茶ノ水',2],JV:['軍畑',17],JJ:['北千住',4]}[code]
   await page.locator('[data-do="search"]:visible').first().click();await page.locator('#query').fill(option[0])
   await boardTestStation(page,code,option[1]);await page.locator('[data-do="ride"]:visible').first().click()
   console.log(code,'boarding')
   await page.waitForFunction(()=>!!window.infraWorld,null,{timeout:150000})
   const stats=await page.evaluate(()=>{
     const w=window.infraWorld,c=w.course,d=w.sim.position+c.halfTrain
     const bat=w.rivers.landscape
     const g=[...bat.meshes.values()]
     return {code:c.line.code,tiles:g.length,waterChunks:g.filter(x=>x.children.length>1).length,position:d,altitude:c.frame(d).y,ground:c.surfaceLevel(d),materializedTrack:w.scene.children.some(x=>x.name.startsWith('Track ')),triangles:w.renderer.info.render.triangles}
   })
   console.log(stats);assert.equal(stats.code,code);assert.ok(stats.tiles>0&&stats.materializedTrack&&stats.triangles>0);if(code==='DT')assert.ok(stats.waterChunks>0)
   const photo=await page.evaluate(()=>{
     // Inspector camera over the genuine ride's scene; do not rebuild or
     // replace its geometry. Toggle only GSI/water group visibility to prove
     // those objects contribute visible pixels, not just a nonzero draw count.
     const w=window.infraWorld,c=w.course,t=c.track.infra
     const d=c.line.code==='JV'?(t.bridge[0]+t.bridge[1])/2:w.sim.position+c.halfTrain
     const p=c.frame(d),cam=w.camera,rr=w.renderer,ctx=rr.getContext()
     cam.position.set(p.x-p.dz*42-p.dx*50,p.y+22,p.z+p.dx*42-p.dz*50);cam.lookAt(p.x,p.y-1,p.z);cam.updateMatrixWorld()
     const {drawingBufferWidth:width,drawingBufferHeight:height}=ctx
     const grab=()=>{w.film.render(w.scene,cam);const buf=new Uint8Array(width*height*4);ctx.readPixels(0,0,width,height,ctx.RGBA,ctx.UNSIGNED_BYTE,buf);return buf}
     const withTerrain=grab(),screenshot=rr.domElement.toDataURL()
     for(const g of w.rivers.landscape.meshes.values())g.visible=false
     const background=grab();for(const g of w.rivers.landscape.meshes.values())g.visible=true
     let changed=0
     for(let i=0;i<background.length;i+=4)if(Math.abs(withTerrain[i]-background[i])+Math.abs(withTerrain[i+1]-background[i+1])+Math.abs(withTerrain[i+2]-background[i+2])>15)changed++
     return {changed,screenshot,deck:c.frame(d).y,land:c.surfaceLevel(d)}
   })
   console.log(code,'visible terrain pixels',photo.changed,'deck/ground',photo.deck,photo.land);assert.ok(photo.changed>80)
   if(code==='JV')assert.ok(photo.deck-photo.land>18&&photo.deck-photo.land<31)
   if(process.env.EVIDENCE){await mkdir(process.env.EVIDENCE,{recursive:true});await writeFile(process.env.EVIDENCE+'/'+code+'-overview.png',Buffer.from(photo.screenshot.split(',')[1],'base64'))}
   await page.close();assert.deepEqual(errors,[])
 }
}finally{await browser.close()}
