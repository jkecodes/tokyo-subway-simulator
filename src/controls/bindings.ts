import {driveKeys} from '../mascon.ts'

export type BindingContext='ride'|'seated'|'platform'|'drive'|'mascon'|'paused'|'map'|'chart'|'loading'
export type PowerKey=keyof typeof driveKeys
const r=['ride','seated'] as const
const d=['drive','mascon'] as const
const running=[...r,'platform',...d] as const
const game=[...running,'paused'] as const
const global=[...game,'map','chart'] as const
const row=(id:string,keys:string[],contexts:readonly BindingContext[])=>({id,keys,contexts})
export const bindings=[
  row('pause',['Escape','KeyP'],game),row('back',['Escape'],['loading','map']),
  row('sound',['KeyU'],global.filter(c=>c!=='platform')),row('access-options',['KeyU'],['platform']),row('full',['KeyF'],[...r,...d,'paused','map','chart']),
  row('map-return',['Escape','KeyG'],['chart']),row('search',['Slash'],['map','chart']),
  row('map-zoom-in',['Equal','NumpadAdd'],['map','chart']),row('map-zoom-out',['Minus','NumpadSubtract'],['map','chart']),
  row('access-link',['KeyF'],['platform']),row('access-tap',['KeyX'],['platform']),
  row('access-wait',['KeyJ'],['platform']),row('facility-lift',['KeyO'],['platform']),
  row('facility-escalator',['KeyI'],['platform']),row('access-door',['KeyG'],[...r,'platform']),
  row('ticket-machine',['KeyY'],['platform']),row('fare-machine',['KeyQ'],['platform']),
  row('fare-paper',['KeyZ'],['platform']),
  row('fare-adjust',['Period'],['platform']),row('access-exterior',['BracketLeft'],['platform']),row('station-map',['Quote'],['platform']),
  row('seat',['KeyB','KeyE'],r),row('emergency',['KeyB'],d),
  row('walk-forward',['KeyW'],[...r,'platform']),row('walk-back',['KeyS'],[...r,'platform']),
  row('walk-left',['KeyA'],['ride','platform']),row('walk-right',['KeyD'],['ride','platform']),
  row('run',['ShiftLeft','ShiftRight'],['ride','platform']),
  row('seat-left',['KeyA','ArrowLeft'],['seated']),row('seat-right',['KeyD','ArrowRight'],['seated']),
  row('prev-car',['PageUp'],r),row('next-car',['PageDown'],r),
  row('horn',['KeyK'],running),row('neutral',['KeyN'],d),row('door',['Space'],d),
  row('swap',['KeyC'],running),row('hide',['KeyM','KeyH'],running),row('speed',['KeyT'],running),
  row('line',['KeyL'],running),row('chart',['KeyG'],d),row('game-map',['Semicolon'],[...r,'platform']),
  row('follow',['Comma'],running),row('assist',['BracketRight'],running),
  row('view-cycle',['KeyV'],running),...Array.from({length:5},(_,i)=>row('view-'+(i+1),['Digit'+(i+1)],running)),
  row('view-reset',['KeyR'],running),
  row('look-left',['Shift+ArrowLeft'],running),row('look-right',['Shift+ArrowRight'],running),
  row('look-up',['Shift+ArrowUp'],running),row('look-down',['Shift+ArrowDown'],running),
  row('zoom-in',['Shift+Equal'],running),row('zoom-out',['Shift+Minus'],running),
  row('mascon-home',['Home'],['mascon']),row('mascon-end',['End'],['mascon']),
  row('mascon-left',['ArrowLeft'],['mascon']),row('mascon-right',['ArrowRight'],['mascon']),
  row('fare-charge',['Backslash'],['platform']),
]
export function bindingsFor(powerKey:PowerKey){
  return [...bindings,row('power',[...driveKeys[powerKey].power.codes],d),row('brake',[...driveKeys[powerKey].brake.codes],d)]
}
export function resolveBinding(context:BindingContext,code:string,powerKey:PowerKey='down'){
  return bindingsFor(powerKey).find(b=>b.keys.includes(code)&&b.contexts.includes(context))?.id
}
export function shortcutConflicts(rows=bindingsFor('down')){
  const seen=new Map<string,string>(), conflicts:string[]=[]
  for(const {id,keys,contexts} of rows)for(const context of contexts)for(const key of keys){
    const pair=context+':'+key, old=seen.get(pair)
    if(old!==undefined)conflicts.push(pair+' ('+old+', '+id+')')
    seen.set(pair,id)
  }
  return conflicts
}
