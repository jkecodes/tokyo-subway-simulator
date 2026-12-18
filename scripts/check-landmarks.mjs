import {boardTestStation} from './board-test-station.mjs'
// PORT=5287 npm run dev (in another shell), then node scripts/check-landmarks.mjs.
// Optional: CHROME=/path/to/chromium LANDMARK_SHEET=/tmp/landmarks.png.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const origin='http://127.0.0.1:'+Number(process.env.PORT||5287)
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1200,height:850},deviceScaleFactor:1})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>{
    const u=new URL(route.request().url())
    if(u.origin===origin&&u.pathname==='/__landmark-check__')return route.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'})
    return u.origin!==origin||u.pathname==='/api/live'?route.abort():route.continue()
  })
  await page.goto(origin+'/__landmark-check__',{waitUntil:'domcontentloaded'})
  // Load exactly the same Three.js module that Vite served to the game.
  const stats=await page.evaluate(async()=>{
    const source=await(await fetch('/src/scene/geometry.ts')).text()
    const url=source.match(/import\s+\*\s+as\s+\w+\s+from\s+"([^"]*three[^"]*)"/)?.[1]
    if(!url)throw Error('Could not resolve the dev server Three.js URL')
    const [T,{Batch},{drawLandmark},{landmarks}]=await Promise.all([
      import(url),import('/src/scene/geometry.ts'),import('/src/scene/landmarks/models.ts'),import('/src/scene/landmarks/catalog.ts')])
    const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
    const size=174;renderer.setSize(size,size)
    const mat=new T.MeshStandardMaterial({roughness:.7,side:T.DoubleSide})
    const card=document.createElement('div')
    card.id='landmark-proof';Object.assign(card.style,{display:'grid',gridTemplateColumns:'repeat(8, 174px)',background:'#192734',color:'white',width:'1392px',padding:'10px',font:'12px system-ui'})
    document.body.replaceChildren(card);Object.assign(document.body.style,{overflow:'auto',height:'auto'})
    const totals=[]
    for(const l of landmarks){
      const b=new Batch(null,{material:()=>mat});drawLandmark(b,{...l,x:0,z:0},0);b.finish()
      const scene=new T.Scene();scene.background=new T.Color(0x253747);scene.add(b.group)
      scene.add(new T.HemisphereLight(0xffffff,0xa9a8a6,1.75))
      const light=new T.DirectionalLight(0xfff4df,2.1);light.position.set(4,9,7);scene.add(light)
      const max=Math.max(l.width,l.height,l.depth)*1.42
      const camera=new T.OrthographicCamera(-max*.5,max*.5,max*.5,-max*.5,.01,max*8)
      const center=new T.Vector3(0,l.height*.48,0);camera.position.copy(center).add(new T.Vector3(1,.57,1.32).multiplyScalar(max*1.5));camera.lookAt(center);renderer.render(scene,camera)
      const canvas=document.createElement('canvas');canvas.width=canvas.height=size
      const ctx=canvas.getContext('2d');ctx.drawImage(renderer.domElement,0,0)
      const pix=ctx.getImageData(0,0,size,size).data;let fill=0
      for(let i=4;i<pix.length;i+=4)if(Math.abs(pix[i]-pix[0])+Math.abs(pix[i+1]-pix[1])+Math.abs(pix[i+2]-pix[2])>28)fill++
      totals.push({name:l.name,fill,calls:renderer.info.render.calls})
      const label=document.createElement('div');label.textContent=l.name;label.style.padding='4px 7px 10px'
      const cell=document.createElement('div');cell.append(canvas,label);card.append(cell);b.dispose()
    }
    mat.dispose();renderer.dispose();renderer.forceContextLoss();return totals
  })
  for(const l of stats)assert.ok(l.fill>80&&l.calls>0,`${l.name}: ${l.fill} occupied pixels, ${l.calls} draws`)
  if(process.env.LANDMARK_SHEET)await page.locator('#landmark-proof').screenshot({path:process.env.LANDMARK_SHEET})
  console.log('Chromium '+browser.version()+': rendered '+stats.length+' named landmark silhouettes in WebGL; minimum filled pixels '+Math.min(...stats.map(x=>x.fill)))
  // Verify integration in the real game, not just the geometry contact sheet.
  await page.setViewportSize({width:900,height:600})
  await page.addInitScript(()=>localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',muted:true,light:'day'})))
  await page.goto(origin+'/?lang=en&photo=0',{waitUntil:'domcontentloaded'});await page.waitForSelector('#card')
  await page.locator('[data-do="search"]:visible').first().click();await page.locator('#query').fill('Yoyogi')
  await boardTestStation(page,'J',17);await page.locator('[data-do="ride"]:visible').first().click()
  await page.waitForSelector('#view',{timeout:90000});await page.waitForSelector('#loading',{state:'hidden',timeout:120000})
  await page.waitForSelector('#view:visible');await page.keyboard.press('Digit4');await page.waitForSelector('[data-view="exterior"][aria-pressed="true"]')
  if(process.env.LANDMARK_RIDE)await page.screenshot({path:process.env.LANDMARK_RIDE})
  assert.deepEqual(errors,[])
  console.log('Yamanote Yoyogi exterior view opened without uncaught browser errors.')
}finally{await browser.close()}
