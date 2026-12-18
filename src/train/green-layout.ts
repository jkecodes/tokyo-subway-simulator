import type {TrainSpec} from './fleet.ts'
type Consist=Pick<TrainSpec,'code'|'series'|'count'>
// Only the listed base sets have Green Cars; e.g. suburban E531 ≠ Joban E231 rapid.
const consists:Readonly<Record<string,readonly [string,number,boolean]>>={
  JC:['E233-0',12,false], JJ:['E531',10,false],
  JO:['E235-1000',11,true], JF:['E235-1000',11,false],
  JS:['E233-3000',10,true], JT:['E233-3000',10,true],
  JU:['E233-3000',10,false], JP:['E233-3000',10,false]
}
const profile=(s:Consist)=>{const p=consists[s.code];return p?.[0]===s.series&&p[1]===s.count?p:undefined}
export function coachNumber(s:Consist,index:number,dir:number):number{
  const p=profile(s)
  return p&&((dir>0)!==p[2])?s.count-index:index+1
}
export function isGreen(s:Consist,index:number,dir:number){
  if(!profile(s))return false
  const number=coachNumber(s,index,dir);return number===4||number===5
}
export type Deck='upper'|'lower'
// Visual approximations in metres, not engineering drawings. ±6.8 are flat vestibules.
export const layout={lower:.37,upper:2.26,roof:4.12,inner:4.8,outer:6.82,door:7.50,rows:[-4.0,-3.0,-2.0,-1.0,0,1.0,2.0,3.0,4.0]}
export function deckFloor(z:number,deck:Deck,flat:number){
  const blend=Math.min(1,Math.max(0,(layout.outer-Math.abs(z))/(layout.outer-layout.inner)))
  return flat+(layout[deck]-flat)*blend
}
export function stairChoice(old:Deck,startZ:number,x:number):Deck{
  return Math.abs(startZ)>=layout.outer-.03&&Math.abs(x)>.08?(x>0?'upper':'lower'):old
}
