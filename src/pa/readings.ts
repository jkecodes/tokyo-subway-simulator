// Readings for the Japanese announcement voice. Browser speech engines guess kanji readings and
// often guess station names wrong (三田 as さんだ, 行き as いき), so the spoken text uses kana for every
// station, line and service name. The on-screen text keeps the kanji.
import {stationKana} from './readings.generated.ts'

/** The game's displayed (fictional) line names; checked by tests/announce-speech.test.mjs. */
export const lineKana:Readonly<Record<string,string>>={
  '青山線':'あおやません','赤坂線':'あかさかせん','恵比寿線':'えびすせん','深川線':'ふかがわせん','代々木線':'よよぎせん',
  '豊洲線':'とよすせん','水天宮線':'すいてんぐうせん','白金線':'しろかねせん','明治通り線':'めいじどおりせん',
  '日本橋線':'にほんばしせん','白山線':'はくさんせん','靖国通り線':'やすくにどおりせん','都心環状線':'としんかんじょうせん',
  '方南町支線':'ほうなんちょうしせん','大環状線':'だいかんじょうせん','田園急行線':'でんえんきゅうこうせん','京湾線':'けいわんせん',
  '武蔵快速線':'むさしかいそくせん','総房緩行線':'そうぼうかんこうせん','北西線':'ほくせいせん','筑波緩行線':'つくばかんこうせん',
  '筑波快速線':'つくばかいそくせん','臨海線':'りんかいせん','外環状線':'そとかんじょうせん','多摩南線':'たまみなみせん',
  '横浜北線':'よこはまきたせん','三浦快速線':'みうらかいそくせん','縦断快速線':'じゅうだんかいそくせん','東海快速線':'とうかいかいそくせん',
  '北関東線':'きたかんとうせん','南西線':'なんせいせん','池辺線':'いけのべせん','多摩支線':'たましせん','路面線':'ろめんせん',
  '子ども山線':'こどもやません','城南線':'じょうなんせん','連絡新線':'れんらくしんせん','横浜本線':'よこはまほんせん',
  '明治通り・横浜直通':'めいじどおり、よこはまちょくつう','水天宮・田園直通':'すいてんぐう、でんえんちょくつう',
  '城南・白金直通':'じょうなん、しろかねちょくつう','城南・白山直通':'じょうなん、はくさんちょくつう',
  '総房・深川直通':'そうぼう、ふかがわちょくつう','代々木・筑波直通':'よよぎ、つくばちょくつう','横浜南線':'よこはまみなみせん',
  '房総本線':'ぼうそうほんせん','奥武蔵線':'おくむさしせん','臨港線':'りんこうせん','相模原線':'さがみはらせん','武蔵西線':'むさしにしせん',
  '川越連絡線':'かわごえれんらくせん','上州線':'じょうしゅうせん','外房急行線':'そとぼうきゅうこうせん','内房急行線':'うちぼうきゅうこうせん',
  '空港線':'くうこうせん','秋留野線':'あきるのせん','井の杜線':'いのもりせん','是政線':'これまさせん','吾嬬線':'あづません',
  '百合丘線':'ゆりがおかせん','柴又線':'しばまたせん','羽田湾岸線':'はねだわんがんせん',
  '西湘本線':'せいしょうほんせん','府中本線':'ふちゅうほんせん','印旛本線':'いんばほんせん'
}
export const serviceKana:Readonly<Record<string,string>>={
  '各駅停車':'かくえきていしゃ','普通':'ふつう','急行':'きゅうこう','特急':'とっきゅう','快速':'かいそく','準急':'じゅんきゅう',
  '通勤快速':'つうきんかいそく','通勤特急':'つうきんとっきゅう','通勤急行':'つうきんきゅうこう','通勤準急':'つうきんじゅんきゅう',
  '座席指定急行':'ざせきしていきゅうこう','座席指定特急':'ざせきしていとっきゅう','快速急行':'かいそくきゅうこう','区間急行':'くかんきゅうこう',
  '区間準急':'くかんじゅんきゅう','快特':'かいとく','空港快特':'くうこうかいとく','空港特急':'くうこうとっきゅう','快速特急':'かいそくとっきゅう',
  '特別快速':'とくべつかいそく','通勤特快':'つうきんとっかい','中央特快':'ちゅうおうとっかい','青梅特快':'おうめとっかい'
}
const all:Record<string,string>={...stationKana,...lineKana,...serviceKana}
export const readingOf=(name:string)=>all[name]

/** The spoken form of a Japanese announcement: the given names in kana, longest first so that
 * 新宿三丁目 is read before 新宿; then fixed phrases whose kanji the voice misreads. */
export function spokenJa(text:string,names:readonly string[]){
  let out=text
  for(const n of [...new Set(names)].filter(n=>n&&all[n]).sort((a,b)=>b.length-a.length))out=out.split(n).join(all[n])
  return out.replaceAll('行きです','ゆきです').replaceAll('お乗り換え','おのりかえ').replaceAll('側のドア','がわのドア')
}
