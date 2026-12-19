import {virtualWallet} from './adapter.ts'
import type {Decision,FareStop,HighSpeedGate} from './ledger.ts'
const stop=(v:unknown):v is FareStop=>!!v&&typeof v==='object'&&['line','operator','station'].every(k=>typeof (v as Record<string,unknown>)[k]==='string'&&!!(v as Record<string,unknown>)[k])&&Number.isFinite((v as FareStop).metres)
/** Optional inter-feature port. The 5-station scene fails closed when this listener is absent.
 * Call only when previously armed reader is actually crossed. No inventory is created here. */
export function installHighSpeedGateBridge(target:EventTarget,signal:AbortSignal,active:()=>boolean,ledger=virtualWallet){
  target.addEventListener('rail:shinkansen-validation',e=>{
    const data=(e as CustomEvent<{gate?:HighSpeedGate;respond?:(d:Decision)=>void}>).detail,g=data?.gate
    if(typeof data?.respond!=='function')return
    if(!active()||!g||typeof g.enter!=='boolean'||!['public','transfer'].includes(g.access)||!stop(g.highSpeed)||(g.access==='transfer'&&!stop(g.conventional))||!Array.isArray(g.allowedRuns)||!g.allowedRuns.every(v=>typeof v==='string')||(g.ticketId!==undefined&&typeof g.ticketId!=='string')||(g.onwardMedium!==undefined&&typeof g.onwardMedium!=='string')){data.respond({ok:false,reason:'invalid'});return}
    data.respond(ledger.crossHighSpeed(g))
  },{signal})
}
