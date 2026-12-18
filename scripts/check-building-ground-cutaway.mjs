// Engineering cutaway, NOT a passenger's POV: isolate the reported legacy
// building and real terrain at Nakano, using production Skyline + Landscape.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {chromium} from 'playwright'
const origin=process.env.BASE_URL||'http://127.0.0.1:5287'
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({viewport:{width:640,height:360}})
 await page.route('**/__ground_cutaway__',r=>r.fulfill({body:'<!doctype html><body></body>',contentType:'text/html'}))
 await page.goto(origin+'/__ground_cutaway__')
 const view=await page.evaluate(async()=>{
  const source=await(await fetch('/src/scene/geometry.ts')).text()
  const three=source.match(/import\s+\*\s+as\s+\w+\s+from\s+"([^"]*three[^"]*)"/)?.[1]
  const [T,{loadTracks,Course},{loadNetwork},{CorridorLandscape},{Skyline}]=await Promise.all([
   import(three),import('/src/course.ts'),import('/src/lines.ts'),import('/src/infrastructure/landscape.ts'),import('/src/scene/cityscape.ts')])
  const [tracks,net]=await Promise.all([loadTracks(),loadNetwork()])
  const c=new Course(net.JC,1,tracks),scene=new T.Scene(),terrainScene=new T.Scene()
  const mat=new T.MeshStandardMaterial(),land=new CorridorLandscape(c,terrainScene,mat),kit={has:()=>true,material:()=>mat}
  const city=new Skyline(scene,kit,c,(x,z)=>land.surface(x,z))
  await Promise.all([city.load(),land.load()]);land.update(14467.94);city.prepare('day');city.update(14467.94,'day')
  const proof=new T.Scene();proof.background=new T.Color(0xc8d9e4)
  // Only the selected terrain chunk and real building parts, no station roofs
  // or other tracks blocking the engineering view. Recolor for legibility.
  const tx=-7542,tz=-2856,chunk=terrainScene.getObjectByName('Survey terrain '+Math.floor(tx/1024)+','+Math.floor(tz/1024))
  const floor=new T.Mesh(chunk.children[0].geometry,new T.MeshBasicMaterial({color:0x7e876a,side:T.DoubleSide,clippingPlanes:[new T.Plane(new T.Vector3(1,0,0),-(tx-33)),new T.Plane(new T.Vector3(-1,0,0),tx+33),new T.Plane(new T.Vector3(0,0,1),-(tz-33)),new T.Plane(new T.Vector3(0,0,-1),tz+33)]}));proof.add(floor)
  const ink=new T.MeshBasicMaterial({color:0x8f5840})
  let target=0
  for(const g of scene.children)if(g.name.startsWith('City '))for(const m of g.children)if(m.isInstancedMesh){
   const transform=new T.Matrix4()
   for(let i=0;i<m.count;i++){m.getMatrixAt(i,transform);const a=transform.elements
    if(a[12]!==tx||a[14]!==tz)continue
    const mesh=new T.Mesh(m.geometry,ink);mesh.matrixAutoUpdate=false;mesh.matrix.copy(transform);proof.add(mesh);target++
   }
  }
  const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});renderer.localClippingEnabled=true;renderer.setSize(640,360)
  const camera=new T.OrthographicCamera(-32,32,18,-18,.1,250)
  camera.position.set(tx+23,49,tz+65);camera.lookAt(tx,45,tz)
  renderer.render(proof,camera)
  const screen=renderer.domElement.toDataURL()
  const gl=renderer.getContext(),pixels=new Uint8Array(640*360*4);gl.readPixels(0,0,640,360,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
  // Identify the floating silhouette and distinguish it from the terrain.
  const h=new Map();for(let i=0;i<pixels.length;i+=4){const k=pixels[i]*65536+pixels[i+1]*256+pixels[i+2];h.set(k,1+(h.get(k)??0))}
  const targetPixels=h.get(0x8f5840)??0
  return {screen,target,targetPixels,groundPixels:h.get(0x7e876a)??0}
 })
 const {screen,...result}=view
 console.log(JSON.stringify(result));assert.ok(result.groundPixels>1000)
 if(process.env.EXPECT==='before')assert.ok(result.target>=2&&result.targetPixels>100);else assert.equal(result.target+result.targetPixels,0)
 if(process.env.EVIDENCE){await mkdir(process.env.EVIDENCE,{recursive:true});await writeFile(join(process.env.EVIDENCE,(process.env.EXPECT==='before'?'before':'after')+'-cutaway.png'),Buffer.from(screen.split(',')[1],'base64'))}
}finally{await browser.close()}
