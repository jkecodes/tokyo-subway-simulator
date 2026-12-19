// Run against npm run dev. Exercise production scene builders with fixed inspection cameras.
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const root='http://127.0.0.1:'+(process.env.PORT||5287)
const dir=process.env.CAPTURE_DIR||'outputs/station-models'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[]
  page.on('requestfailed',r=>console.log(r.url(),r.failure()))
  page.on('response',r=>{if(r.status()>=400)console.log(r.url(),r.status())})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Failed to load resource'))errors.push(m.text().slice(0,240))})
  await page.route('**/__station_models__',r=>r.fulfill({contentType:'text/html',body:'<body style="margin:0">'}))
  // Reuse the project's Vite URLs (including any HMR timestamps) to avoid duplicate module state.
  await page.route('**/__three__.js',async r=>{
    const source=await (await page.request.get(root+'/src/scene/station.ts')).text()
    const path=source.match(/from ["']([^"']*\/three\.js[^"']*)["']/)[1]
    await r.fulfill({contentType:'application/javascript',body:`export * from '${path}'`})
  })
  await page.route('**/__models__.js',async r=>{
    const source=await (await page.request.get(root+'/src/scene/geometry.ts')).text()
    const path=source.match(/from ["']([^"']*station-models\.ts[^"']*)["']/)[1]
    await r.fulfill({contentType:'application/javascript',body:`export * from '${path}'`})
  })
  await page.goto(root+'/__station_models__')
  await page.route('**/models/*.glb',r=>r.fulfill({status:200,body:'invalid model'}))
  await page.evaluate(async()=>{
    const m=await import('/__models__.js')
    await m.prepareStationModels(false)
    if(m.stationAssets.some(n=>m.stationMesh(n)))throw Error('corrupt model accepted')
  })
  await page.unroute('**/models/*.glb')
  const report=await page.evaluate(async()=>{
    const [T,{networkFrom},{Course,loadTracks},{Station},{Surfaces},{trackSection},
      {tracksidePlan,tracksideSection,formationAt},{prepareStationModels,stationAssets,stationMesh},
      {exitStyle},{provisionalHouse},{addHouse,addWell,HouseMaterials},{Walker,flight},{stationStairSpec},
      {AccessScene},{TicketBank}]=await Promise.all([
      import('/__three__.js'),import('/src/lines.ts'),import('/src/course.ts'),
      import('/src/scene/station.ts'),import('/src/scene/materials.ts'),import('/src/scene/way.ts'),
      import('/src/scene/trackside.ts'),import('/__models__.js'),import('/src/station-access/headhouse-style.ts'),
      import('/src/station-access/exit-street.ts'),import('/src/station-access/exit-scene.ts'),
      import('/src/station-access/walker.ts'),import('/src/station-access/geometry.ts'),import('/src/station-access/scene.ts'),
      import('/src/fares/station.ts')])
    const net=networkFrom(await (await fetch('/data/rail.json')).json())
    const kit=new Surfaces()
    const [tracks]=await Promise.all([loadTracks(),kit.load(()=>{})])

    const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
    renderer.setSize(1280,800);document.body.append(renderer.domElement)
    const camera=new T.PerspectiveCamera(57,1.6,.055,320)
    const scene=()=>{
      const s=new T.Scene()
      s.background=new T.Color(0xb6d5e3)
      s.fog=new T.Fog(0xb6d5e3,55,140)
      s.add(new T.HemisphereLight(0xffffff,0xbfcdda,2))
      const sun=new T.DirectionalLight(0xfff1d7,2.2)
      sun.position.set(9,20,13);s.add(sun)
      return s
    }
    const views={}
    const add=(key,scene,from,to)=>views[key]=()=>{camera.position.copy(from);camera.lookAt(to);renderer.render(scene,camera);return renderer.info.render.triangles}
    const pos=c=>(d,x,y)=>{const f=c.frame(d);return new T.Vector3(f.x-f.dz*x,f.y+y,f.z+f.dx*x)}
    const c=new Course(net.M,1,tracks),p=pos(c),st=c.stations.find(s=>s.stop.name==='淡路町')
    const fallback=scene()
    new Station(c,kit,st,net,fallback)
    await prepareStationModels(false)
    for(const name of stationAssets)if(!stationMesh(name))throw Error(name)
    const sc=scene(),station=new Station(c,kit,st,net,sc)
    for(let a=st.d-st.half;a<st.d+st.half;a+=45)sc.add(trackSection(c,kit,a,Math.min(a+45,st.d+st.half)).group)
    const f=station.floor,x=st.side*(st.edge+1.6),vm=station.placement.placed[0]
    add('platform-fallback',fallback,p(st.d-14,x,f+1.6),p(st.d+4,x,f+1.38))
    add('platform-wide',sc,p(st.d-14,x,f+1.6),p(st.d+4,x,f+1.38))
    if(vm)add('platform-vending',sc,p(vm.d+1.4,vm.x-vm.s*2.15,f+1.46),p(vm.d,vm.x,f+1.02))
    const bench=station.placement.solids.find(s=>s.kind==='bench')
    if(bench){
      const d=(bench.d0+bench.d1)/2,bx=(bench.x0+bench.x1)/2
      add('platform-bench',sc,p(d-1.38,bx-st.side*2.45,f+1.35),p(d,bx,f+.62))
    }
    const extra=[]
    const {stationFinish}=await import('/src/station-realism/operator-finish.ts')
    for(const code of ['J','E']){
      const route=new Course(net[code],1,tracks),world=pos(route),s=scene()
      const sign=code==='J'
      const stop=route.stations.find(v=>sign?v.stop.code==='J02':v.stop.code!=='E28'&&stationFinish(v.stop,code).column.form.endsWith('round'))
      if(!stop)continue
      const view=new Station(route,kit,stop,net,s)
      const obj=view.placement.solids.find(v=>v.kind===(sign?'sign-stand':'column')&&(!sign||v.d1-v.d0>3.5)&&Math.abs(v.d0-stop.d)<stop.half*.85)
      if(!obj)continue
      extra.push(s)
      const d=(obj.d0+obj.d1)/2,xx=(obj.x0+obj.x1)/2
      const side=Math.sign(stop.side*stop.edge-xx)
      add(sign?'platform-sign':'platform-column',s,world(d+.63,xx+side*(sign?2.45:2.65),view.floor+1.62),world(d,xx,view.floor+1.3))
    }
    const ticket=c.stations.find(v=>v.stop.name==='銀座')
    const stair=stationStairSpec(c,ticket),w=new Walker(ticket.d,stair.x,{minD:ticket.d-ticket.half,maxD:ticket.d+ticket.half,minX:-6,maxX:6},stair)
    const hall=scene()
    new AccessScene(c,kit,hall,w,ticket.stop,'day',ticket)
    new TicketBank(hall,c,ticket,w)
    const y=stair.floor+stair.rise+(stair.rise<0?0:.36)
    add('platform-gate',hall,p(w.top+flight.gate-3,stair.x,y+1.51),p(w.top+flight.gate,stair.x,y+1.12))
    add('platform-ticket',hall,p(w.top+6.59,stair.x+.92,y+1.38),p(w.top+7.05,stair.x-1.13,y+.98))
    for(const [i,code] of ['G09','A11','G09','JY01','G09'].entries()){
      const rises=i!==3,exit={x:0,z:0,key:'demo'+i,connects:i===4?'building':'street'}
      const style=exitStyle({exit,code,rises,street:i===2?3:12})
      const house=provisionalHouse(exit,[0,-1],rises)
      if(i===4)Object.assign(house,{ring:[],length:0,width:0,kind:'none'})
      const input={exit,house,style,label:{title:'A'+(i+1),sub:'EXIT'}},s=scene(),mats=new HouseMaterials({light:'day',fog:true})
      const ground=()=>0
      addHouse(s,input,ground,mats,{where:'outside'},[])
      if(rises)addWell(s,input,ground,mats,[])
      const pavement=new T.Mesh(new T.PlaneGeometry(80,80),new T.MeshLambertMaterial({color:0x9da5ab}))
      pavement.rotation.x=-Math.PI/2;pavement.position.y=i===3||i===4?0:-1.42;s.add(pavement)
      const offset=i===2?-2:-1
      add('exit-'+style.archetype,s,new T.Vector3(4.7,i===2?4.3:3.06,i===3?7.1:5.7),new T.Vector3(0,i===2?.52:1.72,offset))
    }
    const track=new Course(net.T,1,tracks),q=pos(track),plan=tracksidePlan(track)
    const sig=plan.signals.find(s=>formationAt(track,s.d)==='deck')??plan.signals[0]
    const mast=plan.masts.find(m=>formationAt(track,m.d)==='deck')??plan.masts[0]
    for(const [key,d] of [['signal',sig.d],['mast',mast.d]]){
      const s=scene()
      for(let a=d-45;a<d+105;a+=30){
        const {main,detail}=tracksideSection(track,kit,a,a+30,2)
        s.add(trackSection(track,kit,a,a+30).group,main.group,detail.group)
      }
      add('track-'+key,s,key==='mast'?q(d-11,.5,3.6):q(d-4.5,-.65,2.42),q(d,-1.54,key==='mast'?3.32:2.3))
      if(key==='signal')add('track-cabinet',s,q(d+.75,-1.05,1),q(d+2.25,-2.35,.42))
    }
    const wall=plan.masts.filter(m=>m.d>0&&['viaduct','elevated'].includes(track.structure(m.d))&&formationAt(track,m.d)==='deck').find(({d})=>{
      const {main}=tracksideSection(track,kit,d-8,d+8,0)
      const found=main.group.children.some(o=>o.geometry.name==='noise-wall/body'&&o.count>=12)
      main.dispose()
      return found
    })
    if(wall){
      const d=wall.d,s=scene()
      for(let a=d-30;a<d+90;a+=30){
        const {main,detail}=tracksideSection(track,kit,a,a+30,2)
        s.add(trackSection(track,kit,a,a+30).group,main.group,detail.group)
      }
      add('track-wall',s,q(d-5,-.66,1.87),q(d,-2.56,1.42))
    }
    const used=new Set()
    for(const s of [sc,hall,...extra])s.traverse(o=>{if(o.geometry?.name)used.add(o.geometry.name)})
    window.shot=name=>views[name]()
    window.openDoors=()=>station.update(1)
    window.check=async()=>{
      await prepareStationModels(true)
      const view=scene(),test=new Station(c,kit,st,net,view)
      test.update(1)
      add('platform-low',view,p(st.d-14,x,f+1.6),p(st.d+4,x,f+1.38))
      return stationAssets.filter(n=>!!stationMesh(n)).length
    }
    return {used:[...used],views:Object.keys(views),sig,mast}
  })
  console.log(report)
  const {views}=report
  const capture=async (key,file=key)=>{
    const count=await page.evaluate(k=>window.shot(k),key)
    assert.ok(count>0);await page.screenshot({path:dir+'/'+file+'.png'})
    console.log(key,count)
  }
  for(const name of views)await capture(name)
  await page.evaluate(()=>window.openDoors())
  await capture('platform-wide','platform-open')
  assert.equal(await page.evaluate(()=>window.check()),22)
  await capture('platform-low')
  for(const name of ['bench','vending','ticket','gate','column','bin','sign-stand','platform-door']){
    assert.ok(report.used.includes(name+'/body'),name)
  }
  assert.ok(views.includes('track-wall'))
  assert.deepEqual(errors,[])
}finally{await browser.close()}
