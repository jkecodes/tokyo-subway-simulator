import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {plainBack,signBackFragment} from '../src/scene/sign-back.ts'

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')

test('a one-faced sign paints its back plain instead of a mirrored arrow',()=>{
  const m=plainBack(new T.MeshBasicMaterial({map:new T.Texture(),side:T.DoubleSide}))
  const shader={uniforms:{},vertexShader:T.ShaderLib.basic.vertexShader,fragmentShader:T.ShaderLib.basic.fragmentShader}
  m.onBeforeCompile(shader,undefined)
  assert.ok(shader.uniforms.signBack.value instanceof T.Color)
  const at=shader.fragmentShader.indexOf('#include <map_fragment>'),back=shader.fragmentShader.indexOf('if(!gl_FrontFacing)diffuseColor.rgb=signBack;')
  assert.ok(at>0&&back>at,'back colour replaces the map after it is sampled')
  assert.match(m.customProgramCacheKey(),/sign-back/)
  assert.equal(m.side,T.DoubleSide,'the back still draws, so the sign does not vanish from behind')
})

test('the back chunk fits the Lambert shader too and fails loudly if three renames the chunk',()=>{
  assert.match(signBackFragment(T.ShaderLib.lambert.fragmentShader),/gl_FrontFacing/)
  assert.throws(()=>signBackFragment('void main(){}'),/map_fragment/)
})

test('every single-plane sign material in stations and walks uses the plain back',()=>{
  assert.match(read('src/scene/materials.ts'),/sign\(key:string[^\n]*\n[^\n]*\n\s*return this\.set\(key,plainBack\(/)
  for(const p of ['src/station-access/guided-view.ts','src/kanda/view.ts','src/kamata/view.ts','src/station-access/exit-scene.ts']){
    const src=read(p)
    assert.equal((src.match(/new T\.MeshBasicMaterial\(\{map:\w+,side:T\.DoubleSide/g)??[]).length,(src.match(/plainBack\(new T\.MeshBasicMaterial\(\{map:\w+,side:T\.DoubleSide/g)??[]).length,p)
  }
})
