import {followFares,checkFares} from '../commerce/fare-probe.mjs'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {basename,resolve} from 'node:path'
// Use the live menu, production game keyboard and real WebGL materials. Only frame
// cadence and simulated time are controlled; no writes to player, ticket or train state.
const from=process.argv[2]||'H05',to=from==='H05'?'N05':'H05'
assert.ok(['H05','N05'].includes(from))
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage','--renderer-process-limit=2','--js-flags=--max-old-space-size=768']})
try{
 const page=await browser.newPage({viewport:process.env.WALK_TEXTURE_DIR?{width:610,height:400}:{width:750,height:460},locale:'en-US'}),errors=[]
 await followFares(page);page.setDefaultTimeout(150000);page.on('pageerror',e=>{console.error('Page error',e.message);errors.push(e.message)})
 await page.addInitScript(()=>{localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',muted:true}));localStorage.setItem('ts:language:v1','en');Date.now=()=>Date.parse('2026-12-18T09:17:00+09:00')})
 if(process.env.WALK_TEXTURE_DIR)await page.route('**/materials/*.jpg',r=>r.fulfill({path:resolve(process.env.WALK_TEXTURE_DIR,basename(new URL(r.request().url()).pathname)),contentType:'image/jpeg'}))
 await page.route('**/api/live*',r=>r.fulfill({status:503,body:'{}'}))
 await page.route(/\/src\/game\.ts(\?|$)/,async r=>{
  const res=await r.fetch();await r.fulfill({response:res,body:await res.text()+`
   const originalBegin=Game.prototype.begin
   Game.prototype.begin=function(){const game=this,frame=this.frame;this.frame=()=>{};originalBegin.call(this);window.__ride=game
    window.__step=(seconds)=>{let raf=window.requestAnimationFrame,draw=game.world.render
     try{window.requestAnimationFrame=()=>0;game.world.render=()=>{};for(let n=0;n<Math.ceil(seconds*30);n++)frame(game.last+1000/30)}
     finally{window.requestAnimationFrame=raf;game.world.render=draw}
    }
   }`})
 })
 await page.goto('http://127.0.0.1:'+Number(process.env.PORT||5667)+'/?photo=0',{waitUntil:'domcontentloaded'})
 await page.locator('[data-do=search]:visible').first().click()
 await page.locator('#query').fill(from)
 await page.locator('#matches button[data-board-stop]').first().click()
 const walkButton=page.locator('#modal button[data-walk=public-passage]')
 assert.match(await walkButton.innerText(),/Public underground walk; not a fare transfer/)
 await walkButton.click();assert.equal(await page.locator('#modal button[data-board-line="'+to[0]+'"]').count(),1)
 await page.locator('#modal button[data-walk=public-passage]').click()
 await page.locator('#modal button[data-board-line="'+from[0]+'"]').click()
 await page.locator('#modal button[data-board-route="'+from[0]+'"][data-board-dir="1"][data-board-service="local"]').click()
 await page.locator('[data-do=ride]:visible').first().click()
 const ready=()=>page.waitForFunction(code=>window.__ride?.stage==='on'&&window.__ride.sim.current.stop.code===code,from,{timeout:240000})
 await ready()
 const step=s=>page.evaluate(n=>window.__step(n),s)
 const move=async(key,t)=>{if(t<=.014)return;await page.keyboard.down(key);await step(t);await page.keyboard.up(key)}
 const state=()=>page.evaluate(()=>{const k=window.__ride.world,w=k.walker,s=k.sim,a=k.azabudai?.walk,st=k.footStation??s.current
   return {st:st.stop.code,mode:k.mode,side:st.side,edge:st.edge,d:w?.d,x:w?.x,stair:w?.stair,apron:w?.apron,top:w?.top,zone:w?.positionName,paid:w?.paid,
    phase:s.phase,doors:s.doors,clock:k.clockNow,wait:k.upcoming,run:k.timedRun,rot:k.rot.x,at:a?.distance,section:!!a,
    berth:st.d,half:k.course.halfTrain,trainLength:k.train.length,doorZ:k.train.doorPositions(0)[0],speed:s.speed}})
 const capture=async name=>{const data=await page.evaluate(()=>{const k=window.__ride.world;k.render(performance.now());
   const probe=document.createElement('canvas');probe.width=90;probe.height=48;const ctx=probe.getContext('2d');ctx.drawImage(k.canvas,0,0,90,48)
   const rgba=ctx.getImageData(0,0,90,48).data,colors=new Set();for(let i=0;i<rgba.length;i+=4)colors.add((rgba[i]>>3)*1024+(rgba[i+1]>>3)*32+(rgba[i+2]>>3))
   if(colors.size<12)throw Error('Viewport lacks scene content: '+colors.size+' colours')
   return k.canvas.toDataURL('image/png').split(',')[1]})
  assert(data.length>3000);if(process.env.CAPTURE_DIR){await mkdir(process.env.CAPTURE_DIR,{recursive:true});await writeFile(process.env.CAPTURE_DIR+'/'+from+'-'+name+'.png',Buffer.from(data,'base64'))}}
 const go=async(d,x)=>{let w=await state(),rev=Math.cos(w.rot)<0
   if(x!=null)await move((x>w.x)!==rev?'KeyD':'KeyA',Math.abs(x-w.x)/2.35)
   w=await state();if(d!=null)await move((d>w.d)!==rev?'KeyW':'KeyS',Math.abs(d-w.d)/2.35)}
 const near=(a,b)=>assert(Math.abs(a-b)<.085,a+' not near '+b)
 let w=await state();console.log('started',from,w.side)
 await move(w.side>0?'KeyD':'KeyA',1.95);w=await state();assert.equal(w.zone,'platform');assert.equal(w.st,from)
 const stair=w.stair,apron=w.apron
 const lanes=[[apron.minX,stair.x-stair.width/2-.23],[stair.x+stair.width/2+.23,apron.maxX]].filter(([a,b])=>b-a>.18).filter(([a,b])=>w.d<stair.d||w.d>w.top+.12||(w.x-stair.x)*((a+b)/2-stair.x)>0).sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]))
 assert(lanes.length);await go(null,(lanes[0][0]+lanes[0][1])/2);await go(stair.d-.9);near((await state()).d,stair.d-.9);await go(null,stair.x);await go(w.top+5.1)
 assert((await state()).paid);await page.keyboard.press('KeyX');await go(w.top+8.2);assert.equal((await state()).paid,false)
 console.log('walked from origin platform through gate')
 await page.keyboard.press('KeyF');assert((await state()).section);await move('KeyW',23)
 await move('KeyS',1);const m=(await state()).at;assert(m>51&&m<53)
 await page.keyboard.press('KeyF');assert.equal((await state()).st,from);assert.equal((await state()).section,true)
 await capture('first-gallery')
 for(let i=0;i<4;i++)await move('KeyW',30)
 await capture('middle-of-walk');console.log('midpoint',Math.round((await state()).at))
 const inset=await page.evaluate(async()=>{const api=await import('/src/pov/location.ts'),w=window.__ride.world,r=api.currentMap(w);return {seen:r.center,actual:{x:w.azabudai.camera.position.x,z:w.azabudai.camera.position.z},geographic:r.geographic,marks:r.marks.length,caption:r.caption}})
 assert.deepEqual(inset.seen,inset.actual);assert.equal(inset.geographic,false);assert.equal(inset.marks,2);assert.match(inset.caption,/700 m/)
 for(let i=0;i<6;i++)await move('KeyW',30)
 near((await state()).at,700);await capture('destination-portal')
 await page.keyboard.press('KeyF')
 // The screenshot runner retains the previous Game with its read-only instrumentation.
 // Release only those references during the real scene switch on low-memory hosts.
 if(process.env.WALK_TEXTURE_DIR){
   await page.evaluate(origin=>{if(window.__ride?.sim.current.stop.code===origin){window.__ride=undefined;window.__step=undefined}},from)
   const cdp=await page.context().newCDPSession(page);await cdp.send('HeapProfiler.collectGarbage');await cdp.detach()
 }
 await page.waitForFunction(c=>window.__ride?.sim.current.stop.code===c&&window.__ride?.world.onPlatform,to,{timeout:240000})
 w=await state();assert.equal(w.st,to);assert.equal(w.paid,false);assert.equal(w.zone,'unpaid-concourse')
 await go(w.top+3);assert.equal((await state()).paid,false);near((await state()).d,w.top+4.625)
 await page.keyboard.press('KeyX');await go(w.stair.d-1);w=await state();assert(w.paid&&w.zone==='platform')
 // Select a nearby door bay on the safe side of the stairs (never cross stair enclosure).
 const door=await page.evaluate(()=>{const k=window.__ride.world,st=k.footStation,t=k.train,w=k.walker;
  const candidates=t.cars.flatMap((_,i)=>t.doorPositions(i).map(z=>st.d+k.course.halfTrain-t.length*(i+.5)-z))
  return candidates.filter(d=>d<w.stair.d-.9&&d>w.apron.minD+1).sort((a,b)=>Math.abs(a-w.d)-Math.abs(b-w.d))[0]})
 assert(Number.isFinite(door));await go(door);near((await state()).d,door);await go(null,w.side*(w.edge+.21))
 const toward=(w.side>0)!==(Math.cos(w.rot)<0)?'KeyA':'KeyD'
 await move(toward,.30);assert.equal((await state()).mode,'platform')
 await page.keyboard.press('KeyJ');await step(.1);w=await state()
 // If the player arrived during a train's dwell, wait through that train first.
 if(!w.run||w.run.arr<=w.clock){if(w.run)await step(Math.max(0,w.run.dep-w.clock)+30);await page.keyboard.press('KeyJ');await step(.1);w=await state()}
 assert(w.run&&w.speed>0,'waiting must produce an approaching train');const run=w.run
 await move(toward,.25);assert.equal((await state()).mode,'platform')
 await step(run.arr-(await state()).clock+.30);assert.equal((await state()).phase,'opening')
 await move(toward,.19);assert.equal((await state()).mode,'platform')
 await step(2);w=await state();assert.equal(w.phase,'open');assert.equal(w.doors,1);assert.equal(w.run.id,run.id)
 await capture('real-train-on-destination-platform')
 await move(toward,.55);assert.equal((await state()).mode,'passenger')
 await step(Math.max(.1,run.dep-(await state()).clock+2));assert.equal((await state()).phase,'driving')
 assert.deepEqual(errors,[]);console.log('PASS',from,to,'two separate gates, complete approximately 700 m public walk; waited, boarded and departed on',run.id)
 await checkFares(page,[from,to].map((e,i)=>[!!i,e[0],e==='H05'?'神谷町':'六本木一丁目']))
}finally{await browser.close()}
