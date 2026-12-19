import {privateRail,privateCodes,stockRoute} from './private-rail/catalog.ts'
/** Display identities only. Never use these strings as routing or feed keys. */
// The shared build always renders fictional names, regardless of the URL or saved preferences.
// Source names below only translate live messages. Feed identifiers remain unchanged.
type Label = { name:string; en:string; operator:string; operatorEn:string; short:string }
const real = new Map<string, Label>(), fictional = new Map<string, Label>()
/** Operator of each route code. Tokyo Metro is the default. */
import { baseCode } from './through.ts'
export const jrCodes = ['J','JK','JC','JB','JA','JL','JJ','JE','JM','JN','JH','JO','JS','JT','JU','JI','JW','JV','JQ','JG','JY','JD','JP','JX','JZ','JF','JR']
export const tokyuCodes = ['TQ','DT','OM','IK','TM','SG','KD','MG','SH']
export const toeiCodes = ['A','I','S','E']
const routes = [
  ['G','銀座線','Ginza Line','AY','青山線','Aoyama Line'],
  ['M','丸ノ内線','Marunouchi Line','AK','赤坂線','Akasaka Line'],
  ['Mb','丸ノ内線','Marunouchi Branch Line','HN','方南町支線','Honancho Branch'],
  ['H','日比谷線','Hibiya Line','EB','恵比寿線','Ebisu Line'],
  ['T','東西線','Tozai Line','FK','深川線','Fukagawa Line'],
  ['C','千代田線','Chiyoda Line','YY','代々木線','Yoyogi Line'],
  ['Y','有楽町線','Yurakucho Line','TY','豊洲線','Toyosu Line'],
  ['Z','半蔵門線','Hanzomon Line','ST','水天宮線','Suitengu Line'],
  ['N','南北線','Namboku Line','SK','白金線','Shirokane Line'],
  ['F','副都心線','Fukutoshin Line','MJ','明治通り線','Meiji-dori Line'],
  ['A','浅草線','Asakusa Line','NH','日本橋線','Nihombashi Line'],
  ['I','三田線','Mita Line','HK','白山線','Hakusan Line'],
  ['S','新宿線','Shinjuku Line','YS','靖国通り線','Yasukuni-dori Line'],
  ['E','大江戸線','Oedo Line','TK','都心環状線','Toshin Loop Line'],
  ['J','山手線','Yamanote Line','GL','大環状線','Grand Loop Line'],
  ['JK','京浜東北線','Keihin-Tohoku Line','KW','京湾線','Keiwan Line'],
  ['JC','中央線快速','Chuo Line Rapid','MR','武蔵快速線','Musashi Rapid Line'],
  ['JB','中央・総武線各駅停車','Chuo-Sobu Line Local','SO','総房緩行線','Sobo Local Line'],
  ['JA','埼京線','Saikyo Line','HS','北西線','Hokusei Line'],
  ['JL','常磐線各駅停車','Joban Line Local','TL','筑波緩行線','Tsukuba Local Line'],
  ['JJ','常磐線快速','Joban Line Rapid','TR','筑波快速線','Tsukuba Rapid Line'],
  ['JE','京葉線','Keiyo Line','RK','臨海線','Rinkai Line'],
  ['JM','武蔵野線','Musashino Line','OL','外環状線','Outer Loop Line'],
  ['JN','南武線','Nambu Line','TN','多摩南線','Tama-minami Line'],
  ['JH','横浜線','Yokohama Line','YK','横浜北線','Yokohama-kita Line'],
  ['JO','横須賀線','Yokosuka Line','MU','三浦快速線','Miura Rapid Line'],
  ['JS','湘南新宿ライン','Shonan-Shinjuku Line','JD','縦断快速線','Judan Rapid Line'],
  ['JT','東海道線','Tokaido Line','KT','東海快速線','Tokai Rapid Line'],
  ['JU','宇都宮線','Utsunomiya Line','KK','北関東線','Kita-Kanto Line'],
  ['JI','根岸線','Negishi Line','YN','横浜南線','Yokohama-minami Line'],
  ['JW','総武本線線','Sobu Main Line','BM','房総本線','Boso Main Line'],
  ['JV','青梅線','Ome Line','OK','奥武蔵線','Okumusashi Line'],
  ['JQ','鶴見線','Tsurumi Line','RO','臨港線','Rinko Line'],
  ['JG','相模線','Sagami Line','SA','相模原線','Sagami-hara Line'],
  ['JY','八高線','Hachiko Line','WN','武蔵西線','Musashi-nishi Line'],
  ['JD','川越線','Kawagoe Line','KL','川越連絡線','Kawagoe Link'],
  ['JP','高崎線','Takasaki Line','ZK','上州線','Joshu Line'],
  ['JX','外房線','Sotobo Line','SB','外房急行線','Sotobo Express Line'],
  ['JZ','内房線','Uchibo Line','UB','内房急行線','Uchibo Express Line'],
  ['JF','成田線','Narita Line','KG','空港線','Kuko Line'],
  ['JR','五日市線','Itsukaichi Line','IT','秋留野線','Akirano Line'],
  ['TQ','東急東横線','Tokyu Toyoko Line','YM','横浜本線','Yokohama Main Line'],
  ['DT','東急田園都市線','Tokyu Den-en-toshi Line','DN','田園急行線','Denen Express Line'],
  ['OM','東急大井町線','Tokyu Oimachi Line','NS','南西線','Nansei Line'],
  ['IK','東急池上線','Tokyu Ikegami Line','IB','池辺線','Ikebe Line'],
  ['TM','東急多摩川線','Tokyu Tamagawa Line','TJ','多摩支線','Tama Branch Line'],
  ['SG','東急世田谷線','Tokyu Setagaya Line','RM','路面線','Romen Line'],
  ['KD','こどもの国線','Kodomonokuni Line','KY','子ども山線','Kodomo-yama Line'],
  ['MG','東急目黒線','Tokyu Meguro Line','SN','城南線','Jonan Line'],
  ['SH','東急新横浜線','Tokyu Shin-yokohama Line','RN','連絡新線','Renraku Shin Line'],
  ['FT','副都心線・東横線直通','Fukutoshin-Toyoko Through Service','MT','明治通り・横浜直通','Meiji-dori-Yokohama Through'],
  ['ZD','田園都市線・半蔵門線直通','Den-en-toshi-Hanzomon Through Service','SD','水天宮・田園直通','Suitengu-Denen Through'],
  ['NM','目黒線・南北線直通','Meguro-Namboku Through Service','SM','城南・白金直通','Jonan-Shirokane Through'],
  ['IM','目黒線・三田線直通','Meguro-Mita Through Service','HM','城南・白山直通','Jonan-Hakusan Through'],
  ['TB','中央・総武線・東西線直通','Chuo-Sobu-Tozai Through Service','FS','総房・深川直通','Sobo-Fukagawa Through'],
  ['CJ','千代田線・常磐線直通','Chiyoda-Joban Through Service','YL','代々木・筑波直通','Yoyogi-Tsukuba Through'],
]
for (const [code, name, en, short, photoName, photoEn] of routes) {
  const base = baseCode(code), city = toeiCodes.includes(base), jr = jrCodes.includes(base), tokyu = tokyuCodes.includes(base)
  real.set(code, { name, en, operator:jr ? '東日本旅客鉄道' : tokyu ? '東急電鉄' : city ? '都営地下鉄' : '東京メトロ',
    operatorEn:jr ? 'East Japan Railway Company' : tokyu ? 'Tokyu Corporation' : city ? 'Toei Subway' : 'Tokyo Metro', short:code })
  fictional.set(code, { name:photoName, en:photoEn, operator:jr ? '関東旅客鉄道' : tokyu ? '城西急行電鉄' : city ? '武蔵都市交通' : '都心高速鉄道',
    operatorEn:jr ? 'Kanto Passenger Railway' : tokyu ? 'Josei Express Railway' : city ? 'Musashi City Transit' : 'Toshin Rapid Railway', short })
}

