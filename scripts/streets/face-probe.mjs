import assert from 'node:assert/strict'
import {join} from 'node:path'
import {writeFile,mkdir} from 'node:fs/promises'

// Use the Settings dialog, not an assignment to prefs/light outside the game.
async function chooseLight(page,mode){
 const pause=page.locator('#pause-layer')
 if(!await pause.isVisible())await page.locator('#game .game-settings[data-act="pause"]:visible').click()
 await pause.locator('[data-act="settings"]').click()
 const pill=page.locator('#modal[open] [data-pref="light"][data-val="'+mode+'"]')
 await pill.click()
 assert.equal(await pill.getAttribute('aria-pressed'),'true','Settings must select '+mode)
 await page.waitForFunction(m=>window.streetWorld?.day===m,mode)
 await page.locator('#modal[open] [data-do="dismiss"]').click()
}

async function saveEvidence(stem,stats,images){
 if(!process.env.EVIDENCE)return
 const dir=process.env.EVIDENCE
 await mkdir(dir,{recursive:true})
 await writeFile(join(dir,stem+'.json'),JSON.stringify(stats,null,2)+'\n')
 for(const [side,url] of Object.entries(images))if(url){
   await writeFile(join(dir,stem+'-'+side+'.png'),Buffer.from(url.split(',')[1],'base64'))
 }
}

