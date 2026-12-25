// Rays through a doorway of a free-walk station area (p58): shared by scripts/stations/doorway-audit.mjs and
// tests/doorway-audit.test.mjs. Import scripts/stations/clearance-lib.mjs first (it sets up the headless globals).
import * as T from 'three'
const {isPlaque}=await import('../../src/station-access/area/view.ts')
const {finishColour}=await import('../../src/scene/passage-finishes.ts')

/** Near-black: below this relative luminance (0x242a30 is 0.021; the jamb posts 0xb8c0c2 0.51). */
export const DARK=.08
/** Rays: from 1.5 m and 4 m before the door line at eye height (1.64 m), through a 5 × 4 grid over the opening;
 * each must meet a drawn surface within FAR m of its origin (10 m and 14 m). */
export const RAYS={backs:[[1.5,10],[4,14]],across:[-1,-.5,0,.5,1],up:[.3,.9,1.5,2.1],eye:1.64}

/** Relative luminance (0–1) of an sRGB hex colour. */
export const lum=c=>{const f=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(c>>16&255)+.7152*f(c>>8&255)+.0722*f(c&255)}
/** What a hit shows: a box bucket's colour, a finish's average, a plain material's colour; a sign plaque counts as lit. */
export function shade(h){
  const o=h.object,m=o.material
  if(isPlaque(o))return {lum:1,what:'sign'}
  if(o.userData.color!==undefined)return {lum:lum(o.userData.color),what:'#'+o.userData.color.toString(16).padStart(6,'0')}
  const kind=typeof m?.name==='string'&&m.name.startsWith('area-')?m.name.slice(5):undefined
  if(kind&&finishColour[kind]!==undefined)return {lum:lum(finishColour[kind]),what:kind}
  return m?.color?{lum:lum(m.color.getHex()),what:o.name||'#'+m.color.getHex().toString(16).padStart(6,'0')}:{lum:0,what:o.name||'?'}
}
const ray=new T.Raycaster()
/** The scene's drawn pieces with their world boxes: each instance of an instanced mesh on its own (a proxy mesh with the
 * instance's world matrix, raycast as three.js raycasts the instance), every other mesh as it is. Rays through a doorway
 * are cast at the pieces whose box is near it only (the same hits as casting at the whole scene, far fewer tests). */
export function pieces(scene){
  const out=[],m=new T.Matrix4()
  scene.updateMatrixWorld(true)
  scene.traverse(o=>{
    if(!o.isMesh)return
    for(let q=o;q;q=q.parent)if(!q.visible)return
    if(o.isInstancedMesh){
      const g=o.geometry;if(!g.boundingBox)g.computeBoundingBox();if(!g.boundingSphere)g.computeBoundingSphere()
      for(let i=0;i<o.count;i++){
        o.getMatrixAt(i,m);const w=new T.Matrix4().multiplyMatrices(o.matrixWorld,m)
        const proxy=new T.Mesh(g,o.material);proxy.matrixAutoUpdate=false;proxy.matrixWorld.copy(w);proxy.userData=o.userData;proxy.name=o.name
        out.push({obj:proxy,box:g.boundingBox.clone().applyMatrix4(w)})
      }
    }else out.push({obj:o,box:new T.Box3().setFromObject(o)})
  })
  return out
}
/** Rays through doorway p's opening: the darkest surface met, and the rays that met a dark one or none. */
export function through(all,p){
  const px=-p.uz,pz=p.ux,out={rays:0,dark:0,void:0,min:1,minWhat:'',worst:''}
  const R=Math.max(...RAYS.backs.map(b=>b[1]))+1,near=new T.Box3(new T.Vector3(p.x-R,p.y-R,p.z-R),new T.Vector3(p.x+R,p.y+R,p.z+R))
  const objs=all.filter(q=>q.box.intersectsBox(near)).map(q=>q.obj)
  for(const [back,far] of RAYS.backs){
    const o=new T.Vector3(p.x-p.ux*back,p.y+RAYS.eye,p.z-p.uz*back);ray.far=far
    for(const w of RAYS.across)for(const h of RAYS.up){
      const d=new T.Vector3(p.x+p.ux*.2+px*w-o.x,p.y+h-o.y,p.z+p.uz*.2+pz*w-o.z).normalize()
      ray.set(o,d);out.rays++
      const hit=ray.intersectObjects(objs,false)[0]
      if(!hit){out.void++;out.worst||=`void from ${back} m (w ${w}, h ${h})`;continue}
      const s=shade(hit)
      if(s.lum<out.min){out.min=s.lum;out.minWhat=s.what}
      if(s.lum<DARK){out.dark++;out.worst||=`${s.what} at ${hit.distance.toFixed(1)} m from ${back} m (w ${w}, h ${h})`}
    }
  }
  out.min=+out.min.toFixed(3)
  return out
}

