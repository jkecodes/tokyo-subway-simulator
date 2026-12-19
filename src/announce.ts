// Original passenger information sentences; no railway recordings or melodies.
export type AnnounceKind = 'depart'|'approach'|'terminus'|'boundary'
export type Names={ja:string;en:string}
export interface AnnounceInfo {
  lineJa:string;lineEn:string;nextJa:string;nextEn:string;destJa:string;destEn:string
  side:-1|1|undefined;last:boolean;skipped?:number;service?:Names;transfers?:Names[];through?:Names
}
import {spokenJa} from './pa/readings.ts'
/** text: what is shown. say: what the voice reads, when it differs (Japanese names in kana). */
export interface Line {lang:'ja-JP'|'en-US'|'zh-TW';text:string;say?:string}
const zhType:Record<string,string>={'各駅停車':'各站停車','普通':'普通','急行':'急行','特急':'特急','快速':'快速','準急':'準急','通勤快速':'通勤快速','通勤特急':'通勤特急','通勤急行':'通勤急行','座席指定急行':'對號座急行','座席指定特急':'對號座特急'}
export function announcementText(kind:AnnounceKind,i:AnnounceInfo):Line[]{
  let ja:string,en:string,tw:string
  const svc=i.service,side=i.side
  switch(kind){
    case 'depart':
      ja=`この電車は、${i.lineJa}、${svc?svc.ja+'、':''}${i.destJa}行きです。次は、${i.nextJa}、${i.nextJa}です。`
      en=`This is the ${i.lineEn}${svc?' '+svc.en:''} train for ${i.destEn}. The next station is ${i.nextEn}.`
      tw=`本車為${i.lineJa}${svc?'的'+(zhType[svc.ja]??svc.ja)+'列車':'列車'}，開往${i.destJa}。下一站是${i.nextJa}。`
      if(i.skipped){const n=i.skipped;ja+=`途中の${n}駅には停車しません。`;en+=` We will pass ${n} ${n===1?'station':'stations'} without stopping.`;tw+=`途中通過${n}站，不停靠。`}
      break
    case 'approach':
      ja=`まもなく、${i.nextJa}、${i.nextJa}です。`;en=`We will soon be arriving at ${i.nextEn}.`;tw=`即將抵達${i.nextJa}。`
      if(side===-1||side===1){ja+=(side===1?'右':'左')+'側のドアが開きます。';en+=` The doors on the ${side===1?'right':'left'} side will open.`;tw+=`車門將在${side===1?'右':'左'}側開啟。`}
      break
    case 'terminus':
      ja=`ご乗車ありがとうございました。${i.nextJa}、終点です。`;en=`Thank you for riding. This is ${i.nextEn}, the last stop.`;tw=`終點站${i.nextJa}到了，感謝搭乘。`;break
    case 'boundary':
      ja=`ゲーム内の運転区間は、${i.nextJa}までです。`;en=`This simulation ends at ${i.nextEn}.`;tw=`本次模擬區間只到${i.nextJa}。`;break
  }
  if(kind!=='depart'){
    if(i.through){ja+=`この先、${i.through.ja}に直通します。`;en+=` This train continues onto the ${i.through.en}.`;tw+=`本車將直通${i.through.ja}，不必換車。`}
    if(i.transfers?.length){
      const jp=i.transfers.map(r=>r.ja).join('、')
      ja+=`${jp}は、お乗り換えです。`;en+=` Change here for: ${i.transfers.map(r=>r.en).join(', ')}.`;tw+=`可在本站轉乘：${jp}。`
    }
  }
  const names=[i.lineJa,i.nextJa,i.destJa,i.service?.ja??'',i.through?.ja??'',...(i.transfers??[]).map(r=>r.ja)]
  return [{lang:'ja-JP',text:ja,say:spokenJa(ja,names)},{lang:'en-US',text:en},{lang:'zh-TW',text:tw}]
}
