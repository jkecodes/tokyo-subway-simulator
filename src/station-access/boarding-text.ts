/** Platform HUD hint and G-key notice for walk-in boarding (boarding.ts says what is missing). */
import {tr} from '../i18n.ts'
import type {BoardingState} from './boarding.ts'

const m=(v:number)=>Math.abs(v).toFixed(1)+' m'
/** Where the nearest door is, relative to the track (↑ toward the train's front, as the stair hint). */
function doorWay(b:BoardingState){
  if(b.doorD===undefined||b.inFront)return ''
  const a=(b.along>=0?'↑':'↓')+m(b.along)
  return tr('乗車口まで '+a,'Nearest door '+a,'最近車門 '+a)
}
function edgeWay(b:BoardingState){
  return b.toEdge>0?tr('ホーム端へ '+m(b.toEdge),'Step '+m(b.toEdge)+' toward the edge','往月台邊緣 '+m(b.toEdge)):''
}
const join=(...p:string[])=>p.filter(Boolean).join(' · ')
/** The platform hint line (inside the gates, on the platform floor). */
export function boardingHint(b:BoardingState){
  const closes=b.closesIn!==undefined?tr('ドア閉まで '+Math.ceil(b.closesIn)+' 秒','Doors close in '+Math.ceil(b.closesIn)+' s','約 '+Math.ceil(b.closesIn)+' 秒後關門'):''
  switch(b.why){
    case 'ok':return join(tr('ここで乗車できます（G）','Board here (G)','可在此上車（G）'),closes)
    case 'edge':case 'door':return join(tr('ドアが開いています','Doors open','車門已開'),doorWay(b),edgeWay(b),closes)
    case 'arriving':return join(tr('列車到着中・ドアが開いたら G','Train arriving · G once the doors open','列車進站中・開門後按 G'),doorWay(b),edgeWay(b))
    case 'doors-closed':return join(tr('ドアは閉まっています・次の列車を待つ（J）','Doors closed · wait for the next train (J)','車門已關・等下一班車（J）'),doorWay(b),edgeWay(b))
    case 'no-train':return join(tr('列車はまだ来ていません・待つ（J）','No train yet · wait (J)','列車尚未進站・等車（J）'),doorWay(b),edgeWay(b))
    case 'not-paid':return tr('改札内に入ってから乗車（X でタッチ）','Tap in at the gate first (X)','請先進站刷卡（X）')
    case 'stairs':return tr('ホームに降りてから乗車','Go down to the platform to board','請先下到月台')
  }
}
/** The notice when G could not board: what to do instead. */
export function boardingNotice(b:BoardingState|undefined){
  if(!b)return tr('停車中、開いたドアの前に立ってください','Stand at an open doorway while the train is stopped','列車停妥並開門後，請走到門口')
  return boardingHint(b)
}
