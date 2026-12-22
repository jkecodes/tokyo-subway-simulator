import {lineName,place,setLanguage,tr,type Language} from '../i18n.ts'
import {drawMark} from '../identity.ts'
import {floorLabel,positionOf,routeToExit,type ExitRoute,type MapExit,type MapTransfer,type StationMapModel} from './model.ts'
import {StationMapView,type Player} from './render.ts'
import {SurroundView} from './render2d.ts'
import {loadSurround,SURROUND_RADIUS,type SurroundData} from './surround.ts'

const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!))
const connectsLabel:Record<MapExit['connects'],[string,string,string]>={
  street:['地上','Street','地面'],building:['ビル直結','Building','大樓直通'],underground_mall:['地下街','Underground mall','地下街'],
  station_concourse:['駅コンコース','Station concourse','車站穿堂'],pedestrian_deck:['歩行者デッキ','Pedestrian deck','行人天橋'],other:['その他','Other','其他'],
}
const kindLabel:Record<MapTransfer['kind'],[string,string,string]>={cross:['同じホームで乗換','Same platform','同月台轉乘'],stairs:['階段で乗換','By stairs','經樓梯轉乘'],concourse:['コンコース経由','Via the concourse','經穿堂轉乘']}
const T=(t:[string,string,string])=>tr(t[0],t[1],t[2])
const stepName:Record<ExitRoute['steps'][number]['kind'],[string,string,string]>={walk:['歩行','Walk','步行'],stairs:['階段','Stairs','樓梯'],escalator:['エスカレーター','Escalator','電扶梯'],passage:['連絡通路','Passage','連絡通道']}
export type MapMode='3d'|'2d'

