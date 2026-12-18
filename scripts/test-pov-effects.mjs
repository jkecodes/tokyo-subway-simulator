// Run against npm run dev. Test fixtures are intercepted by Playwright, never client routes.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const url=process.env.BASE_URL??'http://127.0.0.1:5774'
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--no-zygote','--disable-dev-shm-usage','--disable-background-networking','--use-angle=swiftshader','--enable-unsafe-swiftshader','--renderer-process-limit=2']})
try{
 for(const mobile of [false,true]){
  const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1040,height:680},isMobile:mobile,hasTouch:mobile,reducedMotion:'no-preference'})
  await ctx.route('https://**',r=>r.abort());await ctx.route('**/api/live',r=>r.fulfill({status:503,body:'offline'}))
  const page=await ctx.newPage();page.setDefaultTimeout(60000)
  const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  // Run the real media query, final film shader, HUD, course and keyboard mapping, using a
  // small deterministic contrast target rather than depending on a particular train texture.
  await page.route('**/pov-check',r=>r.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#game{margin:0;width:100%;height:100%;position:relative}</style><main id="game"></main>'}))
  await page.goto(url+'/pov-check')
  const result=await page.evaluate(async()=>{
    const [{Game},{Hud},{RailWorld},{Course},{networkFrom},{Simulation},{PovMap},{currentMap},{prefs}]=await Promise.all(
      ['/src/game.ts','/src/hud.ts','/src/scene/world.ts','/src/course.ts','/src/lines.ts','/src/simulation.ts','/src/pov/map.ts','/src/pov/location.ts','/src/ui.ts'].map(p=>import(p)))
    await import('/src/style.css')
    const net=networkFrom(await (await fetch('/data/rail.json')).json()),course=new Course(net.G,1,await (await fetch('/data/courses.json')).json())
    const plan={line:net.G,start:0,dir:1},sim=new Simulation(course,plan,'ride'),game=document.querySelector('#game')
    const hud=new Hud(game,sim,Date.now()),map=new PovMap(game)
    prefs.quality='low'
    const canvas=document.querySelector('#view'),world=new RailWorld(canvas,sim,net,'front')
    // Use Three from the exact pre-bundle imported by RailWorld (not a second renderer copy).
    const imports=await (await fetch('/src/scene/world.ts')).text()
    const key=imports.match(/import \* as T from ["']([^"']+)["']/)[1],T=await import(key)
    const mem=new T.Mesh(new T.PlaneGeometry(1800,1500),new T.ShaderMaterial({fragmentShader:'void main(){ float s=step(.5,fract(gl_FragCoord.x*.25));gl_FragColor=vec4(vec3(.08+1.2*s),1.); }',vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }'}))
    const d=course.length*.4,at=course.frame(d);world.eyeDistance=d
    world.scene.add(mem);mem.position.set(at.x,at.y+1.6,at.z-150)
    world.renderer.setPixelRatio(1);world.renderer.setSize(192,96,false);world.film.resize(192,96,false,0)
    world.camera.position.set(at.x,at.y+1.6,at.z);world.camera.aspect=2;world.camera.updateProjectionMatrix()
    world.loaded=true;world.advance=world.locate=world.lights=()=>{} // supply a controlled pose, preserve real renderer, Film and motion wiring
    const g=new Game(net,plan,'ride',undefined,{});Object.assign(g,{world,hud,sim,stage:'on'})
    document.addEventListener('keydown',e=>g.key(e));document.querySelector('#game').hidden=false
    const pixels=()=>{const gl=world.renderer.getContext(),buf=new Uint8Array(96*192*4);gl.readPixels(0,0,192,96,gl.RGBA,gl.UNSIGNED_BYTE,buf);return buf}
    world.render(1000);world.camera.rotation.y+=.07;world.render(1020);const moving=pixels(),vel=world.film.result.uniforms.velocity.value.length()
    world.render(1040);const idle=pixels(),idleVel=world.film.result.uniforms.velocity.value.length()
    let changed=0,center=0;for(let i=0;i<moving.length;i+=4){if(Math.abs(moving[i]-idle[i])>2){changed++;const pix=i/4;if(Math.abs(pix%192-96)<6&&Math.abs(Math.floor(pix/192)-48)<6)center++}}
    world.mode='passenger';world.render(1060);world.camera.rotation.y+=.07;world.render(1080)
    const cabin=world.film.result.uniforms.velocity.value.length()
    // Same high-contrast plane at door-screen distance, deliberately away from just the centre.
    mem.position.z=at.z-8
    world.render(1082);world.camera.rotation.y+=.04;world.render(1102);const nearMoving=pixels()
    world.render(1122);const nearIdle=pixels()
    let nearChanged=0;for(let i=0;i<nearIdle.length;i+=4)if(Math.abs(nearIdle[i]-nearMoving[i])>2)nearChanged++
    mem.position.z=at.z-150
    world.mode='front';world.render(1100);prefs.povBlur=false;world.camera.rotation.y+=.08;world.render(1120);const off=world.film.result.uniforms.velocity.value.length();prefs.povBlur=true
    hud.view('front');map.update(1000,world,true)
    const original=currentMap(world);world.camera.position.x+=6;const delta=currentMap(world).center.x-original.center.x
    map.update(1200,world,true)
    Object.assign(window,{qa:{map,world,prefs,vel:()=>world.film.result.uniforms.velocity.value.length()}})
    return {vel,idleVel,changed,center,cabin,off,nearChanged,delta,schematic:document.querySelector('figure.pov-map')?.textContent,coords:original.center}
  })
  assert.ok(result.vel>0);assert.equal(result.idleVel,0);assert.ok(result.changed>500);assert.equal(result.center,0);assert.ok(result.cabin>0);assert.equal(result.nearChanged,0);assert.equal(result.off,0);assert.equal(result.delta,6)
  const map=page.locator('.pov-map');await map.waitFor();const rect=await map.boundingBox(),vp=page.viewportSize();assert.ok(rect.x>vp.width/2&&rect.x+rect.width<=vp.width+1);assert.ok(rect.y>=0&&rect.y+rect.height<vp.height*.6)
  await page.keyboard.press('m');await map.waitFor({state:'hidden'});await page.keyboard.press('m');await map.waitFor()
  await page.evaluate(()=>{const {map,world}=window.qa;map.update(1300,world,false)});await map.waitFor({state:'hidden'})
  await page.emulateMedia({reducedMotion:'reduce'})
  assert.equal(await page.evaluate(()=>{const {world,vel}=window.qa;world.camera.rotation.y+=.05;world.render(1140);return vel()}),0)
  if(process.env.SCREENSHOTS){await page.evaluate(()=>{const {map,world}=window.qa;map.update(1500,world,true)});await page.screenshot({path:process.env.SCREENSHOTS+'/'+(mobile?'mobile':'desktop')+'.png'})}
  assert.deepEqual(errors,[]);console.log(mobile?'mobile':'desktop',JSON.stringify({...result,rect}))
  await ctx.close()
 }
}finally{await browser.close()}
