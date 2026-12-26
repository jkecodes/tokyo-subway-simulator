import {evidence as azabudai} from '../azabudai/walk.ts'
// Routing IDs only; labels and art stay with the fictional operator identity system.
// A marker is a passenger boarding area, NOT the centroid of an OSM/N02 station group.
export type LineStop = `${string}/${string}`
const at=(line:string,name:string):LineStop=>`${line}/${name}`
const metro='https://www.tokyometro.jp/station/'
const time='https://www.tokyometro.jp/ticket/guide/transfertime/index.html'
const odakyu='https://www.odakyu.jp/station/',keio='https://www.keio.co.jp/train/station/',keisei='https://www.keisei.co.jp/keisei/tetudou/'
const group=(name:string,codes:string,source:string)=>({stops:codes.split(' ').map(c=>at(c,name)),source})
export const sharedAreas=[
  group('多摩川','TQ MG TM','https://www.tokyu.co.jp/railway/station_map/pdf/ty09-tamagawa_1.pdf'),
  group('和光市','Y F','https://www.tokyometro.jp/news/2012/pdf/metroNews20120327_01.pdf'),
  // The Metro accessibility diagrams show a common paid route at each named station (pp. 48–51).
  // Ikebukuro is deliberately not here; a recognised walk via gates is represented separately.
  ...['地下鉄成増','地下鉄赤塚','平和台','氷川台','小竹向原','千川','要町'].map(n=>
    group(n,'Y F','https://www.tokyometro.jp/safety/barrierfree/pdf/barrierfree.pdf')),
  // Station diagrams, not operator/name/coordinate heuristics. Some interchange names
  // (e.g. Musashi-kosugi and Kamata) deliberately retain separately gated areas below.
  ...[['田園調布','den-en-chofu'],['新丸子','shin-maruko'],['武蔵小杉','musashi-kosugi'],['元住吉','motosumiyoshi']].map(
    ([n,slug])=>group(n,'TQ MG','https://www.tokyu.co.jp/area/'+slug+'/station/')),
  group('日吉','TQ MG SH','https://www.tokyu.co.jp/railway/station_map/pdf/ty13-hiyoshi_1.pdf'),
  group('中目黒','H TQ','https://www.tokyu.co.jp/railway/station_map/pdf/ty03-naka-meguro.pdf'),
  group('大岡山','MG OM','https://www.tokyu.co.jp/railway/station_map/pdf/mg06-ookayama_0.pdf'),
  group('自由が丘','TQ OM','https://www.tokyu.co.jp/railway/station_map/pdf/ty07-jiyugaoka_1.pdf'),
  group('蒲田','IK TM','https://www.tokyu.co.jp/railway/station_map/pdf/ik15-kamata_0.pdf'),
  group('旗の台','OM IK','https://www.tokyu.co.jp/area/hatanodai/station/'),
  group('二子玉川','DT OM','https://www.tokyu.co.jp/company/news/detail/1180.html'),
  group('溝の口','DT OM','https://www.tokyu.co.jp/area/mizonokuchi/station/'),
  group('白金台','N I','https://www.tokyometro.jp/ticket/particularcase/meguro_shiroganetakanawa/index.html'),
  // Conventional JR paid concourses only. Do not include separately gated Shinkansen,
  // private railway or subway platforms, or infer any extra trips from these groupings.
  ...[
    ['大宮','JK JA JS JU JD JP',350],['上野','J JK JJ JU JP',204],
    ['新橋','J JK JO JT',877],['渋谷','J JA JS',808],['池袋','J JA JS',108],
    ['横浜','JK JO JS JT JI',1638],['赤羽','JK JA JS JU JP',34],
    ['品川','J JK JJ JO JT',788],['千葉','JB JW JX JZ JF',989],
  ].map(([n,c,id])=>group(String(n),String(c),'https://www.jreast.co.jp/estation/stations/'+id+'.html')),
  group('秋葉原','J JK JB','https://www.jreast.co.jp/estation/stations/41.html'),
  group('御茶ノ水','JC JB','https://www.jreast.co.jp/press/2023/tokyo/20231017_to02.pdf'),
  group('武蔵小杉','JN JO JS','https://www.jreast.co.jp/press/2017/yokohama/20171206_y01.pdf'),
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
  group('東京','J JK JC JE JO JT JU JJ JP JF','https://www.jreast.co.jp/estation/stations/1039.html'),
  group('新宿','J JC JB JA JS','https://www.jreast.co.jp/estation/stations/866.html'),
  // Private main lines (p61b): each operator diagram opened and read on 2026-12-26.
  // One paid concourse under both the Odawara-line and Chiyoda-line platforms.
  group('代々木上原','C OH',odakyu+'yoyogi_uehara/homeview/'),
  group('新百合ヶ丘','OH OT',odakyu+'shin_yurigaoka/homeview/'),
  group('明大前','KO IN',keio+'station_map/pdf/ko06in08_meidaimae.pdf'),
  // The map's note: the stair at the Hachioji end of platform 3 leads to 京王新線・都営新宿線 platforms 4 and 5.
  group('新宿','KO S',keio+'station_map/pdf/ko01_shinjuku.pdf'),
]
// Operator's table distinguishes pairs at the same named station. A dotted public passage
// indicates walking outside the paid area, not a recognised discounted fare transfer.
export type LinkKind='exit-gates'|'public-passage'|'public-street'
export interface TransferEdge {a:LineStop;b:LineStop;kind:LinkKind;source:string}
const links=(a:string,nameA:string,b:string,nameB=nameA,kind:LinkKind='exit-gates',source=time):TransferEdge[]=>
  a.split(' ').flatMap(l=>b.split(' ').map(r=>({a:at(l,nameA),b:at(r,nameB),kind,source})))
