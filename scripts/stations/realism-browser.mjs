// Station-level POV: use the shipping Course, Station, track sections, sign canvases,
// material pack and Three renderer. No network train, "flat" station or fake sign texture.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const url='http://127.0.0.1:'+(process.env.PORT||5287),out=process.env.CAPTURE_DIR
if(out)await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
 for(const [line,stationName] of [['M','淡路町'],['G','神田'],['J','神田']]){
  if(process.env.SAMPLE_LINE&&process.env.SAMPLE_LINE!==line)continue
  const page=await browser.newPage({viewport:{width:900,height:560}});page.setDefaultTimeout(120000)
  await page.route('**/__station_realism__',r=>r.fulfill({contentType:'text/html',body:'<meta charset="utf-8"><body style="margin:0;background:#333">'}))
  await page.goto(url+'/__station_realism__')
  const audit=await page.evaluate(async({line,stationName})=>{
   const [T,{networkFrom},{Course,loadTracks},{Station},{Surfaces},{Batch},{trackSection}]=await Promise.all([import('/node_modules/.vite/deps/three.js'),import('/src/lines.ts'),import('/src/course.ts'),import('/src/scene/station.ts'),import('/src/scene/materials.ts'),import('/src/scene/geometry.ts'),import('/src/scene/way.ts')])
   const net=networkFrom(await (await fetch('/data/rail.json')).json()),course=new Course(net[line],1,await loadTracks()),st=course.stations.find(v=>v.stop.name===stationName)
   const scene=new T.Scene(),kit=new Surfaces();await kit.load(()=>{},line==='G')
   const face=Batch.prototype.face, vend=Station.prototype.vending,boards=[],machines=[],maps=[],floors=[]
   Batch.prototype.face=function(key,d,x,y,w,h,yaw,...rest){
    if(key.endsWith('_floor-directory'))floors.push({d,x,y,w,h,yaw})
    if(key.endsWith('_area'))maps.push({d,x,y,w,h,yaw})
    if(key.endsWith('_name')||/_face-\d$/.test(key))boards.push({d,x,y,w,h,yaw})
    return face.call(this,key,d,x,y,w,h,yaw,...rest)
   }
   Station.prototype.vending=function(d,x,s){machines.push({d,x,s});return vend.call(this,d,x,s)}
   const station=new Station(course,kit,st,net,scene)
   for(let a=st.d-st.half;a<st.d+st.half;a+=45)scene.add(trackSection(course,kit,a,Math.min(a+45,st.d+st.half)).group)
   Station.prototype.vending=vend;Batch.prototype.face=face
   const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(900,560);document.body.append(renderer.domElement)
   scene.background=new T.Color(0xbed7df);scene.add(new T.HemisphereLight(0xffffff,0xa6b1b4,1.9))
   const light=new T.DirectionalLight(0xfff4de,2);light.position.set(10,26,13);scene.add(light)
   const camera=new T.PerspectiveCamera(64,900/560,.12,230)
   const world=(d,x,y)=>{const f=course.frame(d);return new T.Vector3(f.x-f.dz*x,f.y+y,f.z+f.dx*x)}
   const sideBoards=boards.filter(v=>Math.abs(Math.sin(v.yaw))>.9)
   const conflicts=sideBoards.flatMap(b=>machines.filter(m=>Math.abs(b.d-m.d)<b.w/2+.56&&(m.x-b.x)*Math.sin(b.yaw)>-.1&&(m.x-b.x)*Math.sin(b.yaw)<1.45).map(m=>({b,m})))
   const known=line==='M'?sideBoards.find(b=>Math.abs(b.d-st.d-9.40)<.05&&Math.sin(b.yaw)>.9):null
   const selected=known??conflicts[0]?.b??sideBoards.find(b=>Math.abs(b.d-st.d)<st.half*.65)??boards[0]
   const f=course.line.train.floor,bb=selected,vm=conflicts[0]?.m??machines[0]
   function shot(which){
    let from,to
    if(which==='wide'){from=world(st.d-13,st.side*(st.edge+1.65),f+1.58);to=world(st.d+19,st.side*(st.edge+1.45),f+1.64)}
    else if((which==='map'&&maps.length)||(which==='floor'&&floors.length)){const faces=which==='map'?maps:floors,v=faces.find(a=>line!=='M'||Math.sin(a.yaw)>.8)??faces[0],ff=Math.sin(v.yaw)
      from=world(v.d+.25,v.x+ff*2.7,f+1.55);to=world(v.d,v.x,v.y-.11)}
    else if(which==='machine'&&vm){from=world(vm.d+2.2,vm.x-vm.s*2.2,f+1.58);to=world(vm.d,vm.x,f+1.05)}
    else {const along=Math.cos(bb.yaw),cross=Math.sin(bb.yaw);from=world(bb.d-along*4.2+cross*.4,bb.x+cross*4.2,f+1.57);to=world(bb.d,bb.x,bb.y)}
    camera.position.copy(from);camera.lookAt(to);renderer.render(scene,camera);return renderer.info.render.triangles
   }
   window.shot=shot
   return {line,station:st.stop.code,platform:st.platform,side:st.side,layout:st.layout,boards:boards.length,maps:maps.length,directories:floors.length,machines:machines.length,conflicts:conflicts.length,sample:conflicts.length?{boardD:+(conflicts[0].b.d-st.d).toFixed(2),machineD:+(conflicts[0].m.d-st.d).toFixed(2)}:null,triangles:shot('wide'),signTex:!!kit.material(station.labels.name).map}
  },{line,stationName})
  console.log(JSON.stringify(audit));assert(audit.boards&&audit.triangles>1000&&audit.signTex)
  if(!process.env.BASELINE)assert.equal(audit.conflicts,0)
  if(out)for(const shot of ['sign','map','floor','machine','wide']){if(shot==='machine'&&!audit.machines||shot==='map'&&!audit.maps||shot==='floor'&&!audit.directories)continue;await page.evaluate(s=>window.shot(s),shot);await page.screenshot({path:out+'/'+line+'-'+shot+'.png',timeout:120000})}
  await page.close()
 }
}finally{await browser.close()}
