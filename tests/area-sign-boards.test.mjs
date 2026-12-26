import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

// p55 (QA, 新橋 B1 改札外): two long hanging boards met at a corner, each through the other's text (「出口 北西側（番号
// なし）・7 →」 and 「出口 5 →」): the exit boards round an unpaid concourse node stood 4.2 m out along ways 30° apart,
// 2.2 m from each other, and are 2.6 m wide. Now each board goes where it clashes with no board hung before it
// (area/view.ts), and doorways keep off each other's spot (area/plan.ts, which also put two doorways' signs through
// each other on 新橋 2F).
// p57 (QA, 銀座 from a 日比谷線 train, `?qa-spawn=ginza-free-h`, 2.3 m before the 日比谷線 gate): the 日比谷線 gate sign
// hanging beyond the gate had 「出口 B10 →」 3.6 m behind it showing across its lower edge. Boards touching in plan were
// all the p55 check saw; now every hanging sign of the area (exit boards, gate signs, doorway signs, のりかえ signs,
// stair-mouth and exit stair-foot boards) is also checked as read from in front of it (boardsHide), exit boards are
// placed clear of that, and the other signs are moved, narrowed, lowered or (facing the same way and touching) merged
// into one board. Exit numbers are no longer cut to 「…」 past six. The p55 exception (the passage doorway and exit
// B2's doorway on one spot in the 日比谷線 build) is one board naming both.
// p58 (QA p57: boardsCrowded still named boards at 東京, 上野, 赤坂見附, 大手町 from a 三田線 train and 新宿): once all
// boards are hung, each still meeting another is moved (along its face, out or back, up or down, narrower), or shares
// one board with one it meets that faces the same way (two gates' signs, two doorways' signs, two exit boards stacked
// as two rows, a doorway's way over an exit board), or the two are moved together; a way needing more than one row
// of exit boards names its unnumbered exits by side only. No station area here is crowded any more.
// Headless: the area scene the game builds (AreaView, no render), geometry and an estimate of the text's width only
// (未實測 in a browser: no fonts are measured, no pixels drawn).
const L=await import('../scripts/stations/clearance-lib.mjs')
// The exits' street data (their stairs' turn) and the prop models load through fetch: served from public/.
globalThis.fetch=async p=>{try{return new Response(readFileSync(new URL('../public'+p,import.meta.url)))}catch{return new Response('',{status:404})}}
const {ComplexControl}=await import('../src/station-access/complex-control.ts')
const {buildArea,AREA}=await import('../src/station-access/area/plan.ts')
const {AreaView,isPlaque,hungOf,boardsClash,boardEnds,boardsHide,boardFit,signFit,mergedSign,exitBoardRows,exitBoardLabel,EXIT_BOARD_FIT,SIGN_FIT}=await import('../src/station-access/area/view.ts')
const I18N=await import('../src/i18n.ts')
const net=L.network

async function area(code,dir=1){
  const line=Object.values(net).find(l=>l.stops.some(s=>s.code===code))
  const course=L.courses.find(q=>q.line.code===line.code&&q.dir===dir),st=course.stations.find(q=>q.stop.code===code)
  const ctl=new ComplexControl();await ctl.prepare(net,course,st)
  for(let i=0;i<1600&&!ctl.settled;i++)await new Promise(r=>setTimeout(r,25))
  assert.ok(ctl.settled,code+' settled')
  const c=ctl.complex,plan=buildArea(c,{passage:ctl.originFace.line})
  return {c,plan,line:ctl.originFace.line,view:new AreaView(plan,c,{...ComplexControl.areaSigns(net,c),code:()=>'G'})}
}
const plaques=o=>{const out=[];o.traverse(m=>{if(isPlaque(m))out.push(m)});return out}
const info=m=>({...hungOf(m),name:m.name,sign:m.userData.sign,crowded:!!m.userData.crowded,scale:m.scale.x})
const say=b=>`${b.sign?.ja.replace('\n',' / ')??(b.name||'sign')} (${b.x.toFixed(1)}, ${b.y.toFixed(1)}, ${b.z.toFixed(1)}) ${Math.round(b.yaw*180/Math.PI)}°`

