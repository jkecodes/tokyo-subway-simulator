// Against the actual dev server: operator picker, a size proof, and two live saloon LCD textures.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
const base='http://127.0.0.1:'+Number(process.env.PORT||5287)
const output=process.env.BRAND_SCREENSHOTS
if(output)mkdirSync(output,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
  const page=await browser.newPage({viewport:{width:1160,height:720},deviceScaleFactor:1})
  await page.route('**/api/live',r=>r.abort())
  await page.goto(base,{waitUntil:'domcontentloaded'})
  await page.locator('#choose-line').click()
  const marks=page.locator('#modal button[data-family] .wayfinding-mark')
  assert.ok(await marks.count()>=50)
  for(const lang of ['ja','en']){
    if(lang==='en'){
      await page.keyboard.press('Escape');await page.locator('[data-lang="en"]').click()
      await page.locator('#choose-line').click()
    }
    await page.evaluate(()=>document.fonts.ready)
    const stats=await marks.evaluateAll(nodes=>{
      const families=new Set(),missing=[]
      for(const svg of nodes){
        families.add(svg.parentElement.dataset.family)
        const text=svg.querySelector('text'),box=text.getBBox()
        if(text.textContent!==svg.parentElement.getAttribute('aria-label')||box.width<=0||box.x<4||box.x+box.width>96)missing.push(text.textContent)
      }
      return {families:[...families],missing}
    })
    assert.equal(stats.families.length,4);assert.deepEqual(stats.missing,[])
  }
  await page.keyboard.press('Escape')
  const rendered=await page.evaluate(async()=>{
    const I=await import('/src/identity.ts'),L=await import('/src/lines.ts'),net=await L.loadNetwork()
    await Promise.all([document.fonts.load('800 32px "Inter Variable"'),document.fonts.load('600 32px "Barlow Condensed"')])
    const proof=document.createElement('canvas');proof.id='brand-proof';proof.width=920;proof.height=390
    proof.style.cssText='position:fixed;left:0;top:0;z-index:9999;width:920px;height:390px'
    document.body.append(proof)
    const c=proof.getContext('2d');c.fillStyle='#e8edef';c.fillRect(0,0,920,390)
    const raw=['M','E','J','SG'], stations=['M19','E28','J05','SG02']
    raw.forEach((code,i)=>{
      const y=18+i*93,line=net[code],label=I.displayLine(code)
      I.drawOperator(c,code,46,y+35,31)
      c.font='700 19px "Noto Sans JP Variable"';c.fillStyle='#172431';c.fillText(label.operator,92,y+25)
      c.font='15px "Inter Variable"';c.fillText(label.operatorEn,92,y+52)
      for(const [j,r] of [36,24,16,10,8].entries()){
        I.drawMark(c,code,335+j*119,y+20,r*.54,line.color)
        I.drawMark(c,stations[i],335+j*119,y+62,r*.54,line.color)
      }
      I.drawMark(c,stations[i],865,y+36,35,line.color,true)
    })
    return [...proof.getContext('2d').getImageData(10,10,900,350).data].some(x=>x===0)
  })
  assert.equal(rendered,true)
  if(output)await page.locator('#brand-proof').screenshot({path:output+'/families.png'})
  await page.close()
  // Per-case contexts avoid retaining two detailed saloons and WebGL render targets.
  for(const [route,want] of [['M','M19'],['J','J05']]){
    const q=await browser.newPage({viewport:{width:1000,height:560}})
    await q.route('**/api/live',r=>r.abort())
    await q.goto(base,{waitUntil:'domcontentloaded'});await q.locator('#choose-line').waitFor()
    const result=await q.evaluate(async({route,want})=>{
      const [L,C,S,F,D,I]=await Promise.all([import('/src/lines.ts'),import('/src/course.ts'),import('/src/simulation.ts'),
        import('/src/train/index.ts'),import('/src/lcd/updateTrainVisionLcd.ts'),import('/src/identity.ts')])
      const mount=await(await fetch('/src/lcd/trainVisionTexture.ts')).text()
      const url=mount.match(/from\s+["']([^"']*\/three\.js[^"']*)["']/)?.[1]
      if(!url)throw Error('Cannot resolve Vite Three dependency')
      const T=await import(url),[net,tracks]=await Promise.all([L.loadNetwork(),C.loadTracks()]),line=net[route]
      const course=new C.Course(line,1,tracks),i=course.stations.findIndex(s=>s.stop.code===want)
      if(i<1)throw Error('Station missing or first in test direction: '+want)
      const sim=new S.Simulation(course,{line,start:course.stations[i-1].i,dir:1},'ride')
      sim.phase='driving';sim.speed=12;sim.doors=0;sim.position=sim.target.d-500
      D.setLcdClock(()=>1)
      const train=F.makeTrain(route,sim.final.stop.name,'01',line.stops);train.setInteriorCar(0)
      const scene=new T.Scene();scene.background=new T.Color(0xdde4eb);scene.add(train.cars[0])
      scene.add(new T.HemisphereLight(0xffffff,0xa0a0a0,2.6))
      const view=document.createElement('canvas');view.id='brand-coach';view.style.cssText='position:fixed;inset:0;z-index:9999'
      document.body.append(view)
      const renderer=new T.WebGLRenderer({canvas:view,antialias:true,preserveDrawingBuffer:true});renderer.setSize(1000,560)
      // Observe the glyphs actually painted to the mounted texture, not just the simulation's DOM/UI label.
      const glyphs=new WeakMap(), proto=CanvasRenderingContext2D.prototype, native=proto.fillText
      const alias=I.displayCode(want), prefix=alias.slice(0,-2), digits=alias.slice(-2)
      proto.fillText=function(text,x,y,...rest){
        if(this.canvas.width===1184&&(text===prefix||text===digits)){
          const m=this.getTransform(), list=glyphs.get(this.canvas)??[]
          list.push({text,x:m.a*x+m.c*y+m.e,y:m.b*x+m.d*y+m.f,size:Number(this.font.match(/([\d.]+)px/)?.[1])})
          glyphs.set(this.canvas,list)
        }
        return native.call(this,text,x,y,...rest)
      }
      let sign
      for(let n=0;n<140;n++){
        D.updateTrainVisionLcd(train,sim,1,net)
        sign=train.cars[0].getObjectByName('Train Vision LCD / left')
        if(sign?.visible)break
        await new Promise(resolve=>setTimeout(resolve,100))
      }
      proto.fillText=native
      if(!sign?.visible)throw Error('LCD not mounted and painted')
      const verts=sign.geometry.attributes.position,center=new T.Vector3()
      for(let j=0;j<4;j++)center.add(sign.localToWorld(new T.Vector3().fromBufferAttribute(verts,j)))
      center.multiplyScalar(.25);const cam=new T.PerspectiveCamera(39,1000/560,.01,50)
      cam.position.copy(center);cam.position.x+=Math.sign(-center.x)*1.19;cam.position.y-=.09;cam.position.z+=.12;cam.lookAt(center)
      renderer.render(scene,cam)
      // Save the actual texture as well as the 3D screen for visual inspection. The main
      // renderer intentionally changes page coordinates between LCD models: do not inject a replacement badge.
      const tex=sign.material.map,copy=document.createElement('canvas')
      copy.id='brand-texture';copy.width=tex.image.width;copy.height=tex.image.height;copy.getContext('2d').drawImage(tex.image,0,0)
      copy.style.cssText='position:fixed;top:0;left:0;z-index:-1';document.body.append(copy)
      const rows=glyphs.get(tex.image)??[]
      const pair=rows.some(a=>a.text===prefix&&a.size>=12&&rows.some(b=>b.text===digits&&b.size>=12&&
        Math.abs(b.x-a.x)<1&&b.y>a.y+5&&b.y<a.y+50))
      return {fullSizeRows:pair,raw:sim.target.stop.code,display:I.displayCode(sim.target.stop.code),family:I.brandFamily(sim.target.stop.code),
        width:tex.image.width,uploaded:tex.version,webgl:!!renderer.getContext()}
    },{route,want})
    assert.equal(result.raw,want);assert.ok(result.uploaded>0 && result.width>1000 && result.webgl && result.fullSizeRows)
    console.log(route,result)
    if(output){
      await q.locator('#brand-coach').screenshot({path:`${output}/${result.display}-coach.png`})
      await q.locator('#brand-texture').evaluate(el=>{el.style.zIndex='10000';el.style.width='980px'})
      await q.locator('#brand-texture').screenshot({path:`${output}/${result.display}-texture.png`})
    }
    await q.close()
  }
  console.log('All four fictional operator families, JA/EN picker labels, Canvas and two WebGL coach textures passed.')
}finally{await browser.close()}
