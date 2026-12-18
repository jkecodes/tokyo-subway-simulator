// Routing IDs only; labels and art stay with the fictional operator identity system.
// A marker is a passenger boarding area, NOT the centroid of an OSM/N02 station group.
export type LineStop = `${string}/${string}`
const at=(line:string,name:string):LineStop=>`${line}/${name}`
const metro='https://www.tokyometro.jp/station/'
const time='https://www.tokyometro.jp/ticket/guide/transfertime/index.html'
const group=(name:string,codes:string,source:string)=>({stops:codes.split(' ').map(c=>at(c,name)),source})
export const sharedAreas=[
  group('表参道','G C Z',metro+'omote-sando/yardmap/index_print.html'),
  group('九段下','T Z S','https://www.tokyometro.jp/news/2020/205726.html'),
  group('銀座','G H M',metro+'ginza/yardmap/index_print.html'),
  group('日比谷','H C',metro+'hibiya/yardmap/index_print.html'),
  group('後楽園','M N',metro+'korakuen/yardmap/index_print.html'),
  group('青山一丁目','G Z',metro+'aoyama-itchome/yardmap/index_print.html'),
  group('中野坂上','M Mb',metro+'nakano-sakaue/yardmap/index_print.html'),
  group('渋谷','DT Z F TQ',metro+'shibuya/yardmap/index_print.html'),
  group('目黒','MG N I',metro+'meguro/yardmap/index_print.html'),
  group('綾瀬','C JL',metro+'ayase/yardmap/index_print.html'),
  group('中野','T JB JC',metro+'nakano/yardmap/index_print.html'),
  group('白金高輪','N I',metro+'shirokane-takanawa/yardmap/index_print.html'),
  group('神田','J JK JC','https://www.jreast.co.jp/estation/stations/538.html'),
  group('東京','J JK JC JE JO JT JU','https://www.jreast.co.jp/estation/stations/1039.html'),
  group('新宿','J JC JB JA JS','https://www.jreast.co.jp/estation/stations/866.html'),
]
// Operator's table distinguishes pairs at the same named station. A dotted public passage
// indicates walking outside the paid area, not a recognised discounted fare transfer.
export type LinkKind='exit-gates'|'public-passage'
export interface TransferEdge {a:LineStop;b:LineStop;kind:LinkKind;source:string}
const links=(a:string,nameA:string,b:string,nameB=nameA,kind:LinkKind='exit-gates',source=time):TransferEdge[]=>
  a.split(' ').flatMap(l=>b.split(' ').map(r=>({a:at(l,nameA),b:at(r,nameB),kind,source})))
export const transferEdges:TransferEdge[]=[
  ...links('G','神田','J JK JC','神田','exit-gates',metro+'kanda/yardmap/index_print.html'),
  ...links('G','上野','H'),...links('G','三越前','Z'),...links('G','上野広小路','H','仲御徒町'),
  ...links('M','大手町','T C Z I'),...links('T','大手町','C Z I'),...links('C','大手町','Z I'),...links('Z','大手町','I'),
  ...links('M','池袋','F Y'),...links('F','池袋','Y'),...links('T','飯田橋','Y N E'),
  ...links('H','日比谷','Y','有楽町'),...links('H','日比谷','I'),...links('Y','有楽町','I','日比谷'),
  ...links('M','淡路町','C','新御茶ノ水'),...links('M','淡路町','S','小川町'),...links('C','新御茶ノ水','S','小川町'),
  ...links('G','渋谷','F'),...links('M','新宿三丁目','F S'),...links('F','新宿三丁目','S'),
  ...links('H A','人形町','Z','水天宮前'),...links('H','人形町','A'),
  ...links('H','築地','Y','新富町'),...links('G','銀座','Y','銀座一丁目'),
  ...links('G','虎ノ門','H','虎ノ門ヒルズ'),...links('G','浅草','A'),...links('G T','日本橋','A'),
  ...links('G','新橋','A'),...links('H','東銀座','A'),...links('Z','神保町','I S'),
  ...links('Y N','市ケ谷','S'),...links('M','中野坂上','E'),...links('G','青山一丁目','E'),
  ...links('H','六本木','E'),...links('N','麻布十番','E'),...links('Y','月島','E'),
  ...links('T','門前仲町','E'),...links('G','上野広小路','E','上野御徒町'),...links('H','仲御徒町','E','上野御徒町'),
  ...links('M','本郷三丁目','E'),...links('M','後楽園','I E','春日'),...links('N Y','飯田橋','E'),
  ...links('M','新宿','E','新宿西口'),...links('Z','清澄白河','E'),...links('Z','住吉','S'),
  ...links('Z','押上','A'),...links('F','東新宿','E'),...links('H','秋葉原','S','岩本町'),
  ...links('M','東京','T','大手町','public-passage','https://visit-chiyoda.tokyo/app/spot/detail/323'),
  ...links('JE','東京','Y','有楽町','public-passage','https://www.t-i-forum.co.jp/contact/faq/'),
  ...links('G','銀座','H','東銀座','public-passage','https://ginza6.tokyo/access/'),
]