test('boardsClash: crossing, touching and stacked boards clash; apart, above or end to end with a gap do not',()=>{
  const b=(x,z,yaw,y=2.5)=>({x,y,z,yaw,w:2.6,h:.52})
  assert.ok(boardsClash(b(0,0,0),b(0,0,Math.PI/2)),'crossing')
  assert.ok(boardsClash(b(0,0,0),b(1.3,.5,Math.PI/2)),'one end at the other\'s face (a corner)')
  assert.ok(boardsClash(b(0,0,0),b(0,0,0)),'one on the other')
  assert.ok(!boardsClash(b(0,0,0),b(0,0,0,3.2)),'one above the other')
  assert.ok(!boardsClash(b(0,0,0),b(2.9,0,0)),'end to end, 0.3 m apart')
  assert.ok(!boardsClash(b(0,0,0),b(0,1,0)),'parallel, 1 m apart')
  const [p,q]=boardEnds(b(0,0,0));assert.ok(Math.abs(p[0]+1.3)<1e-9&&Math.abs(q[0]-1.3)<1e-9,'a board facing +z runs along x')
})

test('boardsHide: a board just behind or before another on its line of sight hides; one well aside, far behind, behind a wall or a level up does not',()=>{
  // A gate sign facing +z (read from z > 0), floor everywhere 2.45 m under it.
  const floor={floor:()=>0},gate={x:0,y:2.45,z:0,yaw:0,w:2.3,h:.52},board=(x,y,z,yaw=.5)=>({x,y,z,yaw,w:2.6,h:.52})
  // The QA case: an exit board 3.6 m beyond it (further from the reader), 0.1 m higher, a little to the side.
  assert.ok(boardsHide(gate,board(-.3,2.55,-3.6),floor),'3.6 m behind, under its lower edge')
  assert.ok(boardsHide(gate,board(.2,2.5,1.2,0),floor),'1.2 m in front of it')
  assert.ok(!boardsHide(gate,board(9,2.55,-3.6,0),floor),'9 m to the side')
  assert.ok(!boardsHide(gate,board(0,2.55,-12,0),floor),'12 m behind')
  assert.ok(!boardsHide(gate,board(-.3,2.55,-3.6),{floor:()=>0,blocked:()=>true}),'a wall between')
  assert.ok(!boardsHide(gate,board(-.3,6.55,-3.6),floor),'a level up')
  assert.ok(!boardsHide(gate,board(-.3,2.55,-3.6),{floor:()=>undefined}),'nowhere to read either from')
})

test('mergedSign and exitBoardRows: shared endings named once, exit numbers split onto boards, none cut',()=>{
  assert.deepEqual(mergedSign([{ja:'山手線　のりかえ',en:'Transfer · Yamanote Line'},{ja:'京浜東北線　のりかえ',en:'Transfer · Keihin-Tohoku Line'}]),
    {ja:'山手線・京浜東北線　のりかえ',en:'Transfer · Yamanote Line · Keihin-Tohoku Line'})
  assert.deepEqual(mergedSign([{ja:'出口 B2　方面',en:'To exit B2'},{ja:'地下連絡通路',en:'Underground passage'}]),
    {ja:'出口 B2　方面・地下連絡通路',en:'To exit B2 · Underground passage'})
  const many=['A1','A2','A3','A5','A7','A8','A9','A10','A11','A12','A13','B1']
  const rows=exitBoardRows(many),boards=rows.flat()
  assert.deepEqual(boards.join('・').split('・'),many,'every number, in order, none dropped')
  assert.ok(!boards.some(b=>b.includes('…')))
  assert.ok(rows.every(r=>r.length>=1&&r.length<=2))
  for(const b of boards)assert.ok(signFit('出口 '+b+' →','Exit '+b+' →',2.1,.52)>=EXIT_BOARD_FIT,b)
  assert.deepEqual(exitBoardRows(['5','7']),[['5・7']],'a short way: one board')
  // p62 (新宿 from a 大江戸線 train, English): a name too long to read at EXIT_BOARD_FIT on a 2.1 m board is not paired
  // with another; it keeps a row of its own (a 2.6 m board). Before, 「出口 N side, ~257 m, east (unnumbered) →」 went
  // beside 「出口 6 …」 at 2.1 m, its letters drawn at 0.50 of their width.
  const long='N side, ~257 m, east (unnumbered)'
  assert.ok(signFit('出口 '+long+' →','Exit '+long+' →',2.1,.52)<EXIT_BOARD_FIT)
  assert.deepEqual(exitBoardRows([long,'6 (N side, ~290 m)']),[[long],['6 (N side, ~290 m)']])
  for(const r of exitBoardRows([long,'6 (N side, ~290 m)','A1','A2','N side, ~170 m (unnumbered)','3 (south)']))
    for(const b of r)assert.ok(signFit('出口 '+b+' →','Exit '+b+' →',r.length>1?2.1:2.6,.52)>=(r.length>1?EXIT_BOARD_FIT:.55),b)
})

