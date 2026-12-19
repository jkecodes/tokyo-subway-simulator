import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
// Use the live menu, production game keyboard and real WebGL materials. Only frame
// cadence and simulated time are controlled; no writes to player, ticket or train state.
const from='E01'
import {basename,resolve} from 'node:path'
import {westPlaza as W} from '../../src/shinjuku-commerce/west-footprint.ts'
const route=code=>code.slice(0,-2)
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage','--renderer-process-limit=2']})
try{
 const page=await browser.newPage({viewport:{width:750,height:460},locale:'en-US'}),errors=[]
 page.setDefaultTimeout(150000);page.on('pageerror',e=>{console.error('Page error',e.message);errors.push(e.message)})
 await page.addInitScript(()=>{localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',muted:true}));localStorage.setItem('ts:language:v1','en');Date.now=()=>Date.parse('2026-12-18T09:17:00+09:00')})
 if(process.env.WALK_TEXTURE_DIR)await page.route('**/materials/*.jpg',r=>r.fulfill({path:resolve(process.env.WALK_TEXTURE_DIR,basename(new URL(r.request().url()).pathname)),contentType:'image/jpeg'}))
 await page.route('**/api/live*',r=>r.fulfill({status:503,body:'{}'}))
 await page.route(/\/src\/game\.ts(\?|$)/,async r=>{
  const res=await r.fetch();await r.fulfill({response:res,body:await res.text()+`
   const originalBegin=Game.prototype.begin
   Game.prototype.begin=function(){const game=this,frame=this.frame;this.frame=()=>{};originalBegin.call(this);window.__ride=game
    window.__step=(seconds)=>{let raf=window.requestAnimationFrame,draw=game.world.render
     try{window.requestAnimationFrame=()=>0;game.world.render=()=>{};for(let left=seconds;left>1e-7;left-=1/30)frame(game.last+Math.min(1/30,left)*1000)}
     finally{window.requestAnimationFrame=raf;game.world.render=draw}
    }
   }`})
 })
 await page.goto('http://127.0.0.1:'+Number(process.env.PORT||5667)+'/?photo=0',{waitUntil:'domcontentloaded'})
 await page.locator('[data-do=search]:visible').first().click()
 await page.locator('#query').fill(from)
 await page.locator('#matches button[data-board-stop]').first().click()
 const routeButton=page.locator('#modal button[data-board-line="'+route(from)+'"]')
 await routeButton.click()
 const choice=page.locator('#modal button[data-board-route="'+route(from)+'"][data-board-dir="1"]')
 await choice.first().click()
 await page.locator('[data-do=ride]:visible').first().click()
 const ready=()=>page.waitForFunction(code=>window.__ride?.stage==='on'&&window.__ride.sim.current.stop.code===code,from,{timeout:240000})
 await ready()

 const step=s=>page.evaluate(n=>window.__step(n),s)
 await page.evaluate(async()=>{const g=window.__ride,w=g.world,{entrance}=await import('/src/commerce/registry.ts'),{CommerceView}=await import('/src/commerce/view.ts')
  if(!w.enterCommerce('E01'))throw Error('enterCommerce');const p=entrance('E01');w.commerce=new CommerceView(p.site,p.end)})
 const capture=async name=>{const data=await page.evaluate(()=>{const k=window.__ride.world;k.render(performance.now());return k.canvas.toDataURL('image/png').split(',')[1]})
  await mkdir(process.env.CAPTURE_DIR,{recursive:true});await writeFile(process.env.CAPTURE_DIR+'/'+name+'.png',Buffer.from(data,'base64'))}
 // Physically walk (collision on) along fixed points, then capture. A refused step (the walk is blocked) is reported, never forced.
 const follow=async(label,path,shot,want)=>{
  const r=await page.evaluate(({path,want})=>{const game=window.__ride,w=game.world.commerce.walk
   const key=(type,code)=>document.body.dispatchEvent(new KeyboardEvent(type,{code,key:code.slice(3).toLowerCase(),bubbles:true}))
   for(const [x,z] of path){const dx=x-w.x,dz=z-w.z,n=Math.hypot(dx,dz);if(n<.025)continue
    const yaw=Math.atan2(-dx,-dz);w.look=yaw  // view direction only; the position still moves under collision
    key('keydown','KeyW');window.__step(n/2.35);key('keyup','KeyW')
    if(Math.hypot(w.x-x,w.z-z)>.32)return {error:'blocked going to '+[x,z]+' reached '+[w.x.toFixed(2),w.z.toFixed(2)]}}
   return {at:[+w.x.toFixed(2),+w.z.toFixed(2)],near:w.near?.code??w.near?.en??null}
  },{path,want})
  console.log(label,JSON.stringify(r));if(shot&&!r.error){await capture(shot+'-at');await page.evaluate(()=>{const key=(t,c)=>document.body.dispatchEvent(new KeyboardEvent(t,{code:c,key:'s',bubbles:true}));key('keydown','KeyS');window.__step(5/2.35);key('keyup','KeyS')});await capture(shot)}return r}
 const P=W.paths,spine=W.spine,rev=a=>[...a].reverse()
 const toPlaza=spine.slice(0,3)
 const res=[]
 res.push(await follow('JR 西改札 JC05',[...toPlaza,...P['plaza:jrw'].slice(1)],'jr-west-gate'))
 res.push(await follow('back to plaza',rev(P['plaza:jrw']).slice(1)))
 res.push(await follow('J17 中央西改札',P['plaza:jrcw'].slice(1),'jr-central-west-gate'))
 res.push(await follow('back to plaza',rev(P['plaza:jrcw']).slice(1)))
 const plaza=spine[2]
 for(const [k,shot] of [['ace-s','ace-south'],['ace-n','ace-north']]){
  const t=W.anchors?.[k]
  res.push(await follow('Ace '+k,[[plaza[0],t?.[1]??plaza[1]],t].filter(Boolean),shot))
  res.push(await follow('back from '+k,[[plaza[0],t?.[1]??plaza[1]],plaza]))}
 assert(res.every(r=>!r.error),'a step was blocked')
 assert.deepEqual(errors,[]);console.log('errors',errors.length)
}finally{await browser.close()}
