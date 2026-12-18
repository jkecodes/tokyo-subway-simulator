// Standard directed calls only. Each slug links to the line/station's published
// direction table; require agreement with the actual modeled platform as well.
import type {Dir} from '../lines.ts'
type Side = readonly [forward:Dir,reverse:Dir,source:string]
const left=(slug:string):Side=>[-1,-1,slug]
export const sides:Record<string,Side>={
  'G/表参道':left('ginza/omotesando'),
  'T/高田馬場':left('tozai/takadanobaba'), 'T/早稲田':left('tozai/waseda'),
  'T/飯田橋':left('tozai/iidabashi'), 'T/九段下':left('tozai/kudanshita'),
  'T/行徳':left('tozai/gyotoku'), 'H/日比谷':left('hibiya/hibiya'),
  'H/築地':left('hibiya/tsukiji'), 'C/町屋':[1,-1,'chiyoda/machiya'],
  'Z/住吉':[1,-1,'hanzomon/sumiyoshi'],
}
export function confirmedSide(host:string|undefined,station:string,dir:Dir,modeled:Dir){
  const side=sides[host+'/'+station]?.[dir===1?0:1]
  return side===modeled?side:undefined
}
