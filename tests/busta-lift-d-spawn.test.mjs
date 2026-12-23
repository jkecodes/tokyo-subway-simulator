import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'

// p57 (p56 QA: the Busta lift D 2F door front was never seen up close, QA walked past it from busta-2f). The dev-only
// spawn busta-2f-lift-d, run by the real runner against the headless world (tests/qa-world.mjs): ready, on the deck, 2 m
// straight in front of the door, facing it, the lift's F offered; rays from the camera (eye 1.6 m, the spawn's own look)
// to the leaves, the indicator and the transom sign meet the lift front first, with nothing opaque in between (the
// walk's hanging 「D エレベーター」 plaque included). Headless: no pixels are claimed (未實測 in a browser).
const H=await import('./qa-world.mjs')
const {qaSpawns,run,elements,canStand}=H
const {liftDFace:F,LIFT_D,LIFT_D_FACE}=await import('../src/shinjuku-busta/lift-d.ts')
const {CommerceView}=await import('../src/commerce/view.ts')

test('busta-2f-lift-d: ready 2 m in front of the 2F lift D door, facing it, the front first in view',{timeout:120000},async()=>{
  const spawn=qaSpawns.find(s=>s.id==='busta-2f-lift-d');assert.ok(spawn,'the spawn is in the table')
  const {ok,world,state}=await run(spawn)
  assert.ok(ok,state);assert.match(state,/^ready/)
  assert.equal(elements.get('qa-spawn-tag').dataset.settled,'settled')
  const c=world.commerce.walk,s=c.site
  assert.equal(s.id,'takashimaya-deck');assert.ok(canStand(s,c.x,c.z));assert.equal(world.walker.paid,false,'outside the gates')
  assert.equal(world.fares.ic,0);assert.equal(world.fares.cash,2000)
  // 2 m out on the face's normal, in line with its middle.
  const k=(c.x-F.mid[0])*F.out[0]+(c.z-F.mid[1])*F.out[1],a=(c.x-F.mid[0])*F.u[0]+(c.z-F.mid[1])*F.u[1]
  assert.ok(Math.abs(k-2)<1e-6&&Math.abs(a)<1e-6,`${k.toFixed(3)} m out, ${a.toFixed(3)} m across`)
  // Facing the door: forward (-sin look, -cos look) is the face's inward normal; level.
  const fwd=[-Math.sin(c.look),-Math.cos(c.look)]
  assert.ok(fwd[0]*-F.out[0]+fwd[1]*-F.out[1]>.9999,'faces the door square on');assert.equal(c.pitch,0)
  assert.ok(world.commercialChoices.some(q=>q.key==='busta-lift-d-2-3:out'),'the HUD offers lift D up (F)')
  const v=new CommerceView(s,s.ends[0]??{point:s.guide[0],facing:0});v.scene.updateMatrixWorld(true)
  try{
    const eye=new T.Vector3(c.x,s.elevation(c.x,c.z)+1.6,c.z),y=s.elevation(F.mid[0],F.mid[1])
    const at=(da,dy,dk)=>new T.Vector3(F.mid[0]+F.u[0]*da+F.out[0]*dk,y+dy,F.mid[1]+F.u[1]*da+F.out[1]*dk)
    const leaf=LIFT_D_FACE-LIFT_D.recess
    for(const [what,to,want] of [
      ['left leaf',at(-.3,1.2,leaf),/^busta-lift-door$/],['right leaf',at(.3,1.2,leaf),/^busta-lift-door$/],
      ['leaf foot',at(.2,.4,leaf),/^busta-lift-(door|seam)$/],['indicator',at(0,LIFT_D.head-.1,LIFT_D_FACE),/^lift-indicator$/],
      ['transom sign',at(0,(LIFT_D.head+LIFT_D.transom)/2,LIFT_D_FACE+.03),/^lift-d-sign$/]]){
      const r=new T.Raycaster(eye,to.clone().sub(eye).normalize(),0,12)
      const h=r.intersectObjects(v.scene.children,true).find(h=>h.object.isMesh&&!h.object.material?.transparent)
      assert.ok(h&&want.test(h.object.name),`${what}: met ${h?.object.name||h?.object.geometry?.type||'nothing'} first`)
      assert.ok(h.distance<=eye.distanceTo(to)+.05,`${what}: met at ${h.distance.toFixed(2)} of ${eye.distanceTo(to).toFixed(2)} m`)
    }
    // In view: the door's centre straight ahead, the transom sign within a 60° vertical field at no pitch.
    const sign=at(0,(LIFT_D.head+LIFT_D.transom)/2,LIFT_D_FACE),up=Math.atan2(sign.y-eye.y,Math.hypot(sign.x-eye.x,sign.z-eye.z))
    assert.ok(up<Math.PI/6,'the sign is within 30° above the eye line: '+(up*180/Math.PI).toFixed(1)+'°')
  }finally{v.dispose()}
})
