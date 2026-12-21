/**
 * Faces of the concourse props (p46): poster artwork, the departure display's board and the AED sign, all
 * drawn at runtime on small canvases. Everything shown is original and fictional: manners and safety notices
 * in the usual wording of Tokyo stations, invented events, products, exhibitions, schools and trips. No real
 * brand, logo, photograph or advertisement is copied; the AED sign is the plain green-and-white heart-and-
 * lightning style drawn from simple shapes with the letters "AED".
 *
 * A face is a list of drawing operations (`Art`) first, painted onto a canvas second: the list is pure data,
 * so tests can check that every face has content without a rasterizer.
 */
import {jrCodes} from '../identity.ts'
import {privateCodes} from '../private-rail/catalog.ts'
import {baseCode} from '../through.ts'
// (lines.ts reads the page's language when it loads; these three do not, so the faces also build in tests.)
const isJr=(c:string)=>jrCodes.includes(baseCode(c)),isToei=(c:string)=>['A','I','S','E'].includes(baseCode(c))
const isPrivate=(c:string)=>privateCodes.includes(baseCode(c))

export type Op=
  |{k:'rect';x:number;y:number;w:number;h:number;fill:string;r?:number}
  |{k:'grad';x:number;y:number;w:number;h:number;from:string;to:string;vertical?:boolean}
  |{k:'circle';x:number;y:number;r:number;fill?:string;stroke?:string;lw?:number}
  |{k:'poly';pts:number[];fill?:string;stroke?:string;lw?:number;closed?:boolean}
  |{k:'text';s:string;x:number;y:number;size:number;fill:string;bold?:boolean;align?:'left'|'center'|'right';max?:number}
/** One face: its canvas size, the operations that draw it, and the cache key it is shared under. */
export interface Art{key:string;w:number;h:number;ops:Op[]}

/** FNV-1a: a small stable string hash for seeds. */
export function hash(s:string){let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)}return h>>>0}
/** mulberry32: a seeded generator in [0, 1). */
export function rng(seed:number){let a=seed>>>0;return ()=>{a=a+0x6d2b79f5>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296}}
const pick=<T,>(r:()=>number,a:readonly T[])=>a[Math.floor(r()*a.length)%a.length]

