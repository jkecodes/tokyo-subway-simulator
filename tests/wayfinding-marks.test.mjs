import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {brandFamily,displayCode,drawMark,markSvg,operatorSvg} from '../src/identity.ts'
import {branches,networkFrom} from '../src/lines.ts'
import {badge} from '../src/ui.ts'

const net=networkFrom(JSON.parse(readFileSync(new URL('../public/data/rail.json',import.meta.url))))
const paths=html=>Array.from(html.matchAll(/<path d="([^"]+)"/g),m=>m[1])
test('each operator has its own crown as well as its own outline and standalone emblem',()=>{
  const examples=['M','A','J','SG']
  assert.deepEqual(examples.map(brandFamily),['portal','terrace','junction','current'])
  for(const n of [0,1])assert.equal(new Set(examples.map(c=>paths(markSvg(c,'#ff0000'))[n])).size,4)
  assert.equal(new Set(examples.map(c=>paths(operatorSvg(c))[1])).size,4)
  for(const [route,base] of [['Mb','M'],['FT','F'],['ZD','DT'],['NM','MG'],['IM','MG'],['TB','JB'],['CJ','C']])
    assert.equal(brandFamily(route),brandFamily(base))
})
test('all route and station IDs keep full aliases and readable high-contrast ink, without altering feed data',()=>{
  const lightness=color=>{
    const [r,g,b]=color.match(/\w\w/g).map(v=>{const n=parseInt(v,16)/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4})
    return .2126*r+.7152*g+.0722*b
  }
  for(const key of branches){
    const route=net[key], L=lightness(route.color)
    for(const code of [key,...route.stops.map(s=>s.code)]){
      const svg=markSvg(code,route.color)
      assert.equal([...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m=>m[1]).join(''),displayCode(code))
      const ink=lightness(svg.match(/<text [^>]*fill="(#[0-9a-f]+)"/)[1])
      assert.ok((Math.max(ink,L)+.05)/(Math.min(ink,L)+.05)>=4.5)
    }
    assert.ok(badge(route).includes(`aria-label="${displayCode(key)}"`))
    assert.ok(badge(route).includes(markSvg(key,route.color)))
  }
  assert.doesNotMatch(markSvg('<img onerror=1>','red" onload="x'),/<img|onload=/)
})
test('Canvas station glyphs are specified in pixels, with separate baselines and the parent transform intact',t=>{
  class P{constructor(d){this.d=d}}
  const prev=globalThis.Path2D
  globalThis.Path2D=P
  t.after(()=>prev===undefined?delete globalThis.Path2D:globalThis.Path2D=prev)
  for(const [raw,label,color] of [['M19','AK19','#e61732'],['J05','GL05','#80c241'],['E28','TK28','#bf2877'],['SG02','RM02','#fcc800']]){
    for(const radius of [8,10.45,14,28,36,92]){
      let transform=2,stack=[]
      const calls=[]
      const c={save(){stack.push(transform)},restore(){transform=stack.pop()},translate(){},scale(s){transform*=s},
        fill(){},stroke(){},fillText(text,x,y,maxWidth){calls.push({text,x,y,width:maxWidth,transform,font:this.font})}}
      drawMark(c,raw,43,82,radius,color)
      assert.equal(calls.map(x=>x.text).join(''),label)
      assert.deepEqual(calls.map(x=>x.transform),[2,2])
      assert.ok(calls[0].y<calls[1].y)
      for(const c of calls){
        assert.ok(Math.abs(c.x-radius)<1e-8 && c.width>radius)
        assert.ok(Number(c.font.match(/ ([\d.]+)px /)[1])>radius*.6, c.font)
      }
      assert.equal(stack.length,0)
    }
  }
})
