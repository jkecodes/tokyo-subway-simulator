import test from 'node:test'
import assert from 'node:assert/strict'
import {resolveLanguage,setLanguage,tr,stationName,serviceType,statusMessage} from '../src/i18n.ts'
import {zhHant} from '../src/zh-hant.ts'
import {readFileSync} from 'node:fs'
test('Traditional Chinese URLs, stored preferences and browser locales are normalized without selecting Simplified Chinese',()=>{
  assert.equal(resolveLanguage('?lang=zh-TW','en',['ja']),'zh-Hant')
  assert.equal(resolveLanguage('', 'zh-Hant',['ja-JP']),'zh-Hant')
  assert.equal(resolveLanguage('',null,['zh-Hant-HK','en-AU']),'zh-Hant')
  assert.equal(resolveLanguage('',null,['zh-Hans-CN','en-AU']),'en')
  assert.equal(resolveLanguage('?lang=ja','zh-TW',['en']),'ja')
})
test('Taiwanese controls and notices preserve fictional codes, original station names and Japanese/English',()=>{
  setLanguage('zh-Hant')
  try{
    assert.equal(tr('乗車する','Ride'),'搭乘');assert.equal(tr('音量','Volume'),'音量')
    assert.equal(tr('銀座行','To Ginza','往銀座'),'往銀座')
    assert.equal(tr('駅名','Station names'),'站名')
    assert.equal(stationName({name:'雑司が谷',en:'Zoshigaya'}),'雑司が谷')
    assert.equal(serviceType('各駅停車'),'各站停車')
    assert.equal(statusMessage({source:'odpt',status:'normal'}),'未接獲延誤達 15 分鐘以上的通報')
    assert.equal(tr('HUD 表示切り替え（M／H）','Toggle HUD (M/H)'),'切換操作介面（M／H）')
  }finally{setLanguage('ja')}
  assert.equal(tr('乗車する','Ride'),'乗車する')
})
test('core player-facing static calls have a zh-Hant catalogue entry, excluding original geographical names',()=>{
  for(const file of ['dialogs.ts','game.ts','hud.ts','main.ts','map.ts','shell.ts','ui.ts','train/printing.ts']){
    const s=readFileSync(new URL('../src/'+file,import.meta.url),'utf8')
    for(const m of s.matchAll(/\btr\(\s*'[^'\\]*'\s*,\s*'([^'\\]*)'\s*\)/g))assert.ok(Object.hasOwn(zhHant,m[1]),file+': '+m[1])
  }
})

test('every POV can perform repeated full turns with bounded pitch and continuous travel direction at the seam',async()=>{
  const {lookAngles}=await import('../src/pov-angle.ts')
  let view={x:0,y:0}
  for(const sign of [1,-1]){
    const full=2*Math.PI/.00435*sign
    for(let turns=0;turns<5;turns++){
      for(let step=1;step<=24;step++){
        view=lookAngles(view,full/24,0)
        assert.ok(Math.abs(view.x)<=Math.PI)
        assert.ok(Math.abs(Math.sin(view.x)-Math.sin(sign*step*Math.PI/12))<1e-11)
        assert.ok(Math.abs(Math.cos(view.x)-Math.cos(sign*step*Math.PI/12))<1e-11)
      }
    }
  }
  assert.equal(lookAngles(view,0,1e8).y,1.18)
  assert.equal(lookAngles(view,0,-1e8).y,-1.18)
})
