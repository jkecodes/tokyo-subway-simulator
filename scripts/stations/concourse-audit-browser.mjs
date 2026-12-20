/** p27: concourse / exit audit of the generic station complexes, in the real game (Vite dev server, headless Chrome).
 *
 *  For each station in docs/stations/concourse-audit/stations.json (or STATIONS=新宿,渋谷): ride to it once (so the game builds the complex with
 *  every line's courses), then for EVERY line of the complex and EVERY exit run the game's own ComplexTrip from that line's unpaid concourse
 *  to the exit (the same walk the "Walk to exit" button starts), step the walk 0.5 m at a time, load the street model the game loads, go up
 *  onto the street and walk it. Recorded per (line, exit): no route, jumps between consecutive steps, floor changes, missing terrain, street data
 *  quality (urban / basemap / none, buildings, footways), headhouse, where the exit leads. Problems get a screenshot (CAPTURE_DIR/<station>-<n>.png).
 *
 *  What it does not do: key-by-key stair climbing and gate tapping (the concourse state is set up by creating the trip directly; the platform ->
 *  concourse part is the ordinary platform walker, audited elsewhere); wall/collision checks of the schematic concourse (it has no walls in the
 *  data: see the audit notes).  Env: PORT (dev server), CHROME, CAPTURE_DIR (default docs/stations/concourse-audit/raw), STATIONS, MAXEXITS. */
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
const root=process.cwd(),req=createRequire(resolve(root,'package.json')),{chromium}=req('playwright')
const {boardTestStation}=await import(pathToFileURL(resolve(root,'scripts/board-test-station.mjs')))
const dir=resolve(process.env.CAPTURE_DIR||'docs/stations/concourse-audit/raw'),sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()
await mkdir(dir,{recursive:true})
const rail=JSON.parse(await readFile(resolve(root,'public/data/rail.json'),'utf8'))
const list=JSON.parse(await readFile(resolve(root,'docs/stations/concourse-audit/stations.json'),'utf8')).stations
const only=process.env.STATIONS?.split(','),maxExits=+process.env.MAXEXITS||999
const stations=list.filter(s=>!only||only.includes(s.station))
const throughCodes=['FT','ZD','NM','IM','TB','CJ']
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage','--js-flags=--max-old-space-size=4096']})
const all=[]
for(const st of stations){
  const result={station:st.station,rank:st.rank,sha,problems:[],trips:0,exits:0,lines:[],notes:[]}
  const page=await browser.newPage({locale:'ja-JP',viewport:{width:760,height:460},deviceScaleFactor:1});page.setDefaultTimeout(120000)
  const errors=[];page.on('pageerror',e=>errors.push(e.message))
  try{
    await page.addInitScript(()=>{Date.now=()=>Date.parse('2026-12-18T10:15:00+09:00');localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',muted:true}));localStorage.setItem('ts:language:v1','ja')})
    await page.route('**/api/live*',r=>r.fulfill({status:503,body:'{}'}))
    await page.route(/\/src\/game\.ts(\?|$)/,async r=>{const res=await r.fetch();await r.fulfill({response:res,body:await res.text()+`
  const open=Game.prototype.begin;Game.prototype.begin=function(){const g=this,update=g.frame;g.frame=()=>{};open.call(g);window.__p8g=g;window.__p8tick=(sec)=>{const draw=g.world.render,raf=window.requestAnimationFrame;try{g.world.render=()=>{};window.requestAnimationFrame=()=>0;for(let i=0;i<Math.ceil(sec*30);i++)update(g.last+1000/30)}finally{g.world.render=draw;window.requestAnimationFrame=raf}}};`})})
    // Ride to the station on the first ordinary line that stops there.
    const code=st.lines.find(c=>!throughCodes.includes(c)),index=rail[code].stops.findIndex(s=>s.name===st.station)
    await page.goto('http://127.0.0.1:'+process.env.PORT+'/?photo=0',{waitUntil:'domcontentloaded'});await page.waitForSelector('#card')
    await page.locator('[data-do="search"]:visible').first().click()
    await boardTestStation(page,code,index,1);await page.locator('[data-do="ride"]:visible').first().click()
    await page.waitForFunction(()=>window.__p8g?.stage==='on',null,{timeout:180000})
    await page.evaluate(s=>window.__p8tick(s),2)
    // Step off the train onto the platform (the game builds the complex when the walker appears).
    const side=await page.evaluate(()=>window.__p8g.sim.current.side)
    await page.keyboard.down(side>0?'KeyD':'KeyA');try{await page.evaluate(s=>window.__p8tick(s),1.95)}finally{await page.keyboard.up(side>0?'KeyD':'KeyA')}
    // Wait until the complex has every line's courses (they arrive one per frame).
    let last=-1,still=0
    for(let i=0;i<60&&still<5;i++){
      await page.evaluate(s=>window.__p8tick(s),.5);await page.waitForTimeout(400)
      const n=await page.evaluate(()=>window.__p8g.world.complexes.complex?.plan.faces.length??0)
      if(n===last&&n>0)still++;else{still=0;last=n}
    }
    const info=await page.evaluate(()=>{const c=window.__p8g.world.complexes.complex;return c?{faces:c.plan.faces.map(f=>f.id+'/'+f.code),exits:c.plan.exits.length,lines:c.lines}:null})
    if(!info){result.problems.push({kind:'no-complex',detail:'the game built no complex for '+st.station+' (hand-built walk or no exits)'});all.push(result);await writeFile(resolve(dir,'audit-'+st.station+'.json'),JSON.stringify(result,null,1)+'\n');console.log(st.station,'NO COMPLEX (hand-built walk or none)');await page.close();continue}
    result.faces=info.faces;result.lines=info.lines;result.exits=info.exits
    // p28: SHOTS=<dir with an earlier audit-<station>.json> -> only take one picture of the ground at the best exit of this station.
    if(process.env.SHOTS){
      const prior=JSON.parse(await readFile(resolve(process.env.SHOTS,'audit-'+st.station+'.json'),'utf8'))
      const pick=(prior.records??[]).filter(r=>r.connects==='street'&&r.street&&r.street.house!=='none').sort((a,b)=>b.street.buildingsNear80-a.street.buildingsNear80)[0]
        ??(prior.records??[]).find(r=>r.connects==='street')
      if(pick){
        await page.evaluate(([line,key])=>{const w=window.__p8g.world,ctl=w.complexes,c=ctl.complex;return import('/src/station-access/complex-trip.ts').then(async({ComplexTrip})=>{
          const {ComplexControl}=await import('/src/station-access/complex-control.ts'),{groundOf}=await import('/src/station-access/exit-street.ts'),{terrain}=await import('/src/infrastructure/ground.ts')
          const ctx={...ComplexControl.signs(w.net,c),onCross:()=>true,ground:groundOf((x,z)=>terrain?.at(x,z)??null,w.footStation?.ground??0),light:w.day}
          const trip=new ComplexTrip(c,'U:'+line,{kind:'exit',exit:key},ctx);ctl.trip=trip;await ctl.prepareStreet(trip)
          trip.inside.walk.distance=Math.max(0,trip.inside.walk.length-1);if(trip.toStreet())trip.street.walk.distance=0})},[pick.line,pick.key])
        await page.evaluate(()=>{window.__p8tick(.05);window.__p8g.world.render(performance.now())});await page.waitForTimeout(500)
        await page.evaluate(()=>{window.__p8tick(.05);window.__p8g.world.render(performance.now())})
        await page.screenshot({path:resolve(dir,st.station+'-ground.png'),timeout:60000})
        console.log(st.station,'ground shot at exit',pick.exit,'buildings<80m',pick.street.buildingsNear80,'house',pick.street.house)
      }else console.log(st.station,'no street exit to shoot')
      await page.close();continue
    }
    // The audit proper, inside the page, one exit at a time (so a hang costs one exit, not the station).
    const keys=await page.evaluate(()=>window.__p8g.world.complexes.complex.plan.exits.map(e=>e.key))
    let shot=0
    const streetSeen=new Set()
    for(const line of info.lines)for(const key of keys.slice(0,maxExits)){
      const doStreet=!streetSeen.has(key);streetSeen.add(key)
      const r=await page.evaluate(async([line,key,doStreet])=>{
        const w=window.__p8g.world,ctl=w.complexes,c=ctl.complex,net=w.net
        const {ComplexTrip}=await import('/src/station-access/complex-trip.ts'),{ComplexControl}=await import('/src/station-access/complex-control.ts')
        const {groundOf}=await import('/src/station-access/exit-street.ts'),{terrain}=await import('/src/infrastructure/ground.ts')
        const e=c.exit(key),st=w.footStation
        const terr=(x,z)=>terrain?.at(x,z)??null
        const ctx={...ComplexControl.signs(net,c),onCross:()=>true,ground:groundOf(terr,st?.ground??0),light:w.day}
        const out={line,key,label:e.label,connects:e.connects,confidence:e.confidence,source:e.source,detail:e.detail,x:e.x,z:e.z,issues:[]}
        let trip
        try{trip=new ComplexTrip(c,'U:'+line,{kind:'exit',exit:key},ctx)}catch(err){out.issues.push({kind:'no-route',detail:String(err.message||err)});return out}
        const walk=trip.inside.walk;out.length=+walk.length.toFixed(1);out.path=walk.path.join('>');out.readers=walk.readers.length
        // Step along the walk and look for jumps.
        let prev=walk.sample(0),maxStep=0,maxClimb=0,floors=new Set(),stuck=0,start=prev
        const step=.5
        for(let d=step;d<=walk.length+step;d+=step){
          const before=walk.distance;walk.move(step);walk.tick(.016)
          if(walk.distance===before&&walk.distance<walk.length-.05){stuck++;if(stuck>3){out.issues.push({kind:'blocked',detail:'the walk does not advance at '+before.toFixed(1)+' m of '+walk.length.toFixed(1)+' ('+(walk.atReader!==undefined?'gate reader':'unknown')+')'});break}}else stuck=0
          const p=walk.sample();const dxz=Math.hypot(p.x-prev.x,p.z-prev.z),dy=Math.abs(p.y-prev.y)
          maxStep=Math.max(maxStep,dxz);maxClimb=Math.max(maxClimb,dy/Math.max(.1,dxz));floors.add(Math.round(p.y/4))
          if(dxz>step*2.5)out.issues.push({kind:'teleport',detail:'moved '+dxz.toFixed(1)+' m in a '+step+' m step at '+walk.distance.toFixed(1)+' m'})
          prev=p
          if(walk.end)break
        }
        out.maxStep=+maxStep.toFixed(2);out.maxSlope=+maxClimb.toFixed(2);out.floors=[...floors]
        // Where the walk ends against the exit's real position, and the ground there.
        const end=walk.sample(walk.length),gEnd=terr(e.x,e.z)
        out.endOffset=+Math.hypot(end.x-e.x,end.z-e.z).toFixed(2);out.groundAtExit=gEnd
        if(out.endOffset>.5)out.issues.push({kind:'exit-offset',detail:'the walk ends '+out.endOffset+' m from the exit position'})
        if(gEnd===null)out.issues.push({kind:'buried-or-floating',detail:'no terrain (DEM) at the exit: the street level there is a fallback height'})
        if(maxClimb>1.2)out.issues.push({kind:'steep',detail:'slope '+maxClimb.toFixed(2)+' (rise/run) on the walk'})
        if(e.connects!=='street'){out.sealed=true;return out}
        if(!doStreet)return out   // the street side does not depend on the line: audited once, with the first line
        // Street model, loaded exactly as the game does.
        ctl.trip=trip;let ready=false
        try{await ctl.prepareStreet(trip);ready=trip.streetReady}finally{ctl.trip=undefined}
        if(!ready){out.issues.push({kind:'no-street',detail:'the street model could not be built'});return out}
        const m=trip.model
        out.street={data:m.data,mapped:m.mapped,ways:m.ways.length,buildings:m.buildings.length,house:m.house.kind,houseReason:m.house.reason,pathPoints:m.path.length,target:m.target?.exit.label??null}
        const near=m.buildings.filter(b=>{const pts=b.ring??b.points??b.outline??b;return Array.isArray(pts)&&pts.length&&pts.some?.(q=>Math.hypot((q[0]??q.x)-e.x,(q[1]??q.z??q.y)-e.z)<80)}).length
        out.street.buildingsNear80=near
        if(m.data==='none')out.issues.push({kind:'empty-lot',detail:'no street data at all around the exit: the street scene is bare terrain'})
        else if(m.data==='basemap')out.issues.push({kind:'empty-lot',detail:'only the simplified basemap (roads, no buildings) around the exit'})
        else if(m.buildings.length===0)out.issues.push({kind:'empty-lot',detail:'urban data but no building within the 260 m window'})
        if(m.house.kind==='none')out.issues.push({kind:'no-headhouse',detail:m.house.reason})
        // Up the stair and onto the street, then walk the street path.
        ctl.trip=trip
        try{
          const upped=trip.toStreet();out.toStreet=upped
          if(upped){
            const sw=trip.street.walk,s0=sw.sample(0),sp=m.spawn
            out.spawnOffset=+Math.hypot(s0.x-sp[0]??0,s0.z-(sp[1]??0)).toFixed(2)
            let pv=s0,mx=0
            for(let d=0;d<sw.length+2;d+=1){sw.move(1);const p=sw.sample();mx=Math.max(mx,Math.hypot(p.x-pv.x,p.z-pv.z));pv=p;const g=terr(p.x,p.z);if(g===null&&!out.streetNoDem)out.streetNoDem=true}
            out.streetLength=+sw.length.toFixed(1);out.streetMaxStep=+mx.toFixed(2)
            if(mx>3.5)out.issues.push({kind:'teleport',detail:'street walk jumps '+mx.toFixed(1)+' m in a 1 m step'})
            if(out.streetNoDem)out.issues.push({kind:'buried-or-floating',detail:'part of the street walk has no terrain (DEM) under it'})
          }else out.issues.push({kind:'blocked',detail:'F at the top of the exit does not lead to the street (toStreet refused)'})
        }finally{ctl.trip=undefined}
        out.trip=null
        return out
      },[line,key,doStreet]).catch(err=>({line,key,issues:[{kind:'script-error',detail:String(err.message||err).slice(0,200)}]}))
      result.trips++
      for(const issue of r.issues){
        const rec={station:st.station,line:r.line,exit:r.label??r.key,kind:issue.kind,detail:issue.detail,connects:r.connects,screenshot:''}
        // A screenshot of the exit-top view for the problems that are about what you see.
        if(['empty-lot','no-headhouse','buried-or-floating','teleport','exit-offset'].includes(issue.kind)&&shot<12){
          const file=`${st.station}-${++shot}.png`
          try{
            await page.evaluate(([line,key,street])=>{const w=window.__p8g.world,ctl=w.complexes,c=ctl.complex;return import('/src/station-access/complex-trip.ts').then(async({ComplexTrip})=>{
              const {ComplexControl}=await import('/src/station-access/complex-control.ts'),{groundOf}=await import('/src/station-access/exit-street.ts'),{terrain}=await import('/src/infrastructure/ground.ts')
              const ctx={...ComplexControl.signs(w.net,c),onCross:()=>true,ground:groundOf((x,z)=>terrain?.at(x,z)??null,w.footStation?.ground??0),light:w.day}
              const trip=new ComplexTrip(c,'U:'+line,{kind:'exit',exit:key},ctx);ctl.trip=trip;await ctl.prepareStreet(trip)
              trip.inside.walk.distance=Math.max(0,trip.inside.walk.length-1);if(street&&trip.toStreet())trip.street.walk.distance=0
              window.__auditTrip=trip})},[r.line,r.key,['empty-lot','no-headhouse','buried-or-floating'].includes(issue.kind)])
            await page.evaluate(()=>{window.__p8tick(.05);window.__p8g.world.render(performance.now())});await page.screenshot({path:resolve(dir,file),timeout:60000})
            rec.screenshot=file
          }catch(err){rec.screenshot='';rec.shotError=String(err.message).slice(0,120)}
          finally{await page.evaluate(()=>{window.__p8g.world.complexes.trip=undefined}).catch(()=>{})}
        }
        result.problems.push(rec)
      }
      ;(result.records??=[]).push({line:r.line,exit:r.label??r.key,key:r.key,connects:r.connects,length:r.length,maxStep:r.maxStep,maxSlope:r.maxSlope,floors:r.floors,street:r.street,issues:r.issues.map(i=>i.kind)})
    }
    if(errors.length)result.notes.push('page errors: '+errors.slice(0,3).join(' | '))
  }catch(err){result.problems.push({station:st.station,line:'',exit:'',kind:'script-error',detail:String(err.stack||err).slice(0,300),screenshot:''})}
  finally{await page.close().catch(()=>{})}
  await writeFile(resolve(dir,'audit-'+st.station+'.json'),JSON.stringify(result,null,1)+'\n')
  console.log(st.station,'lines',result.lines.length,'exits',result.exits,'trips',result.trips,'problems',result.problems.length)
  all.push(result)
}
await writeFile(resolve(dir,'audit-all.json'),JSON.stringify({sha,stations:all.map(s=>({station:s.station,trips:s.trips,problems:s.problems.length}))},null,1)+'\n')
await browser.close()