export const transferEdges:TransferEdge[]=[
  ...links('H','神谷町','N','六本木一丁目','public-passage',azabudai.access),
  ...links('G Z','三越前','JF','新日本橋','public-passage','https://mitsui-shopping-park.com/urban/muromachi/'),
  ...links('G','神田','J JK JC','神田','exit-gates',metro+'kanda/yardmap/index_print.html'),
  ...links('JK','蒲田','AP','京急蒲田','public-street','https://keikyufaq.fastcloud.jp/fa/keikyucall/web/knowledge654.html'),
  ...links('TM','蒲田','JK','蒲田','exit-gates','https://www.tokyu.co.jp/railway/station_map/pdf/ik15-kamata_0.pdf'),
  ...links('TQ','武蔵小杉','JN','武蔵小杉','exit-gates','https://www.tokyu.co.jp/railway/station_map/pdf/ty11-musashi-kosugi_0.pdf'),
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
  // JR・日比谷線・つくばエクスプレスの駅はそれぞれ別棟で、乗り換えは改札を出て道路を渡る (ja.wikipedia 南千住駅 駅構造). つくばエクスプレスはこのゲームの路線にない。
  ...links('H','南千住','JJ','南千住','public-street','https://ja.wikipedia.org/wiki/南千住駅'),
  // Private main lines (p61b): each operator page or diagram opened and read on 2026-12-26. A transfer gate between two
  // companies' paid areas (新宿 JR連絡口, 厚木, 分倍河原, 日暮里) is still a gate, so it is an edge and not a shared area.
  // Not linked: 京成津田沼–津田沼 (Keisei: about 20 minutes on foot, "ご注意ください").
  ...links('OH','下北沢','IN','下北沢','exit-gates','https://www.odakyu.jp/news/o5oaa1000001etca-att/o5oaa1000001etch.pdf'),
  ...links('KM','京成高砂','KS','京成高砂','exit-gates',keisei+'accessj/assets/pdf/sta_keisei-takasago.pdf'),
  ...links('OH','新宿','J JA JB JC JS KO S M E','新宿','exit-gates',odakyu+'shinjuku/homeview/'),
  ...links('KO','新宿','J JA JB JC JS M E','新宿','exit-gates',keio+'station_map/pdf/ko01_shinjuku.pdf'),
  ...links('OH','登戸','JN','登戸','exit-gates',odakyu+'noborito/homeview/'),
  ...links('OH','町田','JH','町田','exit-gates',odakyu+'machida/homeview/'),
  ...links('OH','海老名','JG','海老名','exit-gates',odakyu+'ebina/homeview/'),
  ...links('OH','厚木','JG','厚木','exit-gates',odakyu+'atsugi/homeview/'),
  ...links('KO','分倍河原','JN','分倍河原','exit-gates',keio+'station_map/pdf/ko25_bubaigawara.pdf'),
  ...links('KO','下高井戸','SG','下高井戸','exit-gates',keio+'station_map/pdf/ko07_shimo-takaido.pdf'),
  ...links('KS','日暮里','J JK JJ','日暮里','exit-gates',keisei+'stationmap/pdf/jp/103.pdf'),
  ...links('KS','町屋','C','町屋','exit-gates',keisei+'stationmap/pdf/jp/105.pdf'),
  // Airport operator's page: one B1F for the station, then "ご利用の鉄道会社の改札へ" (JR and Keisei each have their own gates).
  ...links('KS','成田空港','JF','成田空港','exit-gates','https://www.narita-airport.jp/ja/access/train/railway-route-1/'),
  ...links('KS','京成上野','G H J JK JJ JU JP','上野','public-street',keisei+'accessj/keisei-ueno.php'),
  ...links('KS','京成八幡','JB S','本八幡','public-street',keisei+'accessj/keisei-yawata.php'),
  ...links('KS','京成船橋','JB JF','船橋','public-street',keisei+'accessj/keisei-funabashi.php'),
  ...links('KO','京王八王子','JC JH JY','八王子','public-street',keio+'station_map/pdf/ko34_keio-hachioji.pdf'),
]