test('exitBoardLabel: an unnumbered exit named by side and distance is named by its side alone; every other exit by its label',()=>{
  // (In the language this machine's locale gives: a 繁體中文 Windows reads the zh names.)
  const own=I18N.isEnglish()?'en':I18N.isTraditionalChinese()?'zh':'ja'
  const names={ja:'南東側 約430m（番号なし）',en:'SE side, ~430 m (unnumbered)',zh:'東南側 約430m（無編號）'}
  const want={ja:'南東側（番号なし）',en:'SE side (unnumbered)',zh:'東南側（無編號）'}
  assert.equal(exitBoardLabel({label:names[own],names}),want[own])
  const tied={ja:'北側 約257m・西寄り（番号なし）',en:'N side, ~257 m, west (unnumbered)',zh:'北側 約257m・偏西（無編號）'},side={ja:'北側（番号なし）',en:'N side (unnumbered)',zh:'北側（無編號）'}
  assert.equal(exitBoardLabel({label:tied[own],names:tied}),side[own])
  for(const n of [{ja:'A5付近（番号なし）',en:'near A5 (unnumbered)',zh:'A5附近（無編號）'},{ja:'北側（番号なし）',en:'N side (unnumbered)',zh:'北側（無編號）'}])
    assert.equal(exitBoardLabel({label:n[own],names:n}),n[own])
  assert.equal(exitBoardLabel({label:'7 (SW side, ~440 m)'}),'7 (SW side, ~440 m)')
})

// Every station area that QA has asked about (p55, p57: 新橋, 銀座, 大手町; p58: 東京 from a 丸ノ内線 train and the JR
// lines, 上野 from a 銀座線 train and the JR lines, 赤坂見附, 大手町 from a 三田線 train, 新宿 from a 丸ノ内線, 新宿線
// or 大江戸線 train): every sign of the area reads on its own (no clash, none across another on the view, none
// crowded), no exit board left out, every exit of a way on a board, no text cut. p57 listed 東京, 上野, 赤坂見附 and
// 大手町 (三田線) as crowded (their JR concourses are drawn as a schematic, the lines' doorways round one gate point; two
// lines' gates one behind the other): p58 moves, merges and stacks the boards still meeting (area/view.ts REPAIR_MOVES).
// Headless, in the language the tests run in (navigator: English here) and, for the p58 stations, in Japanese too
// (the in-game default; the boards' text widths differ).
const builds=[['G08','新橋'],['A10','新橋'],['G09','銀座'],['M16','銀座'],['H09','銀座'],['M18','大手町'],['C11','大手町'],['I09','大手町'],
  ['M17','東京'],['JK26','東京'],['G16','上野'],['J05','上野'],['G05','赤坂見附'],['M13','赤坂見附'],['M08','新宿'],['S01','新宿'],['E27','新宿']]
