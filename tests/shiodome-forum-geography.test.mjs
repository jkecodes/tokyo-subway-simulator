import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {sioFloor,sioGuide,carettaDoor,cityDoor} from '../src/commerce/links/sio-floor.ts'
import {forumFloor,forumGuide} from '../src/commerce/links/forum-floor.ts'
const contains=(ring,x,z)=>ring.reduce((inRing,a,i)=>{const b=ring[(i+1)%ring.length];return a[1]>z!==b[1]>z&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0]?!inRing:inRing},false)
const allowed=(floor,[x,z])=>floor.some(([r,...holes])=>contains(r,x,z)&&!holes.some(h=>contains(h,x,z)))
const line=(g,fn)=>g.slice(1).reduce((d,b,i)=>{const a=g[i],n=Math.hypot(b[0]-a[0],b[1]-a[1]);for(let s=0;s<=Math.ceil(n/.15);s++){const f=s/Math.ceil(n/.15);fn([a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1])])}return d+n},0)
test('Shiodome: continuous unpaid passage; independent retail threshold recesses, no diagonal shortcut through the office block',()=>{assert(Math.abs(line(sioGuide,p=>assert(allowed(sioFloor,p)))-415.4)<.2);for(const door of [carettaDoor,cityDoor])assert(allowed(sioFloor,door));assert(!allowed(sioFloor,[155,99]));assert(!allowed(sioFloor,[310,170]))})
test('Forum: the D5 to Keiyo guide has standing clearance along MLIT public polygons; exhibition rooms are outside',()=>{assert(Math.abs(line(forumGuide,([x,z])=>{for(const [a,b] of [[0,0],[.22,0],[-.22,0],[0,.22],[0,-.22]])assert(allowed(forumFloor,[x+a,z+b]))})-320.4)<.2);assert(!allowed(forumFloor,[120,150]));assert(!allowed(forumFloor,[115,188]))})
test('public approaches correspond to separately playable station IDs; do not invent a Yurikamome duty',()=>{const r=JSON.parse(readFileSync(new URL('../public/data/rail.json',import.meta.url)));for(const [key,code,station] of [['J','J29','新橋'],['E','E19','汐留'],['JE','JE01','東京'],['Y','Y18','有楽町']])assert(r[key].stops.some(s=>s.code===code&&s.name===station))})