export const POSTER_W=256,POSTER_H=184
type Ctx={station:string;r:()=>number;v:number;pal:Palette}
type Palette={bg:string;ink:string;accent:string;soft:string}
/** Five colour schemes per template family; templates read them in their own way. */
const palettes:Palette[][]= [
  // light
  [{bg:'#f6f1e3',ink:'#1d2a3a',accent:'#d9482b',soft:'#f2c14e'},{bg:'#e9f4f1',ink:'#17393a',accent:'#1f8a70',soft:'#bfe3d4'},
   {bg:'#fdf0f2',ink:'#3a1d2a',accent:'#c43d6b',soft:'#f7c6d3'},{bg:'#eef2fb',ink:'#1c2747',accent:'#3a63c8',soft:'#c7d4f2'},
   {bg:'#fbf6e8',ink:'#2d2a1d',accent:'#7a9a2e',soft:'#e3e8b0'}],
  // dark
  [{bg:'#141b2d',ink:'#f4f1e8',accent:'#f2b134',soft:'#3a4a73'},{bg:'#1e1530',ink:'#f7eefc',accent:'#e05ac2',soft:'#4a3170'},
   {bg:'#0f2423',ink:'#eaf7f3',accent:'#5fd3b3',soft:'#1f4d48'},{bg:'#2a1712',ink:'#fbeee4',accent:'#ff8a3d',soft:'#5a3426'},
   {bg:'#101820',ink:'#eef4fa',accent:'#7cc4ff',soft:'#2b3d52'}],
]
const txt=(s:string,x:number,y:number,size:number,fill:string,o:Partial<Extract<Op,{k:'text'}>>={}):Op=>({k:'text',s,x,y,size,fill,...o})
const rect=(x:number,y:number,w:number,h:number,fill:string,r?:number):Op=>({k:'rect',x,y,w,h,fill,r})
const circle=(x:number,y:number,r:number,fill?:string,stroke?:string,lw?:number):Op=>({k:'circle',x,y,r,fill,stroke,lw})
const poly=(pts:number[],fill?:string,stroke?:string,lw?:number,closed=true):Op=>({k:'poly',pts,fill,stroke,lw,closed})
/** A simple standing figure (pictogram style): head and a rounded body, arms and legs as strokes. */
function figure(x:number,y:number,s:number,col:string,pose:'phone'|'pack'|'run'|'stand'|'seat'):Op[]{
  const o:Op[]=[circle(x,y-s*.82,s*.13,col),rect(x-s*.13,y-s*.66,s*.26,s*.38,col,s*.08)]
  const leg=pose==='run'?[x-s*.05,y-s*.3,x-s*.2,y,x+s*.06,y-s*.3,x+s*.22,y-s*.05]:[x-s*.07,y-s*.3,x-s*.08,y,x+s*.07,y-s*.3,x+s*.08,y]
  o.push(poly(leg.slice(0,4),undefined,col,s*.08,false),poly(leg.slice(4),undefined,col,s*.08,false))
  if(pose==='phone'){o.push(poly([x+s*.1,y-s*.6,x+s*.22,y-s*.68],undefined,col,s*.07,false),rect(x+s*.2,y-s*.82,s*.08,s*.14,col,2))}
  else if(pose==='run')o.push(poly([x-s*.1,y-s*.6,x-s*.28,y-s*.45,x+s*.1,y-s*.6,x+s*.26,y-s*.72],undefined,col,s*.07,false))
  else o.push(poly([x-s*.12,y-s*.6,x-s*.18,y-s*.35],undefined,col,s*.07,false),poly([x+s*.12,y-s*.6,x+s*.18,y-s*.35],undefined,col,s*.07,false))
  if(pose==='pack')o.push(rect(x-s*.36,y-s*.64,s*.2,s*.3,col,s*.05))
  return o
}
const days=['日','月','火','水','木','金','土']
/** A date in the coming season, with its day of the week (illustrative, year 2027). */
function dateOf(r:()=>number){const d=new Date(Date.UTC(2027,Math.floor(r()*12),1+Math.floor(r()*27)));return `${d.getUTCMonth()+1}月${d.getUTCDate()}日（${days[d.getUTCDay()]}）`}
const at=(st:string)=>st?st+'駅':'当駅'

