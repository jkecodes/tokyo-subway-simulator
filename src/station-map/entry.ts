import '@fontsource-variable/noto-sans-jp'
import '@fontsource/barlow-condensed/600.css'
import './station-map.css'
import {applyDocumentLanguage,tr} from '../i18n.ts'
import {loadNetwork} from '../lines.ts'
import {buildStationMap,stationNames} from './build.ts'
import {positionOf,type StationMapModel} from './model.ts'
import {StationMapUi,type MapMode} from './ui.ts'
import type {Player} from './render.ts'

export interface OpenOptions{
  /** Platform id (`G+`), node id or exit key to place the "you are here" marker on; or an explicit position. */
  at?:string|Player;floor?:number|null;/** Degrees about the vertical axis. */rot?:number;zoom?:number
  /** `3d` inside the station (default), `2d` the streets around it. */view?:MapMode
  /** Open over a running page (the game) instead of owning it: keeps `#boot`, shows a close button and calls `onClose` on Esc / ✕. */
  onClose?:()=>void
  /** Exit key or number to light in both maps. */exit?:string
}
let current:StationMapUi|undefined
let overlay=false
const host=()=>{
  if(!overlay)document.querySelector('#boot')?.remove()
  let el=document.querySelector<HTMLElement>('#station-map-host')
  if(!el){el=document.createElement('div');el.id='station-map-host';document.body.append(el)}
  return el
}
const status=(html:string)=>{host().innerHTML=`<div class="sm-status">${html}</div>`}
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!))

/** Open the map of one station. Returns the UI so a caller (the game, later) can move the marker. */
export async function openStationMap(name:string,opts:OpenOptions={}):Promise<StationMapUi>{
  overlay=!!opts.onClose
  applyDocumentLanguage()
  document.documentElement.dataset.stationMap='loading'
  status(esc(tr('駅構内を読み込み中…','Loading the station…','載入車站中…')))
  let model:StationMapModel,net:Awaited<ReturnType<typeof loadNetwork>>
  try{
    net=await loadNetwork()
    model=await buildStationMap(name,(d,t)=>status(esc(tr('路線データを読み込み中','Loading courses','載入路線資料'))+` ${d}/${t}`))
  }catch(error){
    const names=stationNames(await loadNetwork()).slice(0,40)
    status(`<b>${esc(String((error as Error).message))}</b><p>${names.map(n=>`<a href="?stationmap=${encodeURIComponent(n)}">${esc(n)}</a>`).join(' ')}</p>`)
    document.documentElement.dataset.stationMap='error';throw error
  }
  current?.dispose();host().innerHTML=''
  const player=typeof opts.at==='string'?positionOf(model,opts.at):opts.at
    ??(model.platforms[0]?{x:model.platforms[0].x,z:model.platforms[0].z,floor:model.platforms[0].floor}:undefined)
  const ui=new StationMapUi(host(),model,{player,colour:code=>net[code]?.color??'#8aa0b8',onClose:opts.onClose&&(()=>{api.close();opts.onClose!()})});current=ui
  if(opts.rot!==undefined)ui.view.view.angle=opts.rot*Math.PI/180
  if(opts.zoom)ui.view.view.zoom=opts.zoom
  ui.setFloor(opts.floor===undefined?null:opts.floor)
  if(opts.exit){const e=model.exits.find(x=>x.key===opts.exit||x.id===opts.exit);if(e)ui.select(e.key)}
  if(opts.view==='2d'){ui.setMode('2d');await ui.ensureSurround()}
  document.documentElement.dataset.stationMap='ready'
  return ui
}
const api={open:openStationMap,get ui(){return current},close(){current?.dispose();current=undefined;document.querySelector('#station-map-host')?.remove();delete document.documentElement.dataset.stationMap},
  setPlayer:(p?:Player)=>current?.setPlayer(p),setFloor:(f:number|null)=>current?.setFloor(f),
  setView:(m:MapMode)=>current?.setMode(m),selectExit:(key?:string)=>current?.select(key)}
declare global{interface Window{stationMap:typeof api}}
window.stationMap=api

/** `?stationmap=渋谷[&view=2d][&exit=A8][&at=G+][&floor=-3|all][&rot=40][&zoom=1.2]` */
const q=new URLSearchParams(location.search)
const name=q.get('stationmap')
if(name!==null){
  const floor=q.get('floor'),num=(k:string)=>q.has(k)&&Number.isFinite(Number(q.get(k)))?Number(q.get(k)):undefined
  void openStationMap(name||'渋谷',{at:q.get('at')??undefined,floor:floor===null||floor==='all'?null:Number(floor),rot:num('rot'),zoom:num('zoom'),view:q.get('view')==='2d'?'2d':'3d',exit:q.get('exit')??undefined}).catch(()=>{})
}
