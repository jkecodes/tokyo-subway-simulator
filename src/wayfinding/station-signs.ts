/**
 * Sign specifications for the station-access walk (gate headers, exit stair end, the paid-side
 * transfer board and public-passage plaques) and for the HUD chips. Pure: the scene painters and
 * the tests use the very same specs, so what is fit-checked is what is drawn.
 */
import {englishPlace} from '../i18n.ts'
import {trackLabel} from '../station-access/tracks.ts'
import {displayText} from '../identity.ts'
import {meta} from '../lines.ts'
import {passageSign,transferHeading,transfersAt,type TransferTarget} from './labels.ts'
import type {Arrow,SignSpec} from './paint.ts'
import {operatorSignStyle,routeOf,signWords,type Trilingual} from './sign-system.ts'

const colorOf=(code:string)=>meta[routeOf(code)]?.[2]??'#526477'
const ownMark=(code:string)=>[{code,color:colorOf(code)}]
/** OSM exit refs can name a real line ("… (Yokosuka Line Exit)"): show the fictional alias. */
export const exitLabel=(ref:string)=>displayText(ref)

/** Paid side of the fare gate, facing passengers who came up from the platform. */
export function gateExitSign(code:string,exitRef?:string):SignSpec{
  return {kind:'exit',style:operatorSignStyle(code),text:signWords.wayOut,
    key:exitRef?{type:'exit',ref:exitLabel(exitRef)}:{type:'arrow',arrow:'↑'}}
}
/** Unpaid side of the fare gate, facing passengers coming in from the street. */
export function gateEnterSign(code:string):SignSpec{
  return {kind:'direction',style:operatorSignStyle(code),text:signWords.toTrains,key:{type:'arrow',arrow:'↑'},marks:ownMark(code)}
}
/** Top of the exit stair (end of the walkable model). */
export function stairEndSign(code:string,atGrade:boolean,exitRef?:string):SignSpec{
  return {kind:'exit',style:operatorSignStyle(code),text:atGrade?signWords.streetExit:signWords.walkEnd,
    key:exitRef?{type:'exit',ref:exitLabel(exitRef)}:{type:'arrow',arrow:atGrade?'↑':'●'}}
}
/** Back face of the transfer board, seen walking down to the platform. */
export function platformSign(code:string,tracks:readonly string[]=[]):SignSpec{
  // With the real 番線 known (station-access/tracks.ts): "14番線 のりば".
  const text=tracks.length?{ja:trackLabel(tracks,'ja')+'　'+signWords.platforms.ja,en:trackLabel(tracks,'en'),zh:trackLabel(tracks,'zh')}:signWords.platforms
  return {kind:'direction',style:operatorSignStyle(code),text,key:{type:'arrow',arrow:'↑'},marks:ownMark(code)}
}
/** Station names on the other lines that differ from this one, in sign order. */
export function otherStations(targets:readonly TransferTarget[]){
  return [...new Set(targets.flatMap(t=>t.station?[t.station]:[]))]
}
/** のりかえ board for a platform, or undefined when no reviewed transfer exists. */
export function transferSign(name:string,code:string):SignSpec|undefined{
  const targets=transfersAt(name,code)
  if(!targets.length)return
  const head=transferHeading(targets.map(t=>t.kind)),others=otherStations(targets)
  // Only four marks fit; say how many more there are instead of silently dropping them.
  const more=targets.length-4
  const text:Trilingual={
    ja:head.ja+(others.length?'　'+others.map(s=>s+'駅').join('・'):'')+(more>0?'　ほか'+more+'路線':''),
    en:head.en+(others.length?' · '+others.map(englishPlace).join(', '):'')+(more>0?' · +'+more+' more':''),
    zh:head.zh+(others.length?'　'+others.map(s=>s+'站').join('・'):'')+(more>0?'　另有'+more+'條路線':''),
  }
  return {kind:'transfer',style:operatorSignStyle(code),text,key:{type:'transfer'},
    marks:targets.slice(0,4).map(t=>({code:t.code,color:t.color}))}
}
/** Public-passage plaque: styled by whoever runs the destination (station side or public walkway). */
export function passageSignSpec(node:string,arrow:Arrow):SignSpec{
  const t=passageSign(node)
  return {kind:'direction',style:operatorSignStyle(t.owner),text:t,key:{type:'arrow',arrow}}
}

/**
 * Platform "exit + transfer" board (src/scene/signs.ts 'exit', 1024×256): exit half on the left,
 * transfer half (reviewed transfers, heading + marks) or ticket gates on the right.
 * Paint with paintPair(ctx,w,h,pair.left,pair.right,signSizes.platformExit.split).
 */
export function platformExitPair(name:string,code:string):{left:SignSpec;right:SignSpec}{
  const style=operatorSignStyle(code),targets=transfersAt(name,code),more=targets.length-4
  const left:SignSpec={kind:'exit',style,text:signWords.exit,key:{type:'arrow',arrow:'↑'}}
  if(!targets.length)return {left,right:{kind:'direction',style,text:signWords.ticketGates,key:{type:'arrow',arrow:'↑'}}}
  const head=transferHeading(targets.map(t=>t.kind))
  return {left,right:{kind:'transfer',style,marks:targets.slice(0,4).map(t=>({code:t.code,color:t.color})),
    // Half a board: with more lines than marks, the count replaces the inside/outside qualifier.
    text:more>0?{ja:signWords.transfer.ja+'　ほか'+more+'路線',en:signWords.transfer.en+' · +'+more+' more',zh:signWords.transfer.zh+'　另有'+more+'條路線'}:head}}
}
