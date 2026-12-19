import {boardTestStation} from '../board-test-station.mjs'
// Actual map → Ride → Game.key/frame → RailWorld/WebGL. Use deterministic frame time in software
// Chromium so slow shader compilation cannot consume the 5-second starting dwell before input.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {basename,resolve} from 'node:path'
import {mkdir,writeFile} from 'node:fs/promises'
async function verify(){
const passageQA=process.argv.includes('--public-passage'),kanda=process.argv.includes('--kanda-north')
const controlsKiosk=process.argv.includes('--controls-kiosk'),kioskTouch=process.argv.includes('--touch-kiosk')
const ticketTokyo=process.argv.includes('--ticket-tokyo')||controlsKiosk
const entranceName=kanda?'kanda-north':'ginza-a3-on-foot',frontMaterial=kanda?'field-front-kanda-north':'field-front-ginza-a3'
const tickets=process.argv.includes('--tickets')
const left=process.argv.includes('--left'), waiting=process.argv.includes('--waiting'),roundTrip=process.argv.includes('--reboard-after-walk')
const base='http://127.0.0.1:'+Number(process.env.PORT||5287),original=process.argv.includes('--baseline')
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:process.env.HARDWARE?['--enable-gpu']:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage','--renderer-process-limit=2','--js-flags=--max-old-space-size=640']})
try{
  const page=await browser.newPage({hasTouch:kioskTouch,viewport:controlsKiosk?(kioskTouch?{width:390,height:844}:{width:960,height:720}):passageQA?{width:1180,height:800}:{width:600,height:410},locale:'en-US'}),errors=[]
  page.setDefaultTimeout(120000) // software WebGL may compile during the visible ride-button animation
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('503'))console.log('console',m.text().slice(0,150))})
  // Optional software-GPU mode: only inherited station shading/textures change. The
  // platform board still paints its production CanvasTexture, checked below.
  if(process.env.WALK_TEXTURE_DIR)await page.route('**/materials/*.jpg',r=>r.fulfill({path:resolve(process.env.WALK_TEXTURE_DIR,basename(new URL(r.request().url()).pathname)),contentType:'image/jpeg'}))
  if(process.argv.includes('--flat-station'))await page.route(/\/src\/scene\/post\.ts(\?|$)/,async r=>{
    const response=await r.fetch();await r.fulfill({response,body:(await response.text())+`
      const flat=new T.MeshBasicMaterial({color:0x89a4b1});Film.prototype.prepare=async()=>{};
      Film.prototype.render=function(scene,camera){const prev=scene.overrideMaterial;scene.overrideMaterial=flat;try{this.renderer.setRenderTarget(null);this.renderer.render(scene,camera)}finally{scene.overrideMaterial=prev}}`})
  })
  if(process.argv.includes('--no-platform-screens'))await page.route(/\/src\/scene\/station\.ts(\?|$)/,async r=>{
    const response=await r.fetch();await r.fulfill({response,body:(await response.text())+'\nStation.prototype.platformDoors=()=>{};'})
  })
  if(waiting||roundTrip)await page.addInitScript(t=>{Date.now=()=>Date.parse(t)}, roundTrip?'2026-12-18T10:15:00+09:00':'2026-12-18T10:17:00+09:00')
  await page.route('**/api/live*',r=>r.fulfill({status:503,body:'{}'}))
  await page.addInitScript(()=>{localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',muted:true}));localStorage.setItem('ts:language:v1','en')})
  await page.route(/\/src\/game\.ts(\?|$)/,async r=>{
    const resp=await r.fetch(),body=await resp.text()
    await r.fulfill({response:resp,body:body+`
    const __originalBegin=Game.prototype.begin
    Game.prototype.begin=function(){
      window.__ride=this;const tick=this.frame,game=this
      this.frame=()=>{} // tester owns frame cadence, not game state
      __originalBegin.call(this)
      window.__tick=(seconds)=>{
        const draw=game.world.render, raf=window.requestAnimationFrame;
        try{
          window.requestAnimationFrame=()=>0;game.world.render=()=>{}
          for(let i=0;i<Math.ceil(seconds*30);i++)tick(game.last+1000/30)
        } finally{game.world.render=draw;window.requestAnimationFrame=raf}
        // Optional software-GPU audit: still run scene advance, poses and lighting on
        // every input, but draw the expensive final film only at explicit captures.
        const film=game.world.film, paint=film?.render
        try{
          if(${!!process.env.INSPECT_CAPTURE_ONLY}&&film)film.render=()=>{}
          draw.call(game.world,performance.now())
        }finally{if(film)film.render=paint}
      }
    };`})
  })
  await page.goto(base+'/?photo=0'+(process.argv.includes('--clock-tw')?'&lang=zh-Hant':''),{waitUntil:'domcontentloaded'})
  if(controlsKiosk){const t=setInterval(async()=>{try{console.log('KIOSK QA state:',await page.evaluate(()=>[document.title,document.querySelector('dialog:modal h2')?.textContent,document.querySelector('#boot')?.textContent?.slice(0,120),window.__ride?.stage,document.querySelector('.ticket-machine-dialog footer')?.textContent]))}catch{}},20000);t.unref()}
  const act=v=>page.locator('[data-do="'+v+'"]:visible').first().click()
  await page.waitForSelector('#card');await act('search');await page.locator('#query').fill(kanda?'Kanda':left?'Shimbashi':'Ginza')
  await boardTestStation(page,ticketTokyo?'JC':kanda?'J':'G',ticketTokyo?0:kanda?1:left?7:8,tickets&&!left?-1:1);await act('ride')
  await page.waitForFunction(()=>window.__ride?.stage==='on',null,{timeout:180000})
  assert(await page.locator('#view').evaluate(el=>el.getContext('webgl2')?.drawingBufferWidth>0))
  const snap=()=>page.evaluate(()=>{const {sim:s,world:k}=window.__ride,w=k.walker
    return {mode:k.mode,phase:s.phase,side:s.current.side,elapsed:s.elapsed,rot:k.rot.x,seat:k.seat,station:k.footStation?.stop.code,zone:w?.positionName,d:w?.d,x:w?.x,paid:w?.paid,permit:w?.permit,notice:w?.notice,stair:w?.stair,apron:w?.apron,gate:w?.top+4.6,top:w?.top,lat:w?.lateral,hub:w?.hub,visited:w?.publicTrail,branch:w?.top+8.2}})
  const tick=s=>page.evaluate(n=>window.__tick(n),s)
  const move=async(code,s)=>{await page.keyboard.down(code);await tick(s);await page.keyboard.up(code)}
  const capture=async(name)=>{if(process.env.CAPTURE_DIR){await mkdir(process.env.CAPTURE_DIR,{recursive:true})
    if(process.env.INSPECT_CAPTURE_ONLY){ // draw with the real production camera/film; read before the buffer is discarded
      const raw=await page.evaluate(()=>{const w=window.__ride.world;w.render(performance.now());return w.canvas.toDataURL('image/png').split(',')[1]})
      await writeFile(resolve(process.env.CAPTURE_DIR,name+'.png'),Buffer.from(raw,'base64'))
    }else await page.locator('#view').screenshot({path:process.env.CAPTURE_DIR+'/'+name+'.png',timeout:90000})
  }}
  const inspectCapture=async(name)=>{
    if(!process.env.INSPECT_DIR)return
    const png=await page.evaluate(()=>{
      const {world}=window.__ride;world.render(performance.now())
      return world.canvas.toDataURL('image/png').split(',')[1]
    })
    await mkdir(process.env.INSPECT_DIR,{recursive:true})
    await writeFile(resolve(process.env.INSPECT_DIR,name+'.png'),Buffer.from(png,'base64'))
  }
  const init=await snap(),out=init.side>0?'KeyD':'KeyA',back=init.side>0?'KeyA':'KeyD'
  console.log('initial',init)
  if(original){
    await move(out,1.8);const result=await snap();assert.equal(result.mode,'passenger');console.log('REPRO: WASD at starting open door blocked; lateral offset',result.seat)
    await page.keyboard.press('KeyG');assert.equal((await snap()).mode,'platform')
    await tick(5);assert.equal((await snap()).mode,'passenger');console.log('REPRO: closing doors teleport passenger back onto train')
  }else{
    const go=async(d,x)=>{
      let w=await snap()
      if(x!==undefined&&Math.abs(x-w.x)>.035)await move(x>w.x?'KeyD':'KeyA',Math.abs(x-w.x)/2.35)
      w=await snap()
      if(d!==undefined&&Math.abs(d-w.d)>.035)await move(d>w.d?'KeyW':'KeyS',Math.abs(d-w.d)/2.35)
    }
    await move(back,.75);assert.equal((await snap()).mode,'passenger','wrong side is solid')
    await move(out,1.95);let w=await snap();assert.equal(w.zone,'platform')
    await move(back,.50);assert.equal((await snap()).mode,'passenger','can step aboard again')
    await move(out,1.20);w=await snap();assert.equal(w.zone,'platform');const origin=w.station,doorD=w.d
    await tick(10);assert.equal((await snap()).phase,'driving');assert.equal((await snap()).station,origin)
    await page.keyboard.press('KeyG');assert.equal((await snap()).mode,'platform','cannot board moving train')
    const checkNextTrain=async()=>{
      const info=()=>page.evaluate(()=>{const k=window.__ride.world,st=k.footStation??k.sim.current
        const sign=k.stations.get(st.index).labels,tex=k.kit.material(sign.led).map
        return {clock:k.clockNow,active:k.timedRun?.id??null,number:k.activeNumber,rows:k.boardAt(st).map(v=>({id:v.id,dep:v.dep,arr:v.arr,basis:v.basis})),tex:tex.version,paint:tex.image.toDataURL(),phase:k.sim.phase,door:k.sim.doors,speed:k.sim.speed,position:k.sim.position,platform:st.d}
      })
      if(process.argv.includes('--clock-tw')){
        assert.match(await page.locator('[data-act=access-wait]').innerText(),/^等到下一班列車進站前 \d{2}:\d{2} \(J\)$/)
        await page.evaluate(()=>{
          const ctx=CanvasRenderingContext2D.prototype,draw=ctx.fillText,k=window.__ride.world
          const led=k.kit.material(k.stations.get(k.footStation.index).labels.led).map.image
          window.__clockPaint=[]
          ctx.fillText=function(text,x,y,...rest){
            if(this.canvas===led&&x===887&&y===27)
              window.__clockPaint.push(text)
            return draw.call(this,text,x,y,...rest)
          }
        })
        await tick(5.1)
        const check=async()=>{const {clock}=await info();assert.equal(await page.evaluate(()=>window.__clockPaint.at(-1)),new Date((clock+9*3600)*1000).toISOString().slice(11,16))}
        await check()
        const clockBeforePause=(await info()).clock
        await page.keyboard.press('KeyP');await tick(8)
        assert.equal((await info()).clock,clockBeforePause,'simulation clock must not run while paused')
        await check();await page.keyboard.press('KeyP')
        console.log('PASS pause, zh-Hant platform-wait control and JST painted into station LED')
      }
      const before=await info(),next=before.rows[0];assert.equal(next.basis,'pattern')
      assert(before.paint.length>1200)
      await move(back,1.5);w=await snap();const edge=w.x;await move(back,.6);assert.equal((await snap()).x,edge)
      assert.equal((await snap()).mode,'platform','track bounds hold without boarding regardless of platform screens')
      if(process.argv.includes('--natural'))await tick(next.arr-30-(await info()).clock)
      else await page.keyboard.press('KeyJ')
      await tick(.1)
      if(process.argv.includes('--clock-tw')){
        const {clock}=await info()
        assert.equal(await page.evaluate(()=>window.__clockPaint.at(-1)),new Date((clock+9*3600)*1000).toISOString().slice(11,16))
      }
      let shown=await info(),secs=next.arr-shown.clock
      assert(secs>0,'the player sees an actual approach')
      assert.equal(shown.active,next.id);assert(shown.position<shown.platform);assert(shown.speed>0)
      const anchor=await snap();await move(back,.35);assert.equal((await snap()).mode,'platform','approaching train is not boardable')
      await tick(Math.max(0,next.arr-(await info()).clock)+.3)
      assert.equal((await info()).phase,'opening');await move(back,.25);assert.equal((await snap()).mode,'platform')
      await tick(2);shown=await info();assert.equal(shown.phase,'open');assert.equal(shown.active,next.id)
      assert.equal(shown.rows[0].id,next.id);assert.equal(shown.door,1);assert.equal(shown.position,shown.platform)
      assert.equal((await snap()).d,anchor.d);assert.equal((await snap()).x,anchor.x)
      await tick(5);const second=await info();assert.notEqual(second.paint,shown.paint,'physical LED canvas actually repainted in another language')
      if(process.env.CAPTURE_DIR){
        await mkdir(process.env.CAPTURE_DIR,{recursive:true})
        for(const [name,data] of [['board-berthed',shown.paint],['board-language',second.paint]])await writeFile(resolve(process.env.CAPTURE_DIR,name+'.png'),Buffer.from(data.split(',')[1],'base64'))
      }
      await move(back,.55);assert.equal((await snap()).mode,'passenger','board a DIFFERENT scheduled train via the open, aligned doorway with WASD')
      await tick(Math.max(0,next.dep-(await info()).clock)+2);assert.equal((await info()).phase,'driving')
      assert.equal((await snap()).mode,'passenger');assert(!(await info()).rows.some(row=>row.id===next.id),'departed run no longer advertised')
      console.log('PASS scheduled wait, approach, dock, board & depart; LED advanced:',next.id,'→',(await info()).rows.map(v=>v.id))
      await inspectCapture('next-service');await capture('next-service');assert.deepEqual(errors,[])
    }
    if(waiting){await checkNextTrain();return}
    await capture('platform')
    const reached=(value,target,label)=>assert(Math.abs(value-target)<.081,label+': '+value+' vs '+target)
    const exitStation=async()=>{
      // Follow the landing, not the track. Speak to the real keyboard handler; inspect local metre coordinates only to plan directions.
      // After alighting, a rider can be anywhere across the platform. Walking
      // straight toward the rear of a stair enclosure does not enter its flight.
      // Choose a legal side aisle, walk past the stairs, then approach their foot.
      w=await snap()
      const stair=w.stair,apron=w.apron,margin=.22
      const aisles=[[apron.minX,stair.x-stair.width/2-margin],[stair.x+stair.width/2+margin,apron.maxX]]
        .filter(([a,b])=>b-a>.18)
        .filter(([a,b])=>w.d<stair.d||w.d>w.top+.12||(w.x-stair.x)*((a+b)/2-stair.x)>0)
        .sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]))
      assert(aisles.length,'there must be a clear side aisle to the stair foot')
      const lane=(aisles[0][0]+aisles[0][1])/2,foot=stair.d-1
      // go() uses key events quantized to 30 Hz, i.e. at most 7.84 cm per tick.
      await go(undefined,lane);reached((await snap()).x,lane,'platform side aisle')
      await go(foot);w=await snap();reached(w.d,foot,'passed the stair enclosure');assert.equal(w.zone,'platform')
      await go(undefined,stair.x);reached((await snap()).x,stair.x,'aligned before first step')
      await go(stair.d+stair.run/2);w=await snap();assert.equal(w.zone,'platform-stairs')
      await inspectCapture('stair-midpoint')
      if(process.argv.includes('--entrance-preview')){
        await go(w.top+.9);await page.waitForTimeout(650);await tick(.03)
        await inspectCapture(kanda?'kanda-gate':'ginza-gate')
      }
      await go(w.gate-.45)
      w=await snap();assert.equal(w.zone,'paid-concourse');assert(w.paid)
      await move('KeyW',.7);w=await snap();assert(w.paid);assert.equal(w.notice,'tap')
      await capture('inside-gate');await page.keyboard.press('KeyX');await move('KeyW',.48);w=await snap();assert(!w.paid);assert.equal(w.permit,0)
      return lane
    }
    const lane=await exitStation()
    if(tickets){
      const press=async action=>{
        await page.locator('[data-act='+action+']').click({timeout:5000})
        await tick(.04)
      }
      const wallet=()=>page.evaluate(()=>window.__ride.world.fares)
      const verifyLock=process.argv.includes('--legacy-pointer')
      const locked=()=>page.waitForFunction(()=>document.pointerLockElement?.id==='view',null,{timeout:6000})
      const unlocked=()=>page.waitForFunction(()=>!document.pointerLockElement,null,{timeout:6000})
      if(verifyLock){
        const openPoint=await page.locator('#view').evaluate(canvas=>{
          const r=canvas.getBoundingClientRect()
          for(const [x,y] of [[.75,.45],[.9,.5],[.7,.7],[.46,.46],[.49,.2]]){
            const a=r.left+x*r.width,b=r.top+y*r.height
            if(document.elementFromPoint(a,b)===canvas)return {x:a,y:b}
          }
          return null
        })
        assert(openPoint,'an uncovered part of the game canvas must remain clickable')
        await page.mouse.click(openPoint.x,openPoint.y);await locked()
        await page.keyboard.press('KeyQ');await tick(.04);await unlocked()
        assert((await wallet()).open)
      }else await press('fare-machine')
      await press('fare-charge')
      assert.equal((await wallet()).ic,1000)
      if(process.env.CAPTURE_DIR)await page.screenshot({path:resolve(process.env.CAPTURE_DIR,'machine.png')})
      if(verifyLock){
        await page.keyboard.press('Escape');await tick(.04);await locked()
        assert(!(await wallet()).open)
        assert.equal(await page.evaluate(()=>window.__ride.stage),'on')
        await page.keyboard.press('KeyQ');await tick(.04);await unlocked()
        assert((await wallet()).open)
      }
      await press('fare-paper')
      if(verifyLock){
        assert(!(await wallet()).open);await locked()
        if(process.env.CAPTURE_DIR)await page.screenshot({path:resolve(process.env.CAPTURE_DIR,'machine-closed.png')})
        console.log('PASS locked POV → Q unlock → click IC top-up → Esc relock → Q unlock → click paper purchase → automatic relock')
        // Layout clicks under test can change mouse yaw; reorient to the reader
        // with the same public shortcut a player uses before the old fare path.
        if(Math.abs((await snap()).rot)>.015)await page.keyboard.press('KeyR')
      }
      assert.equal((await wallet()).cash,820)
      assert.match(await page.locator('#foot').innerText(),/Insert ticket/)
      await page.keyboard.press('KeyX')
      assert((await wallet()).ticket)
      await move('KeyS',.8)
      assert((await snap()).paid)
      assert(!(await wallet()).ticket)
      assert((await wallet()).riding.paper)
      assert.equal((await wallet()).riding.to,left?'G09':'G08')
      const paperTrip=process.argv.includes('--paper-trip')
      if(!paperTrip){
        await page.keyboard.press('KeyX');await move('KeyW',.85)
        assert(!(await snap()).paid)
        await page.keyboard.press('KeyX');await move('KeyS',.9)
        assert.equal((await wallet()).riding.paper,false)
      }
      if(roundTrip){
        await go(w.stair.d-1)
        assert.equal((await snap()).zone,'platform')
        await go(undefined,lane)
        await go(doorD)
        reached((await snap()).d,doorD,'original door bay')
        await checkNextTrain()
        for(let i=0;i<90&&(await snap()).phase!=='open';i++)await tick(2)
        assert.equal((await snap()).phase,'open')
        await page.keyboard.press('KeyG')
        assert.equal((await snap()).station,left?'G09':'G08')
        assert.equal((await wallet()).ic,1000)
        await exitStation()
        const balance=paperTrip?1000:822
        assert.equal((await wallet()).ic,balance)
        assert.equal((await wallet()).riding,undefined)
        await tick(.5)
        assert.equal((await wallet()).ic,balance)
        assert.match(await page.locator('#foot').innerText(),paperTrip?/Ticket collected/:/Balance ¥822/)
        if(process.env.CAPTURE_DIR)await page.screenshot({path:resolve(process.env.CAPTURE_DIR,'receipt.png')})
        console.log('PASS',paperTrip?'paper':'IC',origin,'to',w.station,'IC balance',balance)
      }
      assert.deepEqual(errors,[])
      console.log('PASS ticket purchase, top-up and paper crossing')
      return
    }
    if(controlsKiosk){const {verifyKioskControls}=await import('./kiosk-controls-qa.mjs');await verifyKioskControls({page,go,tick,snap,touch:kioskTouch,dir:process.env.KIOSK_OUT});assert.deepEqual(errors,[]);return}
    if(process.argv.includes('--ticket-machine')||ticketTokyo){
      await go(w.top+7.06);await tick(.12)
      const openMachine=page.locator('[data-act=ticket-machine]');assert(await openMachine.isVisible());await openMachine.click();const dialog=page.locator('dialog:modal');await dialog.waitFor()
      const opt=id=>dialog.locator(`[data-action="${id}"]`),footer=()=>dialog.locator('footer').innerText()
      assert.match(await footer(),/5,000/);await opt('top-up').click();await opt('a:500').click();await opt('commit').click();assert.match(await footer(),/1,500/);assert.match(await footer(),/4,500/)
      await opt('home').click();await opt('purchase').click();const dest=dialog.locator('button[data-action^="o:"]').first();await dest.click();await opt('p:ordinary').click();await opt('commit').click();assert.match(await footer(),/4,320/)
      if(process.env.CAPTURE_DIR){await mkdir(process.env.CAPTURE_DIR,{recursive:true});await page.screenshot({path:process.env.CAPTURE_DIR+(ticketTokyo?'/tokyo-ticket-sale.png':'/ginza-ticket-sale.png')})}
      await dialog.getByRole('button',{name:'Leave machine'}).click()
      if(ticketTokyo){
        await go(w.top+9.02);await tick(.1);await openMachine.click();assert.match(await dialog.innerText(),/Reserved/i);assert(await opt('purchase').isDisabled());await dialog.getByRole('button',{name:'Leave machine'}).click()
        await go(w.top+11.0);await tick(.1);await openMachine.click();await opt('change').click();await opt('t:T1').click();await dialog.locator('button[data-action^="o:"]').nth(1).click();await opt('p:ordinary').click();await opt('commit').click();await opt('home').click();await opt('refund').click();await opt('t:T2').click();await opt('commit').click();assert.match(await footer(),/4,500/);await dialog.getByRole('button',{name:'Leave machine'}).click()
        await go(w.gate+.48);await page.keyboard.press('KeyX');await move('KeyS',.50);assert((await snap()).paid);console.log('PASS Tokyo: local machine, unavailable reserved inventory, staffed change and refund, entered on IC');assert.deepEqual(errors,[]);return
      }
      await go(w.gate+.48);await page.keyboard.press('KeyX');await move('KeyS',.50);assert((await snap()).paid)
      const book=()=>page.evaluate(async()=>{const a=await import('/src/fares/adapter.ts');return {cash:a.virtualWallet.cash,ic:a.virtualWallet.ic,tickets:[...a.virtualWallet.tickets.values()].map(t=>({state:t.state,to:t.product.destination.station}))}})
      assert.deepEqual((await book()).tickets.map(t=>t.state),['entered']);await page.keyboard.press('KeyX');await move('KeyW',.8);assert(!(await snap()).paid);assert.deepEqual((await book()).tickets.map(t=>t.state),['unused']);assert.equal((await book()).ic,1500)
      console.log('PASS: walked out, opened Ginza machine, topped up 500, bought paper ticket, re-entered on paper rather than IC, cancelled same-station entry without debiting IC',await book())
    }
    await move('KeyS',.8);w=await snap();assert(!w.paid);assert.equal(w.notice,'tap')
    await page.keyboard.press('KeyX');await move('KeyS',.48);assert((await snap()).paid)
    await page.keyboard.press('KeyX');await move('KeyW',.85);w=await snap();assert(!w.paid)
    if(w.hub){
      await go(w.branch);
      if(passageQA){
        // Same rightward strafe and unchanged look direction as the ordinary walk fixture.
        const newArcade=await page.evaluate(()=>!!window.__ride.world.walker.arcadeRoute)
        await page.keyboard.press('KeyM');await tick(.05) // inspect environment, not HUD directions
        const ray=()=>page.evaluate(async()=>{
          const k=window.__ride.world,T=await import('/node_modules/.vite/deps/three.js')
          k.scene.updateMatrixWorld(true)
          const hit=(x,y)=>{
            const ray=new T.Raycaster();ray.setFromCamera({x,y},k.camera)
            return ray.intersectObjects(k.scene.children,true).filter(h=>{let o=h.object;while(o){if(!o.visible)return false;o=o.parent}return true}).slice(0,1).map(h=>[h.object.parent?.name,h.object.material?.name,+h.distance.toFixed(2)])[0]??null
          }
          return {center:hit(0,0),left:hit(-.6,0),right:hit(.6,0),floor:hit(0,-.9),cam:k.camera.position.toArray(),hub:k.walker.hub,dest:k.walker.destination,paid:k.walker.paid}
        })
        await move('KeyD',.90)
        const threshold=await ray();console.log('THRESHOLD:',threshold)
        if(newArcade)assert(threshold.center[2]>10,'looking straight ahead just inside the side opening sees down the hall')
        await capture('passage-threshold');await move('KeyD',2.60)
        assert.equal((await snap()).zone,'public-passage')
        const sideView=await ray();console.log('STRAFE:',sideView);assert.equal(sideView.paid,false);assert.equal(sideView.dest,'hibiya-arcade');
        if(newArcade){for(const hit of [sideView.center,sideView.left,sideView.right])assert(hit[2]>3,'sideways input does not leave the gaze on a near wall');assert(sideView.center[2]>10,'direct sight along the playable gallery')}else assert.equal(sideView.center[1],process.argv.includes('--before-passage')?'porcelain':'passage-way:hibiya-arcade:→');await capture('passage-strafe')
        // Use production free-look; no forced auto-turn when walking sideways.
        await page.evaluate(()=>window.__ride.world.look(-Math.PI/2/.00435,0));await tick(.04)
        console.log('AXIAL:',await ray());await capture('passage-axial')
        await page.evaluate(()=>window.__ride.world.look(Math.PI/2/.00435,0));await tick(.04)
        if(newArcade){await move('KeyW',4.6);await capture('passage-walk');await move('KeyW',3.6)}else await move('KeyD',5.5)
      }else if(await page.evaluate(()=>!!window.__ride.world.walker.arcadeRoute)){await move('KeyD',3.5);await move('KeyW',8.2)}else await move('KeyD',9);
      w=await snap();assert.equal(w.zone,'public-passage');assert(w.visited.length>=2,'walk to named connected node')
      await capture('underground-passage')
      if(await page.evaluate(()=>!!window.__ride.world.walker.arcadeRoute)){
        assert.equal(w.hub,'hibiya-arcade')
        const y=w.d
        await page.evaluate(()=>window.__ride.world.look(Math.PI/.00435,0));await tick(.05)
        await capture('passage-return');await move('KeyW',(y-w.branch)/2.35)
        await page.evaluate(()=>window.__ride.world.look(-Math.PI/.00435,0));await tick(.05)
      }
      await move('KeyA',(w.x-w.stair.x)/2.35);w=await snap();assert.equal(w.zone,'unpaid-concourse')
    }else assert(left||kanda,'Ginza should have a verified unpaid link')
    await go(w.top+22);w=await snap();assert.equal(w.zone,w.stair.exitLanding===false?'unpaid-concourse':'exit-top');const limit=w.d;await move('KeyW',2);assert.equal((await snap()).d,limit)
    await capture('exit-landing')
    if(process.argv.includes('--entrance-preview')){
      const ex=page.locator('[data-act=access-exterior]')
      assert.match(await ex.innerText(),kanda?/北口/:/A3/);await ex.click();await tick(.08)
      // Let offline street tile reads settle; production uploads at most one tile per frame.
      for(let i=0;i<10;i++){await page.waitForTimeout(65);await tick(.04)}
      const state=await page.evaluate(async frontMaterial=>{
        const k=window.__ride.world,T=await import('/node_modules/.vite/deps/three.js')
        const ray=new T.Raycaster(),matches=[]
        k.scene.updateMatrixWorld(true)
        const projected=[]
        k.scene.traverse(mesh=>{
          if(mesh.material?.name!==frontMaterial||!mesh.isInstancedMesh)return
          for(let i=0;i<mesh.count;i++){
            const m=new T.Matrix4(),pt=new T.Vector3();mesh.getMatrixAt(i,m)
            pt.setFromMatrixPosition(m.premultiply(mesh.matrixWorld)).project(k.camera)
            projected.push(pt.toArray());if(Math.abs(pt.x)>1||Math.abs(pt.y)>1||pt.z>1||pt.z< -1)continue
            ray.setFromCamera(pt,k.camera)
            const hit=ray.intersectObjects(k.scene.children,true).find(h=>{let obj=h.object;while(obj){if(!obj.visible)return false;obj=obj.parent}return true})
            if(hit)matches.push(hit.object.material?.name)
          }
        })
        ray.set(k.camera.position,new T.Vector3(0,-1,0))
        const ground=ray.intersectObjects(k.scene.children,true).find(h=>h.object.parent?.name?.startsWith('Survey terrain'))
        return {pavement:!!k.scene.getObjectByName('Public approach pavement'),blocks:!!k.scene.getObjectByName('Surveyed buildings'),ground:ground?.distance,preview:k.exteriorPreview,paid:k.walker.paid,d:k.walker.d,projected,matches:[...new Set(matches)],cam:k.camera.position.toArray()}
      },frontMaterial)
      console.log(entranceName+' player exterior:',state)
      assert(state.preview&&!state.paid);assert.equal(state.d,limit);assert(state.pavement&&state.blocks,'real approach and building footprint layer is visible')
      assert(state.ground>.9&&state.ground<2.8,'standing above actual streamed DEM; entrance cannot float in empty sky')
      assert(state.matches.includes(frontMaterial),'actual entrance sign visible')
      await inspectCapture(entranceName);await capture(entranceName);await ex.click();await tick(.08);assert.equal((await snap()).d,limit)
    }
    await go(w.gate+.5);await page.keyboard.press('KeyX');await go(w.stair.d-1);assert.equal((await snap()).zone,'platform')
    if(roundTrip){
      // Walk back through the same safe aisle to the actual doorway, then
      // re-use the complete scheduled-train/door/track-edge assertions.
      await go(undefined,lane);reached((await snap()).x,lane,'return side aisle')
      await go(doorD);reached((await snap()).d,doorD,'original door bay')
      await checkNextTrain()
      if(process.argv.includes('--ticket-machine')){
        const reached=await page.evaluate(()=>{const k=window.__ride;for(let i=0;i<240;i++){if(k.sim.current.stop.name==='京橋'&&k.sim.phase==='open'&&k.sim.doors>=.99)return true;window.__tick(.5)}return false});assert(reached,'scheduled train must stop at the purchased destination')
        await page.keyboard.press('KeyG');w=await snap();assert.equal(w.zone,'platform');const st=w.stair,ap=w.apron
        const bays=[[ap.minX,st.x-st.width/2-.22],[st.x+st.width/2+.22,ap.maxX]].filter(([a,b])=>b-a>.18).filter(([a,b])=>w.d<st.d||w.d>w.top+.12||(w.x-st.x)*((a+b)/2-st.x)>0).sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]))
        assert(bays.length);await go(undefined,(bays[0][0]+bays[0][1])/2);await go(st.d-1);await go(undefined,st.x);await go(w.gate-.4);await page.keyboard.press('KeyX');await move('KeyW',.8);assert(!(await snap()).paid)
        const redeemed=await page.evaluate(async()=>{const {virtualWallet}=await import('/src/fares/adapter.ts');return [virtualWallet.tickets.get('T1').state,virtualWallet.ic]});assert.deepEqual(redeemed,['used',1500]);console.log('PASS: Ginza → Kyobashi aboard the next service; exited at destination with same ticket, no second IC fare')
      }
    }
    console.log('PASS: wrong side blocked; walk out/back; train departs independently; denial and taps both ways; upper landing cap and return to platform. Public passage tested:',!left&&!kanda)
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}

}
await verify()
