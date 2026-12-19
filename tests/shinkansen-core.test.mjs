import test from 'node:test'
import assert from 'node:assert/strict'
import {geometry} from '../src/shinkansen/alignment.ts'
test('both physical corridors are curved continuous N02 polylines, never straight station joins',()=>{
 for(const [code,dist,at] of [['BX',25556.86,6621.24],['NX',31428.01,3712.64]]){
  const {indices,points}=geometry[code];assert.equal(indices.length,3);assert.equal(points[indices[1]][2],at);assert.equal(points.at(-1)[2],dist)
  for(let i=1;i<points.length;i++){const [x,y,d]=points[i],[a,b,c]=points[i-1];assert.ok(d>c);assert.ok(Math.abs(d-c-Math.hypot(x-a,y-b))<.025)}
  assert.ok(points.length>300);assert.ok(Math.hypot(points.at(-1)[0]-points[0][0],points.at(-1)[1]-points[0][1])<dist*.96)
 }
})