for(const code of privateCodes){
  const p=privateRail[code], [short,name,en]=p.display
  real.set(code,{name:p.actual[0],en:p.actual[1],operator:p.company[0],operatorEn:p.company[1],short:code})
  fictional.set(code,{name,en,short,operator:p.brand[0],operatorEn:p.brand[1]})
}
const codePattern = new RegExp('(?<![A-Za-z0-9_])(?:' + [...real.keys()].sort((a, b) => b.length - a.length).join('|') + ')-?\\d{2}(?![A-Za-z0-9_])', 'g')
const routeKey = (code:string) => stockRoute[code]??code.replace(/-?\d{2}$/, '')
export function displayLine(code:string):Label {
  return fictional.get(routeKey(code)) ??
    { name:code, en:code, operator:'', operatorEn:'', short:code }
}
// Routes with no official station numbering: [first, last] unnumbered sequence per route.
// Internal ids keep their digits; only what is shown must not carry a number.
const unnumbered:Record<string,readonly [number,number]> = {
  JX:[1,99], JZ:[1,99], JY:[1,99], JU:[8,99], JP:[8,99], JW:[7,99], JE:[18,18],
}
export function hasStationNumber(code:string) {
  const range=unnumbered[routeKey(code)], n=code.match(/(\d{2})$/)?.[1]
  return !!n && !(range && +n>=range[0] && +n<=range[1])
}
export function displayCode(code:string) {
  const key = routeKey(code)
  const label = fictional.get(key)
  if (!hasStationNumber(code)) return label ? label.short : key
  return label ? label.short + code.slice(key.length) : code
}

