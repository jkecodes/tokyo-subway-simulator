// A walk scene follows the game's light setting while it is open (venue.ts), and every walk scene takes
// its phase from the one source RailWorld keeps: the Shinagawa 2F passage with its open 港南口 deck and the
// 1F plaza below it are shown in the same light at the same hour. No renderer: the venue's own state.
import test from 'node:test'
import assert from 'node:assert/strict'
const ctx2d=()=>new Proxy({},{get(t,k){if(k in t)return t[k];if(k==='measureText')return s=>({width:String(s).length*10});return ()=>{}},set(t,k,v){t[k]=v;return true}})
globalThis.document??={createElement:()=>({width:256,height:256,style:{},getContext:ctx2d,toDataURL:()=>''}),documentElement:{lang:'ja'},fonts:{check:()=>true}}
const T=await import('three')
const {DECK,OUTDOOR,Venue}=await import('../src/scene/venue.ts')
const {lightingMode}=await import('../src/scene/materials.ts')
const {sites}=await import('../src/commerce/registry.ts')
const {CommerceView}=await import('../src/commerce/view.ts')

const std=new T.MeshStandardMaterial({map:new T.Texture(),normalMap:new T.Texture()})
const kit={sky:new T.Texture(),darkSky:new T.Texture(),facades:new T.Texture(),material:()=>std}
const compile=m=>{const s={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};m.onBeforeCompile(s,null);return s}
const venue=(mode,film={exposure:0,render(){}})=>new Venue(film,kit,()=>new T.Texture(),mode,()=>true)

test('changing the light setting re-lights an open street at once: sky, fog, sun, shadows, exposure, windows, lamps',()=>{
  let mode='night'
  const film={exposure:0,render(){}},v=venue(()=>mode,film),cam=new T.PerspectiveCamera()
  const scene=new T.Scene();scene.userData.venue=OUTDOOR;scene.fog=new T.FogExp2(0xffffff,.01)
  const sun=new T.DirectionalLight();sun.position.set(2,7,4);scene.add(new T.HemisphereLight(),sun)
  const wall=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({color:0xc9b9a0}))
  const skyMat=new T.MeshBasicMaterial();skyMat.userData.sky=true
  const lamps=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({color:0xfffae2}),1);lamps.setMatrixAt(0,new T.Matrix4().makeTranslation(1,3,2))
  scene.add(wall,new T.Mesh(new T.BoxGeometry(),skyMat),lamps)
  v.painter.render(scene,cam)
  const shader=compile(wall.material),skyShader={uniforms:{},vertexShader:T.ShaderLib.basic.vertexShader,fragmentShader:T.ShaderLib.basic.fragmentShader};skyMat.onBeforeCompile(skyShader,null)
  let l=v.lightOf(scene)
  assert.equal(l.mode,'night');assert.equal(scene.background,kit.darkSky);assert.equal(l.fog,0x101a28);assert.equal(l.sun,.16);assert.equal(l.shadows,false)
  assert.equal(film.exposure,1.05);assert.equal(shader.uniforms.finDark.value,1);assert.ok(l.lamps>0);assert.equal(skyShader.uniforms.finSky.value,kit.darkSky)
  mode='day';v.painter.render(scene,cam);l=v.lightOf(scene)
  assert.equal(l.mode,'day');assert.equal(scene.background,kit.sky);assert.equal(l.fog,0x9fb0ba);assert.equal(l.sun,2.6);assert.equal(l.shadows,true)
  assert.equal(film.exposure,.66);assert.equal(l.lamps,0,'no street lamps by day')
  // The material compiled at night reads the new value: no recompile, no stale window light.
  assert.equal(shader.uniforms.finDark.value,0);assert.equal(skyShader.uniforms.finSky.value,kit.sky);assert.equal(skyMat.color.r,.5)
  assert.ok(wall.castShadow&&wall.receiveShadow,'meshes take the sun once shadows are on')
  mode='dusk';v.painter.render(scene,cam);l=v.lightOf(scene)
  assert.equal(l.fog,0x806456);assert.equal(l.sun,2.6);assert.equal(l.sunColour,0xffb070);assert.equal(film.exposure,.92);assert.equal(shader.uniforms.finDark.value,.62);assert.ok(l.lamps>0)
  assert.ok(Math.abs(l.sunElevation-.35)<1e-6,'a low dusk sun');assert.equal(skyMat.color.r,.45)
  mode='day';v.painter.render(scene,cam);assert.ok(Math.abs(v.lightOf(scene).sunElevation-Math.asin(7/Math.hypot(2,7,4)))<1e-6,'the scene\'s own sun is back by day');mode='dusk';v.painter.render(scene,cam)
  assert.equal(scene.children.filter(o=>o.isPointLight).length,6,'one lamp pool, not one per change')
})
test('a roofed passage keeps its own lights through any number of changes (scaled once, not again per change)',()=>{
  let mode='day'
  const v=venue(()=>mode),cam=new T.PerspectiveCamera(),scene=new T.Scene(),hemi=new T.HemisphereLight(0xffffff,0x888888,2),sun=new T.DirectionalLight(0xffffff,1)
  const lit=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({color:0xc9b9a0}));lit.material.userData.bounce=true;lit.material.emissiveIntensity=1
  scene.add(hemi,sun,lit);v.painter.render(scene,cam)
  const shader=compile(lit.material),first=[hemi.intensity,sun.intensity]
  for(const m of ['night','dusk','day','night']){mode=m;v.painter.render(scene,cam)}
  assert.deepEqual([hemi.intensity,sun.intensity],first);assert.equal(lit.material.emissiveIntensity,.12)
  assert.equal(v.lightOf(scene).mode,'night');assert.equal(shader.uniforms.finDim.value,.10,'the street beyond an exit stair darkens with the hour')
})
test('Shinagawa: the 2F passage with its 港南口 deck and the 1F plaza below get the same phase at 20:57 JST',()=>{
  const now=Date.now
  try{
    Date.now=()=>Date.UTC(2026,11,22,11,57)
    const deckSite=sites.find(s=>s.id==='shinagawa-east-west-2f'),plazaSite=sites.find(s=>s.id==='shinagawa-konan-street')
    assert.ok(deckSite&&plazaSite)
    const v=venue(()=>lightingMode('real')),cam=new T.PerspectiveCamera()
    const from=s=>s.ends[0]??{point:s.guide[0],facing:0,code:'',line:'',name:'',en:'',gate:''}
    const deck=new CommerceView(deckSite,from(deckSite)),plaza=new CommerceView(plazaSite,from(plazaSite))
    assert.equal(deck.scene.userData.venue,DECK);assert.equal(plaza.scene.userData.venue,OUTDOOR)
    deck.render(v.painter,1.5);plaza.render(v.painter,1.5)
    const a=v.lightOf(deck.scene),b=v.lightOf(plaza.scene)
    assert.equal(a.mode,'night');assert.equal(b.mode,'night')
    for(const l of [a,b]){assert.equal(l.fog,0x101a28,'night fog, not the bright build colour');assert.equal(l.sun,.16);assert.equal(l.hemisphere,.62)}
    assert.equal(deck.scene.background,kit.darkSky);assert.equal(plaza.scene.background,kit.darkSky)
    deck.dispose();plaza.dispose()
  }finally{Date.now=now}
})
