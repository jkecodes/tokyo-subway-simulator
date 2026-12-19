import {plateTime,type Run} from './dispatch.ts'
import {jpServiceName,serviceEnglish} from '../i18n.ts'
import {font,latin} from '../scene/materials.ts'
import type {Line} from '../lines.ts'
export type BoardLang='ja'|'en'|'zh'
export function boardLang(now:number):BoardLang{return (['ja','en','zh'] as const)[Math.floor(now/5)%3]}
const names:Record<string,string>={'各駅停車':'普通','快速':'快速','特別快速':'特別快速','急行':'急行','特急':'特急','通勤快速':'通勤快速','通勤急行':'通勤急行','エアポート快特':'機場快特','快特':'快特','アクセス特急':'Access 特急','準急':'準急','区間急行':'區間急行','通勤特急':'通勤特急'}
const translations:Record<string,string>={'浅草':'淺草','渋谷':'澀谷','押上':'押上','光が丘':'光丘','都庁前':'都廳前','西馬込':'西馬込','和光市':'和光市','西高島平':'西高島平','本八幡':'本八幡','荻窪':'荻窪','池袋':'池袋','中野':'中野','西船橋':'西船橋','目黒':'目黑','南栗橋':'南栗橋','豊洲':'豐洲','新宿':'新宿','代々木上原':'代代木上原'}
const source={ja:{timetable:'収録時刻表',pattern:'推定ダイヤ',free:'模擬ダイヤ',current:'乗車列車'},en:{timetable:'Timetable',pattern:'Modelled',free:'Free run',current:'In session'},zh:{timetable:'收錄時刻表',pattern:'推估班表',free:'模擬班表',current:'本次列車'}}
export function boardRows(line:Line,runs:Run[],lang:BoardLang){
 return runs.slice(0,2).map(r=>{const dest=line.stops[r.dest],type=jpServiceName(r.type)
 return {id:r.id,time:plateTime(r.dep),type:lang==='en'?serviceEnglish(type):lang==='zh'?(names[type]??type):type,
 dest:lang==='en'?(dest.en||dest.name):lang==='zh'?(translations[dest.name]??dest.name):dest.name,source:source[lang][r.basis]}
 })
}
export function paintBoard(p:CanvasRenderingContext2D,w:number,h:number,line:Line,runs:Run[],lang:BoardLang,now?:number,warn?:'passing'|'terminus'){
  p.save();p.scale(w/1024,h/256);p.fillStyle='#0a141b';p.fillRect(0,0,1024,256);p.textBaseline='middle';p.textAlign='left'
  const en=lang==='en',tx=(s:string,x:number,y:number,size:number,color:string,span:number)=>{
    // Do not horizontally squash station names or leak into the next column.
    // Reduce the font proportionally; reserve an ellipsis for truly exceptional strings.
    const family=en?latin:font
    p.fillStyle=color;p.font='700 '+size+'px '+family
    const width=p.measureText(s).width
    if(width>span)p.font='700 '+Math.max(24,Math.floor(size*span/width))+'px '+family
    if(p.measureText(s).width>span){
      const chars=Array.from(s);while(chars.length&&p.measureText(chars.join('')+'…').width>span)chars.pop()
      s=chars.join('')+'…'
    }
    p.fillText(s,x,y)
  }
  const title=warn==='passing'?(en?'Train passing':lang==='ja'?'列車通過':'列車通過'):warn==='terminus'?(en?'Terminating train':lang==='ja'?'終着電車':'列車終點'):en?'Departures':lang==='ja'?'発車案内':'月台發車'
  tx(title,20,27,34,warn?'#ffb963':'#f9faf8',365)
  tx(en?'Simulation':lang==='ja'?'シミュレーション':'模擬運行',397,27,24,'#a4bac2',206)
  // Header clock shares the dispatcher's service instant. Never consult the browser clock.
  p.fillStyle='#18313c';p.fillRect(620,3,404,48)
  tx(en?'Current time · JST':lang==='ja'?'現在時刻 · JST':'現在時間 · JST',635,27,26,'#a4d3dc',242)
  tx(now===undefined?'--:--':plateTime(now),887,27,38,'#f8f7ef',126)
  for(const [i,r] of boardRows(line,runs,lang).entries()){
    const y=100+i*98;p.fillStyle=i?'#111f29':'#1b2935';p.fillRect(0,y-43,1024,87)
    tx(en?(i?'Then':'Next'):lang==='ja'?(i?'次発':'先発'):(i?'次班':'先發'),16,y,27,'#acbec7',75)
    tx(r.time,111,y,51,'#ffd28a',158);tx(r.type,291,y,43,'#71e8ac',209);tx(r.dest,526,y,49,'#f6f6f0',322);tx(r.source,862,y,24,'#a1bdcb',150)
  }
  if(!runs.length)tx(lang==='ja'?'この方面の発車なし':en?'No departures in this direction':'此方向無發車班次',25,130,42,'#e1d2ab',952)
  p.restore()
}
