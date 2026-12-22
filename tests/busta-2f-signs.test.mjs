// Busta / JR New South 2F deck signs (p52, QA p48 saw the hanging sign only edge-on): every sign face on the
// 2F deck is its own single-sided plane whose words read left to right from the side it faces (never a
// mirrored back), and the faces carry these words. Headless: canvases record their fillText calls.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
const ctx2d=cv=>new Proxy({},{get(t,k){if(k in t)return t[k];if(k==='measureText')return s=>({width:String(s).length*10});if(k==='fillText')return s=>{cv.texts.push(String(s))};return ()=>{}},set(t,k,v){t[k]=v;return true}})
globalThis.document??={createElement:()=>{const cv={width:256,height:256,style:{},texts:[],toDataURL:()=>''};cv.getContext=()=>ctx2d(cv);return cv},documentElement:{lang:'ja'},fonts:{check:()=>true}}
const {publicSites}=await import('../src/shinjuku-commerce/network.ts')
const {CommerceView}=await import('../src/commerce/view.ts')

/** Every textured plane of the 2F deck scene, with its words, where it hangs and which way its face looks. */
function faces(){
 const site=publicSites.find(s=>s.id==='takashimaya-deck'),v=new CommerceView(site,site.ends[0]??{point:site.guide[0],facing:0})
 v.scene.updateMatrixWorld(true);const out=[]
 v.scene.traverse(o=>{if(!o.isMesh||o.geometry?.type!=='PlaneGeometry'||!o.material?.map?.image?.texts?.length)return
  const q=o.getWorldQuaternion(new T.Quaternion()),n=new T.Vector3(0,0,1).applyQuaternion(q),x=new T.Vector3(1,0,0).applyQuaternion(q)
  out.push({o,texts:o.material.map.image.texts,at:o.getWorldPosition(new T.Vector3()),n,x,scale:o.getWorldScale(new T.Vector3())})})
 return {faces:out,dispose:()=>v.dispose()}
}

test('every 2F deck sign face reads left to right from the side it faces, none mirrored',()=>{
 const {faces:fs,dispose}=faces()
 assert.ok(fs.length>=9,'2F deck sign faces: '+fs.length)
 for(const f of fs){
  const what=f.texts[0]
  assert.notEqual(f.o.material.side,T.DoubleSide,what+': a double-sided plane shows its words mirrored from behind')
  assert.equal(f.o.material.side,T.FrontSide,what)
  assert.ok(f.scale.x>0&&f.scale.y>0&&f.scale.z>0,what+': negative scale mirrors the face')
  const map=f.o.material.map;assert.ok(map.repeat.x>0&&map.repeat.y>0,what+': flipped texture repeat')
  // Plane UVs as built: u grows with the plane's own +x, v with +y (texture upright with flipY).
  const uv=f.o.geometry.getAttribute('uv'),pos=f.o.geometry.getAttribute('position')
  for(let i=0;i<uv.count;i++){const w=f.o.geometry.parameters.width,h=f.o.geometry.parameters.height
   assert.ok(Math.abs(uv.getX(i)-(pos.getX(i)/w+.5))<1e-6&&Math.abs(uv.getY(i)-(pos.getY(i)/h+.5))<1e-6,what+': UVs changed')}
  // A reader facing the face looks along -n; their right hand is (-n) x up. The words run that way.
  const right=f.n.clone().negate().cross(new T.Vector3(0,1,0))
  assert.ok(f.x.dot(right)>.99,what+': words run right to left for its reader')
  assert.ok(Math.abs(f.n.y)<1e-6,what+': sign face tilted')
 }
 dispose()
})

test('2F deck sign words, front and back (for QA to compare)',()=>{
 const {faces:fs,dispose}=faces()
 const find=(x,z,nx,nz)=>fs.filter(f=>Math.hypot(f.at.x-x,f.at.z-z)<.1&&f.n.x*nx+f.n.z*nz>.99).map(f=>f.texts.join(' / '))
 // Hung from the 3F soffit over the plaza (x 1, z 14, 3.1 m): front faces the JR New South Gate (-z), back the plaza (+z).
 assert.deepEqual(find(1,14,0,-1),['バスタ新宿　4F 出発 / Busta · direct escalator / Lift D'])
 assert.deepEqual(find(1,14,0,1),['新南改札　JR線 / JR New South Gate'])
 // Blade sign on its bracket over the west arm (x -61.6, z -30, 2.8 m).
 assert.deepEqual(find(-61.62,-30,0,1),['甲州街道　南口方面 / Koshu-kaido / South Exit'])
 assert.deepEqual(find(-61.62,-30,0,-1),['新南改札・バスタ新宿 / New South Gate / Busta'])
 // On the Takashimaya facade (x 103.4, z 3, 2.05 m), facing the terrace (-x).
 assert.deepEqual(find(103.36,3,-1,0),['髙島屋　2階JR口 / Takashimaya · 2F JR entrance'])
 // Walk plaques of the shared commerce view: the same words on both faces.
 for(const [x,z,w] of [[101,3,'高島屋　2階JR口 / Takashimaya · 2F JR entrance'],[-22,30,'D エレベーター → 3F 高速バス到着・タクシー方面 / Lift D → 3F · bus arrivals / taxis'],
  [12,19,'4F直通エスカレーター ↑ 高速バス出発 / Direct escalator up to 4F departures']]){
  assert.deepEqual(find(x,z,0,1),[w]);assert.deepEqual(find(x,z,0,-1),[w])}
 // The JR New South gate's own plaque over the gate (one face, toward the deck).
 assert.deepEqual(find(0,-1.02,0,1),['新宿駅　JR 新南改札 / Shinjuku · J17'])
 dispose()
})
