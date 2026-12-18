import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Quaternion} from 'three'
import {DoorwayView} from '../src/scene/doorway-view.ts'
test('the doorway offset decays once, without buffering walking or look input, at 24, 60 and 120 Hz',()=>{
  for(const fps of [24,60,120]){
    const camera=new PerspectiveCamera(),view=new DoorwayView();camera.rotation.set(.21,.4,0,'YXZ');const initial=camera.quaternion.clone()
    view.capture(camera,1000)
    const origin=new Quaternion().setFromEuler(camera.rotation.clone().set(.19,.38,0,'YXZ'))
    let last=camera.position.x,lastAngle=0
    for(let i=0;i<=fps;i++){
      const t=i/fps;camera.position.x=.43+1.2*t;camera.quaternion.copy(origin)
      view.apply(camera,1000+t*1000)
      if(i===0){assert(Math.abs(camera.position.x)<1e-9);assert(camera.quaternion.angleTo(initial)<1e-6)}
      else{assert(camera.position.x>=last);assert((camera.position.x-last)*fps<4.1);assert(Math.abs(camera.quaternion.angleTo(initial)-lastAngle)*fps<.4)}
      last=camera.position.x;lastAngle=camera.quaternion.angleTo(initial)
    }
    assert.equal(camera.position.x,.43+1.2)
    assert(camera.quaternion.angleTo(origin)<1e-6)
  }
})