// Operate on rendered notices, never on source records, stop names, licences
// or the credits page. Preserve vehicle numbers and ordinary place names.
export function displayText(text:string) {
  const a = fictional.get('G')!, b = fictional.get('A')!
  let converted = text
    .replace(/東京地下鉄株式会社|東京メトロ|東京地下鉄/g, a.operator)
    .replace(/東京都交通局|都営地下鉄|都営交通|都営/g, b.operator)
    .replace(/Tokyo Metro/gi, a.operatorEn).replace(/Toei(?: Subway)?/gi, b.operatorEn)
    .replace(/丸の内線/g, '丸ノ内線')
    .replace(/Fライナー|Ｆライナー/g, '直通急行').replace(/S-TRAIN|Ｓトレイン/g, '座席指定急行')
    .replace(/THライナー|ＴＨライナー|特急ロマンスカー/g, '座席指定特急')
    .replace(/アクセス特急/g, '空港特急').replace(/エアポート快特/g, '空港快特')
  for (const [code, actual] of real) {
    const alias = fictional.get(code)!
    if (code !== 'Mb') converted = converted.replaceAll(actual.name, alias.name)
    converted = converted.replaceAll(actual.en, alias.en)
  }
  return converted.replace(codePattern, displayCode)
}

// Original fictional wayfinding system. Geometry is shared by SVG and Canvas.
// Route/feed IDs (including through services) are never inferred from the artwork.
type Family = {
  ink: string; plate: string; crest: string; emblem: string; type: 'sans' | 'condensed';
}
const families = {
  // Two tunnel mouths: one rising over the other, with an open track between them.
  portal: {
    ink:'#075e64', type:'sans',
    plate:'M3 91V43C3 17 23 3 50 3S97 17 97 43V91Q97 97 91 97H9Q3 97 3 91Z',
    crest:'M25 27Q30 10 48 10Q59 10 65 17L59 21Q55 17 48 17Q37 17 33 27Z M43 27Q46 17 58 17Q70 17 76 27H67Q64 23 58 23Q54 23 52 27Z',
    emblem:'M12 62C12 37 25 21 45 21C55 21 64 25 70 32L62 42C58 36 52 32 45 32C31 32 24 46 24 62V75H12Z M34 75V60C34 44 44 34 60 34C76 34 88 46 88 65V75H76V65C76 53 70 46 60 46C50 46 46 52 46 61V75Z',
  },
  // A stepped civic skyline held together by one continuous bridge deck.
  terrace: {
    ink:'#424675', type:'sans',
    plate:'M3 15H24V5H76V15H97V88L87 97H13L3 88Z',
    crest:'M22 26V18H34V12H46V7H54V12H66V18H78V26H68V22H58V17H42V22H32V26Z',
    emblem:'M12 47H26V34H39V20H61V34H74V47H88V72H76V58H66V47H54V33H46V47H34V58H24V72H12Z M31 66H69V76H31Z',
  },
  // Two track ribbons leave a common trunk and fan out like a junction.
  junction: {
    ink:'#393450', type:'condensed',
    plate:'M17 3H98L90 76L71 97H3L11 22Z',
    crest:'M22 25L41 8H53L33 25Z M42 25L62 8H76L56 25Z M60 25L72 15H83L72 25Z',
    emblem:'M10 76L53 26H70L27 76Z M37 76L76 31H90L59 68L51 76Z M13 52L34 27H47L26 52Z',
  },
  // Two offset swells follow the river valley; a long, low tail sets direction.
  current: {
    ink:'#8a3b34', type:'sans',
    plate:'M3 29Q3 12 21 8L87 3Q97 3 97 14V71Q97 91 77 94L15 97Q3 97 3 85Z',
    crest:'M20 23Q31 9 48 14Q63 19 78 8Q70 26 50 21Q35 16 28 25Z M46 26Q61 29 77 18Q69 31 54 31Z',
    emblem:'M10 52C23 27 40 24 57 33C69 39 77 36 89 24C82 45 69 52 52 44C35 37 24 43 16 57Z M12 68C28 49 41 47 55 53C68 59 79 54 91 42C83 66 68 74 50 65C37 59 24 67 17 75Z',
  },
} as const satisfies Record<string, Family>
export type BrandFamily = keyof typeof families
const familyByOperator:Record<string,BrandFamily> = {
  '都心高速鉄道':'portal', '武蔵都市交通':'terrace', '関東旅客鉄道':'junction', '城西急行電鉄':'current',
}
export const brandFamily = (code:string):BrandFamily => familyByOperator[displayLine(code).operator] ?? 'portal'
const fonts = { sans:'"Inter Variable",Arial,sans-serif', condensed:'"Barlow Condensed","Arial Narrow",Arial,sans-serif' }
const safeColor = (color:string) => /^#[0-9a-f]{6}$/i.test(color) ? color : '#526477'
const xml = (s:string) => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&apos;")

