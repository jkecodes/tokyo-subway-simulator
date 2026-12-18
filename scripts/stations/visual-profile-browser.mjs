// Targeted browser pass through production geometry/material/circulation constructors.
// Same poses work on the previous release; start both dev servers for paired screenshots.
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const port=process.env.PORT||6041,out=process.env.CAPTURE_DIR||'/tmp/station-visual-profile',url='http://127.0.0.1:'+port
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
 for(const [line,name] of [['G','神田'],['M','淡路町'],['J','神田'],['G','銀座'],['M','銀座'],['H','銀座']]){
  if(process.env.ONLY_ENTRANCES==='1'&&!(line==='G'&&name==='銀座'||line==='J'))continue
  const page=await browser.newPage({viewport:{width:900,height:560}});page.setDefaultTimeout(100000);const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/__finish__',r=>r.fulfill({contentType:'text/html',body:'<meta charset="utf-8"><body style="margin:0">'}))
  await page.goto(url+'/__finish__')
  const stats=await page.evaluate(async({line,name})=>{
    const [T,{networkFrom},{Course,loadTracks},{Station},{Surfaces},{Walker},{AccessScene},{stationStairSpec},{stationSurvey},{trackSection}]=await Promise.all([import('/node_modules/.vite/deps/three.js'),import('/src/lines.ts'),import('/src/course.ts'),import('/src/scene/station.ts'),import('/src/scene/materials.ts'),import('/src/station-access/walker.ts'),import('/src/station-access/scene.ts'),import('/src/station-access/geometry.ts'),import('/src/station-access/atlas.ts'),import('/src/scene/way.ts')])
    const net=networkFrom(await (await fetch('/data/rail.json')).json()),c=new Course(net[line],1,await loadTracks()),st=c.stations.find(p=>p.stop.name===name),kit=new Surfaces()
    await kit.load(()=>{},line==='G')
    const scene=new T.Scene(),station=new Station(c,kit,st,net,scene),s=stationStairSpec(c,st),w=new Walker(st.d,st.side*(st.edge+1.5),{minD:st.d-st.half,maxD:st.d+st.half,minX:-6,maxX:6},s,name==='銀座'?'ginza-unpaid':undefined)
    for(let a=st.d-st.half;a<st.d+st.half;a+=45)scene.add(trackSection(c,kit,a,Math.min(st.d+st.half,a+45)).group)
    new AccessScene(c,kit,scene,w,st.stop)
    const camera=new T.PerspectiveCamera(66,900/560,.08,175),renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(900,560);document.body.append(renderer.domElement)
    scene.background=new T.Color(0xaeccd9);scene.add(new T.HemisphereLight(0xffffff,0xabb5bc,1.9))
    const light=new T.DirectionalLight(0xfff4de,2);light.position.set(13,26,10);scene.add(light)
    const f=c.line.train.floor;const wp=(d,x,y)=>station.batch.coord(d,x,y)
    const runs=name==='銀座'?['gate',...(line==='G'?['entrance']:[])]:name==='神田'&&line==='J'?['platform','entrance']:['platform',...(name==='淡路町'?['heritage']:[])]
    window.shot=(shot)=>{
      let at,to
      if(shot==='gate'){
        at=wp(w.top+.7,s.x+.18,s.floor+s.rise+.36+1.62);to=wp(w.top+5.2,s.x,s.floor+s.rise+.36+2.31)
      }else if(shot==='entrance'){
        const id=name==='銀座'?2430629070:6783449294,row=stationSurvey(st.stop).exits.find(v=>v.node===id),[X,Z]=row.xy,H=st.ground
        if(!Number.isFinite(H))throw Error('No local ground reference for '+name)
        const yaw=name==='銀座'?2.435:-.41,front=name==='銀座'?6:11
        at=new T.Vector3(X-front*Math.sin(yaw)+2*Math.cos(yaw),H+1.65,Z-front*Math.cos(yaw)-2*Math.sin(yaw));to=new T.Vector3(X,H+(name==='銀座'?1.63:2.65),Z)
      }else{
        const towards=c.stations.find(p=>p.stop.name==='大手町')?.d,dd=shot==='heritage'?st.d+(towards<st.d?-1:1)*(st.half-12):st.d+13,side=st.side,px=side*(st.edge+1.8)
        at=wp(dd-2,px,f+1.61);to=line==='J'?wp(dd+18,px+.4,f+2.15):wp(dd+4,line==='M'?-st.edge-4.8:-2.47,f+1.46)
      }
      camera.position.copy(at);camera.lookAt(to);renderer.render(scene,camera);return renderer.info.render.triangles
    }
    return {runs,triangles:window.shot(runs[0]),station:st.stop.code,sign:!!kit.material(station.labels.name).map}
  },{line,name})
  assert(stats.sign&&stats.triangles>100);for(const shot of stats.runs.filter(s=>process.env.ONLY_ENTRANCES!=='1'||s==='entrance')){await page.evaluate(shot=>window.shot(shot),shot);await page.screenshot({path:out+'/'+stats.station+'-'+shot+'.png',timeout:90000})}
  assert.deepEqual(errors,[]);console.log(line,name,stats);await page.close()
 }
}finally{await browser.close()}
