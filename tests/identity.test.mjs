import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { baseCode } from '../src/through.ts'
import { branches, home, networkFrom, optionsAt, routeName } from '../src/lines.ts'
import { displayCode, displayLine, hasStationNumber, displayText, jrCodes, tokyuCodes } from '../src/identity.ts'
import { badge } from '../src/ui.ts'
import { lineList, stationRows, trainRows } from '../src/dialogs.ts'

const labels = {
  IN:['IH','井の杜線'],SW:['KR','是政線'],KA:['AZ','吾嬬線'],OT:['YR','百合丘線'],KM:['SY','柴又線'],AP:['HB','羽田湾岸線'],OH:['SE','西湘本線'],KO:['FU','府中本線'],KS:['IA','印旛本線'],
  G:['AY','青山線'], M:['AK','赤坂線'], Mb:['HN','方南町支線'], H:['EB','恵比寿線'],
  T:['FK','深川線'], C:['YY','代々木線'], Y:['TY','豊洲線'], Z:['ST','水天宮線'],
  N:['SK','白金線'], F:['MJ','明治通り線'], A:['NH','日本橋線'], I:['HK','白山線'],
  S:['YS','靖国通り線'], E:['TK','都心環状線'], J:['GL','大環状線'],
JK:['KW','京湾線'], JC:['MR','武蔵快速線'], JB:['SO','総房緩行線'], JA:['HS','北西線'], JL:['TL','筑波緩行線'], JJ:['TR','筑波快速線'], JE:['RK','臨海線'], JM:['OL','外環状線'], JN:['TN','多摩南線'], JH:['YK','横浜北線'], JO:['MU','三浦快速線'], JS:['JD','縦断快速線'], JT:['KT','東海快速線'], JU:['KK','北関東線'], TQ:['YM','横浜本線'], DT:['DN','田園急行線'], OM:['NS','南西線'], IK:['IB','池辺線'], TM:['TJ','多摩支線'], SG:['RM','路面線'], KD:['KY','子ども山線'], MG:['SN','城南線'], SH:['RN','連絡新線'],
  JI:['YN','横浜南線'], JW:['BM','房総本線'], JV:['OK','奥武蔵線'], JQ:['RO','臨港線'], JG:['SA','相模原線'], JY:['WN','武蔵西線'], JD:['KL','川越連絡線'], JP:['ZK','上州線'], JX:['SB','外房急行線'], JZ:['UB','内房急行線'], JF:['KG','空港線'],
  JR:['IT','秋留野線'],
  FT:['MT','明治通り・横浜直通'], ZD:['SD','水天宮・田園直通'], NM:['SM','城南・白金直通'], IM:['HM','城南・白山直通'], TB:['FS','総房・深川直通'], CJ:['YL','代々木・筑波直通'],
}
const net = networkFrom(JSON.parse(readFileSync(new URL('../public/data/rail.json',import.meta.url))))
const before = JSON.stringify(net)

test('the hosted build has no real-name switch or URL override', async () => {
  const api = await import('../src/identity.ts')
  assert.equal('setPhotoMode' in api, false)
  assert.equal('photoMode' in api, false)
  const source = ['identity.ts','dialogs.ts','main.ts','ui.ts'].map(path => readFileSync(new URL('../src/'+path,import.meta.url),'utf8')).join('\n')
  assert.doesNotMatch(source, /ts:photo:v1|photo-toggle|normal-toggle|setPhotoMode|data-do="photo"|通常表示|撮影用表示/)
  assert.equal(displayCode('Mb04'),'HN04')
  assert.equal(routeName(net.Mb),'方南町支線')
  assert.equal(net.G.name,'銀座線')
  assert.equal(net.G.operator,'東京メトロ')
  assert.equal(net.I.operator,'都営地下鉄')
  assert.equal(net.J.operator,'東日本旅客鉄道')
  assert.equal(displayLine('J01').operator,'関東旅客鉄道')
})

test('fictional presentation preserves station names, track order and feed keys', () => {
  assert.equal(new Set(branches.map(displayCode)).size,65)
  for (const code of branches) {
    const line = net[code], [symbol, name] = labels[code]
    assert.equal(displayCode(code), symbol)
    assert.equal(displayLine(code).name, name)
    assert.equal(routeName(line), name)
    const base = baseCode(code)
    assert.equal(displayLine(code).operator, ({IN:'桜丘電鉄',SW:'武蔵野丘陵鉄道',KA:'隅東鉄道',OT:'丘の手急行',KM:'葛東電鉄',AP:'湾南急行',OH:'丘の手急行',KO:'桜丘電鉄',KS:'葛東電鉄'})[code] ?? (jrCodes.includes(base) ? '関東旅客鉄道' : tokyuCodes.includes(base) ? '城西急行電鉄' : 'AISE'.includes(base) ? '武蔵都市交通' : '都心高速鉄道'))
    assert.equal(home(line).line.code, code)
    assert.ok(badge(line).includes('>'+symbol+'<'))
    for (const stop of line.stops) {
      const key = stop.code.slice(0,-2)
      if (hasStationNumber(stop.code)) assert.equal(displayCode(stop.code), labels[key][0]+stop.code.slice(-2))
      assert.equal(displayLine(stop.code).name, labels[key][1])
    }
  }
  assert.equal(displayCode(net.Mb.stops.at(-1).code), 'AK06')
  assert.equal(displayCode('E28'), 'TK28')
  assert.equal(displayCode('G-09'), 'AY-09')
  assert.equal(displayCode('AY09'), 'AY09')
  assert.deepEqual(optionsAt(net,'銀座').map(p => p.line.code),['G','M','H'])
  assert.equal(optionsAt(net,'都庁前').filter(p => p.line.code==='E').length,2)
  assert.equal(JSON.stringify(net),before)
})

test('alerts, transfers and services use aliases, untouched credits stay available', () => {
  const text = '東京メトロ銀座線 G09 銀座・都営浅草線 A11 東銀座、Ginza Line'
  assert.equal(displayText(text),'都心高速鉄道青山線 AY09 銀座・武蔵都市交通日本橋線 NH11 東銀座、Aoyama Line')
  assert.equal(displayText('列車 810T・E123・1000系・10-300形'),'列車 810T・E123・1000系・10-300形')
  assert.equal(displayText('Fライナー・THライナー・S-TRAIN'),'直通急行・座席指定特急・座席指定急行')
  const all = lineList(net)
  for (const code of branches) {
    if (code!=='Mb') assert.ok(!all.includes(net[code].name))
    assert.ok(all.includes(labels[code][1]))
    assert.ok(all.includes('data-line="'+code+'"'))
  }
  const station = stationRows(net,'G',[8])
  assert.ok(station.includes('>AK<') && station.includes('>EB<') && station.includes('AY09'))
  const vehicle = { id:'live-A-810T', line:'A', number:'810T', type:'アクセス特急', basis:'live',
    destination:'成田空港', from:8,to:9,destinationIndex:19,delay:180 }
  const html = trainRows(net,[vehicle])
  assert.match(html,/空港特急/)
  assert.match(html,/data-vehicle="live-A-810T"/)
  assert.match(html,/成田空港/)
  assert.equal(vehicle.type,'アクセス特急')
})
