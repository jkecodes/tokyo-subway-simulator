import test from 'node:test'
import assert from 'node:assert/strict'
import {eachBellowsPanel} from '../src/train/gangway-layout.ts'
test('bellows leave the glazed doorway clear from either coach at both LODs',()=>{
 for(const direction of [-1,1])for(const distant of [false,true]){
   const boxes=[],floor=1.13
   eachBellowsPanel(.19,direction,floor,distant,(f,c,pos,size)=>boxes.push([pos,size]))
   assert.equal(boxes.length,distant?8:20)
   for(let x of [-.23,0,.23])for(let y of [.98,1.28,1.60]){
     assert.ok(!boxes.some(([[bx,by],[w,h]])=>Math.abs(bx-x)<w/2&&Math.abs(by-floor-y)<h/2))
   }
   assert.ok(boxes.some(([[x,y],[w,h]])=>Math.abs(x-.62)<w/2&&Math.abs(y-floor-1)<h/2))
 }
})
