import test from 'node:test'
import assert from 'node:assert/strict'
import {bindPovPointer} from '../src/pov-pointer.ts'

function setup(){
  const doc=new EventTarget(), canvas=new EventTarget(), life=new AbortController()
  let requests=0, rotated=[]
  Object.assign(doc,{
    defaultView:new EventTarget(), pointerLockElement:null, hidden:false, modal:false,
    querySelector(){return this.modal?{}:null},
    exitPointerLock(){this.pointerLockElement=null;this.dispatchEvent(new Event('pointerlockchange'))}
  })
  canvas.ownerDocument=doc
  canvas.requestPointerLock=()=>{
    requests++
    doc.pointerLockElement=canvas;doc.dispatchEvent(new Event('pointerlockchange'))
    return Promise.resolve()
  }
  const pov=bindPovPointer(canvas,()=>true,(...d)=>rotated.push(d),life.signal)
  return {doc,canvas,life,pov,rotated,get requests(){return requests},
    press(pointerType='mouse'){canvas.dispatchEvent(Object.assign(new Event('pointerdown'),{button:0,isPrimary:true,pointerType}))}}
}

test('opening a panel releases captured mouse, closes with one restoration attempt',()=>{
  const f=setup()
  f.press();assert.ok(f.pov.owns())
  const restore=f.pov.suspend();assert.equal(f.doc.pointerLockElement,null)
  f.doc.modal=true;f.press();assert.equal(f.requests,1)
  f.doc.modal=false;restore();assert.ok(f.pov.owns());assert.equal(f.requests,2)
  f.doc.exitPointerLock();restore();assert.equal(f.requests,2)
})

test('touch, previously uncaptured and disposed panels do not capture mouse',()=>{
  const f=setup();f.press('touch');assert.equal(f.requests,0)
  f.pov.suspend()();assert.equal(f.requests,0)
  f.press();const restore=f.pov.suspend();f.life.abort();restore()
  assert.equal(f.requests,1);assert.equal(f.doc.pointerLockElement,null)
})

test('rejected browser relock leaves mouse and ordinary drag free',async()=>{
  const f=setup();f.press();await Promise.resolve()
  const restore=f.pov.suspend()
  f.canvas.requestPointerLock=()=>Promise.reject(new DOMException('Requires activation','NotAllowedError'))
  restore();await Promise.resolve();await Promise.resolve()
  assert.equal(f.doc.pointerLockElement,null);assert.equal(f.pov.pendingOrOwned(),false)
})
