import test from 'node:test'
import assert from 'node:assert/strict'
import {within,CommerceWalk} from '../src/commerce/walk.ts'
import {entrance,isSiteOpen} from '../src/commerce/registry.ts'
import {fortSpur,solaWestSpur,skyWest} from '../src/commerce/hibiya-solamachi.ts'
function follow(w,points){for(const p of points){const n=w.dist(p);if(n<.001)continue;w.look=Math.atan2(w.x-p[0],w.z-p[1]);w.move(n,0);assert(w.dist(p)<.05)}}
test('Fort Tower B2-to-1F is optional, outside both railway gates and not a vehicle entrance',()=>{
 const {site,end}=entrance('C08'),w=new CommerceWalk(site,end)
 follow(w,site.guide.slice(0,9));assert.equal(w.elevation,-3.6);follow(w,fortSpur)
 assert.equal(w.elevation,3.6);assert(!w.near);follow(w,[...fortSpur].reverse());follow(w,site.guide.slice(9))
 assert.equal(w.near.code,'I07');assert.equal(w.elevation,-3.6);assert(!within(site,64,-54))
})
test('Oshiage to Tokyo Skytree: a public shopping walk and return, never an invented train',()=>{
 const {site,end}=entrance('Z14'),w=new CommerceWalk(site,end),west=skyWest.at
 follow(w,site.guide);assert.equal(w.near,undefined);assert.equal(w.place.en,skyWest.en);assert.equal(w.elevation,14.4)
 follow(w,[solaWestSpur[0],...solaWestSpur.slice(1)]);assert.equal(w.near,undefined);assert(Math.abs(w.elevation-10.8)<.001)
 follow(w,[...solaWestSpur].reverse());follow(w,[...site.guide].reverse().slice(1));assert.equal(w.near.code,'Z14')
 assert(!entrance('TS02'));assert(!site.ends.some(e=>e.point===west));assert.deepEqual(site.ends.map(e=>e.code),['Z14','A20'])
 const local=t=>Date.parse('2026-12-19T'+t+':00+09:00')/1000
 assert(!isSiteOpen(site,local('09:59')));assert(isSiteOpen(site,local('10:00')));assert(!isSiteOpen(site,local('21:00')))
})