export async function compareFacades(page,chooseView,sample){
 const dayViews=new Map()
 await page.evaluate(async()=>{
  const w=window.streetWorld,st=w.corridorStreet
  const {StreetCorridor}=await import('/src/streets/qa-previous-corridor.ts')
  const prev=new StreetCorridor(w.scene,st.course,st.landscape,st.skyline),ref=[]
  // A bare constructor has no rail clearances. Load BOTH implementations
  // normally, or changing road clipping can get counted as facade pixels.
  await prev.load()
  if(!st.tracks.size||prev.tracks.size!==st.tracks.size)throw Error('Missing baseline rail clearance data')
  if(st.failed.size||[...st.wanted].some(k=>!st.sectors.has(k)))throw Error('Incomplete real corridor stream')
  for(const [k,current] of st.sectors){
   const old=st.base.has(k)?await (await fetch('/data/streets/'+k.replace(',','_')+'.json')).json():{r:[],b:[]}
   const more=await st.packs.read(k,new AbortController().signal)
   const e=prev.make(k,{r:old.r.concat(more.r),b:old.b.concat(more.b)},w.day)
   e.group.visible=false;ref.push(e)
   const road=g=>g.getObjectByName('Surveyed streets')?.geometry.attributes.position.array??[]
   const a=road(current.group),b=road(e.group)
   if(a.length!==b.length||a.some((v,i)=>v!==b[i]))throw Error('Road geometry differs in '+k)
  }
  window.faceRef={ref,prev}
 })
 for(const mode of ['day','night']){
  await chooseLight(page,mode)
  for(const view of ['window','exterior']){
   await chooseView(view)
   const result=await page.evaluate(({mode,view})=>{
    const w=window.streetWorld,st=w.corridorStreet,ref=window.faceRef.ref
    const old=ref.map(e=>e.group),fresh=[...st.sectors.values()].map(e=>e.group)
    const show=(a,b)=>{old.forEach(o=>o.visible=a);fresh.forEach(o=>o.visible=b)}
    if(w.day!==mode||w.mode!==view)throw Error('Unexpected player view or lighting')
    for(const e of ref)if(e.walls)e.walls.material=st.skyline.wallMaterial(mode)
    // The app refreshes the real street, lights and camera. Do not set the
    // production glow or night mode here: we want a broken switch to fail.
    window.streetRender.call(w)
    const r=w.renderer,ctx=r.getContext(),width=ctx.drawingBufferWidth,height=ctx.drawingBufferHeight
    const capture=(png=false)=>{
     w.film.render(w.scene,w.camera)
     const pixels=new Uint8Array(width*height*4);ctx.readPixels(0,0,width,height,ctx.RGBA,ctx.UNSIGNED_BYTE,pixels)
     if(ctx.isContextLost())throw Error('WebGL context lost')
     return {pixels,url:png?r.domElement.toDataURL():undefined,calls:r.info.render.calls,triangles:r.info.render.triangles}
    }
    const changed=(a,b)=>{
     let n=0
     for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>21)n++
     return n
    }
    show(true,false);const before=capture(true);show(false,true);const after=capture(true)
    // Negative control: hold the complete rendered frame constant, changing
    // only the street shader's emissive scalar. Never use this as a player shot.
    const glow=st.skins.glow,observedGlow=glow.value
    let unlit
    try{glow.value=0;unlit=capture(mode==='night')}finally{glow.value=observedGlow}
    const restored=capture()
    const motifs=new Set(),variants=new Set();let newMeshes=0,oldMeshes=0,vertexBytes=0
    for(const g of fresh)g.traverse(o=>{
     if(o.isMesh){newMeshes++;for(const a of Object.values(o.geometry.attributes))vertexBytes+=a.array.byteLength}
     if(o.parent?.name==='Surveyed buildings')for(const v of o.geometry.attributes.skinKey.array)if(v%16<6){motifs.add(v%16);variants.add(v)}
    })
    let oldBytes=0
    for(const g of old)g.traverse(o=>{if(o.isMesh){oldMeshes++;for(const a of Object.values(o.geometry.attributes))oldBytes+=a.array.byteLength}})
    const glInfo=ctx.getExtension('WEBGL_debug_renderer_info')
    return {width,height,code:w.course.line.code,distance:w.sim.position,mode:w.day,view:w.mode,
     cells:fresh.length,wanted:st.wanted.size,failed:st.failed.size,renderer:glInfo&&ctx.getParameter(glInfo.UNMASKED_RENDERER_WEBGL),
     camera:[...w.camera.matrixWorld.elements,...w.camera.projectionMatrix.elements],
     changed:changed(before.pixels,after.pixels),emittingPixels:changed(unlit.pixels,after.pixels),
     restoredDifference:changed(restored.pixels,after.pixels),observedGlow,backgroundIntensity:w.scene.backgroundIntensity,
     motifs:[...motifs].sort(),variants:variants.size,newMeshes,oldMeshes,vertexBytes,oldBytes,
     calls:[before.calls,after.calls],triangles:[before.triangles,after.triangles],
     before:before.url,after:after.url,unlit:unlit.url}
   },{mode,view})
   const {before,after,unlit,...stats}=result,tag=[sample.code,mode,view].join('-')
   // Keep both actual framebuffers and diagnostic state even if a threshold
   // fails. Having a failure image is NOT a passing visual result.
   await saveEvidence(tag,stats,{before,after,unlit})
   console.log('FACADE',JSON.stringify(stats))
   assert.equal(stats.code,sample.code,tag+': route')
   assert.equal(stats.distance,sample.distance??stats.distance,tag+': held chainage')
   assert.ok(stats.changed>=150,tag+': player must see a meaningful facade difference')
   assert.ok(stats.motifs.length>=3,tag+': insufficient facade families')
   assert.equal(stats.newMeshes,stats.oldMeshes,tag+': stream mesh count changed')
   assert.equal(stats.calls[0],stats.calls[1],tag+': facade variation added draw calls')
   assert.ok(stats.cells>0&&stats.cells===stats.wanted&&stats.failed===0,tag+': incomplete stream')
   assert.equal(stats.observedGlow,mode==='night'?1:0,tag+': facade shader did not follow Settings')
   assert.equal(stats.restoredDifference,0,tag+': fixture/renderer not stationary after restoring uniform')
   if(mode==='day'){
    assert.equal(stats.emittingPixels,0,tag+': daytime windows emitting')
    dayViews.set(view,stats)
   }else{
    assert.deepEqual(stats.camera,dayViews.get(view).camera,tag+': camera drifted between day and night')
    assert.ok(stats.backgroundIntensity<dayViews.get(view).backgroundIntensity*.5,tag+': sky did not darken')
    assert.ok(stats.emittingPixels>=35,tag+': night differs only in ambient light; not enough visible emissive window pixels')
   }
  }
 }
 await page.evaluate(()=>{
  const {ref,prev}=window.faceRef
  for(const e of ref)prev.drop(e);prev.dispose();delete window.faceRef
 })
 await chooseLight(page,'day');await chooseView('window')
}