const inJapanese=new Set(['I09','M17','G16','G05','M08'])
for(const [code,station,lang] of [...builds,...builds.filter(([c])=>inJapanese.has(c)).map(([c,s])=>[c,s,'ja'])]){
  test(`${station} (${code}${lang?', '+lang:''}): no two hanging sign boards of the station area clash or stand across each other`,{timeout:300000},async()=>{
    const was=I18N.isEnglish()?'en':'ja'
    if(lang)try{I18N.setLanguage(lang)}catch{}  // (document.title and the like are not there headless: the language is set before)
    try{
    const {c,plan,view}=await area(code)
    try{
      assert.equal(plan.station,station)
      // Every plaque of the scene, the street headhouses' too: none touch (p55).
      const every=plaques(view.scene).map(info),clash=[]
      assert.ok(every.length>(station==='赤坂見附'?15:40),every.length+' boards')
      for(let i=0;i<every.length;i++)for(let j=i+1;j<every.length;j++)if(boardsClash(every[i],every[j]))clash.push(say(every[i])+' × '+say(every[j]))
      assert.deepEqual(clash,[],'boards touching')
      // The area's own signs (hung in its scene): read from in front of each (p57).
      const own=view.scene.children.filter(isPlaque).map(info),hide=[]
      for(let i=0;i<own.length;i++)for(let j=i+1;j<own.length;j++)if(boardsHide(own[i],own[j],view.sight))hide.push([own[i],own[j]])
      assert.deepEqual(hide.map(p=>p.map(say).join(' × ')),[],'boards across each other on the view')
      assert.deepEqual(view.boardsCrowded,[])
      assert.deepEqual(view.boardsLeftOut,[],'every exit board has a place')
      // The text: never cut, exit boards not drawn narrower than 0.55 of their letters (an estimate), signs narrowed
      // to keep clear not below SIGN_FIT.
      const exits=own.filter(b=>b.name==='area-exit-board')
      assert.ok(exits.length,'exit boards at the unpaid concourses')
      assert.deepEqual(own.filter(b=>b.sign&&(b.sign.ja+b.sign.en).includes('…')).map(say),[],'text cut')
      assert.deepEqual(exits.filter(b=>boardFit(b.sign,b.w)<.55).map(say),[],'exit boards drawn too narrow')
      assert.deepEqual(own.filter(b=>b.scale<.999&&boardFit(b.sign,b.w)<SIGN_FIT-1e-9).map(say),[],'narrowed signs too condensed')
      // Every exit whose corridor leaves a line's unpaid concourse is named on a board there (a board of two rows: each
      // row 「出口 … →」, or a doorway's way over the exits; an unnumbered exit by its side alone, exitBoardLabel).
      const named=new Set(exits.flatMap(b=>b.sign.ja.split('\n').filter(r=>r.startsWith('出口 ')).flatMap(r=>r.replace(/^出口 /,'').replace(/ →$/,'').split('・'))))
      const missing=[]
      for(const r of plan.runs)if(r.kind==='corridor'&&r.from.startsWith('U:')&&r.role&&'exit' in r.role){const e=c.exit(r.role.exit);if(e&&!named.has(e.label)&&!named.has(exitBoardLabel(e)))missing.push(e.label)}
      assert.deepEqual(missing,[],'exits on no board')
      // A hanging board high enough to walk under (its lower edge at least 1.8 m over its floor: p57's lowest move) and
      // under the ceiling.
      for(const b of own.filter(b=>/^area-(gate|portal|stair|exit-foot)-sign$|^area-exit-board$/.test(b.name))){const f=view.sight.floor(b.x,b.z,b.y-2.6);if(f===undefined)continue
        assert.ok(b.y-b.h/2>=f+1.8-1e-6&&b.y+b.h/2<=f+AREA.ceiling+1e-6,say(b)+' height')}
      // No two signs on one spot (p55's known exception is gone).
      const same=[];for(let i=0;i<own.length;i++)for(let j=i+1;j<own.length;j++)if(Math.hypot(own[i].x-own[j].x,own[i].z-own[j].z)<.05&&Math.abs(own[i].y-own[j].y)<.05)same.push(say(own[i]))
      assert.deepEqual(same,[])
    }finally{view.dispose()}
    }finally{if(lang)try{I18N.setLanguage(was)}catch{}}
  })
}

