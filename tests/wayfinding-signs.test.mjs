import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {networkFrom} from '../src/lines.ts'
import {displayText} from '../src/identity.ts'
import {passageNodes} from '../src/station-access/passages.ts'
import {portalAt} from '../src/surface-transfer/corridor.ts'
import {allSignStyles,contrastRatio,operatorSignStyle,signLayout,signSizes,signWords} from '../src/wayfinding/sign-system.ts'
import {estimateWidth,fitText,canvasMeasure} from '../src/wayfinding/fit.ts'
import {planSign,paintSign} from '../src/wayfinding/paint.ts'
import {passageSign,passageText,transfersAt} from '../src/wayfinding/labels.ts'
import {gateEnterSign,gateExitSign,passageSignSpec,platformExitPair,platformSign,stairEndSign,transferSign} from '../src/wayfinding/station-signs.ts'
import {hudSign} from '../src/wayfinding/hud.ts'
import {setLanguage} from '../src/i18n.ts'

const read=x=>JSON.parse(readFileSync(new URL('../public/data/'+x,import.meta.url)))
const net=networkFrom(read('rail.json')),atlas=read('stations/passenger-atlas.json')
const stops=Object.values(net).flatMap(l=>l.stops)
const styles=allSignStyles()
// One representative raw code per style, so every typography / palette is exercised.
const styleCodes=['G01','A01','J01','SG01',...['IN','SW','KA','OT','KM','AP'].map(c=>net[c].stops[0].code),'public']
// Independent copy of the WCAG luminance used by tests/wayfinding-marks.test.mjs.
const lightness=color=>{
  const [r,g,b]=color.match(/\w\w/g).map(v=>{const n=parseInt(v,16)/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4})
  return .2126*r+.7152*g+.0722*b
}
const ratio=(a,b)=>{const x=lightness(a),y=lightness(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
const rgb=c=>c.match(/\w\w/g).map(v=>parseInt(v,16))
const distance=(a,b)=>Math.hypot(...rgb(a).map((v,i)=>v-rgb(b)[i]))

test('every operator family has its own palette, frame and stripe, sharing one layout grammar',()=>{
  assert.deepEqual(styles.map(s=>s.family).slice(0,4),['portal','terrace','junction','current'])
  assert.equal(new Set(styles.map(s=>s.id)).size,styles.length)
  assert.equal(new Set(styles.map(s=>JSON.stringify(s.palette))).size,styles.length)
  for(const [i,a] of styles.entries())for(const b of styles.slice(i+1)){
    // Visibly different: a clearly different band colour, ground, or a different frame / stripe position.
    const frame=JSON.stringify(a.shape)!==JSON.stringify(b.shape)
    assert.ok(frame||distance(a.palette.stripe,b.palette.stripe)>=48||distance(a.palette.bg,b.palette.bg)>=48,a.id+' vs '+b.id)
  }
  // The four fictional identity families also differ in ground and Latin type treatment.
  assert.equal(new Set(styles.slice(0,4).map(s=>s.palette.bg)).size,4)
  assert.equal(operatorSignStyle('J05').type.en.condensed,true)
  assert.equal(operatorSignStyle('G09').type.en.condensed,false)
  // Through services and branches take their base operator's style; operators keep fictional names only.
  assert.equal(operatorSignStyle('Mb03').id,operatorSignStyle('M01').id)
  assert.equal(operatorSignStyle('TB01').id,operatorSignStyle('JB01').id)
  for(const s of styles)if(s.operator)assert.doesNotMatch(s.operator,/東京メトロ|都営|東日本旅客鉄道|東急|京王|小田急|京急|京成/)
  // Same grammar: every kind has ja/en/zh rows in the same order, key cell on the left.
  for(const s of styles)for(const kind of ['exit','transfer','direction']){
    const l=signLayout(kind,s,1024,227,{key:true,marks:2})
    assert.deepEqual(l.rows.map(r=>r.lang),['ja','en','zh-Hant'])
    assert.ok(l.key.x<l.rows[0].box.x&&l.rows[0].box.x+l.rows[0].box.w<=l.marks.x)
    assert.ok(l.rows[0].box.y+l.rows[0].box.h<=l.rows[1].box.y&&l.rows[1].box.y+l.rows[1].box.h<=l.rows[2].box.y)
  }
})

test('sign colours meet contrast floors (text 7:1 on exit / boards / plates, secondary and key 4.5:1)',()=>{
  for(const s of styles){
    const p=s.palette
    for(const [fg,bg,min,what] of [[p.fg,p.bg,7,'fg'],[p.sub,p.bg,4.5,'sub'],[p.keyFg,p.accent,4.5,'key'],
      [p.exitFg,p.exitBg,7,'exit'],[p.plateFg,p.plate,7,'plate'],[p.plateSub,p.plate,4.5,'plateSub']]){
      assert.ok(Math.abs(ratio(fg,bg)-contrastRatio(fg,bg))<1e-9)
      assert.ok(ratio(fg,bg)>=min,`${s.id} ${what} ${fg} on ${bg}: ${ratio(fg,bg).toFixed(2)}`)
    }
  }
})

test('fit helper shrinks first, then wraps whole phrases, never truncates, and reports overflow honestly',()=>{
  const token={family:'x',weight:700,condensed:false}
  const o={width:400,height:100,maxPx:80,minPx:30,maxLines:2,lang:'ja',token,measure:estimateWidth}
  const one=fitText('のりかえ',o)
  assert.equal(one.px,80);assert.deepEqual(one.lines,['のりかえ']);assert.ok(one.fits)
  const shrink=fitText('のりかえ　改札',{...o,width:500})
  assert.equal(shrink.lines.length,1);assert.ok(shrink.px<80&&shrink.px>=80*.72)
  const wrap=fitText('のりかえ　改札外　上野広小路駅・仲御徒町駅',o)
  assert.ok(wrap.fits&&wrap.wrapped)
  assert.equal(wrap.lines.join('').replaceAll('　',''),'のりかえ　改札外　上野広小路駅・仲御徒町駅'.replaceAll('　',''))
  // Kinsoku: no line starts with a closing mark, middle dot or small kana.
  for(const l of wrap.lines)assert.doesNotMatch(l,/^[、。・ー）」ゃゅょっ]/)
  // Station names stay whole when a phrase break exists.
  assert.ok(wrap.lines.some(l=>l.includes('上野広小路駅')))
  const en=fitText('Transfer outside gates · Ueno-hirokoji, Naka-okachimachi',{...o,lang:'en',height:60,maxPx:40,minPx:20})
  assert.ok(en.fits)
  assert.equal(en.lines.join(' ').replace(/\s+/g,' '),'Transfer outside gates · Ueno-hirokoji, Naka-okachimachi')
  const impossible=fitText('羽田空港第1・第2ターミナル',{...o,width:60,height:30})
  assert.equal(impossible.fits,false);assert.ok(impossible.overflowX>0||impossible.overflowY>0)
  assert.equal(impossible.lines.join(''),'羽田空港第1・第2ターミナル')
  const calls=[];const ctx={font:'',measureText(t){calls.push(this.font);return {width:t.length*10}}}
  assert.equal(canvasMeasure(ctx)('ab',20,{family:'"Inter Variable"',weight:600,condensed:false}),20)
  assert.equal(calls[0],'600 20px "Inter Variable"')
})

test('passage labels are trilingual, owned, and show fictional route names only',()=>{
  for(const node of Object.keys(passageNodes)){
    const t=passageText[node]
    assert.ok(t&&t.ja&&t.en&&t.zh,node)
    for(const s of [t.ja,t.en,t.zh])assert.equal(displayText(s),s,node+': real route name in '+s)
    assert.ok(t.owner==='public'||net[t.owner],node)
  }
  assert.equal(passageSign('ginza-unpaid').owner,'G')
  assert.equal(operatorSignStyle(passageSign('gyoko').owner).family,'public')
})

test('transfer boards list only reviewed connections, strongest first',()=>{
  const ginza=transfersAt('銀座','G09')
  assert.deepEqual(ginza.map(t=>[t.code,t.kind,t.station]),[['M','paid',undefined],['H','paid',undefined],['Y','exit-gates','銀座一丁目']])
  assert.deepEqual(transfersAt('新橋','G08').map(t=>t.code),['A'])
  assert.deepEqual(transfersAt('大手町','M18').map(t=>t.code),['T','C','Z','I'])
  for(const s of stops)for(const t of transfersAt(s.name,s.code))assert.notEqual(t.code,s.code.replace(/-?\d{2}$/,''))
  const tokyo=transferSign('東京','JK26')
  assert.equal(tokyo.marks.length,4)
  assert.match(tokyo.text.ja,/ほか\d+路線/);assert.match(tokyo.text.en,/\+\d+ more/);assert.match(tokyo.text.zh,/另有\d+條路線/)
})

test('every shipped label fits its sign in ja / en / zh-Hant at the sizes the game paints (no overlap, no truncation)',t=>{
  const counts={labels:0,checks:0,wrapped:0},fails=[]
  const check=(name,spec,size)=>{
    const plan=planSign(spec,size.w,size.h,estimateWidth)
    counts.labels++
    for(const r of plan.rows){
      counts.checks++
      if(r.fit.wrapped)counts.wrapped++
      if(!r.fit.fits)fails.push(`${name} [${r.lang}] "${r.text}" px=${r.fit.px} x+${r.fit.overflowX.toFixed(1)} y+${r.fit.overflowY.toFixed(1)}`)
      // Every character is drawn.
      assert.equal(r.fit.lines.join('').replace(/[\s　]/g,''),r.text.replace(/[\s　]/g,''))
    }
    if(plan.key?.fit&&!plan.key.fit.fits)fails.push(name+' key '+plan.key.ref)
    // Rows never overlap one another, the key cell or the marks.
    const boxes=plan.rows.map(r=>r.rule.box)
    for(let i=1;i<boxes.length;i++)assert.ok(boxes[i-1].y+boxes[i-1].h<=boxes[i].y,name)
    for(const b of boxes){
      if(plan.layout.key)assert.ok(plan.layout.key.x+plan.layout.key.w<=b.x,name)
      if(plan.layout.marks)assert.ok(b.x+b.w<=plan.layout.marks.x,name)
      assert.ok(b.x>=0&&b.y>=0&&b.x+b.w<=size.w&&b.y+b.h<=size.h,name)
    }
    return plan
  }
  // Generic placards in every operator style.
  for(const code of styleCodes){
    if(code==='public')continue
    for(const [name,spec] of [['gate-exit',gateExitSign(code)],['gate-enter',gateEnterSign(code)],['platforms',platformSign(code)],
      ['stair-end',stairEndSign(code,false)],['street-exit',stairEndSign(code,true)]])check(code+' '+name,spec,signSizes.placard)
  }
  // Verified exit numbers on the stairs that use them.
  for(const [code,dir] of [['A17',1],['E11',1],['E11',-1]]){
    const ref=portalAt(code,dir);assert.ok(ref)
    assert.equal(check(code+' exit '+ref,gateExitSign(code,ref),signSizes.placard).key.mode,'badge')
    check(code+' end '+ref,stairEndSign(code,false,ref),signSizes.placard)
  }
  // Every exit ref in the station atlas, in every style: badge when short, text row when long.
  const refs=[...new Set(Object.values(atlas.exits).map(e=>e.ref).filter(Boolean))]
  let badges=0,named=0
  for(const ref of refs)for(const code of styleCodes.filter(c=>c!=='public')){
    const plan=check('exit '+ref+' '+code,gateExitSign(code,ref),signSizes.placard)
    plan.key.mode==='badge'?badges++:named++
  }
  assert.match(gateExitSign('J01','New South Gate (Yokosuka Line Exit)').key.ref,/Miura Rapid Line/)
  // Every reviewed transfer board on every platform.
  let boards=0
  for(const s of stops){const spec=transferSign(s.name,s.code);if(spec){boards++;check('transfer '+s.name+' '+s.code,spec,signSizes.placard)}}
  // Platform exit | transfer board halves (src/scene/signs.ts adoption size).
  const pe=signSizes.platformExit,cut=Math.round(pe.w*pe.split)
  for(const s of stops){const pair=platformExitPair(s.name,s.code)
    check('platform-exit '+s.code,pair.left,{w:cut,h:pe.h});check('platform-transfer '+s.name+' '+s.code,pair.right,{w:pe.w-cut,h:pe.h})}
  // Every public-passage plaque.
  for(const node of Object.keys(passageNodes))for(const arrow of ['←','→','↑','↶','●'])
    check('passage '+node+' '+arrow,passageSignSpec(node,arrow),signSizes.passage)
  // Every station name on the nameplate grammar (for src/scene/signs.ts adoption): ja / en, zh = ja.
  const names=new Map(stops.map(s=>[s.name,s.en]))
  for(const code of styleCodes.filter(c=>c!=='public'))for(const [ja,en] of names)
    check('nameplate '+ja+' '+code,{kind:'nameplate',style:operatorSignStyle(code),text:{ja,en,zh:ja},dedupeZh:true},signSizes.nameplate)
  t.diagnostic(`${counts.labels} signs, ${counts.checks} language rows, ${counts.wrapped} wrapped; ${refs.length} exit refs (${badges} badge / ${named} text), ${boards} transfer boards`)
  assert.deepEqual(fails,[])
  assert.ok(boards>200&&refs.length>200)
})

test('HUD chips: operator-styled, current language, and readable at phone width without truncation',()=>{
  const chipWidth=180,px=13.8 // 21rem panel capped by 58vw on a 360px phone, minus padding/key; 0.86rem
  try{
    for(const lang of ['ja','en','zh-Hant']){
      setLanguage(lang)
      let n=0
      for(const s of stops)for(const zone of ['paid-concourse','exit-top']){
        const chip=hudSign(zone,s,zone==='exit-top'?portalAt(s.code,1)??undefined:undefined,lang==='en')
        if(!chip)continue
        n++
        assert.equal(chip.vars['--sign-stripe'],operatorSignStyle(s.code).palette.stripe)
        const token=lang==='en'?chip.style.type.en:chip.style.type.ja
        for(const text of [chip.title,chip.note].filter(Boolean)){
          const fit=fitText(text,{width:chipWidth,height:px*3.5,maxPx:px,minPx:px,maxLines:3,lang,token,measure:estimateWidth})
          assert.ok(fit.fits,`${lang} ${s.name}: ${text}`)
        }
      }
      assert.ok(n>500)
    }
    setLanguage('zh-Hant')
    assert.equal(hudSign('paid-concourse',{name:'銀座',code:'G09'},undefined,false).title,'轉乘')
    assert.equal(hudSign('exit-top',{name:'蔵前',code:'A17'},'A4',false).ref,'A4')
    assert.equal(hudSign('car',{name:'銀座',code:'G09'},undefined,false),undefined)
  }finally{setLanguage('ja')}
})

test('the painter draws every glyph unsqueezed, operator stripe and marks, from the same plan',()=>{
  const ops=[],texts=[],marks=[]
  const ctx=new Proxy({font:'',measureText(t){return {width:estimateWidth(t,parseFloat(this.font.split(' ')[1]),{condensed:/Barlow/.test(this.font)})}},
    fillText(...a){texts.push(a)},fillRect(...a){ops.push(['rect',this.fillStyle,...a])}},
    {get(o,k){return k in o?o[k]:()=>{}},set(o,k,v){o[k]=v;return true}})
  const spec=transferSign('銀座','G09')
  const plan=paintSign(ctx,1024,227,spec,{mark:(c,code)=>marks.push(code)})
  assert.ok(plan.ok)
  assert.ok(texts.every(a=>a.length===3),'fillText must not pass maxWidth')
  assert.equal(texts.map(a=>a[0]).join('').replace(/[\s　]/g,''),plan.rows.map(r=>r.text).join('').replace(/[\s　]/g,''))
  assert.deepEqual(marks,['M','H','Y'])
  assert.ok(ops.some(o=>o[1]===spec.style.palette.stripe))
  assert.equal(signWords.exit.zh,'出口')
})
