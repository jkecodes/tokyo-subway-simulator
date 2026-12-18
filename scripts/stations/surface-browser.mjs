// Preview the library on the real G13 station mesh before a profile adopts it.
// Both runs share the same geometry, platform lights, signs, camera and renderer;
// only the selected wall's finish and metres per tile change.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
const url='http://127.0.0.1:'+Number(process.env.PORT||5287),dir=process.env.CAPTURE_DIR
if(dir)await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
 const page=await browser.newPage({viewport:{width:720,height:480}});page.setDefaultTimeout(120000)
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/__surface_fixture__',r=>r.fulfill({contentType:'text/html',body:'<body style="margin:0;background:#333">'}))
 await page.goto(url+'/__surface_fixture__')
 const result=await page.evaluate(async()=>{
  const [T,{networkFrom},{Course,loadTracks},{Station},{Surfaces},{trackSection}]=await Promise.all([import('/node_modules/.vite/deps/three.js'),import('/src/lines.ts'),import('/src/course.ts'),import('/src/scene/station.ts'),import('/src/scene/materials.ts'),import('/src/scene/way.ts')])
  const net=networkFrom(await(await fetch('/data/rail.json')).json()),c=new Course(net.G,1,await loadTracks()),st=c.stations.find(s=>s.stop.code==='G13')
  const kit=new Surfaces();await kit.load(()=>{},true)
  const sc=new T.Scene(),station=new Station(c,kit,st,net,sc)
  for(let d=st.d-st.half;d<st.d+st.half;d+=55)sc.add(trackSection(c,kit,d,Math.min(d+55,st.d+st.half)).group)
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
  renderer.setSize(720,480);document.body.append(renderer.domElement)
  sc.environment=kit.stationEnv;sc.environmentIntensity=.34;sc.add(new T.HemisphereLight(0xffffff,0xb2b4b6,.84))
  const camera=new T.PerspectiveCamera(65,1.5,.08,170)
  const world=(d,x,h)=>{const f=c.frame(d);return new T.Vector3(f.x-f.dz*x,f.y+h,f.z+f.dx*x)}
  camera.position.copy(world(st.d+5,st.side*(st.edge+1.1),c.line.train.floor+1.58))
  camera.lookAt(world(st.d+13,station.wall,2.12))
  const old=kit.material(station.wallFinish(),true),material=kit.material('sf-kanda-glass',true)
  const list=[];station.group.traverse(m=>{if(m.material===old && m.isMesh&&!m.isInstancedMesh){
   const g=m.geometry.clone(),uv=g.getAttribute('uv'),factor=kit.tile[station.wallFinish()]/4
   for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*factor,uv.getY(i)*factor)
   list.push({m,original:m.geometry,g})
  }})
  // This fixture uses existing batch vertex tints (same for both A/B views).
  window.draw=(applied)=>{for(const o of list){o.m.material=applied?material:old;o.m.geometry=applied?o.g:o.original}renderer.render(sc,camera)}
  const gl=renderer.getContext(),pixels=()=>{const p=new Uint8Array(720*480*4);gl.readPixels(0,0,720,480,gl.RGBA,gl.UNSIGNED_BYTE,p);return p}
  window.draw(false);window.draw(true);window.draw(false);const a=pixels(),tri=renderer.info.render.triangles
  window.draw(true);const b=pixels();let changed=0
  for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>18)changed++
  return {station:st.stop.name,wallBatches:list.length,changed,pixels:720*480,beforeTriangles:tri,afterTriangles:renderer.info.render.triangles,textureSize:material.map.image.width}
 })
 console.log(JSON.stringify(result));assert.equal(result.station,'神田');assert.ok(result.wallBatches&&result.changed>500);assert.equal(result.beforeTriangles,result.afterTriangles);assert.deepEqual(errors,[])
 if(dir)for(const [label,on] of [['before',false],['after',true]]){
  await page.evaluate(on=>window.draw(on),on)
  await page.screenshot({path:dir+'/kanda-wall-'+label+'.png'})
 }
}finally{await browser.close()}
