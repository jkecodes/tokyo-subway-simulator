import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {finishPixels,finishMetres,tiledBoxes,worldUV,corridorFinish} from '../src/scene/passage-finishes.ts'

const kinds=Object.keys(finishMetres)
test('every finish is a seamless 128 px tile with visible pattern, not a flat colour',()=>{
 for(const k of kinds){
  const p=finishPixels(k),S=128,at=(x,y,c)=>p[(x+y*S)*4+c]
  // Wrap edges match closely (the pattern repeats whole cells): compare column 0 with column 127, row 0 with row 127.
  let dx=0,dy=0;for(let i=0;i<S;i++)for(let c=0;c<3;c++){dx+=Math.abs(at(0,i,c)-at(S-1,i,c));dy+=Math.abs(at(i,0,c)-at(i,S-1,c))}
  assert(dx/(S*3)<40&&dy/(S*3)<40,k+' wraps')
  const lum=[];for(let i=0;i<S*S;i++)lum.push(p[i*4]+p[i*4+1]+p[i*4+2])
  const mean=lum.reduce((a,b)=>a+b)/lum.length,sd=Math.sqrt(lum.reduce((a,b)=>a+(b-mean)**2,0)/lum.length)
  assert(sd>4,k+' has texture ('+sd.toFixed(1)+')')
 }
})
test('corridor boxes are mapped in metres along their own edges and continue across cut pieces',()=>{
 const yaw=.6,q=new T.Quaternion().setFromEuler(new T.Euler(0,yaw,0))
 // Two floor pieces of one corridor, 3 m and 2 m long, end to end along the corridor axis.
 const ax=new T.Vector3(0,0,1).applyQuaternion(q),piece=(c,len)=>new T.Matrix4().compose(ax.clone().multiplyScalar(c),q,new T.Vector3(4.4,.2,len))
 const g=tiledBoxes([piece(1.5,3),piece(4,2)],1.2),P=g.getAttribute('position'),U=g.getAttribute('uv'),N=g.getAttribute('normal')
 // Top-face vertices: v (along the corridor) equals the distance along the axis / 1.2, so the joint at 3 m matches.
 for(let i=0;i<P.count;i++){if(N.getY(i)<.9)continue
  const v=new T.Vector3(P.getX(i),P.getY(i),P.getZ(i)),along=v.dot(ax)
  assert(Math.abs(U.getY(i)-along/1.2)<1e-5)}
 // Floor colours of the guided view map to tiles, walls to panels, ceilings to ceiling panels.
 assert.equal(corridorFinish[0xcac7bc],'floor-tile');assert.equal(corridorFinish[0xd5d1c5],'wall-panel');assert.equal(corridorFinish[0xe4e1d8],'ceiling-panel')
})
test('worldUV lays terrain and walls in metres on their dominant plane',()=>{
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([0,0,0, 3,0,0, 0,0,3, 5,0,2, 5,3,2, 5,0,6],3))
 g.setAttribute('normal',new T.Float32BufferAttribute([0,1,0, 0,1,0, 0,1,0, 1,0,0, 1,0,0, 1,0,0],3))
 worldUV(g,2);const U=g.getAttribute('uv')
 assert.deepEqual([U.getX(1),U.getY(1)],[1.5,0]);assert.deepEqual([U.getX(2),U.getY(2)],[0,1.5])
 assert.deepEqual([U.getX(4),U.getY(4)],[1,1.5]);assert.deepEqual([U.getX(5),U.getY(5)],[3,0])
})