function luminance(hex:string) {
  const channels = [1,3,5].map(i=>{
    const s=parseInt(hex.slice(i,i+2),16)/255
    return s<=.04045 ? s/12.92 : ((s+.055)/1.055)**2.4
  })
  return .2126*channels[0]+.7152*channels[1]+.0722*channels[2]
}
function markPalette(color:string, led:boolean) {
  const line=safeColor(color), L=luminance(line)
  // Pure black/white guarantees >=4.58:1 even for the worst midtone.
  const ink = (L+.05)/.05 >= 1.05/(L+.05) ? '#000000' : '#ffffff'
  return led ? {ground:'#090f15',ink:'#ffffff',crest:line,edge:line} :
    {ground:line,ink,crest:ink,edge:ink}
}

type Lettering={ text:string; baseline:number; size:number; weight:number; width:number }
// Sizes and alphabetic baselines are in a 100-unit badge. Line colors stay unchanged;
// the operator motif occupies the crown, separate from the high-contrast code.
function letters(code:string, family:BrandFamily):Lettering[] {
  const label=displayLine(routeKey(code)).short, number=hasStationNumber(code)?code.match(/\d{2}$/)?.[0]:undefined
  const condensed=families[family].type==='condensed'
  const weight=condensed?600:800
  return number ? [
    {text:label,baseline:57,size:condensed?34:31,weight,width:78},
    {text:number,baseline:88,size:condensed?39:37,weight,width:78},
  ] : [{text:label,baseline:77,size:condensed?55:47,weight,width:83}]
}