/** The poster families. Each returns its operations on a 256 × 184 face. `v` picks the copy variant. */
const templates:{dark:boolean;variants:number;draw:(c:Ctx)=>Op[]}[]=[
  // 0 Manners campaign: a pictogram and a short request.
  {dark:false,variants:6,draw:({v,pal,r})=>{
    const copy=[['歩きスマホは','危険です','Please don\'t walk while using your phone','phone'],['リュックは','前に抱えて','Please hold your backpack in front','pack'],
      ['駆け込み乗車は','おやめください','Please do not rush onto the train','run'],['エスカレーターでは','立ち止まって','Please stand still on escalators','stand'],
      ['車内での通話は','ご遠慮ください','Please refrain from talking on the phone','phone'],['席をゆずって','気持ちよく','Please offer your seat to those in need','seat']][v] as [string,string,string,'phone'|'pack'|'run'|'stand'|'seat']
    const o:Op[]=[rect(0,0,256,184,pal.bg),circle(64,92,52,pal.soft),...figure(64,140,92,pal.ink,copy[3])]
    if(v===0||v===2)o.push(circle(64,92,52,undefined,pal.accent,7),poly([28,56,100,128],undefined,pal.accent,7,false))
    o.push(txt(copy[0],128,52,19,pal.ink,{bold:true,max:122}),txt(copy[1],128,80,23,pal.accent,{bold:true,max:122}),
      txt(copy[2],128,104,8,pal.ink,{max:122}),rect(128,140,116,2,pal.accent),txt('駅をみんなで気持ちよく',128,158,10,pal.ink,{bold:true,max:122}),
      txt('マナーキャンペーン '+(2026+Math.floor(r()*2)),128,172,8,pal.ink,{max:122}))
    return o
  }},
  // 1 Fictional festival with fireworks or lanterns.
  {dark:true,variants:5,draw:({v,pal,r,station})=>{
    const place=['しらかば川','東雲ヶ丘','かえで坂','みずほ浜','あさぎ台'][v],ev=pick(r,['花火大会','灯籠まつり','夏まつり','ジャズフェスタ','光の祭典'])
    const o:Op[]=[{k:'grad',x:0,y:0,w:256,h:184,from:pal.bg,to:pal.soft,vertical:true}]
    for(let i=0;i<4;i++){const x=30+r()*196,y=20+r()*80,n=10+Math.floor(r()*6),rad=14+r()*22,col=i%2?pal.accent:pal.ink
      for(let k=0;k<n;k++){const a=k/n*Math.PI*2;o.push(poly([x+Math.cos(a)*rad*.3,y+Math.sin(a)*rad*.3,x+Math.cos(a)*rad,y+Math.sin(a)*rad],undefined,col,2,false))}}
    o.push(txt(`第${10+Math.floor(r()*60)}回`,14,118,13,pal.ink,{bold:true}),txt(place+' '+ev,14,144,24,pal.ink,{bold:true,max:228}),
      txt(dateOf(r)+'　19:00〜',14,164,11,pal.accent,{bold:true,max:228}),txt(`${at(station)}より徒歩${3+Math.floor(r()*15)}分`,14,178,9,pal.ink,{max:228}))
    return o
  }},
  // 2 Fictional drink: a bottle and a tagline.
  {dark:false,variants:5,draw:({v,pal,r})=>{
    const name=[['そよかぜ','緑茶'],['みかん坂','サイダー'],['こがね','麦茶'],['ゆうぐれ','ほうじ茶'],['ももいろ','ソーダ']][v]
    const o:Op[]=[rect(0,0,256,184,pal.soft),circle(190,96,70,pal.bg)]
    const bx=172+r()*14
    o.push(rect(bx,46,36,118,pal.accent,10),rect(bx+8,32,20,18,pal.ink,3),rect(bx+2,92,32,34,pal.bg,4),txt(name[0],bx+18,106,8,pal.ink,{bold:true,align:'center',max:30}),txt(name[1],bx+18,120,9,pal.accent,{bold:true,align:'center',max:30}))
    o.push(txt('新発売',16,40,14,pal.accent,{bold:true}),txt(name[0],16,76,28,pal.ink,{bold:true,max:150}),txt(name[1],16,108,26,pal.ink,{bold:true,max:150}),
      txt(pick(r,['すっきり、ひとくち。','朝のいっぽんに。','冷やしておいしい。','やさしい香り。']),16,134,12,pal.ink,{max:150}),
      txt(pick(r,['駅の自販機・売店で','全国のお店で発売中','期間限定パッケージ']),16,170,9,pal.ink,{max:150}))
    return o
  }},
  // 3 Fictional exhibition: a geometric composition.
  {dark:false,variants:5,draw:({v,pal,r})=>{
    const title=['青のかたち','灯台と海の百年','都市の窓','ちいさな機械たち','紙と光'][v],hall=pick(r,['かえで坂美術館','あおぞら科学館','丘の上ギャラリー','運河ミュージアム'])
    const o:Op[]=[rect(0,0,256,184,pal.bg)]
    for(let i=0;i<6;i++){const k=r();if(k<.4)o.push(circle(140+r()*110,10+r()*160,10+r()*40,i%2?pal.accent:pal.soft));else if(k<.7)o.push(rect(130+r()*100,r()*150,20+r()*50,20+r()*50,i%2?pal.soft:pal.ink));else o.push(poly([130+r()*120,r()*184,130+r()*120,r()*184,130+r()*120,r()*184],pal.accent))}
    o.push(rect(0,0,128,184,pal.bg),txt('企画展',14,34,12,pal.accent,{bold:true}),txt(title,14,70,20,pal.ink,{bold:true,max:112}),
      txt(`${1+Math.floor(r()*12)}.${1+Math.floor(r()*28)} — ${1+Math.floor(r()*12)}.${1+Math.floor(r()*28)}`,14,100,14,pal.ink,{bold:true,max:112}),
      txt(hall,14,152,11,pal.ink,{bold:true,max:112}),txt('月曜休館　10:00〜18:00',14,170,8,pal.ink,{max:112}))
    return o
  }},
  // 4 Fictional weekend trip: landscape silhouette.
  {dark:false,variants:5,draw:({v,pal,r})=>{
    const dest=['ゆけむり高原','しおさい岬','もみじ渓谷','ほたる湖','星見の里'][v],sea=v===1||v===3
    const o:Op[]=[{k:'grad',x:0,y:0,w:256,h:184,from:pal.soft,to:pal.bg,vertical:true},circle(196,46,20,pal.accent)]
    if(sea)o.push(rect(0,122,256,62,pal.ink),poly([0,122,256,122,256,128,0,128],pal.soft))
    let pts=[0,184,0,130];for(let x=0;x<=256;x+=32)pts.push(x,(sea?100:70)+r()*50);pts.push(256,130,256,184);o.push(poly(pts,sea?pal.accent:pal.ink))
    o.push(txt('週末は、',14,36,14,pal.ink,{bold:true}),txt(dest+'へ。',14,66,24,pal.ink,{bold:true,max:170}),
      txt(`特急でおよそ${40+Math.floor(r()*80)}分`,14,88,11,pal.ink,{max:170}),rect(10,156,150,22,pal.bg,4),txt('おでかけ周遊きっぷ 発売中',16,171,10,pal.ink,{bold:true,max:140}))
    return o
  }},
  // 5 Safety notice: black and yellow band.
  {dark:false,variants:5,draw:({v,pal})=>{
    const copy=[['不審なものを見かけたら','駅係員へお知らせください','Please report suspicious items to station staff'],['ホームでは','黄色い線の内側へ','Please stay behind the yellow line'],
      ['非常停止ボタンの','位置をご確認ください','Know where the emergency stop button is'],['ドアに手を','挟まれないように','Mind your hands in the doors'],['お酒に酔った時は','ホームの端を歩かないで','Keep away from the platform edge when drunk']][v]
    const o:Op[]=[rect(0,0,256,184,'#fbfaf5'),rect(0,0,256,20,'#f5c518')]
    for(let x=-20;x<256;x+=24)o.push(poly([x,0,x+12,0,x+32,20,x+20,20],'#1b1b1b'))
    o.push(circle(46,96,28,pal.accent),txt('!',46,108,36,'#ffffff',{bold:true,align:'center'}),
      txt(copy[0],88,78,15,'#1b1b1b',{bold:true,max:160}),txt(copy[1],88,102,16,pal.accent,{bold:true,max:160}),txt(copy[2],88,124,8,'#333333',{max:160}),
      rect(0,164,256,20,'#f5c518'),txt('駅係員・警察官が巡回しています',128,178,10,'#1b1b1b',{bold:true,align:'center'}))
    return o
  }},
  // 6 Fictional live tour: dark poster with circles.
  {dark:true,variants:5,draw:({v,pal,r})=>{
    const band=['灯台ネオンズ','月曜ラジオ倶楽部','SUNNY TRAMLINE','ほしぞら珈琲楽団','かたつむり電波'][v]
    const o:Op[]=[rect(0,0,256,184,pal.bg)]
    for(let i=0;i<7;i++)o.push(circle(r()*256,r()*184,8+r()*50,undefined,i%2?pal.accent:pal.soft,2+r()*5))
    o.push(txt(band,128,76,24,pal.ink,{bold:true,align:'center',max:236}),txt('LIVE TOUR 2027',128,104,14,pal.accent,{bold:true,align:'center'}),
      txt(dateOf(r)+'　'+pick(r,['みなと音楽ホール','かえで坂ホール','運河ステージ','あさぎ台アリーナ']),128,130,10,pal.ink,{align:'center',max:236}),
      txt('チケット発売中',128,160,12,pal.accent,{bold:true,align:'center'}))
    return o
  }},
  // 7 Fictional school opening (station named).
  {dark:false,variants:5,draw:({v,pal,r,station})=>{
    const what=[['英会話','はじめよう。','ことのは英語教室'],['プログラミング','はじめよう。','ひらめきコード塾'],['ピアノ','はじめよう。','こもれび音楽教室'],
      ['書道','はじめよう。','すずり書道会'],['料理','はじめよう。','台所ラボ']][v]
    const o:Op[]=[rect(0,0,256,184,pal.bg),rect(0,0,256,46,pal.accent),txt(what[2],14,30,16,'#ffffff',{bold:true,max:228}),
      txt(what[0],14,86,26,pal.ink,{bold:true,max:150}),txt(what[1],14,114,18,pal.accent,{bold:true,max:150}),
      txt(`${station?station+'校':'駅前校'}　${pick(r,['春','夏','秋','冬'])}の新規開講`,14,144,11,pal.ink,{max:228}),
      txt(`無料体験レッスン受付中　${at(station)}${pick(r,['東口','西口','南口','北口','中央口'])}すぐ`,14,166,9,pal.ink,{max:228})]
    for(let i=0;i<3;i++)o.push(circle(196+i*18,96-i*12,12+i*4,i%2?pal.soft:pal.accent))
    return o
  }},
  // 8 Town walking map (station named): a drawn street grid with a river and pins.
  {dark:false,variants:5,draw:({v,pal,r,station})=>{
    const theme=['まちあるきマップ','さくら散歩道','路地裏カフェめぐり','坂道スタンプラリー','夜景さんぽ'][v]
    const o:Op[]=[rect(0,0,256,184,pal.bg),rect(120,14,124,156,'#ffffff',6)]
    for(let x=132;x<240;x+=16+Math.floor(r()*8))o.push(rect(x,18,2,148,pal.soft))
    for(let y=26;y<164;y+=14+Math.floor(r()*8))o.push(rect(124,y,116,2,pal.soft))
    let river=[];for(let y=14;y<=170;y+=26)river.push(150+r()*60,y);o.push(poly(river,undefined,'#7fb6e0',6,false))
    for(let i=0;i<4;i++)o.push(circle(134+r()*100,26+r()*130,5,pal.accent))
    o.push(rect(166,82,26,12,pal.ink,2),txt('駅',179,92,9,'#ffffff',{bold:true,align:'center'}),
      txt(station?station+'周辺':'駅周辺',14,40,15,pal.ink,{bold:true,max:100}),txt(theme,14,68,15,pal.accent,{bold:true,max:100}),
      txt('配布中',14,92,13,pal.ink,{bold:true}),txt('改札外の案内所で',14,150,9,pal.ink,{max:100}),txt('お受け取りください',14,164,9,pal.ink,{max:100}))
    return o
  }},
  // 9 IC card / ticket notice.
  {dark:false,variants:4,draw:({v,pal})=>{
    const copy=[['チャージは','お早めに','Top up your IC card before the gates'],['きっぷの','買い間違いにご注意','Check your fare before buying'],
      ['定期券の','継続はお早めに','Renew your commuter pass early'],['忘れものは','駅係員まで','Ask station staff about lost items']][v]
    const o:Op[]=[rect(0,0,256,184,pal.bg),rect(26,46,88,58,pal.accent,8),rect(36,58,26,18,pal.soft,3),circle(96,92,6,'#ffffff')]
    for(let i=0;i<3;i++)o.push(poly([128+i*10,62,136+i*10,75,128+i*10,88],undefined,pal.accent,3,false))
    o.push(txt(copy[0],14,136,20,pal.ink,{bold:true,max:228}),txt(copy[1],14,164,22,pal.accent,{bold:true,max:228}),
      txt(copy[2],170,60,8,pal.ink,{max:80}),txt('駅からのお知らせ',170,84,10,pal.ink,{bold:true,max:80}))
    return o
  }},
]
/** Distinct poster designs: (template, copy variant, colour scheme). */
export const posterDesignCount=templates.reduce((n,t)=>n+t.variants*5,0)
function decode(design:number){
  let n=((design%posterDesignCount)+posterDesignCount)%posterDesignCount
  for(let t=0;t<templates.length;t++){const k=templates[t].variants*5;if(n<k)return {t,v:Math.floor(n/5),p:n%5};n-=k}
  return {t:0,v:0,p:0}
}
/** The artwork of poster design `design` at `station`: dates, numbers and the station's name vary by station. */
export function posterArt(design:number,station:string):Art{
  const {t,v,p}=decode(design),tp=templates[t]
  const r=rng(hash(station+'#'+design)),pal=palettes[tp.dark?1:0][p]
  return {key:`poster:${station}:${design}`,w:POSTER_W,h:POSTER_H,ops:tp.draw({station,r,v,pal})}
}
/** Designs for the posters of one walk, in placement order: seeded by the station and each poster's place,
 * and all different within the walk (the next free design when two seeds meet). */
