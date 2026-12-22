import test from 'node:test'
import assert from 'node:assert/strict'
import {register} from 'node:module'

// p53: the practice ticket machine at the free-walk station area's reader (Gemini QA, ?qa-spawn=ginza-fare-g09-g08: Q and
// the 券売機 button never showed the 普通券 / IC チャージ buttons or the wallet balance). showAccess (src/station-access/
// panel.ts) worked out whether the machine was at hand from the platform walker only, and closed it again every frame
// while the area had the screen; the area's strip (area/panel.ts) had no button texts, no balance and no receipt.
// Driven here: the real showAccess over a DOM parsed from the real accessPanelHtml, with the real practice wallet
// (fares.ts) and its two crossings as RailWorld.crossGate makes them; the world is a stand-in. No pixels are claimed.
// Node cannot load panel.css or fares/station.ts (a constructor parameter property): both are stubbed for this file.
register('data:text/javascript,'+encodeURIComponent(`export async function load(url,ctx,next){
  if(url.endsWith('.css'))return {format:'module',source:'',shortCircuit:true}
  if(url.endsWith('/src/fares/station.ts'))return {format:'module',source:'export const stationMachineLabel=k=>String(k)',shortCircuit:true}
  return next(url,ctx)}`))
globalThis.location??={search:'',href:'http://localhost/'}
// Node has a navigator of its own (en-US): the HUD texts checked here are the Japanese ones.
Object.defineProperty(globalThis,'navigator',{value:{languages:['ja'],language:'ja'},configurable:true})
globalThis.localStorage??={getItem:()=>null,setItem(){}}
globalThis.window??={matchMedia:()=>({matches:false,addEventListener(){}}),devicePixelRatio:1}
globalThis.document??={documentElement:{lang:'ja'},createElement:()=>({style:{},getContext:()=>null})}

