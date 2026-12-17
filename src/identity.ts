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
export function displayCode(code:string) {
  const key = routeKey(code)
  const label = fictional.get(key)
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

const font = '"Inter Variable","Helvetica Neue",Arial,sans-serif'
const dark = '#0b1521'
function markInk(color:string) {
  const rgb = /^#([0-9a-f]{6})$/i.exec(color)
  if (!rgb) return dark
  const value = parseInt(rgb[1],16)
  const luma = .213 * (value >> 16) + .715 * (value >> 8 & 255) + .072 * (value & 255)
  return luma < 103 ? '#fff' : dark
}

/** Each operator draws its line marks in its own shape. A new operator only needs an entry here. */
export type MarkShape = 'round' | 'square' | 'hex' | 'diamond'
const markShapes: Record<string, MarkShape> = { '都心高速鉄道':'round', '武蔵都市交通':'square', '関東旅客鉄道':'hex', '城西急行電鉄':'diamond' }
export const markShape = (code:string):MarkShape => markShapes[displayLine(code).operator] ?? 'square'

export function drawMark(c:CanvasRenderingContext2D, code:string, x:number, y:number,
  r:number, color:string, led = false) {
  const short = displayLine(code).short, number = code.match(/\d{2}$/)?.[0]
  const round = markShape(code) === 'round'
  c.save()
  c.translate(x,y)
  c.scale(r,r)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.beginPath()
  if (round) c.arc(0,0,1,0,Math.PI * 2)
  else if (markShape(code) === 'diamond') { c.moveTo(0,-1.12); c.lineTo(1.12,0); c.lineTo(0,1.12); c.lineTo(-1.12,0); c.closePath() }
  else if (markShape(code) === 'hex') { c.moveTo(-.5,-1); c.lineTo(.5,-1); c.lineTo(1,0); c.lineTo(.5,1); c.lineTo(-.5,1); c.lineTo(-1,0); c.closePath() }
  else c.roundRect(-1,-1,2,2,.365)
  c.fillStyle = led ? '#090f15' : color
  c.fill()
  if (led) {
    c.lineWidth = .09
    c.strokeStyle = color
    c.stroke()
  }
  const ink = led ? '#f8fafc' : markInk(color)
  c.fillStyle = led ? color : ink
  c.beginPath()
  // The interrupted baseline stays inside the circle, so it is shorter on round marks.
  const k = round ? .78 : 1
  c.moveTo(-.705*k,.63); c.lineTo(.21*k,.63); c.lineTo(.11*k,.772); c.lineTo(-.705*k,.772)
  c.closePath()
  c.moveTo(.345*k,.63); c.lineTo(.705*k,.63); c.lineTo(.705*k,.772); c.lineTo(.245*k,.772)
  c.closePath(); c.fill()
  c.fillStyle = ink
  if (number) {
    c.font = '800 .55px ' + font
    c.fillText(short,0,-.455,1.24)
    c.font = '850 .77px ' + font
    c.fillText(number,0,.188,1.31)
  } else {
    c.font = '850 .945px ' + font
    c.fillText(short,0,-.06,1.62)
  }
  c.restore()
}

// Independent insignia for the two fictional operators. Points use a 100-unit
// drawing grid so the SVG used on the map and the printed canvas signs agree.
const toshin = {
  color:'#006c68',
  paths:['M20 23H89L82 36H60L38 78H24L46 36H13Z', 'M66 42H79L60 78H47Z'],
}
const musashi = {
  color:'#384395',
  paths:['M9 73L35 24H47L61 51L54 64L41 39L24 73Z', 'M38 73L64 24H74L92 73H78L68 42L52 73Z'],
}
const kanto = {
  color:'#7a2f8f',
  paths:['M50 14L84 33V67L50 86L16 67V33Z M50 30L30 41V59L50 70L70 59V41Z'],
}
const josei = {
  color:'#b5541a',
  paths:['M50 12L88 50L50 88L12 50Z M50 30L30 50L50 70L70 50Z'],
}
const symbol = (code:string) => {
  const p=privateRail[routeKey(code)]
  if(p)return {color:p.color,paths:[p.emblem]}
  const operator = fictional.get(routeKey(code))?.operator
  return operator === '武蔵都市交通' ? musashi : operator === '関東旅客鉄道' ? kanto : operator === '城西急行電鉄' ? josei : toshin
}
export function operatorSvg(code:string) {
  const {color,paths} = symbol(code)
  return `<svg class="operator-symbol" aria-hidden="true" width="18" height="18" viewBox="0 0 100 100"><rect x="2" y="2" width="96" height="96" rx="20" fill="${color}" stroke="#ffffff80" stroke-width="3"/>${paths.map(path=>`<path d="${path}" fill="white"/>`).join('')}</svg>`
}
export function drawOperator(c:CanvasRenderingContext2D, code:string, x:number, y:number, halfSize:number) {
  const {color,paths} = symbol(code)
  c.save()
  c.translate(x-halfSize, y-halfSize)
  c.scale(halfSize/50,halfSize/50)
  c.beginPath(); c.roundRect(2,2,96,96,20)
  c.fillStyle = color; c.fill()
  c.lineWidth = 3; c.strokeStyle = '#ffffffbc'; c.stroke()
  c.fillStyle = '#fff'
  for (const path of paths) c.fill(new Path2D(path))
  c.restore()
}
