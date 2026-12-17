/** Topology of publicly signposted pedestrian links. Endpoints denote a SIDE of a named
 * station, not all its platforms. Edges are bidirectional public connections, not surveyed
 * centre lines. They must not teleport between gates, imply 24-hour opening or step-free access. */
type Zone='unpaid-concourse'|'public-passage'|'retail-passage'
export interface PassageNode{label:string;zone:Zone;station?:string}
export const passageNodes:Record<string,PassageNode>={
  'tokyo-marunouchi-central':{label:'東京・丸の内地下中央口外',zone:'unpaid-concourse',station:'東京'},
  'tokyo-marunouchi-metro':{label:'東京・丸ノ内線改札外',zone:'unpaid-concourse',station:'東京'},
  'tokyo-keiyo':{label:'東京・京葉側改札外',zone:'unpaid-concourse',station:'東京'},
  'tokyo-yaesu':{label:'東京・八重洲地下中央口外',zone:'unpaid-concourse',station:'東京'},
  'otemachi-tozai':{label:'大手町・東西線側改札外',zone:'unpaid-concourse',station:'大手町'},
  'nijubashi-7':{label:'二重橋前・7番出口側',zone:'unpaid-concourse',station:'二重橋前'},
  'yurakucho-d5':{label:'有楽町・地下鉄D5側',zone:'unpaid-concourse',station:'有楽町'},
  'yurakucho-unpaid':{label:'有楽町・地下鉄改札外',zone:'unpaid-concourse',station:'有楽町'},
  'hibiya-unpaid':{label:'日比谷・地下鉄改札外',zone:'unpaid-concourse',station:'日比谷'},
  'ginza-unpaid':{label:'銀座・地下鉄改札外',zone:'unpaid-concourse',station:'銀座'},
  'higashi-ginza-unpaid':{label:'東銀座・地下鉄改札外',zone:'unpaid-concourse',station:'東銀座'},
  'toranomon-unpaid':{label:'虎ノ門・銀座線改札外',zone:'unpaid-concourse',station:'虎ノ門'},
  'toranomon-hills-unpaid':{label:'虎ノ門ヒルズ・日比谷線改札外',zone:'unpaid-concourse',station:'虎ノ門ヒルズ'},
  'gyoko':{label:'行幸地下通路',zone:'public-passage'},'oazo':{label:'丸の内オアゾ地下',zone:'retail-passage'},
  'forum-b1':{label:'東京国際フォーラムB1',zone:'public-passage'},'hibiya-arcade':{label:'東京ミッドタウン日比谷地下広場',zone:'public-passage'},
  'ginza6-b2':{label:'GINZA SIX B2連絡通路',zone:'retail-passage'},'yaechika':{label:'八重洲地下街',zone:'retail-passage'},
  'midtown-yaesu':{label:'東京ミッドタウン八重洲地下',zone:'retail-passage'},
}
export const passageSources={
  gallery:'https://tokyo-marunouchi.jp/ja/facilities/225',
  oazo:'https://visit-chiyoda.tokyo/app/spot/detail/323',
  forum:'https://www.t-i-forum.co.jp/contact/faq/',
  hibiya:'https://www.hibiya.tokyo-midtown.com/jp/event-space/',
  ginza6:'https://ginza6.tokyo/access/',
  yaechika:'https://www.yaechika.com/access/',
  midtown:'https://www.yaesu.tokyo-midtown.com/about/facilities',
  toranomon:'https://www.tokyometro.jp/news/images_h/5dd3751942166712a7d85b7fa75bf25f_1.pdf'
} as const
export type PassageEdge=readonly [from:string,to:string,evidence:keyof typeof passageSources]
export const passages:readonly PassageEdge[]=[
  ['tokyo-marunouchi-central','gyoko','gallery'],['gyoko','nijubashi-7','gallery'],
  ['tokyo-marunouchi-metro','oazo','oazo'],['oazo','otemachi-tozai','oazo'],
  ['tokyo-keiyo','forum-b1','forum'],['forum-b1','yurakucho-d5','forum'],
  ['hibiya-unpaid','hibiya-arcade','hibiya'],['hibiya-arcade','yurakucho-unpaid','hibiya'],['hibiya-arcade','ginza-unpaid','hibiya'],
  ['ginza-unpaid','ginza6-b2','ginza6'],['ginza6-b2','higashi-ginza-unpaid','ginza6'],
  ['tokyo-yaesu','yaechika','yaechika'],['yaechika','midtown-yaesu','midtown'],
  ['toranomon-unpaid','toranomon-hills-unpaid','toranomon'],
]