const pathCache = new Map<string,Path2D>()
function path(d:string) {
  let p=pathCache.get(d)
  if(!p){p=new Path2D(d);pathCache.set(d,p)}
  return p
}

/** Pass the original route or station ID, not its display alias. Center and radius
 *  are in the caller's current logical pixels. Works inside an existing atlas transform. */
export function drawMark(c:CanvasRenderingContext2D, code:string, x:number, y:number,
  r:number, color:string, led=false) {
  if(!(r>0))return
  const key=brandFamily(code), f=families[key], pal=markPalette(color,led), scale=r/50
  c.save()
  c.translate(x-r,y-r)
  c.save();c.scale(scale,scale)
  c.fillStyle=pal.ground;c.fill(path(f.plate))
  c.strokeStyle=pal.edge;c.lineWidth=led?3:1.3;c.stroke(path(f.plate))
  const p=privateRail[routeKey(code)]
  c.fillStyle=pal.crest
  if(p){c.save();c.translate(29,-1);c.scale(.42,.42);c.fill(path(p.emblem));c.restore()}else c.fill(path(f.crest))
  c.restore()
  // Font hinting/rasterisation must see real pixel sizes, NOT a <1px font
  // enlarged by a later CTM; otherwise AK19/GL05 can lose an entire column.
  c.fillStyle=pal.ink;c.textAlign='center';c.textBaseline='alphabetic'
  for (const row of letters(code,key)) {
    c.font=row.weight+' '+(row.size*scale)+'px '+fonts[f.type]
    c.fillText(row.text,50*scale,row.baseline*scale,row.width*scale)
  }
  c.restore()
}

/** Decorative SVG; the HTML caller supplies the full accessible station/route label. */
export function markSvg(code:string,color:string) {
  const key=brandFamily(code), f=families[key], pal=markPalette(color,false)
  const p=privateRail[routeKey(code)]
  const rows=letters(code,key).map(row=>`<text x="50" y="${row.baseline}" fill="${pal.ink}" font-family="${xml(fonts[f.type])}" font-weight="${row.weight}" font-size="${row.size}" text-anchor="middle" letter-spacing="0">${xml(row.text)}</text>`).join('')
  return `<svg class="wayfinding-mark" aria-hidden="true" viewBox="0 0 100 100"><path d="${f.plate}" fill="${pal.ground}" stroke="${pal.edge}" stroke-width="1.3"/><path d="${p?.emblem??f.crest}" ${p?'transform="translate(29,-1) scale(.42)"':''} fill="${pal.crest}"/>${rows}</svg>`
}

const tile = 'M20 2H80Q98 2 98 20V80Q98 98 80 98H20Q2 98 2 80V20Q2 2 20 2Z'
export function operatorSvg(code:string) {
  const p=privateRail[routeKey(code)], f=p?{ink:p.color,emblem:p.emblem}:families[brandFamily(code)]
  return `<svg class="operator-symbol" aria-hidden="true" width="18" height="18" viewBox="0 0 100 100"><path d="${tile}" fill="${f.ink}" stroke="#ffffff80" stroke-width="3"/><path d="${f.emblem}" fill="white"/></svg>`
}
export function drawOperator(c:CanvasRenderingContext2D,code:string,x:number,y:number,halfSize:number) {
  const p=privateRail[routeKey(code)], f=p?{ink:p.color,emblem:p.emblem}:families[brandFamily(code)]
  c.save();c.translate(x-halfSize,y-halfSize);c.scale(halfSize/50,halfSize/50)
  c.fillStyle=f.ink;c.fill(path(tile));c.lineWidth=3;c.strokeStyle='#ffffff80';c.stroke(path(tile))
  c.fillStyle='#fff';c.fill(path(f.emblem));c.restore()
}