test('銀座 from a 日比谷線 train (QA spawn ginza-free-h): from 2.3 m before the 日比谷線 gate nothing shows across its gate sign; the passage and exit B2 doorways share one board',{timeout:300000},async()=>{
  const {plan,line,view}=await area('H09')
  try{
    assert.equal(line,'H')
    const g=plan.gates.find(q=>q.line===line),lane=(AREA.pedestals[0]+AREA.pedestals[1])/2,px=-g.uz,pz=g.ux
    // The spawn's eye (qa-runner area-enter toward:'gate'), looking straight through its lane.
    const eye={x:g.x-g.ux*2.3+px*lane,y:g.y+1.64,z:g.z-g.uz*2.3+pz*lane},fx=g.ux,fz=g.uz
    const own=view.scene.children.filter(isPlaque).map(info)
    const seen=b=>{const ux=Math.cos(b.yaw),uz=-Math.sin(b.yaw),r={x0:Infinity,x1:-Infinity,y0:Infinity,y1:-Infinity,d:Infinity}
      for(const [a,k] of [[-1,-1],[1,-1],[1,1],[-1,1]]){const vx=b.x+ux*a*b.w/2-eye.x,vz=b.z+uz*a*b.w/2-eye.z,vy=b.y+k*b.h/2-eye.y,d=vx*fx+vz*fz
        if(d<.3)return undefined;const sx=(vx*fz-vz*fx)/d,sy=vy/d;r.x0=Math.min(r.x0,sx);r.x1=Math.max(r.x1,sx);r.y0=Math.min(r.y0,sy);r.y1=Math.max(r.y1,sy);r.d=Math.min(r.d,d)}
      return r}
    // The gate sign hanging beyond the gate, facing the reader (toward the paid side).
    const sign=own.find(b=>b.sign?.ja.endsWith('　改札')&&Math.hypot(b.x-(g.x+g.ux*1.6),b.z-(g.z+g.uz*1.6))<.8)
    assert.ok(sign,'the gate sign beyond the 日比谷線 gate')
    const s=seen(sign),m=.004,across=[]
    for(const b of own){
      if(b===sign)continue;const v=seen(b);if(!v||v.d>s.d+6)continue
      // (A doorway's sign on the far side of the concourse may have a corner behind it: at most 5% of its face, clear of
      // its text. p59: exit B4's, seen in the browser with a few pixels of its corner covered.)
      const cover=Math.max(0,Math.min(v.x1,s.x1)-Math.max(v.x0,s.x0))*Math.max(0,Math.min(v.y1,s.y1)-Math.max(v.y0,s.y0))/((v.x1-v.x0)*(v.y1-v.y0))
      if(v.d>s.d+3&&cover<.05)continue
      if(v.x0<s.x1+m&&v.x1>s.x0-m&&v.y0<s.y1+m&&v.y1>s.y0-m)across.push(say(b))
    }
    assert.deepEqual(across,[],'boards across the gate sign from the spawn')
    // The p55 exception: the passage doorway on exit B2's doorway. One board names both ways.
    const door=plan.portals.find(p=>p.toLine==='passage'),onIt=plan.portals.filter(p=>p!==door&&Math.hypot(p.x-door.x,p.z-door.z)<.05)
    assert.equal(onIt.length,1,'the passage doorway still lies on exit B2\'s doorway (plan.ts)')
    const both=own.filter(b=>b.sign?.ja.includes('地下連絡通路'))
    assert.equal(both.length,1,'one passage board');assert.match(both[0].sign.ja,/出口 B2/);assert.match(both[0].sign.en,/Underground passage/)
  }finally{view.dispose()}
})
