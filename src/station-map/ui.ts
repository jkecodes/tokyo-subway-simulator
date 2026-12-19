import {lineName,place,setLanguage,tr,type Language} from '../i18n.ts'
import {drawMark} from '../identity.ts'
import {floorLabel,positionOf,type MapExit,type MapTransfer,type StationMapModel} from './model.ts'
import {StationMapView,type Player} from './render.ts'

const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!))
const connectsLabel:Record<MapExit['connects'],[string,string,string]>={
  street:['地上','Street','地面'],building:['ビル直結','Building','大樓直通'],underground_mall:['地下街','Underground mall','地下街'],
  station_concourse:['駅コンコース','Station concourse','車站穿堂'],pedestrian_deck:['歩行者デッキ','Pedestrian deck','行人天橋'],other:['その他','Other','其他'],
}
const kindLabel:Record<MapTransfer['kind'],[string,string,string]>={cross:['同じホームで乗換','Same platform','同月台轉乘'],stairs:['階段で乗換','By stairs','經樓梯轉乘'],concourse:['コンコース経由','Via the concourse','經穿堂轉乘']}
const T=(t:[string,string,string])=>tr(t[0],t[1],t[2])

/** The page around the canvas: title plate, floor selector, rotate and language controls, transfers, exits, legend. */
export class StationMapUi{
  readonly view:StationMapView;private root:HTMLElement;private drag?:{x:number;y:number;pan:boolean}
  constructor(parent:HTMLElement,readonly model:StationMapModel,opts:{player?:Player}={}){
    this.root=document.createElement('div');this.root.id='station-map';parent.append(this.root)
    this.root.innerHTML=`<canvas aria-label="station map"></canvas><div class="sm-ui"></div>`
    const canvas=this.root.querySelector('canvas')!
    this.view=new StationMapView(canvas,model);this.view.setPlayer(opts.player)
    const fit=()=>{const w=this.root.clientWidth;this.view.safeRight=w<=760?w:w-Math.min(340,w*.38);this.view.resize(w,this.root.clientHeight)}
    new ResizeObserver(fit).observe(this.root);fit()
    this.bindPointer(canvas);this.bindKeys()
    this.render()
  }
  private bindPointer(c:HTMLCanvasElement){
    c.addEventListener('pointerdown',e=>{c.setPointerCapture(e.pointerId);this.drag={x:e.clientX,y:e.clientY,pan:e.shiftKey||e.button!==0}})
    c.addEventListener('pointermove',e=>{
      if(!this.drag)return
      const dx=e.clientX-this.drag.x,dy=e.clientY-this.drag.y;this.drag={...this.drag,x:e.clientX,y:e.clientY}
      if(this.drag.pan){this.view.view.panX+=dx;this.view.view.panY+=dy;this.view.invalidate()}else this.view.rotate(dx*.008)
    })
    const end=()=>{this.drag=undefined};c.addEventListener('pointerup',end);c.addEventListener('pointercancel',end)
    c.addEventListener('wheel',e=>{e.preventDefault();this.view.zoom(e.deltaY<0?1.1:1/1.1)},{passive:false})
    c.addEventListener('contextmenu',e=>e.preventDefault())
  }
  private bindKeys(){
    addEventListener('keydown',e=>{
      if((e.target as HTMLElement)?.tagName==='INPUT')return
      const floors=this.model.floors,i=this.view.view.floor===null?-1:floors.indexOf(this.view.view.floor)
      // Up/Down walk through the floors; past either end the view returns to "all floors".
      const step=(d:1|-1)=>{if(i<0)return d>0?floors.at(-1)!:floors[0];const j=i+d;return j<0||j>=floors.length?null:floors[j]}
      if(e.key==='ArrowLeft')this.view.rotate(-Math.PI/12)
      else if(e.key==='ArrowRight')this.view.rotate(Math.PI/12)
      else if(e.key==='ArrowUp')this.setFloor(step(1))
      else if(e.key==='ArrowDown')this.setFloor(step(-1))
      else if(e.key==='0'||e.key==='Escape')this.setFloor(null)
      else return
      e.preventDefault()
    })
  }
  setFloor(f:number|null){this.view.setFloor(f);this.render()}
  setLanguage(l:Language){setLanguage(l);this.render()}
  setPlayer(p?:Player){this.view.setPlayer(p);this.render()}
  private platformOf(id:string){return this.model.platforms.find(p=>p.id===id)}
  private lineChip(id:string){
    const p=this.platformOf(id);if(!p)return esc(id)
    const c=document.createElement('canvas');c.width=c.height=44;drawMark(c.getContext('2d')!,p.code,22,22,20,p.color)
    return `<span class="sm-line"><img alt="" src="${c.toDataURL()}">${esc(lineName(p.code))}</span>`
  }
  /** Rebuild all text; the canvas itself repaints on its own. */
  render(){
    const m=this.model,v=this.view.view
    const name=tr(m.station,place(m.station),m.station)
    const exitsLinked=m.exits.filter(e=>e.linked).length
    const floors=[...m.floors].reverse()
    const ui=this.root.querySelector('.sm-ui')!
    ui.innerHTML=`
      <header class="sm-title"><span class="sm-title-in"><small>${esc(tr('駅構内マップ','Station map','車站立體圖'))}</small><b>${esc(name)}</b></span>
        <em>${esc(tr(`${m.lines.length}路線・出口${m.exits.length}・階層${m.floors.length}`,`${m.lines.length} lines · ${m.exits.length} exits · ${m.floors.length} levels`,`${m.lines.length} 路線・${m.exits.length} 出口・${m.floors.length} 層`))}</em></header>
      <nav class="sm-floors" aria-label="${esc(tr('階','Floor','樓層'))}">
        <button data-floor="all" aria-pressed="${v.floor===null}">${esc(tr('全階','All','全部'))}</button>
        ${floors.map(f=>`<button data-floor="${f}" aria-pressed="${v.floor===f}" title="${esc(this.floorTitle(f))}">${floorLabel(f)}</button>`).join('')}
      </nav>
      <div class="sm-tools">
        <button data-do="left" aria-label="${esc(tr('左へ回す','Rotate left','向左旋轉'))}">⟲</button>
        <button data-do="right" aria-label="${esc(tr('右へ回す','Rotate right','向右旋轉'))}">⟳</button>
        <button data-do="in" aria-label="${esc(tr('拡大','Zoom in','放大'))}">＋</button>
        <button data-do="out" aria-label="${esc(tr('縮小','Zoom out','縮小'))}">－</button>
        <span class="sm-lang">${(['ja','en','zh-Hant'] as Language[]).map(l=>`<button data-lang="${l}" aria-pressed="${document.documentElement.lang===l}">${l==='ja'?'日':l==='en'?'EN':'繁'}</button>`).join('')}</span>
      </div>
      <aside class="sm-side">
        ${m.handBuilt?`<p class="sm-note">${esc(tr('渋谷は手作業で描いた経路（OSM・公開資料）に、調査済みの出口と他路線を重ねています。','Shibuya uses the hand-built route (OSM and published guidance); surveyed exits and other lines are overlaid unlinked.','澀谷使用人工建置的路線（OSM 與公開資料），並疊上已調查的出口與其他路線，未連線。'))}</p>`:''}
        <section><h3>${esc(tr('乗換','Transfers','轉乘'))}</h3>${this.transfers()}</section>
        <section><h3>${esc(tr('出口','Exits','出口'))} <small>${exitsLinked}/${m.exits.length}</small></h3><ul class="sm-exits">${m.exits.map(e=>this.exitItem(e)).join('')||`<li class="sm-none">${esc(tr('調査済みの出口なし','No surveyed exits','無已調查的出口'))}</li>`}</ul></section>
        <section class="sm-legend"><h3>${esc(tr('凡例','Legend','圖例'))}</h3>
          <p><i class="k paid"></i>${esc(tr('改札内','Paid area','閘門內'))} <i class="k unpaid"></i>${esc(tr('改札外','Unpaid','閘門外'))} <i class="k gate"></i>${esc(tr('改札','Gate','閘門'))}</p>
          <p><i class="k stair"></i>${esc(tr('階段','Stairs','樓梯'))} <i class="k esc"></i>${esc(tr('エスカレーター','Escalator','電扶梯'))} <i class="k exit"></i>${esc(tr('出口','Exit','出口'))}</p>
          <p class="sm-fine">${esc(tr('階の高さと通路の経路は模式図です。出口の位置は調査・OSMの座標。破線の出口は経路未接続。','Floor spacing and corridor routes are schematic. Exit positions are surveyed or OSM coordinates; dashed exits have no mapped route.','樓層間距與通道路線為示意；出口位置為調查或 OSM 座標；虛線出口尚無已建路線。'))}</p></section>
      </aside>
      <footer class="sm-hint">${esc(tr('ドラッグで回転・ホイールで拡大・Shift+ドラッグで移動・↑↓で階切替','Drag to rotate · wheel to zoom · Shift-drag to pan · ↑↓ change floor','拖曳旋轉・滾輪縮放・Shift+拖曳平移・↑↓ 切換樓層'))}</footer>`
    ui.querySelectorAll<HTMLButtonElement>('[data-floor]').forEach(b=>b.onclick=()=>this.setFloor(b.dataset.floor==='all'?null:Number(b.dataset.floor)))
    ui.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach(b=>b.onclick=()=>this.setLanguage(b.dataset.lang as Language))
    ui.querySelectorAll<HTMLButtonElement>('[data-do]').forEach(b=>b.onclick=()=>{
      const d=b.dataset.do;if(d==='left')this.view.rotate(-Math.PI/12);else if(d==='right')this.view.rotate(Math.PI/12);else this.view.zoom(d==='in'?1.2:1/1.2)
    })
    ui.querySelectorAll<HTMLElement>('[data-exit]').forEach(li=>{
      li.onmouseenter=()=>{this.view.highlight=li.dataset.exit;this.view.invalidate()}
      li.onmouseleave=()=>{this.view.highlight=undefined;this.view.invalidate()}
    })
    this.view.invalidate()
  }
  private floorTitle(f:number){
    const p=this.model.platforms.filter(p=>p.floor===f).map(p=>lineName(p.code))
    return floorLabel(f)+(p.length?' · '+[...new Set(p)].join(' / '):'')
  }
  private transfers(){
    const m=this.model
    if(!m.transfers.length)return `<p class="sm-none">${esc(tr('この駅に調査済みの乗換はありません','No surveyed transfers here','此站無已調查的轉乘'))}</p>`
    // Two faces of one line pair give the same row; show each distinct line pair / kind / fare area once.
    const seen=new Set<string>(),rows=m.transfers.filter(t=>{
      const k=[this.platformOf(t.a)?.code,this.platformOf(t.b)?.code].sort().join('|')+t.kind+t.paid+(t.summary??'')
      return seen.has(k)?false:(seen.add(k),true)
    })
    return `<ul class="sm-transfers">${rows.map(t=>{
      const en=document.documentElement.lang==='en'&&t.summary?esc(t.summary):esc(T(kindLabel[t.kind]))
      return `<li>${this.lineChip(t.a)}<span class="sm-arrow">⇄</span>${this.lineChip(t.b)}
        <span class="sm-chips"><b class="${t.paid?'paid':'unpaid'}">${esc(t.paid?tr('改札内','Inside gates','閘門內'):tr('改札外','Out of gates','需出閘'))}</b>${t.schematic?`<b class="mut">${esc(tr('模式','Schematic','示意'))}</b>`:''}${t.unverified?`<b class="warn">${esc(tr('要確認','Verify','待確認'))}</b>`:''}</span>
        <small>${en}</small></li>`}).join('')}</ul>`
  }
  private exitItem(e:MapExit){
    const where=e.floor<0?floorLabel(e.floor):''
    const far=this.view.isFar(e)
    return `<li data-exit="${esc(e.key)}" class="${e.linked?'':'unlinked'}${far?' far':''}"${far?` title="${esc(tr('図の範囲外','Outside the pictured area','超出圖面範圍'))}"`:''}><b>${esc(e.id.startsWith('#')?'·':e.id)}</b><span>${esc(T(connectsLabel[e.connects]))}${where?' '+where:''}</span>${e.stepFree?`<i title="${esc(tr('段差なし','Step-free','無障礙'))}">♿︎</i>`:''}</li>`
  }
  /** Look: where `at` (a platform or node id) is, for the "you are here" marker. */
  locate(at:string){return positionOf(this.model,at)}
  dispose(){this.view.dispose();this.root.remove()}
}
