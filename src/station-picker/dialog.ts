import {boardingType,routeMode,throughChain,realItinerary} from './presentation.ts'
import {stationBadges} from './badges.ts'
import {badge,escape,icon} from '../ui.ts'
import {lineName,operatorName,stationName,tr} from '../i18n.ts'
import {departures} from '../services.ts'
import {isThrough} from '../through.ts'
import type {Line,Journey} from '../lines.ts'
import {groupsAt,markerStop,type StationGraph,type StationMarker} from './stations.ts'

export type ShowDialog=(title:string,body:string,kind:string)=>void
export const legend=()=>`<div class="walk-key"><span>◉ ${tr('改札内乗換','Shared paid area')}</span><span>┄ ${tr('改札外乗換','Exit & re-enter')}</span><span>··· ${tr('地下の公共通路','Public underground walk')}</span></div>`
export function openStationPicker(graph:StationGraph,marker:StationMarker,show:ShowDialog,apply:(j:Journey)=>void,filter?:Line,initialHost?:Line){
  const groups=groupsAt(marker,filter)
  const at=stationName(markerStop(marker))
  const hook=(selector:string,fn:(i:number)=>void)=>document.querySelectorAll<HTMLButtonElement>('#dialog-content '+selector).forEach((b,i)=>b.onclick=()=>fn(i))
  function list(){
    const rows=[...groups].map(([line,opts])=>{
      const variants=new Set(opts.map(o=>o.line))
      const ref=stationBadges(marker,line).find(r=>r.line===line)??marker.platforms.find(r=>r.line===line)!
      const st=line.stops[ref.index]
      return `<button class="list-row" data-board-line="${line.code}">${badge(line,st.code,'num')}<span class="value"><strong>${escape(lineName(line.code))}</strong><small>${escape(operatorName(line.code))} · ${tr(variants.size+' 運行ルート',variants.size+' service route'+(variants.size>1?'s':''),variants.size+' 種運行方式')}</small></span>${icon('ChevronRight',17)}</button>`
    }).join('')
    const neighbours=filter?[]:graph.linksAt(marker)
    const walks=neighbours.map(e=>{
      const m=e.a===marker?e.b:e.a
      const lines=[...groupsAt(m).keys()].map(l=>lineName(l.code)).join(' · ')
      return `<button class="list-row" data-walk="${e.kind}"><span aria-hidden="true">${e.kind==='exit-gates'?'┄':'···'}</span><span class="value"><strong>${escape(stationName(markerStop(m)))} · ${escape(lines)}</strong><small>${e.kind==='exit-gates'?tr('改札外乗換：出場して再入場','Transfer: exit and re-enter the gates'):tr('公共地下通路：改札外を徒歩（乗継運賃を示しません）','Public underground walk; not a fare transfer')}</small></span>${icon('ChevronRight',17)}</button>`
    }).join('')
    show(at,`<h3>${tr('乗車する路線','Choose a line at this station')}</h3>${rows}${walks?'<h3>'+tr('徒歩でつながる駅・改札','Connected on foot')+'</h3>'+walks:''}${legend()}`,'transfer')
    hook('[data-board-line]',i=>variants([...groups.keys()][i]))
    hook('[data-walk]',i=>{const e=neighbours[i];openStationPicker(graph,e.a===marker?e.b:e.a,show,apply)})
  }
  function variants(host:Line){
    const boardings=groups.get(host)!
    const buttons:Journey[]=[]
    let rows=''
    for(const route of new Set(boardings.map(b=>b.line))){
      const note=routeMode(route.code)
      rows+=`<h3 class="picker-mode">${note}</h3>`
      const actual=realItinerary(route.code)
      if(actual)rows+=`<details class="picker-reference"><summary>${tr('実際の路線と根拠','Real-world alignment & source')}</summary><p>${escape(actual.text)} · <a href="${escape(actual.source)}" target="_blank" rel="noreferrer">${tr('事業者資料','Operator source')}</a></p></details>`
      for(const b of boardings.filter(b=>b.line===route))for(const s of departures(route,b.index,b.dir)){
        const last=s.stopIndices.at(-1)!,next=s.stopIndices[1]
        buttons.push({line:route,hostCode:host.code,start:b.index,dir:b.dir,service:s.id==='local'?undefined:s})
        rows+=`<button class="list-row" data-board-route="${route.code}" data-board-dir="${b.dir}" data-board-service="${s.id}">${badge(host)}<span class="value"><strong>${escape(stationName(route.stops[last]))}${tr(' 行',' bound')}</strong><small>${escape(boardingType(s.type))} · ${tr('次は ','Next: ')}${escape(stationName(route.stops[next]))}</small>${isThrough(route.code)?'<small data-through-chain>'+escape(throughChain(route.code,b.dir))+'</small>':''}${s.type==='Fライナー'?'<small>'+tr('収録区間のみ','Playable section only')+'</small>':''}</span>${icon('ChevronRight',17)}</button>`
      }
    }
    show(at+' · '+lineName(host.code),`<button class="link-row" data-board-back>${icon('ChevronLeft',16)}${tr('路線を選び直す','Back to lines')}</button>${rows}`,'boarding')
    hook('[data-board-back]',list);hook('[data-board-route]',i=>apply(buttons[i]))
  }
  if(initialHost&&groups.has(initialHost))variants(initialHost);else list()
}

// Global line browser has no departure station yet. Each physical line appears once;
// a through service remains reachable from EACH constituent, not only its first operator.
export function openLineRoutes(line:Line,variants:Line[],show:ShowDialog,apply:(line:Line)=>void){
  if(variants.length===1){apply(line);return}
  const rows=variants.map(route=>{
    const a=stationName(route.stops[0]),b=stationName(route.stops.at(-1)!)
    const mode=routeMode(route.code)
    return `<button class="list-row" data-line-mode="${route.code}">${badge(line)}<span class="value"><strong>${mode}</strong><small>${escape(a)} ↔ ${escape(b)}</small>${isThrough(route.code)?'<small>'+escape(throughChain(route.code))+'</small>':''}</span>${icon('ChevronRight',17)}</button>`
  }).join('')
  show(lineName(line.code),'<button class="link-row" data-do="lines">'+icon('ChevronLeft',16)+tr('路線を選び直す','Back to lines')+'</button>'+rows,'line-modes')
  document.querySelectorAll<HTMLButtonElement>('#dialog-content [data-line-mode]').forEach((b,i)=>b.onclick=()=>apply(variants[i]))
}