/** The page around the canvas: title plate, floor selector, rotate and language controls, transfers, exits, legend. */
export class StationMapUi{
  readonly view:StationMapView;readonly flat:SurroundView;private root:HTMLElement;private drag?:{x:number;y:number;pan:boolean;sx:number;sy:number}
  private onClose?:()=>void;private keyHandler?:(e:KeyboardEvent)=>void
  mode:MapMode='3d';selected?:string;route:ExitRoute|null=null;surround?:SurroundData;private loading?:Promise<void>;private failed=false
  constructor(parent:HTMLElement,readonly model:StationMapModel,opts:{player?:Player;colour?:(code:string)=>string;/** Shown as a ✕ button and on Esc: the map is an overlay of something else. */onClose?:()=>void}={}){
    this.onClose=opts.onClose
    this.root=document.createElement('div');this.root.id='station-map';parent.append(this.root)
    this.root.innerHTML=`<canvas class="sm-3d" aria-label="station map 3D"></canvas><canvas class="sm-2d" aria-label="station surroundings 2D"></canvas><div class="sm-ui"></div>`
    const canvas=this.root.querySelector<HTMLCanvasElement>('.sm-3d')!,flat=this.root.querySelector<HTMLCanvasElement>('.sm-2d')!
    this.view=new StationMapView(canvas,model);this.view.setPlayer(opts.player)
    this.flat=new SurroundView(flat,model);this.flat.setPlayer(opts.player)
    if(opts.colour)this.flat.codeColour=opts.colour
    this.flat.onPick=key=>this.pickOnMap(key)
    const fit=()=>{
      const w=this.root.clientWidth,h=this.root.clientHeight,phone=w<=760
      this.view.safeRight=this.flat.safeRight=phone?w:w-Math.min(340,w*.38);this.flat.safeBottom=phone?h*.66:h
      this.view.resize(w,h);this.flat.resize(w,h)
    }
    new ResizeObserver(fit).observe(this.root);fit()
    this.bindPointer(canvas);this.bindFlat(flat);this.bindKeys()
    this.root.dataset.mode=this.mode
    this.render()
  }
  private bindPointer(c:HTMLCanvasElement){
    c.addEventListener('pointerdown',e=>{c.setPointerCapture(e.pointerId);this.drag={x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,pan:e.shiftKey||e.button!==0}})
    c.addEventListener('pointermove',e=>{
      if(!this.drag)return
      const dx=e.clientX-this.drag.x,dy=e.clientY-this.drag.y;this.drag={...this.drag,x:e.clientX,y:e.clientY}
      if(this.drag.pan){this.view.view.panX+=dx;this.view.view.panY+=dy;this.view.invalidate()}else this.view.rotate(dx*.008)
    })
    const end=()=>{this.drag=undefined};c.addEventListener('pointercancel',end)
    c.addEventListener('pointerup',e=>{
      const d=this.drag;end()
      if(!d||Math.hypot(e.clientX-d.sx,e.clientY-d.sy)>5)return
      const r=c.getBoundingClientRect(),key=this.view.pick(e.clientX-r.left,e.clientY-r.top)
      if(key)this.pickOnMap(key)
    })
    c.addEventListener('pointermove',e=>{if(this.drag)return;const r=c.getBoundingClientRect();c.style.cursor=this.view.pick(e.clientX-r.left,e.clientY-r.top)?'pointer':''})
    c.addEventListener('wheel',e=>{e.preventDefault();this.view.zoom(e.deltaY<0?1.1:1/1.1)},{passive:false})
    c.addEventListener('contextmenu',e=>e.preventDefault())
  }
  /** North-up plan: drag pans, the wheel zooms about the pointer, a click on an exit goes to the station map. */
  private bindFlat(c:HTMLCanvasElement){
    const at=(e:PointerEvent|WheelEvent):[number,number]=>{const r=c.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
    c.addEventListener('pointerdown',e=>{c.setPointerCapture(e.pointerId);this.drag={x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,pan:true}})
    c.addEventListener('pointermove',e=>{
      if(!this.drag){c.style.cursor=this.flat.pick(...at(e))?'pointer':'';return}
      this.flat.pan(e.clientX-this.drag.x,e.clientY-this.drag.y);this.drag={...this.drag,x:e.clientX,y:e.clientY}
    })
    c.addEventListener('pointerup',e=>{
      const d=this.drag;this.drag=undefined
      if(!d||Math.hypot(e.clientX-d.sx,e.clientY-d.sy)>5)return
      const key=this.flat.pick(...at(e));if(key)this.pickOnMap(key)
    })
    c.addEventListener('pointercancel',()=>{this.drag=undefined})
    c.addEventListener('wheel',e=>{e.preventDefault();this.flat.zoom(e.deltaY<0?1.15:1/1.15,at(e))},{passive:false})
    c.addEventListener('contextmenu',e=>e.preventDefault())
  }
  private bindKeys(){
    this.keyHandler=e=>{
      if((e.target as HTMLElement)?.tagName==='INPUT')return
      if(e.key==='Tab'||e.ctrlKey||e.metaKey||e.altKey)return
      if(e.key==='v'||e.key==='V'){this.setMode(this.mode==='3d'?'2d':'3d');e.preventDefault();return}
      if(e.key==='Escape'&&this.onClose){this.onClose();e.preventDefault();return}
      if(this.mode==='2d'){
        if(e.key==='+'||e.key==='=')this.flat.zoom(1.2);else if(e.key==='-')this.flat.zoom(1/1.2)
        else if(e.key==='0'||e.key==='Escape')this.flat.reset()
        else return
        e.preventDefault();return
      }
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
    }
    addEventListener('keydown',this.keyHandler)
  }
  setFloor(f:number|null){this.view.setFloor(f);this.render()}
  /** 3D = inside the station, 2D = the streets around it. */
  setMode(m:MapMode){
    this.mode=m;this.root.dataset.mode=m
    if(m==='2d')void this.ensureSurround()
    this.render()
  }
  /** Load the streets, buildings, other stations and landmarks once, the first time the plan is asked for. */
  ensureSurround(){
    this.loading??=loadSurround(this.model).then(d=>{this.surround=d;this.flat.setData(d)}).catch(()=>{this.failed=true}).finally(()=>this.render())
    return this.loading
  }
  /** Choose an exit (or none): it is lit in both maps and the walk from its fare gate is worked out for the station map. */
  select(key?:string){
    this.selected=key
    this.route=key?routeToExit(this.model,key):null
    this.view.highlight=this.flat.highlight=key;this.view.route=this.route?.path
    const e=key?this.model.exits.find(x=>x.key===key):undefined
    if(e&&this.mode==='2d')this.flat.reveal(e.x,e.z)
    this.view.invalidate();this.flat.invalidate();this.render()
  }
  /** A click on an exit in the picture: from the station it opens the plan on that exit, from the plan it opens the station on its route. */
  pickOnMap(key:string){
    this.select(key)
    if(this.mode==='3d'){const e=this.model.exits.find(x=>x.key===key);this.setMode('2d');if(e)this.flat.reveal(e.x,e.z)}
    else{this.view.setFloor(null);this.setMode('3d')}
  }
  setLanguage(l:Language){setLanguage(l);this.render()}
  setPlayer(p?:Player){this.view.setPlayer(p);this.flat.setPlayer(p);this.render()}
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
    const floors=[...m.floors].reverse()
    const ui=this.root.querySelector('.sm-ui')!
    ui.innerHTML=`
      <header class="sm-title"><span class="sm-title-in"><small>${esc(this.mode==='3d'?tr('駅構内マップ','Station map','車站立體圖'):tr('駅周辺マップ','Surroundings','車站周邊地圖'))}</small><b>${esc(name)}</b></span>
        <em>${esc(tr(`${m.lines.length}路線・出口${m.exits.length}・階層${m.floors.length}`,`${m.lines.length} lines · ${m.exits.length} exits · ${m.floors.length} levels`,`${m.lines.length} 路線・${m.exits.length} 出口・${m.floors.length} 層`))}</em></header>
      ${this.onClose?`<button class="sm-close" data-close aria-label="${esc(tr('閉じる','Close','關閉'))}">✕ ${esc(tr('閉じる（Esc）','Close (Esc)','關閉（Esc）'))}</button>`:''}
      <div class="sm-modes" role="group" aria-label="${esc(tr('表示切替','View','檢視切換'))}"><button data-mode="3d" aria-pressed="${this.mode==='3d'}">${esc(tr('駅構内 3D','Inside 3D','站內 3D'))}</button><button data-mode="2d" aria-pressed="${this.mode==='2d'}">${esc(tr('周辺 2D','Around 2D','周邊 2D'))}</button></div>
      <div class="sm-floors" role="group" aria-label="${esc(tr('階','Floor','樓層'))}">
        <button data-floor="all" aria-pressed="${v.floor===null}">${esc(tr('全階','All','全部'))}</button>
        ${floors.map(f=>`<button data-floor="${f}" aria-pressed="${v.floor===f}" title="${esc(this.floorTitle(f))}">${floorLabel(f)}</button>`).join('')}
      </div>
      <div class="sm-tools">
        ${this.mode==='3d'?`<button data-do="left" aria-label="${esc(tr('左へ回す','Rotate left','向左旋轉'))}">⟲</button>
        <button data-do="right" aria-label="${esc(tr('右へ回す','Rotate right','向右旋轉'))}">⟳</button>`:`<button data-do="reset" aria-label="${esc(tr('500 m 表示に戻す','Back to 500 m','回到 500 公尺'))}">◎</button>`}
        <button data-do="in" aria-label="${esc(tr('拡大','Zoom in','放大'))}">＋</button>
        <button data-do="out" aria-label="${esc(tr('縮小','Zoom out','縮小'))}">－</button>
        <span class="sm-lang">${(['ja','en','zh-Hant'] as Language[]).map(l=>`<button data-lang="${l}" aria-pressed="${document.documentElement.lang===l}">${l==='ja'?'日':l==='en'?'EN':'繁'}</button>`).join('')}</span>
      </div>
      <aside class="sm-side">${this.mode==='3d'?this.side3d():this.side2d()}</aside>
      <footer class="sm-hint">${esc(this.mode==='3d'?tr('ドラッグで回転・ホイールで拡大・Shift+ドラッグで移動・↑↓で階切替・出口をクリックで周辺図へ','Drag to rotate · wheel to zoom · Shift-drag to pan · ↑↓ change floor · click an exit for the street map','拖曳旋轉・滾輪縮放・Shift+拖曳平移・↑↓ 切換樓層・點出口看周邊地圖'):tr('ドラッグで移動・ホイールで拡大・出口をクリックで駅構内の経路へ・Vで切替','Drag to pan · wheel to zoom · click an exit to see its route inside · V to switch','拖曳平移・滾輪縮放・點出口看站內路線・V 切換'))}</footer>`
    ui.querySelectorAll<HTMLButtonElement>('[data-close]').forEach(b=>b.onclick=()=>this.onClose?.())
    ui.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b=>b.onclick=()=>this.setMode(b.dataset.mode as MapMode))
    ui.querySelectorAll<HTMLButtonElement>('[data-to3d]').forEach(b=>b.onclick=()=>{this.view.setFloor(null);this.setMode('3d')})
    ui.querySelectorAll<HTMLButtonElement>('[data-clear]').forEach(b=>b.onclick=()=>this.select(undefined))
    ui.querySelectorAll<HTMLElement>('[data-focus]').forEach(el=>el.onclick=()=>{const [x,z]=el.dataset.focus!.split(',').map(Number);this.flat.focusOn(x,z)})
    ui.querySelectorAll<HTMLButtonElement>('[data-floor]').forEach(b=>b.onclick=()=>this.setFloor(b.dataset.floor==='all'?null:Number(b.dataset.floor)))
    ui.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach(b=>b.onclick=()=>this.setLanguage(b.dataset.lang as Language))
    ui.querySelectorAll<HTMLButtonElement>('[data-do]').forEach(b=>b.onclick=()=>{
      const d=b.dataset.do;if(this.mode==='2d'){if(d==='in')this.flat.zoom(1.25);else if(d==='out')this.flat.zoom(1/1.25);else this.flat.reset();return}
      if(d==='left')this.view.rotate(-Math.PI/12);else if(d==='right')this.view.rotate(Math.PI/12);else this.view.zoom(d==='in'?1.2:1/1.2)
    })
    ui.querySelectorAll<HTMLElement>('[data-exit]').forEach(li=>{
      li.onmouseenter=()=>{this.view.highlight=this.flat.highlight=li.dataset.exit;this.view.invalidate();this.flat.invalidate()}
      li.onmouseleave=()=>{this.view.highlight=this.flat.highlight=this.selected;this.view.invalidate();this.flat.invalidate()}
      li.onclick=()=>{li.dataset.exit&&this.select(li.dataset.exit);if(this.mode==='3d'&&li.dataset.exit)this.setMode('2d')}
    })
    this.view.invalidate();this.flat.invalidate()
  }
  private side3d(){
    const m=this.model,exitsLinked=m.exits.filter(e=>e.linked).length
    return `${this.selectedBox()}${m.handBuilt?`<p class="sm-note">${esc(tr('渋谷は手作業で描いた経路（OSM・公開資料）に、調査済みの出口と他路線を重ねています。','Shibuya uses the hand-built route (OSM and published guidance); surveyed exits and other lines are overlaid unlinked.','澀谷使用人工建置的路線（OSM 與公開資料），並疊上已調查的出口與其他路線，未連線。'))}</p>`:''}
        <section><h3>${esc(tr('乗換','Transfers','轉乘'))}</h3>${this.transfers()}</section>
        <section><h3>${esc(tr('出口','Exits','出口'))} <small>${exitsLinked}/${m.exits.length}</small></h3><ul class="sm-exits">${m.exits.map(e=>this.exitItem(e)).join('')||`<li class="sm-none">${esc(tr('調査済みの出口なし','No surveyed exits','無已調查的出口'))}</li>`}</ul></section>
        <section class="sm-legend"><h3>${esc(tr('凡例','Legend','圖例'))}</h3>
          <p><i class="k paid"></i>${esc(tr('改札内','Paid area','閘門內'))} <i class="k unpaid"></i>${esc(tr('改札外','Unpaid','閘門外'))} <i class="k gate"></i>${esc(tr('改札','Gate','閘門'))}</p>
          <p><i class="k stair"></i>${esc(tr('階段','Stairs','樓梯'))} <i class="k esc"></i>${esc(tr('エスカレーター','Escalator','電扶梯'))} <i class="k exit"></i>${esc(tr('出口','Exit','出口'))}</p>
          <p class="sm-fine">${esc(tr('階の高さと通路の経路は模式図です。出口の位置は調査・OSMの座標。破線の出口は経路未接続。','Floor spacing and corridor routes are schematic. Exit positions are surveyed or OSM coordinates; dashed exits have no mapped route.','樓層間距與通道路線為示意；出口位置為調查或 OSM 座標；虛線出口尚無已建路線。'))}</p></section>
      `
  }
  /** A fare gate is named after the line it serves (the plan keys it by line code); the hand-built ones by name. */
  private gateName(g?:{id:string}){
    const code=g?.id.replace(/^[A-Z]+:/,''),p=this.model.platforms.find(p=>p.code===code||p.lines.includes(code??''))
    return p?lineName(p.code)+' '+tr('改札','gate','閘門'):tr('改札','Fare gate','閘門')
  }
  private exitName(e:MapExit){return e.names?tr('出口 '+e.names.ja,'Exit '+e.names.en,'出口 '+e.names.zh):tr('出口 '+e.id,'Exit '+e.id,'出口 '+e.id)}
  /** The chosen exit and, in the station map, the way to it from the fare gate (which gate, which stairs, how far). */
  private selectedBox(){
    const e=this.model.exits.find(x=>x.key===this.selected);if(!e)return ''
    const where=T(connectsLabel[e.connects])+(e.detail?' · '+e.detail:'')
    let body=''
    if(this.mode==='3d'){
      const r=this.route
      if(!r)body=`<p class="sm-note">${esc(tr('この出口は座標のみ調査済みで、駅構内の経路はまだ描かれていません（示意なし）。','This exit has a surveyed position but no mapped route inside the station yet.','此出口只有座標，站內路線尚未建置。'))}</p>`
      else{
        const gate=r.gate,gateName=gate?.label==='Hachiko'?tr('ハチ公改札','Hachiko gate','忠犬八公閘門'):gate?.label==='Dogenzaka'?tr('道玄坂改札','Dogenzaka gate','道玄坂閘門'):this.gateName(gate)
        const steps=r.steps.map(st=>{
          const a=st.kind==='stairs'||st.kind==='escalator'?floorLabel(st.from)+'→'+floorLabel(st.to):Math.round(st.metres)+' m'
          return `<li><b>${esc(T(stepName[st.kind]))}</b> ${esc(a)}</li>`
        })
        body=`<ol class="sm-route"><li class="gate"><b>${esc(gateName)}</b> <small>${esc(floorLabel(gate?.floor??0))}</small></li>${steps.join('')}<li class="end"><b>${esc(this.exitName(e))}</b> <small>${esc(floorLabel(e.floor))}</small></li></ol><p class="sm-fine">${esc(tr(`改札から約 ${Math.round(r.metres)} m（模式図上の距離）`,`About ${Math.round(r.metres)} m from the gate (schematic distance)`,`距離閘門約 ${Math.round(r.metres)} 公尺（示意距離）`))}</p>`
      }
    }else{
      body=`${e.stepFree?`<p class="sm-note">♿︎ ${esc(tr('段差なし','Step-free','無障礙'))}</p>`:''}<button class="sm-go" data-to3d>${esc(tr('駅構内の経路を見る (3D)','See the route inside (3D)','看站內路線 (3D)'))}</button>`
    }
    return `<section class="sm-pick"><h3>${esc(tr('選択中の出口','Selected exit','已選出口'))}</h3> <button class="sm-x" data-clear aria-label="${esc(tr('選択解除','Clear','取消選取'))}">×</button>
      <p class="sm-pickname"><b>${esc(this.exitName(e))}</b> <small>${esc(where)}</small></p>${body}</section>`
  }
  private side2d(){
    const m=this.model,d=this.surround
    const name=(n:string,en:string)=>tr(n,en,n)
    const note=this.failed?`<p class="sm-note">${esc(tr('周辺データを読み込めませんでした。','The surroundings could not be loaded.','無法載入周邊資料。'))}</p>`
      :!d?`<p class="sm-note">${esc(tr('周辺データを読み込み中…','Loading the surroundings…','載入周邊資料中…'))}</p>`:''
    const transfers=d?.transfers.length?`<ul class="sm-list">${d.transfers.map(t=>`<li data-focus="${(t.fromXY[0]+t.toXY[0])/2},${(t.fromXY[1]+t.toXY[1])/2}"><b>${esc(place(t.from))} ⇄ ${esc(place(t.to))}</b><span class="sm-chips"><b class="${t.paid?'paid':'unpaid'}">${esc(t.paid?tr('改札内','Inside gates','閘門內'):tr('改札外','Out of gates','需出閘'))}</b><b class="mut">${esc(t.walk?t.walk+' m':tr('直線 '+Math.round(t.distance)+' m・示意','straight '+Math.round(t.distance)+' m · schematic','直線 '+Math.round(t.distance)+' m・示意'))}</b>${t.confidence==='low'?`<b class="warn">${esc(tr('要確認','Verify','待確認'))}</b>`:''}</span><small>${esc(t.summary)}</small></li>`).join('')}</ul>`
      :`<p class="sm-none">${esc(tr('この駅に駅名の異なる地上乗換はありません','No different-name street transfer at this station','此站無站名不同的地面轉乘'))}</p>`
    const stations=d?.stations.length?`<ul class="sm-list">${d.stations.slice(0,12).map(s=>`<li data-focus="${s.x},${s.z}"><b>${esc(name(s.name,place(s.name)))}</b> <span>${Math.round(s.distance)} m</span><small>${esc(s.codes.map(c=>lineName(c)).slice(0,4).join(' · '))}</small></li>`).join('')}</ul>`
      :d?`<p class="sm-none">${esc(tr('範囲内に他の駅はありません','No other station in range','範圍內無其他車站'))}</p>`:''
    const marks=d?.landmarks.length?`<ul class="sm-list">${d.landmarks.slice(0,10).map(l=>`<li data-focus="${l.x},${l.z}"><b>${esc(l.name)}</b> <span>${Math.round(l.distance)} m</span></li>`).join('')}</ul>`
      :d?`<p class="sm-none">${esc(tr('範囲内に登録済みのランドマークはありません','No catalogued landmark in range','範圍內無已收錄的地標'))}</p>`:''
    return `${this.selectedBox()}${note}
      <section><h3>${esc(tr('出口','Exits','出口'))} <small>${m.exits.length}</small></h3><ul class="sm-exits">${m.exits.map(e=>this.exitItem(e)).join('')||`<li class="sm-none">${esc(tr('調査済みの出口なし','No surveyed exits','無已調查的出口'))}</li>`}</ul></section>
      <section><h3>${esc(tr('駅名が違う乗換（地上）','Street transfers','地面轉乘（不同站名）'))}</h3>${transfers}</section>
      <section><h3>${esc(tr('周辺の駅','Nearby stations','附近車站'))}</h3>${stations}</section>
      <section><h3>${esc(tr('ランドマーク','Landmarks','地標'))}</h3>${marks}</section>
      <section class="sm-legend"><h3>${esc(tr('凡例','Legend','圖例'))}</h3>
        <p><i class="k exit"></i>${esc(tr('出口（赤＝駅内経路あり）','Exit (red = route mapped)','出口（紅＝站內有路線）'))} <i class="k exit grey"></i>${esc(tr('経路なし','no route','無路線'))}</p>
        <p><i class="k street"></i>${esc(tr('道路','Street','道路'))} <i class="k block"></i>${esc(tr('建物','Building','建築'))} <i class="k sw"></i>${esc(tr('歩道帯（示意）','Sidewalk band (schematic)','人行道帶（示意）'))}</p>
        <p><i class="k paid"></i>${esc(tr('地上乗換（直線・示意）','Street transfer (straight line, schematic)','地面轉乘（直線・示意）'))}</p>
        <p class="sm-fine">${esc(tr(`北が上・破線の円は半径 ${SURROUND_RADIUS} m。点線の長方形は地下ホーム位置（駅の計画から投影・示意）。ランドマーク名は英語のみ。`,`North is up; the dashed circle is ${SURROUND_RADIUS} m. Dotted rectangles are the underground platforms projected from the station plan (schematic). Landmark names exist in English only.`,`北在上；虛線圓為半徑 ${SURROUND_RADIUS} 公尺；點線方塊為由車站計畫投影的地下月台（示意）；地標名稱僅有英文。`))}</p></section>`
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
  dispose(){if(this.keyHandler)removeEventListener('keydown',this.keyHandler);this.view.dispose();this.flat.dispose();this.root.remove()}
}
