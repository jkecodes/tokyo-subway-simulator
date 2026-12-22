import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {applyFinish,finishIndex} from '../src/scene/finish-shader.ts'
import {buildingSeed,facadeStyle,skinBuilding,skinWalls} from '../src/scene/building-skin.ts'
import {finishColour,finishMetres,finishTexture} from '../src/scene/passage-finishes.ts'
import {OUTDOOR,Venue} from '../src/scene/venue.ts'

const maps=()=>Object.fromEntries(['grain','grainNormal','wall','wallNormal','stone','facades'].map(k=>[k,new T.Texture()]))
const compile=(m)=>{const s={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};m.onBeforeCompile(s,null);return s}
test('every hook of the finish shader finds its place in this version of three',()=>{
  for(const finish of ['auto','facade']){
    const m=new T.MeshStandardMaterial();applyFinish(m,maps(),{finish,uvMetres:finish==='auto'?1.2:0,outdoor:false,origin:new T.Vector3(),dark:0,relief:true})
    const s=compile(m)
    assert.match(s.vertexShader,/vFinP=finPos\.xyz-finOrigin/)
    for(const part of [/void finSurface\(/,/finSurface\(diffuseColor\.rgb\);/,/float roughnessFactor=finRough;/,/normal=normalize\(mat3\(viewMatrix\)\*finNormal\);/,/totalEmissiveRadiance\+=finGlow;/])assert.match(s.fragmentShader,part)
    assert.equal(s.vertexShader.includes('#define FIN_FACADE'),finish==='facade')
  }
  for(const k of Object.keys(finishMetres)){assert.ok(finishIndex(k)>0,k);assert.ok(k in finishColour,k);assert.equal(finishTexture(k).userData.finish,k)}
})
const box=(w,d,h)=>{const g=new T.ExtrudeGeometry(new T.Shape([[0,0],[w,0],[w,d],[0,d]].map(p=>new T.Vector2(...p))),{depth:h,bevelEnabled:false});g.rotateX(-Math.PI/2);return g}
test('building walls hold whole bays and storeys; heights and vertices are untouched',()=>{
  for(const [w,d,h] of [[12,9,8],[31,17,27],[40,40,90]]){
    const g=box(w,d,h),was=[...g.getAttribute('position').array],seed=buildingSeed([[0,0],[w,0],[w,d]],77);skinBuilding(g,0,h,seed)
    assert.deepEqual([...g.getAttribute('position').array],was)
    const uv=g.getAttribute('uv'),N=g.getAttribute('normal'),skin=g.getAttribute('skin'),style=facadeStyle(h,seed),per=style===3?10:2
    assert.equal(skin.getX(0),style)
    for(let i=0;i<uv.count;i++)if(Math.abs(N.getY(i))<.5){
      const bays=uv.getX(i)*per;assert.ok(Math.abs(bays-Math.round(bays))<1e-3,`cut bay ${bays}`)
      assert.ok(skin.getZ(i)>=-1e-4&&skin.getZ(i)<=skin.getW(i)+1e-4)
    }
  }
})
test('set-back upper floors get no shop front',()=>{
  const low=box(10,10,20).toNonIndexed(),high=box(6,6,12);high.translate(0,20,0)
  const g=new T.BufferGeometry();for(const k of ['position','normal'])g.setAttribute(k,new T.Float32BufferAttribute([...low.getAttribute(k).array,...high.getAttribute(k).array],3))
  skinWalls(g,'osm1');const P=g.getAttribute('position'),N=g.getAttribute('normal'),s=g.getAttribute('skin')
  for(let i=0;i<P.count;i++)if(Math.abs(N.getY(i))<.5&&i>=low.getAttribute('position').count)assert.ok(s.getZ(i)>3.94)
})
test('a venue lights and dresses a scene without moving anything in it, and signs keep their art',()=>{
  const kitMap=new T.MeshStandardMaterial({map:new T.Texture(),normalMap:new T.Texture()}),shots=[]
  const film={exposure:0,render:(s,c)=>shots.push([s,c])},kit={sky:new T.Texture(),darkSky:new T.Texture(),facades:new T.Texture(),material:()=>kitMap}
  for(const outdoor of [false,true]){
    const v=new Venue(film,kit,()=>new T.Texture(),()=>'night',()=>true),scene=new T.Scene(),unit=new T.BoxGeometry()
    if(outdoor)scene.userData.venue=OUTDOOR
    scene.add(new T.HemisphereLight(),new T.DirectionalLight())
    const wall=new T.Mesh(unit,new T.MeshStandardMaterial({color:0xc9b9a0})),art=new T.Texture(),sign=new T.Mesh(unit,new T.MeshStandardMaterial({map:art}))
    const lamps=new T.InstancedMesh(unit,new T.MeshStandardMaterial({color:0xfffae2}),1);lamps.setMatrixAt(0,new T.Matrix4().makeTranslation(1,3,2))
    wall.position.set(4,5,6);scene.add(wall,sign,lamps)
    const cam=new T.PerspectiveCamera();v.painter.render(scene,cam);v.painter.render(scene,cam)
    assert.deepEqual(wall.position.toArray(),[4,5,6]);assert.equal(wall.material.color.getHex(),0xc9b9a0)
    assert.equal(sign.material.map,art);assert.ok(Object.hasOwn(wall.material,'onBeforeCompile'));assert.ok(!Object.hasOwn(sign.material,'onBeforeCompile'))
    const lit=scene.children.filter(o=>o.isPointLight&&o.intensity>0);assert.equal(lit.length,1);assert.ok(Math.hypot(lit[0].position.x-1,lit[0].position.z-2)<.01)
  }
  assert.equal(shots.length,4)
})
test('an open scene follows a change of light, dresses a same-sized replacement, and frees its shadow map when closed',()=>{
  let mode='day',freed=0
  const std=new T.MeshStandardMaterial({map:new T.Texture(),normalMap:new T.Texture()}),film={exposure:0,render(){}}
  const kit={sky:new T.Texture(),darkSky:new T.Texture(),facades:new T.Texture(),material:()=>std}
  const v=new Venue(film,kit,()=>new T.Texture(),()=>mode,()=>true)
  const street=()=>{const s=new T.Scene();s.userData.venue=OUTDOOR;s.add(new T.DirectionalLight());return s},part=()=>new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({color:0xc9b9a0}))
  const a=street(),cam=new T.PerspectiveCamera(),one=part(),two=part();a.add(one)
  v.painter.render(a,cam);const day=film.exposure;assert.equal(a.background,kit.sky)
  const sun=a.children.find(o=>o.isDirectionalLight);assert.ok(sun.castShadow);sun.shadow.dispose=()=>{freed++}
  mode='night';a.remove(one);a.add(two);v.painter.render(a,cam)
  assert.notEqual(film.exposure,day);assert.equal(a.background,kit.darkSky);assert.ok(Object.hasOwn(two.material,'onBeforeCompile'))
  assert.ok(!sun.castShadow,'no sun shadows at night')
  a.clear();mode='day';v.painter.render(street(),cam);assert.equal(freed,1)
})
