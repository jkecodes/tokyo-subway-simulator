import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {LandingAccess,derive,accessible,endings,docking,bay} from '../src/direct-access/catalog.ts'
import {thresholds} from '../src/direct-access/manifest.ts'
const evidence=JSON.parse(readFileSync(new URL('../public/data/station-commerce/verified.json',import.meta.url))).records
test('only exact supported station / fare-side / entrance IDs, never neighboring malls or shared names',()=>{
 assert.deepEqual(derive(evidence),thresholds);assert.equal(new Set(thresholds.map(p=>p.key)).size,thresholds.length)
 assert.ok(thresholds.length>=25);assert.equal(endings(thresholds,{code:'G10',name:'京橋'}).length,2)
 assert.equal(endings(thresholds,{code:'G10',name:'東京'}).length,0)
 for(const id of ['emio-ikebukuro','sunshine-ikebukuro','shinjuku-subnade','echika-fit-nagatacho','forum-tokyo','solamachi'])assert.ok(!thresholds.some(e=>e.id===id),id)
 assert.equal(thresholds.find(p=>p.id==='shibuya-stream').floor,null,'exit C2 is not a floor')
})
test('public hours apply to passage entry in JST only; no locked-in player at closing',()=>{
 const a=new LandingAccess(thresholds.filter(p=>p.id==='sunshine-higashi')),u=docking(false),at=s=>Date.parse('2026-12-19T'+s+':00+09:00')/1000
 for(const [time,can] of [['06:59',false],['07:00',true],['22:59',true],['23:00',false]])assert.equal(accessible(a.current(false),at(time)),can)
 assert.equal(a.step(false,u,.9,0,.25,at('23:00')),undefined)
 assert(a.step(false,u,2,0,-.25,at('23:00')).lat<2);assert.equal(a.step(true,u,.9,0,.25,at('10:00')),undefined)
})
test('selection is same station and fare zone only; entrances cannot become transfers',()=>{
 const a=new LandingAccess(endings(thresholds,{code:'J01',name:'東京'})),u=docking(false)
 assert.ok(a.list(true).some(r=>r.id==='gransta-tokyo'));assert.ok(a.list(false).some(r=>r.id==='gransta-marunouchi'))
 const v=a.list(true)[0];assert(!a.choose(v.key,false,u,0));assert(!a.choose(v.key,true,docking(true),2))
 const p=a.list(false).at(-1);assert(a.choose(p.key,false,u,0));assert.equal(a.current(false),p)
 assert.equal(a.step(false,u,4,100,40,0).lat,bay.far);assert.equal(a.step(false,u,4,100,0,0).u,u+bay.halfWidth)
})