/** Just enough DOM for the HUD strip: elements parsed from markup, and the selectors the panels use. */
class El{
  constructor(tag,attrs={}){this.tagName=tag.toUpperCase();this.attrs=attrs;this.children=[];this.parent=undefined;this.dataset={};this.style={setProperty(){}}
    this.hidden='hidden' in attrs;this.disabled='disabled' in attrs;this._text='';this.id=attrs.id??'';this.value=attrs.value??''
    for(const [k,v] of Object.entries(attrs))if(k.startsWith('data-'))this.dataset[k.slice(5).replace(/-./g,m=>m[1].toUpperCase())]=v}
  get textContent(){return this._text+this.children.map(c=>c.textContent).join('')}
  set textContent(t){this._text=String(t);this.children=[]}
  set innerHTML(h){this.children=[];this._text=''}
  get text(){return this.textContent}
  append(...c){for(const x of c){x.parent=this;this.children.push(x)}}
  replaceChildren(...c){this.children=[];this._text='';this.append(...c)}
  get options(){return this.children.filter(c=>c.tagName==='OPTION')}
  get selectedOptions(){return this.options.slice(0,1)}
  *all(){for(const c of this.children){yield c;yield* c.all()}}
  matches(sel){
    if(sel.startsWith('#'))return this.id===sel.slice(1)
    if(sel.startsWith('.'))return (this.attrs.class??'').split(/\s+/).includes(sel.slice(1))
    const m=/^\[([\w-]+)(?:=["']?([^"'\]]*)["']?)?\]$/.exec(sel)
    if(m)return m[1] in this.attrs&&(m[2]===undefined||this.attrs[m[1]]===m[2])
    return /^[a-z]+$/.test(sel)&&this.tagName===sel.toUpperCase()
  }
  querySelectorAll(sel){return /\s|:/.test(sel)?[]:[...this.all()].filter(e=>e.matches(sel))}
  querySelector(sel){return this.querySelectorAll(sel)[0]??null}
  closest(sel){for(let e=this;e;e=e.parent)if(e.matches(sel))return e;return null}
}
globalThis.Option=class extends El{constructor(text='',value=''){super('option',{value});this.textContent=text;this.value=value}}
function parse(html){
  const root=new El('div'),stack=[root],re=/<(\/?)([a-z0-9]+)([^>]*)>|([^<]+)/g
  for(let m;(m=re.exec(html));){
    if(m[4]){stack.at(-1)._text+=m[4].trim();continue}
    if(m[1]){stack.pop();continue}
    const attrs={};for(const a of m[3].matchAll(/([\w-]+)(?:="([^"]*)")?/g))attrs[a[1]]=a[2]??''
    const el=new El(m[2],attrs);stack.at(-1).append(el);if(!/^(input|br|img)$/.test(m[2]))stack.push(el)
  }
  return root
}
const {accessPanelHtml,showAccess}=await import('../src/station-access/panel.ts')
const {FareWallet,icFare,paperFare,charge}=await import('../src/station-access/fares.ts')

/** RailWorld as far as showAccess reads it, with the station area open (area/control.ts StationArea, its AreaWalker). */
function areaWorld(code,dir=-1){
  const name={G09:'銀座',G08:'新橋'}[code]
  const walker={x:0,z:0,y:-4,paid:false,permit:0,notice:'',reader:{line:'G'},get atReader(){return this.reader},event:undefined,run:undefined}
  const complex={plan:{station:name,faces:[{line:'G',code:'G'},{line:'M',code:'M'}],exits:[]},face:()=>undefined}
  const area={onStreet:false,street:undefined,walker,place:{ja:name+'駅 B1 改札外',en:name,zh:name},complex,notice:'',plan:{portals:[],stairTops:{},exitTops:{}}}
  // The platform walker stays while the area has the screen: at the stair top inside the gates, at no reader.
  const platform={atReader:false,paid:true,permit:false,upper:true,positionName:'paid-concourse',stair:{d:0,x:0},d:0,x:0,options:[],nearJunction:false}
  return {sim:{mode:'ride'},onPlatform:true,inArea:true,area,walker:platform,footStation:{stop:{code,name,en:name}},course:{line:{code:'G'},dir},
    fares:new FareWallet(),fareOptions:[],extraFare:0,facilities:{active:undefined},clockNow:12*3600,
    complexes:{complex:undefined,trip:undefined},commercialChoices:[],commerce:undefined,kanda:undefined,shibuya:undefined,complexTrip:undefined,surface:undefined,ticketBank:undefined,verifiableEntrance:undefined}
}
function hud(){const root=parse(accessPanelHtml());return {root,el:root.querySelector('#foot')}}
const btn=(el,id)=>el.querySelector('[data-act='+id+']')
const text=(el,id)=>el.querySelector(id).textContent
/** What the game does on Q / the 券売機 button, on the IC チャージ button (game.ts action 'fare-machine' / 'fare-charge'). */
const press=(world,el,id)=>{
  const b=btn(el,id);assert.ok(b&&!b.hidden&&!b.disabled,id+' is offered');const f=world.fares
  if(id==='fare-machine')f.open=!f.open
  else if(id==='fare-charge')assert.ok(f.topUp())
  else if(id==='fare-paper')assert.ok(f.buy(world.footStation.stop.code,world.course.dir))
}

test('the station area\'s reader outside the gates: the 券売機 opens and stays open, IC チャージ ¥1,000, the balance shows',()=>{
  const world=areaWorld('G09'),{root,el}=hud()
  showAccess(root,world)
  assert.equal(el.hidden,false,'the strip is up in the area')
  assert.equal(el.dataset.zone,'area-unpaid')
  const machine=btn(el,'fare-machine')
  assert.equal(machine.hidden,false,'the ticket machine is offered at the reader');assert.equal(machine.textContent,'券売機')
  assert.equal(btn(el,'fare-paper').hidden,true);assert.equal(btn(el,'fare-charge').hidden,true)
  assert.equal(text(el,'#foot-directions'),'練習用現金 ¥2000 · IC ¥0 · → 新橋 無料プレイ可','the practice wallet before any purchase')
  press(world,el,'fare-machine')
  // Frame after frame (the HUD loop), the machine stays open: the area is no longer reset by the platform walker.
  for(let i=0;i<3;i++)showAccess(root,world)
  assert.equal(world.fares.open,true,'still open after three frames')
  assert.equal(machine.textContent,'閉じる')
  const paper=btn(el,'fare-paper'),topUp=btn(el,'fare-charge')
  assert.equal(paper.hidden,false);assert.equal(topUp.hidden,false)
  assert.equal(paper.textContent,'普通券 ¥'+paperFare);assert.equal(topUp.textContent,'IC チャージ ¥'+charge)
  assert.equal(paper.disabled,false);assert.equal(topUp.disabled,false)
  assert.equal(btn(el,'access-tap').hidden,true,'no tap while the machine is open')
  assert.match(text(el,'#foot-zone'),/^普通券・IC チャージ · /)
  press(world,el,'fare-charge');showAccess(root,world)
  assert.equal(world.fares.ic,1000);assert.equal(world.fares.cash,1000)
  assert.equal(text(el,'#foot-directions'),'✓ IC チャージ +¥1000 · 練習用現金 ¥1000 · IC ¥1000 · → 新橋 IC ¥'+icFare)
  press(world,el,'fare-machine');showAccess(root,world)
  assert.equal(world.fares.open,false);assert.equal(machine.textContent,'券売機');assert.equal(btn(el,'fare-charge').hidden,true)
  assert.equal(btn(el,'access-tap').hidden,false);assert.equal(btn(el,'access-tap').textContent,'IC タッチ（X）')
  assert.equal(text(el,'#foot-zone'),'銀座駅 B1 改札外','the place name again once the machine is closed')
})

test('tap in at 銀座 (G09) and out at 新橋 (G08) in the area: the gate shows the fare, the receipt IC −¥178 · 残額 ¥822',()=>{
  const world=areaWorld('G09'),{root,el}=hud()
  showAccess(root,world);press(world,el,'fare-machine');showAccess(root,world);press(world,el,'fare-charge');press(world,el,'fare-machine')
  // X at the reader, then through the gate line: RailWorld.crossGate takes the practice wallet (fares.cross, entering).
  const w=world.area.walker;w.permit=-1;showAccess(root,world)
  assert.equal(btn(el,'fare-machine').hidden,true,'no machine once tapped');assert.equal(text(el,'#foot-directions'),'タッチ済み・ゲートを通過 · 通路は模式・出口位置は実測')
  world.fares.cross('G09',-1,true);w.permit=0;w.paid=true;showAccess(root,world)
  assert.deepEqual(world.fares.riding,{from:'G09',to:'G08',paper:false})
  assert.equal(text(el,'#foot-directions'),'練習区間外','inside the gates at 銀座: not where this ride ends')
  // Off at 新橋: inside the gates at its reader, then tapped out.
  const there=areaWorld('G08');there.fares=world.fares;const w2=there.area.walker;w2.paid=true
  const h=hud();showAccess(h.root,there)
  assert.equal(h.el.dataset.zone,'area-paid');assert.equal(text(h.el,'#foot-directions'),'IC −¥'+icFare,'the fare to be taken at this gate')
  there.fares.cross('G08',-1,false);w2.paid=false;showAccess(h.root,there)
  assert.equal(there.fares.ic,822);assert.equal(there.fares.cash,1000)
  assert.equal(text(h.el,'#foot-directions'),'IC −¥178 · 残額 ¥822','the tap-out receipt')
  assert.equal(btn(h.el,'fare-machine').hidden,true,'新橋 (G08) this way sells nothing')
})

test('another line\'s gate in the area is not the practice machine\'s, and the street is never',()=>{
  const world=areaWorld('G09'),{root,el}=hud()
  world.area.walker.reader={line:'M'};world.fares.open=true;showAccess(root,world)
  assert.equal(world.fares.open,false,'closed at the 丸ノ内線 reader');assert.equal(btn(el,'fare-machine').hidden,true)
  assert.equal(btn(el,'access-tap').hidden,false,'the tap is still offered there (the fare ledger decides)')
  assert.equal(text(el,'#foot-directions'),'入出場とも IC タッチ（X）が必要 · 通路は模式・出口位置は実測')
  world.area.walker.reader={line:'G'};showAccess(root,world);assert.equal(btn(el,'fare-machine').hidden,false)
  world.area.walker.reader=undefined;showAccess(root,world);assert.equal(btn(el,'fare-machine').hidden,true,'away from the reader')
})

test('the platform walker\'s concourse machine is unchanged: open, buy a 普通券, the ticket goes in at the gate',()=>{
  const world=areaWorld('G09');world.inArea=false;world.area=undefined
  const w={atReader:true,paid:false,permit:false,upper:true,positionName:'unpaid-concourse',stair:{d:0,x:0},d:0,x:0,options:[],nearJunction:false}
  world.walker=w
  const {root,el}=hud();showAccess(root,world)
  const machine=btn(el,'fare-machine');assert.equal(machine.hidden,false);assert.equal(machine.textContent,'券売機')
  press(world,el,'fare-machine');showAccess(root,world);showAccess(root,world)
  assert.equal(world.fares.open,true);assert.equal(btn(el,'fare-paper').textContent,'普通券 ¥180')
  press(world,el,'fare-paper');showAccess(root,world)
  assert.equal(world.fares.cash,2000-paperFare);assert.equal(btn(el,'access-tap').textContent,'きっぷを通す（X）')
  assert.match(text(el,'#foot-directions'),/^✓ 普通券を購入 −¥180 · 練習用現金 ¥1820 · IC ¥0 · → 新橋 購入済み/)
})