export function posterDesigns(station:string,places:readonly {x:number;z:number}[]){
  const used=new Set<number>(),out:number[]=[]
  for(const p of places){
    let d=hash(`${station}|${Math.round(p.x)}|${Math.round(p.z)}`)%posterDesignCount
    // Step by a prime so neighbouring designs (same template) do not follow one another.
    for(let k=0;k<posterDesignCount&&used.has(d);k++)d=(d+37)%posterDesignCount
    used.add(d);out.push(d)
  }
  return out
}

export const DISPLAY_W=288,DISPLAY_H=160
/** What a gate's departure display shows: its line and the directions trains leave in. */
export interface GateBoard{station:string;line:string;code?:string;color:string;dirs:string[]}
const clock=(m:number)=>`${Math.floor(m/60)%24}:${String(m%60).padStart(2,'0')}`
/** Minutes since midnight in Tokyo. */
export const tokyoMinutes=(now=Date.now())=>Math.floor((now/60000+9*60)%(24*60))
/** The board: a header in the line's colour, then the next three departures (illustrative times from `now`,
 * a few minutes apart, directions taken in turn) and the station's name. Without directions it shows the
 * line's name and a generic "trains arriving soon" row. */
export function displayArt(b:GateBoard,now=tokyoMinutes()):Art{
  const r=rng(hash(b.station+'|'+b.line)),head=2+Math.floor(r()*4),o:Op[]=[rect(0,0,DISPLAY_W,DISPLAY_H,'#05080c'),rect(0,0,DISPLAY_W,30,b.color)]
  const code=b.code??b.line
  const kinds=isJr(code)?['普通','快速']:isToei(code)?['各停','急行']:isPrivate(code)?['各停','急行','快速']:['各停']
  o.push(txt(b.line+'　発車案内',10,21,15,'#ffffff',{bold:true,max:190}),txt('Departures',DISPLAY_W-10,20,10,'#ffffff',{align:'right'}))
  const rows=b.dirs.length?[0,1,2].map(i=>({dir:b.dirs[i%b.dirs.length],t:now+1+Math.floor(i/b.dirs.length)*head+(i%b.dirs.length)*Math.floor(head/2+1)+Math.floor(r()*2),kind:kinds[i===1&&kinds.length>1&&r()<.5?1:0]})):[]
  rows.sort((a,c)=>a.t-c.t)
  rows.forEach((w,i)=>{
    const y=34+i*34
    o.push(rect(0,y,DISPLAY_W,33,i%2?'#0b1118':'#070b10'),rect(8,y+7,40,20,w.kind==='各停'||w.kind==='普通'?'#1d7a3e':w.kind==='快速'?'#d2691e':'#c0392b',3),
      txt(w.kind,28,y+22,12,'#ffffff',{bold:true,align:'center',max:36}),txt(clock(w.t),58,y+23,16,'#ffb238',{bold:true}),
      txt(w.dir,112,y+23,17,'#f4f4ec',{bold:true,max:140}),txt('行',DISPLAY_W-10,y+22,11,'#c9d1d9',{align:'right'}))
  })
  if(!rows.length)o.push(txt('まもなく電車がまいります',DISPLAY_W/2,80,16,'#ffb238',{bold:true,align:'center',max:270}),txt('Trains arriving shortly',DISPLAY_W/2,104,11,'#c9d1d9',{align:'center'}))
  o.push(rect(0,136,DISPLAY_W,24,'#0e141c'),txt(`${b.station?b.station+'駅　':''}${clock(now)} 現在`,10,153,11,'#c9d1d9',{max:180}),txt('Platform info',DISPLAY_W-10,153,9,'#8b98a5',{align:'right'}))
  return {key:`display:${b.station}:${b.line}:${b.dirs.join('/')}:${now}`,w:DISPLAY_W,h:DISPLAY_H,ops:o}
}

