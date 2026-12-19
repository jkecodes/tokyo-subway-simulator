import * as T from 'three'

/** Colour of the plain back of a one-faced sign: painted steel, as on real station signs. */
export const signBackColor=0x3b4046

/**
 * A sign drawn on one plane shows its picture on the front only. Station materials are
 * double-sided, so without this the back showed the same picture mirrored: an exit arrow on the
 * far side of a sign then pointed the wrong way and sent players off. The back now renders as a
 * plain panel. Signs meant to be read from both sides are built as two planes back to back, and
 * each keeps its own front.
 */
export function plainBack<M extends T.Material>(m:M,color=signBackColor):M{
  const before=m.onBeforeCompile.bind(m),key=m.customProgramCacheKey.bind(m),back=new T.Color(color)
  m.onBeforeCompile=(shader,renderer)=>{
    before(shader,renderer)
    shader.uniforms.signBack={value:back}
    shader.fragmentShader=signBackFragment(shader.fragmentShader)
  }
  m.customProgramCacheKey=()=>key()+'|sign-back-1'
  m.userData.plainBack=true
  return m
}

/** Inserts the back-face colour after the map is sampled. Exported for tests. */
export function signBackFragment(src:string){
  const at='#include <map_fragment>'
  if(!src.includes(at))throw new Error('sign shader has no map_fragment chunk')
  return 'uniform vec3 signBack;\n'+src.replace(at,at+'\n\tif(!gl_FrontFacing)diffuseColor.rgb=signBack;')
}
