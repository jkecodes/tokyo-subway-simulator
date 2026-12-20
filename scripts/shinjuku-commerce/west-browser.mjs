import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
// Use the live menu, production game keyboard and real WebGL materials. Only frame
// cadence and simulated time are controlled; no writes to player, ticket or train state.
const from=process.argv[2]||'M08',to=process.argv[3]||'M09'
import {westGeometry as g} from '../../src/shinjuku-west/geometry.ts'
import {arcadeSideWalk} from '../../src/shinjuku-commerce/sites.ts'
import {basename,resolve} from 'node:path'
const via=process.argv.includes('--seibu'),leaf=from===to,route=code=>code.slice(0,-2)
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage','--renderer-process-limit=2']})
try{
 const page=await browser.newPage({viewport:{width:750,height:460},locale:'en-US'}),errors=[]
 page.setDefaultTimeout(150000);page.on('pageerror',e=>{console.error('Page error',e.message);errors.push(e.message)})
 await page.addInitScript(()=>{localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',muted:true}));localStorage.setItem('ts:language:v1','en');Date.now=()=>Date.parse('2026-12-19T09:17:00+09:00')})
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
 const move=async(key,t)=>{if(t<=.014)return;await page.keyboard.down(key);await step(t);await page.keyboard.up(key)}
 const state=()=>page.evaluate(()=>{const k=window.__ride.world,w=k.walker,s=k.sim,a=k.commerce?.walk,st=k.footStation??s.current
   return {st:st.stop.code,mode:k.mode,side:st.side,edge:st.edge,d:w?.d,x:w?.x,stair:w?.stair,apron:w?.apron,top:w?.top,zone:w?.positionName,paid:w?.paid,
    phase:s.phase,doors:s.doors,clock:k.clockNow,wait:k.upcoming,run:k.timedRun,rot:k.rot.x,at:a?.travel,section:!!a,
    berth:st.d,half:k.course.halfTrain,trainLength:k.train.length,doorZ:k.train.doorPositions(0)[0],speed:s.speed}})
 const capture=async name=>{const data=await page.evaluate(()=>{const k=window.__ride.world;k.render(performance.now());
   const probe=document.createElement('canvas');probe.width=90;probe.height=48;const ctx=probe.getContext('2d');ctx.drawImage(k.canvas,0,0,90,48)
   const rgba=ctx.getImageData(0,0,90,48).data,colors=new Set();for(let i=0;i<rgba.length;i+=4)colors.add((rgba[i]>>3)*1024+(rgba[i+1]>>3)*32+(rgba[i+2]>>3))
   if(colors.size<4)throw Error('Viewport is effectively blank: '+colors.size+' colours');
   // Minimal concrete walls have fewer bands than a rail scene; preserve the real visible frame.
   return k.canvas.toDataURL('image/png').split(',')[1]})
  assert(data.length>3000);if(process.env.CAPTURE_DIR){await mkdir(process.env.CAPTURE_DIR,{recursive:true});await writeFile(process.env.CAPTURE_DIR+'/'+from+'-'+name+'.png',Buffer.from(data,'base64'))}}
 const go=async(d,x)=>{let w=await state(),rev=Math.cos(w.rot)<0
   if(x!=null)await move((x>w.x)!==rev?'KeyD':'KeyA',Math.abs(x-w.x)/2.35)
   w=await state();if(d!=null)await move((d>w.d)!==rev?'KeyW':'KeyS',Math.abs(d-w.d)/2.35)}
 const near=(a,b)=>assert(Math.abs(a-b)<.085,a+' not near '+b)
 let w=await state();console.log('started',from,w.side)
 await move(w.side>0?'KeyD':'KeyA',1.95);w=await state();assert.equal(w.zone,'platform');assert.equal(w.st,from)
 await page.keyboard.press('KeyR');await step(.04);w=await state();console.log('platform',w);await capture('origin-platform'); const stair=w.stair,apron=w.apron
 const solidLane=await page.evaluate(({to})=>{const w=window.__ride.world.walker,s=w.stair,a=w.apron;const lo=Math.min(w.d,to),hi=Math.max(w.d,to); const clear=(d,x)=>!w.solids.some(z=>d>z.d0-.28&&d<z.d1+.28&&x>z.x0-.28&&x<z.x1+.28);const candidates=Array.from({length:96},(_,i)=>a.minX+.08+i*(a.maxX-a.minX-.16)/95).filter(x=>Math.abs(x-s.x)>=s.width/2+.18);return candidates.find(x=>{for(let d=lo;d<=hi+.12;d+=.12)if(!clear(d,x))return false;for(let a=Math.min(x,w.x);a<=Math.max(x,w.x);a+=.08)if(!clear(w.d,a))return false;if(w.d>=s.d&&w.d<=w.top+.12&&(x-s.x)*(w.x-s.x)<0)return false;return true})},{to:stair.d-.9})
 const lanes=[[apron.minX,stair.x-stair.width/2-.23],[stair.x+stair.width/2+.23,apron.maxX]].filter(([a,b])=>b-a>.18).filter(([a,b])=>w.d<stair.d||w.d>w.top+.12||(w.x-stair.x)*((a+b)/2-stair.x)>0).sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]))
 assert(lanes.length);const lane=solidLane??(lanes[0][0]+lanes[0][1])/2;await go(null,lane);console.log('origin stair aisle',await state());near((await state()).x,lane);await go(stair.d-.9);console.log('origin stair foot',await state());near((await state()).d,stair.d-.9);await go(null,stair.x);await go(w.top+5.1)
 assert((await state()).paid);await page.keyboard.press('KeyX');await go(w.top+8.2);assert.equal((await state()).paid,false)
 console.log('walked from origin platform through gate')
 await page.keyboard.press('KeyF');assert((await state()).section)
 await page.locator('#game canvas:visible').first().click({position:{x:100,y:100}})
 await page.waitForFunction(()=>document.pointerLockElement===window.__ride.world.canvas)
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

 const walkSite=()=>page.evaluate(()=>window.__ride.world.commerce?.walk.site.id)
 const seam=async(id,destination)=>{
  const chooser=page.locator('#foot-commerce-choice select')
  await step(.04)
  const choices=await chooser.locator('option').evaluateAll(nodes=>nodes.map(o=>o.value))
  assert(choices.includes(id),JSON.stringify({choices,id,site:await walkSite()}))
  if(choices.length>1)await chooser.selectOption(id)
  await page.keyboard.press('KeyF');await step(.06)
  assert.equal(await walkSite(),destination)
 }
 await follow([g.promenade.at(-1)])
 await seam('shinjuku-promenade-west:out','shinjuku-west')
 await follow([...g.promenade].reverse())
 await follow(g.reroute)
 assert(!await page.evaluate(()=>window.__ride.world.commerce.walk.near))
 await move('KeyS',.76);await capture('odakyu-public-side');await follow([g.reroute.at(-1)])
 const split=g.reroute.findIndex(p=>p[0]===-85&&p[1]===120)
 await follow(g.reroute.slice(split,-1).reverse())
 await follow(g.keio)
 assert(!await page.evaluate(()=>window.__ride.world.commerce.walk.near))
 await move('KeyS',.76);await capture('keio-public-side');await follow([g.keio.at(-1)])
 await follow([g.mall[0]]);await follow(g.mall)
 await capture('keio-mall-exit')
 await seam('shinjuku-west-mall-stair:out','shinjuku-west-koshu-stair')
 await follow(g.stairs);await capture('exit-3-above-street')
 await seam('shinjuku-west-koshu-street:out','shinjuku-west-koshu')
 await follow(g.street.slice(0,9));await capture('koshu-crossing')
 await follow(g.street.slice(9));await capture('koshu-public-sidewalk')
 await seam('shinjuku-west-koshu-busta:out','takashimaya-deck')
 await capture('busta-deck-arrival')
 assert.deepEqual(errors,[])
 console.log('PASS West Shinjuku after Dec 19: M08 → public B1 (Odakyu/Keio/Keio Mall) → Exit 3 → Koshu-kaido sidewalks → Busta public deck')
}finally{await browser.close()}
