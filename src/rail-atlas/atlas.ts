import {mapCommand} from '../map-keys.ts'
import {City,unzip,type Viewport} from '../city.ts'
import {tr} from '../i18n.ts'
import {decodePath,pathLayer,prepare,emptyBounds,extend,type Bounds,type RawAtlas} from './geometry.ts'
import './atlas.css'

type Line=ReturnType<typeof prepare>[number]
type Stop=Line['stations'][number]
const tones=['#70e1d1','#f7aa66','#a4b9ff','#e9c86d','#d0a2f3','#83c3e6','#a6d786','#faabbd']
const limit=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v))
let cached:Promise<{lines:Line[],asOf:string,outline:Path2D}>|undefined
function data(){
  return cached??=Promise.all([unzip('/data/rail-atlas/network.bin'),fetch('/data/rail-atlas/tokyo-outline.json').then(async r=>{if(!r.ok)throw Error('Outline unavailable');return await r.json() as number[][]})]).then(([buf,outline])=>{
    const raw=JSON.parse(new TextDecoder().decode(buf)) as RawAtlas
    return {lines:prepare(raw),asOf:raw.asOf,outline:pathLayer(outline.map(r=>decodePath(r,raw.scale))).path}
  }).catch((err:unknown)=>{cached=undefined;throw err})
}

