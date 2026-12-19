import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
// Use the live menu, production game keyboard and real WebGL materials. Only frame
// cadence and simulated time are controlled; no writes to player, ticket or train state.
const from=process.argv[2]||'M17',to=process.argv[3]||'T09'
const route=code=>code.slice(0,-2)
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage','--renderer-process-limit=2']})
try{
 const page=await browser.newPage({viewport:{width:750,height:460},locale:'en-US'}),errors=[]
 page.setDefaultTimeout(150000);page.on('pageerror',e=>{console.error('Page error',e.message);errors.push(e.message)})
 await page.addInitScript(()=>{localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',muted:true}));localStorage.setItem('ts:language:v1','en');Date.now=()=>Date.parse('2026-12-18T09:17:00+09:00')})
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
 // The static shell paints before the rail network and action listeners finish mounting.
 await page.waitForFunction(()=>document.querySelector('#jst')?.textContent?.includes(':'))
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
 const move=async(key,t)=>{if(t<=.014)return;await page.keyboard.down(key);await step(t);await page.keyboard.up(key)}
 const state=()=>page.evaluate(()=>{const k=window.__ride.world,w=k.walker,s=k.sim,a=k.commerce?.walk,st=k.footStation??s.current
   return {st:st.stop.code,mode:k.mode,side:st.side,edge:st.edge,d:w?.d,x:w?.x,stair:w?.stair,apron:w?.apron,top:w?.top,zone:w?.positionName,paid:w?.paid,
    phase:s.phase,doors:s.doors,clock:k.clockNow,wait:k.upcoming,run:k.timedRun,rot:k.rot.x,at:a?.travel,section:!!a,
    berth:st.d,half:k.course.halfTrain,trainLength:k.train.length,doorZ:k.train.doorPositions(0)[0],speed:s.speed}})
 const capture=async name=>{const data=await page.evaluate(()=>{const k=window.__ride.world;k.render(performance.now());
   const probe=document.createElement('canvas');probe.width=90;probe.height=48;const ctx=probe.getContext('2d');ctx.drawImage(k.canvas,0,0,90,48)
   const rgba=ctx.getImageData(0,0,90,48).data,colors=new Set();for(let i=0;i<rgba.length;i+=4)colors.add((rgba[i]>>3)*1024+(rgba[i+1]>>3)*32+(rgba[i+2]>>3))
   if(colors.size<12)throw Error('Viewport lacks scene content: '+colors.size+' colours')
   return k.canvas.toDataURL('image/png').split(',')[1]})
  assert(data.length>3000);if(process.env.CAPTURE_DIR){await mkdir(process.env.CAPTURE_DIR,{recursive:true});await writeFile(process.env.CAPTURE_DIR+'/'+from+'-'+to+'-'+name+'.png',Buffer.from(data,'base64'))}}
 const go=async(d,x)=>{let w=await state(),rev=Math.cos(w.rot)<0
   if(x!=null)await move((x>w.x)!==rev?'KeyD':'KeyA',Math.abs(x-w.x)/2.35)
   w=await state();if(d!=null)await move((d>w.d)!==rev?'KeyW':'KeyS',Math.abs(d-w.d)/2.35)}
 const near=(a,b)=>assert(Math.abs(a-b)<.085,a+' not near '+b)
 let w=await state();console.log('started',from,w.side)
 await move(w.side>0?'KeyD':'KeyA',1.95);w=await state();assert.equal(w.zone,'platform');assert.equal(w.st,from)
 const stair=w.stair,apron=w.apron
 const lanes=[[apron.minX,stair.x-stair.width/2-.23],[stair.x+stair.width/2+.23,apron.maxX]].filter(([a,b])=>b-a>.18).filter(([a,b])=>w.d<stair.d||w.d>w.top+.12||(w.x-stair.x)*((a+b)/2-stair.x)>0).sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]))
 assert(lanes.length);await go(null,(lanes[0][0]+lanes[0][1])/2);await go(stair.d-.9);near((await state()).d,stair.d-.9);await go(null,stair.x);await go(w.top+5.1)
 assert((await state()).paid);await page.keyboard.press('KeyE');await go(w.top+8.2);assert.equal((await state()).paid,false)
 console.log('walked from origin platform through gate')
 await page.keyboard.press('KeyF');assert((await state()).section)
 await page.locator('#game canvas:visible').first().click({position:{x:100,y:100}})
 await page.waitForFunction(()=>document.pointerLockElement===window.__ride.world.canvas)
 const targets=await page.evaluate(({to})=>{const w=window.__ride.world.commerce.walk,g=w.site.guide,e=w.site.ends.find(p=>p.code===to);
   const nearest=p=>g.reduce((b,q,i)=>Math.hypot(q[0]-p[0],q[1]-p[1])<Math.hypot(g[b][0]-p[0],g[b][1]-p[1])?i:b,0)
   const a=nearest(w.origin.point),b=nearest(e.point);const ps=a>b?g.slice(b,a+1).reverse():g.slice(a,b+1);return [...ps.flatMap(p=>w.site.id==='coredo'&&p[0]===0&&p[1]===-137?[p,[24,-137],p]:[p]),e.point]
  },{to})
 async function follow(points){await page.evaluate(ps=>{
   const game=window.__ride,w=game.world.commerce.walk
   const key=(type,code)=>document.body.dispatchEvent(new KeyboardEvent(type,{code,key:code.slice(3).toLowerCase(),bubbles:true}))
   for(const [x,z] of ps){const dx=x-w.x,dz=z-w.z,n=Math.hypot(dx,dz);if(n<.025)continue
     const yaw=Math.atan2(-dx,-dz);let delta=Math.atan2(Math.sin(yaw-w.look),Math.cos(yaw-w.look))
     document.dispatchEvent(new MouseEvent('mousemove',{bubbles:true,movementX:Math.round(-delta/.00435)}))
     key('keydown','KeyW');window.__step(n/2.35);key('keyup','KeyW')
     if(Math.hypot(w.x-x,w.z-z)>.32)throw Error('Physical collision at '+[x,z]+'; reached '+[w.x,w.z])
   }
 },points)}
 const m=Math.floor(targets.length/2);await follow(targets.slice(0,m))
 if(!await page.evaluate(()=>window.__ride.world.commerce.walk.near?.code)){
   await page.keyboard.press('KeyF');assert.equal((await state()).section,true);assert.equal((await state()).st,from)
 }
 await capture('public-walk');await follow(targets.slice(m));assert.equal(await page.evaluate(()=>window.__ride.world.commerce.walk.near?.code),to);await page.evaluate(()=>{const w=window.__ride.world.commerce.walk,desired=w.near.facing+Math.PI;const delta=Math.atan2(Math.sin(desired-w.look),Math.cos(desired-w.look));document.dispatchEvent(new MouseEvent('mousemove',{bubbles:true,movementX:Math.round(-delta/.00435)}))});await capture('destination')
 await page.evaluate(()=>{document.exitPointerLock();delete window.__ride;delete window.__step})
 // Once the actual station transition has started, release the previous test handle
 // before allocating a second WebGL world. No simulation or player field is changed.
 await page.keyboard.press('KeyF')
 await (await page.context().newCDPSession(page)).send('HeapProfiler.collectGarbage').catch(()=>{})
 await page.waitForFunction(c=>window.__ride?.sim.current.stop.code===c&&window.__ride?.world.onPlatform,to,{timeout:240000})
 w=await state();assert.equal(w.st,to);assert.equal(w.paid,false);assert.equal(w.zone,'unpaid-concourse')
 await go(w.top+3);assert.equal((await state()).paid,false);near((await state()).d,w.top+4.625)
 await page.keyboard.press('KeyE');await go(w.stair.d-1);w=await state();assert(w.paid&&w.zone==='platform')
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
 assert.deepEqual(errors,[]);console.log('PASS',from,to,'two separate gates, continuous outside-gate physical walk; waited, boarded and departed on',run.id)
}finally{await browser.close()}
