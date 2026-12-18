// Full world at a fixed timetable-independent position, using the normal loader and Film.
// Optional QA_MATERIALS points to reduced copies of station wall/floor JPGs only.
import {chromium} from 'playwright'
import {existsSync,mkdirSync} from 'node:fs'
import {basename,join} from 'node:path'
import assert from 'node:assert/strict'
const base=process.env.BASE_URL??'http://127.0.0.1:5287'
const b=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
 const p=await b.newPage({viewport:{width:480,height:300}});p.setDefaultTimeout(220000)
 p.on('console',m=>{if(m.type()==='error')console.log('console:',m.text().slice(0,160))})
 p.on('pageerror',e=>console.error(e))
 await p.route('**/reflection-test-ride',r=>r.fulfill({contentType:'text/html',body:'<body style="margin:0"><canvas style="width:480px;height:300px"></canvas></body>'}))
 if(process.env.QA_MATERIALS)await p.route('**/materials/*.jpg',r=>{const f=join(process.env.QA_MATERIALS,basename(new URL(r.request().url()).pathname));return existsSync(f)?r.fulfill({path:f}):r.continue()})
 await p.goto(base+'/reflection-test-ride')
 await p.evaluate(async()=>{
  const [{RailWorld},{loadNetwork},{Course,loadTracks},{Simulation},{prefs}]=await Promise.all(['/src/scene/world.ts','/src/lines.ts','/src/course.ts','/src/simulation.ts','/src/ui.ts'].map(x=>import(x)))
  prefs.quality='low';prefs.light='day';prefs.shake=false
  const net=await loadNetwork(),line=net.JE,c=new Course(line,1,await loadTracks()),s=new Simulation(c,{line,dir:1,start:0},'ride')
  s.position=4550-c.halfTrain+c.lengthOfCar*.5
  const w=window.w=new RailWorld(document.querySelector('canvas'),s,net,'window')
  await w.open(()=>{})
 })
 for(const [d,day] of [[4550,'day'],[5700,'day'],[5700,'night']]){
  const state=await p.evaluate(([d,day])=>{const w=window.w;w.sim.position+=d-w.eyeDistance;w.day=day;w.render();return {eye:w.eyeDistance,structure:w.course.structure(w.eyeDistance),stationMap:w.scene.environment===w.env.texture}},[d,day])
  assert.equal(state.stationMap,d===4550||Boolean(process.env.BASELINE),JSON.stringify(state))
  console.log(day,state)
  if(process.env.FRAMES){mkdirSync(process.env.FRAMES,{recursive:true});await p.locator('canvas').screenshot({path:join(process.env.FRAMES,d+'-'+day+'.png')})}
 }
}finally{await b.close()}
