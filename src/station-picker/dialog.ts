import {boardingType,routeMode,throughChain,realItinerary} from './presentation.ts'
import {stationBadges} from './badges.ts'
import {badge,escape,icon} from '../ui.ts'
import {lineName,operatorName,stationName,tr} from '../i18n.ts'
import {departures} from '../services.ts'
import {isThrough} from '../through.ts'
import type {Line,Journey} from '../lines.ts'
import {groupsAt,isKamataWalk,markerStop,type StationGraph,type StationMarker} from './stations.ts'

export type ShowDialog=(title:string,body:string,kind:string)=>void
export const legend=()=>`<div class="walk-key"><span>◉ ${tr('改札内乗換','Shared paid area')}</span><span>┄ ${tr('改札外乗換','Exit & re-enter')}</span><span>··· ${tr('地下の公共通路','Public underground walk')}</span><span>··· ${tr('地上の徒歩連絡','Public street walk','地面步行連通')}</span></div>`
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
      return `<button class="list-row" data-walk="${e.kind}"><span aria-hidden="true">${e.kind==='exit-gates'?'┄':'···'}</span><span class="value"><strong>${escape(stationName(markerStop(m)))} · ${escape(lines)}</strong><small>${e.kind==='exit-gates'?tr('改札外乗換：出場して再入場','Transfer: exit and re-enter the gates'):e.kind==='public-street'&&!isKamataWalk(e)?tr('地上徒歩：両駅の改札を出入り','Street walk · separate gates','地面步行，出閘再進閘'):e.kind==='public-street'?tr('地上徒歩：約12分・両駅の改札を出入り／京急本線は未収録','Street walk · about 12 min · separate gates; Airport Line only in sim','地面步行約 12 分鐘，出閘再進閘；模擬器僅收錄京急機場線'):tr('公共地下通路：改札外を徒歩（乗継運賃を示しません）','Public underground walk; not a fare transfer')}</small></span>${icon('ChevronRight',17)}</button>`
    }).join('')
    const toranomon=['虎ノ門','虎ノ門ヒルズ'].includes(markerStop(marker).name)
    const routeSheet=toranomon?`<details data-tora-map><summary>${tr('地下乗換案内図','Underground transfer diagram','地下轉乘示意圖')}</summary><p style="line-height:1.8">● ${tr('虎ノ門 B1 西新橋方面改札','Toranomon B1 Nishi-shimbashi gate','虎之門 B1 西新橋方向閘門')}<br>┆ ${tr('改札外 約450m · B3 出口からビジネスタワー','Outside gates · about 450 m · Exit B3 for Business Tower','閘外步行約 450 公尺 · B3 出口可通往商業大樓')}<br>● ${tr('虎ノ門ヒルズ B2 改札 · ステーションアトリウム','Toranomon Hills B2 gate · Station Atrium','虎之門之丘 B2 閘門 · 車站中庭')}</p></details>`:''
    const kanda=markerStop(marker).name==='神田'
    const sheet=kanda?`<button class="link-row" data-kanda-map>${icon('MapIcon',16)}${tr('駅周辺図・階層','Station area & levels','車站周邊圖與樓層')}</button>`:''
    const here=markerStop(marker).name
    const note=here==='蒲田'||here==='京急蒲田'?'<p>'+tr('東急2F：池上線と多摩川線は改札内。JRホームは1F、中央改札は2F。京急蒲田は別駅で、東口から西口デッキへ地上徒歩。','Tokyu 2F: stay inside for Ikegami ↔ Tamagawa. JR platforms 1F, Central Gate 2F. Keikyu Kamata is a separate station: walk from JR East Exit to the Keikyu west deck.','東急 2F：池上線與多摩川線站內轉乘。JR 月台在 1F、中央閘門在 2F。京急蒲田是另一站，從 JR 東口走地面道路到京急西口天橋。')+'</p>':''
    show(at,`${routeSheet}${sheet}${note}<h3>${tr('乗車する路線','Choose a line at this station')}</h3>${rows}${walks?'<h3>'+tr('徒歩でつながる駅・改札','Connected on foot')+'</h3>'+walks:''}${legend()}`,'transfer')
    if(kanda)hook('[data-kanda-map]',async()=>{
      show(at,`<button class="link-row" data-kanda-zoom aria-pressed="false">＋ / − ${tr('地図を拡大','Map zoom','放大地圖')}</button><div style="max-height:58vh;overflow:auto;overscroll-behavior:contain" role="region" tabindex="0" aria-label="Kanda area map"><canvas id="kanda-sheet" width="1024" height="600" style="width:100%;height:auto" aria-label="Kanda station area, numbered exits and transfer route"></canvas></div><p>${tr('銀座線：B2 ホーム・内神田方面改札 → B1 通路 → 1番出口。JR：1F 北口改札 → 2F ホーム。JR 各線間は改札内。','Ginza: B2 platform and Uchikanda gate → B1 passage → Exit 1. JR: 1F north gate → 2F platforms. Between JR services, stay inside the gates.','銀座線：B2 月台與內神田方向閘門 → B1 通道 → 1 號出口。JR：1F 北口閘門 → 2F 月台。JR 三線互轉不用出閘。')}</p><button class="link-row" data-map-back>${tr('路線に戻る','Back to lines','返回路線')}</button>`,'transfer')
      hook('[data-map-back]',list)
      const canvas=document.querySelector<HTMLCanvasElement>('#kanda-sheet')!
      const zoom=document.querySelector<HTMLButtonElement>('[data-kanda-zoom]')!
      zoom.onclick=()=>{const enlarged=zoom.getAttribute('aria-pressed')!=='true';zoom.setAttribute('aria-pressed',String(enlarged));canvas.style.width=enlarged?'1024px':'100%';canvas.style.maxWidth=enlarged?'none':'';if(enlarged)canvas.parentElement?.scrollTo({left:115,top:145})}
      const [{paintKanda},{loadStationAtlas,stationSurvey}]=await Promise.all([import('../kanda/map.ts'),import('../station-access/atlas.ts')]);await loadStationAtlas()
      const ctx=canvas.getContext('2d');if(ctx&&canvas.isConnected)paintKanda(ctx,canvas.width,canvas.height,stationSurvey(markerStop(marker))??{exits:[],platforms:[]})
    })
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