let opened=false
let activePaint:(()=>void)|undefined,sharedCity:City|undefined
/** A geographic reference layer, intentionally not a route picker or trip editor. */
export async function openRailAtlas(onClose:()=>void=()=>{}){
  if(opened)return
  opened=true
  const d=document.createElement('dialog')
  d.className='rail-atlas';d.setAttribute('aria-label',tr('東京の実線形図','Tokyo rail atlas'))
  d.innerHTML=`<header><div><small>RAIL ATLAS · TOKYO</small><h2>${tr('鉄道路線と駅の実位置','Real rail alignments & stations')}</h2></div>
    <button data-close aria-label="${tr('閉じる','Close')}">✕</button></header>
  <div class="atlas-filters"><label>${tr('事業者・路線','Operator / legal line')}<select data-line></select></label>
    <label>${tr('地理的な範囲','Coverage')}<select data-scope><option value="local">${tr('東京都内','Within Tokyo Metropolis')}</option>
    <option value="whole">${tr('選択路線の都外区間も表示','Include sections beyond Tokyo')}</option></select></label>
    <label>${tr('駅へ移動','Find a station')}<select data-station></select></label></div>
  <div class="atlas-stage"><canvas tabindex="0" aria-label="${tr('矢印：移動、＋／−：拡大縮小、Home：全体、[／]：表示中の駅、Enter：中央の駅を選択','Arrows: pan · +/−: zoom · Home: fit · [ / ]: cycle visible stations · Enter: select station at center','方向鍵：平移 · ＋／－：縮放 · Home：全圖 · [／]：切換畫面中的車站 · Enter：選取中心的車站')}"></canvas>
    <span class="map-keyboard-cursor" aria-hidden="true"></span>
    <div class="atlas-nav"><button data-plus aria-label="${tr('拡大','Zoom in')}">+</button><button data-minus aria-label="${tr('縮小','Zoom out')}">−</button>
    <button data-fit>${tr('全体','Fit')}</button></div></div>
  <div class="atlas-note" role="status">${tr('地図を読み込み中…','Loading atlas…')}</div>
  <footer><span>${tr('実地理のみ。運転用コースではありません。','Geographic reference only, not a playable course.')}</span>
    <span><a href="https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N02-2025.html" target="_blank" rel="noreferrer">MLIT N02</a> /
    <a href="https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N03-2025.html" target="_blank" rel="noreferrer">N03</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
    · <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">OpenFreeMap</a> · <a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a></span></footer>`
  const q=<T extends HTMLElement>(s:string)=>d.querySelector<T>(s)!
  const canvas=q<HTMLCanvasElement>('canvas'),ctx=canvas.getContext('2d',{alpha:false})!
  const lines=q<HTMLSelectElement>('[data-line]'),scope=q<HTMLSelectElement>('[data-scope]'),stations=q<HTMLSelectElement>('[data-station]')
  const note=q('.atlas-note')
  let frame=0,observer:ResizeObserver|undefined
  q('[data-close]').onclick=()=>d.close()
  d.addEventListener('close',()=>{opened=false;activePaint=undefined;observer?.disconnect();cancelAnimationFrame(frame);d.remove();onClose()},{once:true})
  d.addEventListener('keydown',e=>e.stopPropagation())
  document.body.append(d);d.showModal()
  try{
    const source=await data()
    if(!d.open)return
    const v:Viewport={x:0,y:0,z:.01,w:0,h:0,cx:0,cy:0,ratio:1}
    const invalidate=()=>{if(d.open&&!frame)frame=requestAnimationFrame(()=>{frame=0;paint()})}
    activePaint=invalidate
    const city=sharedCity??=new City(()=>activePaint?.())
    const network=source.lines
    lines.add(new Option(tr('全事業者・全路線','All operators and lines'),'-1'))
    network.forEach((l,i)=>lines.add(new Option(l.label,String(i))))
    let selectedLines:Line[]=[],currentStops:{s:Stop,labels:string[]}[]=[],focus:Stop|undefined
    let bounds:Bounds,active:'local'|'whole'='local',drag:{x:number,y:number,sx:number,sy:number}|undefined
    function viewport(){
      const {width:w,height:h}=canvas.getBoundingClientRect()
      const r=Math.min(window.devicePixelRatio||1,2)
      if(w<=0||h<=0)return
      v.w=w;v.h=h;v.cx=w/2;v.cy=h/2;v.ratio=r
      const pw=Math.round(w*r),ph=Math.round(h*r)
      if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph}
    }
    function fit(){
      viewport();if(!bounds)return
      v.x=(bounds[0]+bounds[2])/2;v.y=(bounds[1]+bounds[3])/2
      v.z=limit(Math.min((v.w-50)/Math.max(100,bounds[2]-bounds[0]),(v.h-55)/Math.max(100,bounds[3]-bounds[1])),.00012,1.8)
      invalidate()
    }
    function constrain(){
      const slackX=v.w/v.z*.30,slackY=v.h/v.z*.30
      v.x=limit(v.x,bounds[0]-slackX,bounds[2]+slackX);v.y=limit(v.y,bounds[1]-slackY,bounds[3]+slackY)
    }
    function zoom(k:number,x=v.cx,y=v.cy){
      const old=v.z;v.z=limit(v.z*k,.00012,1.8)
      v.x+=(x-v.cx)*(1/old-1/v.z);v.y+=(y-v.cy)*(1/old-1/v.z);constrain();invalidate()
    }
    function showStop(i:number){
      const row=currentStops[i];if(!row)return
      focus=row.s;v.x=focus.xy[0];v.y=focus.xy[1];v.z=Math.max(v.z,.16)
      note.textContent=`${focus.name} · ${row.labels.join(' / ')} · ${focus.lat.toFixed(6)}° N, ${focus.lon.toFixed(6)}° E · N02 ${focus.id}`
      stations.value=String(i);invalidate()
    }
    function select(){
      const idx=Number(lines.value)
      active=scope.value==='whole'?'whole':'local'
      selectedLines=idx<0?network:[network[idx]]
      const groups=new Map<string,{s:Stop,labels:string[]}>()
      let records=0
      for(const line of selectedLines)for(const s of line.stations){
        if(active==='local'&&!s.tokyo)continue
        records++
        const existing=groups.get(s.group)
        if(!existing){groups.set(s.group,{s,labels:[line.label]});continue}
        if(!existing.labels.includes(line.label))existing.labels.push(line.label)
        if(s.id===s.group)existing.s=s  // choose the N02 representative, not an off-track average
      }
      currentStops=Array.from(groups.values()).sort((a,b)=>a.s.name.localeCompare(b.s.name,'ja')||a.s.id.localeCompare(b.s.id))
      stations.replaceChildren(new Option(tr('駅を選択…','Choose station…'),'-1'))
      const opt=document.createDocumentFragment()
      currentStops.forEach((v,i)=>opt.append(new Option(v.s.name+(idx<0?' · '+v.labels.join(' / '):''),String(i))))
      stations.append(opt); focus=undefined;bounds=emptyBounds()
      for(const line of selectedLines){const b=line[active].bounds;extend(bounds,[b[0],b[1]]);extend(bounds,[b[2],b[3]])}
      note.textContent=`${source.asOf} · ${selectedLines.length} ${tr('路線記録','legal line records')} · ${currentStops.length} ${tr('駅グループ','station groups')} (${records} ${tr('駅記録','records')}) · ${tr('駅位置は駅区間の代表点','Station markers represent mapped station sections')}`
      fit()
    }
    function paint(){
      if(!bounds||!v.w)return
      ctx.setTransform(v.ratio,0,0,v.ratio,0,0)
      // Street detail is sub-pixel at full-prefecture zoom: use the lightweight N03 outline.
      if(v.z>=.024)city.draw(ctx,v,!!drag)
      else{
        ctx.fillStyle='#111821';ctx.fillRect(0,0,v.w,v.h);ctx.save()
        ctx.translate(v.cx-v.x*v.z,v.cy-v.y*v.z);ctx.scale(v.z,v.z)
        ctx.fillStyle='#23313c';ctx.fill(source.outline);ctx.lineWidth=1/v.z;ctx.strokeStyle='#546777';ctx.stroke(source.outline)
        ctx.restore()
      }
      ctx.save();ctx.translate(v.cx-v.x*v.z,v.cy-v.y*v.z);ctx.scale(v.z,v.z)
      ctx.lineWidth=(selectedLines.length===1?2.8:1.6)/v.z;ctx.lineJoin='round';ctx.lineCap='round'
      for(const l of selectedLines){ctx.strokeStyle=tones[network.indexOf(l)%tones.length];ctx.stroke(l[active].path)}
      ctx.restore()
      const occupied=new Set<string>()
      for(const {s} of currentStops){
        const x=v.cx+(s.xy[0]-v.x)*v.z,y=v.cy+(s.xy[1]-v.y)*v.z
        if(x<-6||y<-6||x>v.w+6||y>v.h+6)continue
        const isFocus=s===focus
        const size=isFocus?5:v.z>.025?2.8:1.3
        ctx.fillStyle=isFocus?'#ffd476':'#e3edee';ctx.beginPath();ctx.arc(x,y,size,0,2*Math.PI);ctx.fill()
        if(v.z<.055||isFocus)continue
        const cell=Math.floor(x/80)+','+Math.floor(y/20)
        if(occupied.has(cell))continue
        occupied.add(cell);ctx.font='12px "Noto Sans JP Variable",sans-serif';ctx.textBaseline='middle'
        ctx.lineWidth=3;ctx.strokeStyle='#131b23';ctx.strokeText(s.name,x+6,y);ctx.fillText(s.name,x+6,y)
      }
      if(focus){const x=v.cx+(focus.xy[0]-v.x)*v.z,y=v.cy+(focus.xy[1]-v.y)*v.z
        ctx.strokeStyle='#ffd476';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,8,0,2*Math.PI);ctx.stroke()}
    }
    lines.onchange=select;scope.onchange=select;stations.onchange=()=>showStop(Number(stations.value))
    q('[data-plus]').onclick=()=>zoom(1.7);q('[data-minus]').onclick=()=>zoom(1/1.7);q('[data-fit]').onclick=fit
    canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(-limit(e.deltaY*(e.deltaMode===1?16:1),-240,240)*.002),e.offsetX,e.offsetY)}
    canvas.onpointerdown=e=>{if(!e.isPrimary)return;canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY}}
    canvas.onpointermove=e=>{if(!drag||!e.isPrimary)return;v.x-=(e.clientX-drag.x)/v.z;v.y-=(e.clientY-drag.y)/v.z;drag.x=e.clientX;drag.y=e.clientY;constrain();invalidate()}
    canvas.onpointerup=e=>{if(!drag||!e.isPrimary)return;const tap=Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)<5;drag=undefined
      if(tap){let best=-1,dist=9
        currentStops.forEach(({s},i)=>{const d=Math.hypot(v.cx+(s.xy[0]-v.x)*v.z-e.offsetX,v.cy+(s.xy[1]-v.y)*v.z-e.offsetY);if(d<dist){best=i;dist=d}})
        if(best>=0)showStop(best)
      }invalidate()}
    canvas.onpointercancel=()=>{drag=undefined;invalidate()}
    let keyboardStop:Stop|undefined
    canvas.onblur=()=>{keyboardStop=undefined}
    canvas.onkeydown=e=>{
      const command=mapCommand(e);if(!command||command.type==='clear')return
      e.preventDefault();e.stopPropagation()
      if(command.type==='pan'||command.type==='fit'||command.type==='zoom')keyboardStop=undefined
      switch(command.type){
        case 'pan':v.x+=command.x*70/v.z;v.y+=command.y*70/v.z;constrain();invalidate();break
        case 'zoom':zoom(command.inward?1.7:1/1.7);break
        case 'fit':fit();break
        case 'pick':{
          const i=keyboardStop?currentStops.findIndex(({s})=>s===keyboardStop):currentStops.findIndex(({s})=>Math.hypot((s.xy[0]-v.x)*v.z,(s.xy[1]-v.y)*v.z)<9)
          if(i>=0)showStop(i)
          break
        }
        case 'cycle':{
          const visible=currentStops.map(({s},i)=>({s,i})).filter(({s})=>Math.abs((s.xy[0]-v.x)*v.z)<=v.cx&&Math.abs((s.xy[1]-v.y)*v.z)<=v.cy)
          const i=visible.findIndex(({s})=>s===keyboardStop)
          const next=(i<0?(command.step>0?-1:0):i)+command.step
          if(visible.length){const pick=visible[(next+visible.length)%visible.length];focus=keyboardStop=pick.s;stations.value=String(pick.i);invalidate()}
          break
        }
      }
    }
    select();observer=new ResizeObserver(()=>{viewport();invalidate()});observer.observe(canvas)
  }catch{if(d.open)note.textContent=tr('地図を読み込めません。閉じて、もう一度開いてください。','Could not load the atlas. Close and reopen to retry.')}
}