/** The AED sign: green field, white heart crossed by a lightning bolt, a small cross, and "AED". */
export function aedArt():Art{
  const g='#0a8f4f',w='#ffffff',o:Op[]=[rect(0,0,128,76,w,8),rect(3,3,122,70,g,6)]
  // Heart from two circles and a triangle.
  o.push(circle(24,30,11,w),circle(42,30,11,w),poly([14,36,52,36,33,60],w))
  // Lightning bolt across the heart, in the field's green.
  o.push(poly([36,16,26,38,33,38,28,56,42,31,35,31,40,16],g))
  // Small cross, top right of the heart.
  o.push(rect(50,11,10,3,w),rect(53.5,7.5,3,10,w))
  o.push(txt('AED',94,48,28,w,{bold:true,align:'center',max:62}),txt('自動体外式除細動器',94,64,7,w,{align:'center',max:62}))
  return {key:'aed-sign',w:128,h:76,ops:o}
}

/** Paint `art` onto a 2D context (a canvas's, or a recording one in tests). */
export function paint(p:CanvasRenderingContext2D,art:Art){
  const font=(size:number,bold?:boolean)=>`${bold?'bold ':''}${size}px "BIZ UDPGothic","Hiragino Kaku Gothic ProN","Noto Sans JP",sans-serif`
  for(const op of art.ops){
    if(op.k==='rect'){
      p.fillStyle=op.fill;p.beginPath()
      if(op.r&&p.roundRect)p.roundRect(op.x,op.y,op.w,op.h,op.r);else p.rect(op.x,op.y,op.w,op.h)
      p.fill()
    }else if(op.k==='grad'){
      const g=op.vertical?p.createLinearGradient(op.x,op.y,op.x,op.y+op.h):p.createLinearGradient(op.x,op.y,op.x+op.w,op.y)
      if(g?.addColorStop){g.addColorStop(0,op.from);g.addColorStop(1,op.to);p.fillStyle=g}else p.fillStyle=op.from
      p.fillRect(op.x,op.y,op.w,op.h)
    }else if(op.k==='circle'){
      p.beginPath();p.arc(op.x,op.y,op.r,0,Math.PI*2)
      if(op.fill){p.fillStyle=op.fill;p.fill()}
      if(op.stroke){p.strokeStyle=op.stroke;p.lineWidth=op.lw??1;p.stroke()}
    }else if(op.k==='poly'){
      p.beginPath();p.moveTo(op.pts[0],op.pts[1]);for(let i=2;i<op.pts.length;i+=2)p.lineTo(op.pts[i],op.pts[i+1])
      if(op.closed!==false)p.closePath()
      if(op.fill){p.fillStyle=op.fill;p.fill()}
      if(op.stroke){p.strokeStyle=op.stroke;p.lineWidth=op.lw??1;p.lineCap='round';p.lineJoin='round';p.stroke()}
    }else{
      p.font=font(op.size,op.bold);p.fillStyle=op.fill;p.textAlign=op.align??'left';p.textBaseline='alphabetic'
      if(op.max)p.fillText(op.s,op.x,op.y,op.max);else p.fillText(op.s,op.x,op.y)
    }
  }
}
