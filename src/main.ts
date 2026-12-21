import {enablePanelKeys} from './controls/panel-keys.ts'
import {resolveBinding} from './controls/bindings.ts'
import {formationLine,formationOptions,needsProxy,stockById} from './station-picker/formation.ts'
import {boardingType,throughChain,titleLine} from './station-picker/presentation.ts'
import {graphFor} from './station-picker/stations.ts'
import {openStationPicker,openLineRoutes,legend} from './station-picker/dialog.ts'
import {commuterCard} from './train/commuter-card.ts'
import {privateCard} from './private-rail/catalog.ts'
import '@fontsource-variable/inter'
import '@fontsource-variable/noto-sans-jp'
import '@fontsource/barlow-condensed/600.css'
import './style.css'
import './language.css'
import {baseCode as hostCodeForStock,throughRoutes} from './through.ts'
import {lines,lineMenuCodes,operatorGroup,loadNetwork,mainCode,home,jst,terminal,routeName,destName,destIndex,progressAt,type Feed,type Journey,type Vehicle,type Dir,type Line} from './lines.ts'
import {RailMap,type Pick} from './map.ts'
import {icon,$,all,action,badge,jstatus,prefs,savePrefs,toast,escape,basis,rowText,volumeIcon,clockText,operatorLabel,type Preferences} from './ui.ts'
import {displayCode,displayLine,displayText} from './identity.ts'
import {search,stationDialog,modal,lineList,trainDialog,settings,serviceDialog,directions,stoppingPattern,help,credits} from './dialogs.ts'
import {serviceName,stationRun} from './services.ts'
import {shell,renderChrome} from './shell.ts'
import {tr,isEnglish,applyDocumentLanguage,setLanguage,stationName,lineName,operatorName,place,modelName,type Language} from './i18n.ts'
import type {Mode} from './simulation.ts'
import type {Game} from './game.ts'

const app=$('#app')
const delay=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))
async function init(){
  applyDocumentLanguage()
  const hero=document.createElement('link')
  hero.rel='preload';hero.as='image';hero.href='/art/photo/G.webp'
  document.head.appendChild(hero)
  const net=await loadNetwork()
  app.innerHTML=shell
  renderChrome()
  let journey=home(net.G)
  let active:Game|undefined
  let feed:Feed|undefined
  let vehicles:Vehicle[]=[]
  let refreshTimer=0,loading=false,request=0,lastRequest=0
  const dlg=$<HTMLDialogElement>('#modal')
  const map=new RailMap($('#geography'),net,journey)
  new ResizeObserver(()=>{
    const list=$('.line-buttons')
    if(!list||list.scrollWidth<=list.clientWidth)return
    const current=$('[aria-pressed=true]',list) as HTMLElement|null
    if(!current)return
    const x=current.offsetLeft-list.offsetLeft
    if(x<list.scrollLeft||x+current.offsetWidth>list.scrollLeft+list.clientWidth){
      list.scrollLeft=x-(list.clientWidth-current.offsetWidth)/2
    }
  }).observe($('#railbar'))
  let gameDialogRestore:(()=>void)|undefined
  const close=()=>{if(dlg.open)dlg.close();$('#layers').hidden=true
    const restore=gameDialogRestore;gameDialogRestore=undefined;restore?.()
  }
  dlg.addEventListener('cancel',e=>{if(gameDialogRestore){e.preventDefault();close()}})
  const openGameDialog=(open:()=>void)=>{
    if(!dlg.open)gameDialogRestore=active?.pausePointerForPanel()
    open()
    if(!dlg.open){const restore=gameDialogRestore;gameDialogRestore=undefined;restore?.()}
  }
  const status=()=>serviceDialog(net,feed,loading)
  function tools(){
    all('.sound').forEach(el=>{
      el.innerHTML=volumeIcon(prefs.muted||!prefs.volume)
      el.setAttribute('aria-pressed',String(!prefs.muted&&!!prefs.volume))
      el.title=prefs.muted?tr('音をオン','Unmute'):tr('音をオフ','Mute')
      el.setAttribute('aria-label',el.title)
    })
    all('.full').forEach(el=>el.innerHTML=icon(document.fullscreenElement?'Minimize':'Fullscreen',19))
  }
  function changeLanguage(code:Language){
    setLanguage(code)
    close()
    $('#toast').hidden=true
    renderChrome(!!active?.onMap)
    renderCard()
    layers()
    map.refreshLanguage()
    active?.refreshLanguage()
    clock();sync();tools()
    const control=$('[data-lang="'+code+'"]')
    control.focus({preventScroll:true})
    document.fonts.ready.then(()=>map.invalidate())
  }
  function clock(){
    const now=jst(Date.now())
    $('#jst').innerHTML=clockText(now)
  }
  function sync(){
    const live=feed?.trains.length??0
    const online=$('#online')
    const freshData=!!feed&&Date.now()-feed.now<90000
    const connected=freshData&&Object.values(feed!.feeds).some(x=>x.state==='ok')
    const hasPositions=feed?.feeds.toeiTrains?.state==='ok'
    online.className=connected?'live':''
    $('span',online).textContent=connected?hasPositions?'LIVE':tr('運行情報','Status'):tr('オフライン','Offline')
    online.setAttribute('aria-label',tr('運行状況','Service status')+' · '+$('span',online).textContent)
    online.title=connected?tr(
      `${displayLine('A').operator}の実位置 ${live}本 ・ 推定 ${feed!.estimates.length}本　最終照会 ${jst(feed!.now)}`,
      `${displayLine('A').operatorEn} · ${live} tracked · ${feed!.estimates.length} estimated · Updated ${jst(feed!.now)} JST`,
      `${operatorName('A')}・追蹤 ${live} 班・推估 ${feed!.estimates.length} 班・更新於 ${jst(feed!.now)}（日本時間）`
    ):tr('リアルタイム情報なし','Live data unavailable')
    $('#live-count').textContent=vehicles.length?String(vehicles.length):''
    $('#number-live').textContent=live+tr(' 本','',' 班')
    $('#number-model').textContent=(feed?.estimates.length??0)+tr(' 本','',' 班')
    $('#service-alert').hidden=!feed||!Object.values(feed.lines).some(s=>s.status==='disrupted')
    if($('#line-status'))$('#line-status').innerHTML=jstatus(feed?.lines[journey.line.code])
    if(dlg.open&&dlg.dataset.kind==='status'){
      const y=$('#dialog-content').scrollTop
      status();$('#dialog-content').scrollTop=y
    }
    if(dlg.open&&dlg.dataset.kind==='trains'){
      const filter=$<HTMLSelectElement>('#train-filter')
      const focused=document.activeElement
      if(focused!==filter){
        const id=(focused as HTMLElement|null)?.dataset.vehicle
        const y=$('#dialog-content').scrollTop
        trainDialog(net,journey,vehicles,filter.value)
        $('#dialog-content').scrollTop=y
        if(id)all('[data-vehicle]').find(b=>b.dataset.vehicle===id)?.focus({preventScroll:true})
      }
    }
  }
  async function poll(){
    if(loading)return
    loading=true;lastRequest=Date.now();clearTimeout(refreshTimer)
    try{
      const res=await fetch('/api/live',{cache:'no-store',signal:AbortSignal.timeout(11500)})
      if(!res.ok)throw new Error('No live service')
      const data:Feed=await res.json()
      if(!data.lines||!Array.isArray(data.trains)||!Array.isArray(data.estimates))throw new Error('Unexpected data')
      feed=data
      vehicles=[...feed.trains,...feed.estimates]
      map.setFeed(vehicles,feed.now)
      if(journey.train){
        const updated=vehicles.find(t=>t.id===journey.train?.id)
        if(updated&&updated.from!==updated.destinationIndex)select({line:journey.line,start:updated.from,dir:updated.dir,train:updated},'none',false)
        else if(!active){
          const line=journey.line,start=updated?.from??journey.start
          select({line,start,dir:start===line.stops.length-1?-1:start===0?1:journey.dir},'none',false)
          toast(tr('選択列車の追跡が終了したため、駅からの出発に切り替えました','Train tracking ended. You can start a new trip from this station.'))
        }
      }
    }catch{
      if(!feed||Date.now()-feed.now>65000){
        feed=undefined;vehicles=[];map.setFeed([],0)
        if(journey.train)select({line:journey.line,start:journey.start,dir:journey.dir},'none',false)
      }
    }finally{
      sync();loading=false
      refreshTimer=window.setTimeout(poll,document.hidden?45000:15000)
    }
  }

  /** Lines with a photograph; the others get a drawn train in the line colour. */
  const photoCodes=new Set(['G','M','H','T','C','Y','Z','N','F','A','I','S','E'])
  const trainArt=(color:string,cars:number)=>{
    const w=1000/cars,body=(i:number)=>`<g transform="translate(${i*w+6} 0)"><rect x="0" y="112" width="${w-12}" height="92" rx="10" fill="#d9dee5"/><rect x="0" y="150" width="${w-12}" height="14" fill="${color}"/><rect x="${w*.1}" y="124" width="${w*.18}" height="40" rx="4" fill="#27333f"/><rect x="${w*.4}" y="124" width="${w*.18}" height="40" rx="4" fill="#27333f"/><rect x="${w*.7}" y="124" width="${w*.18}" height="40" rx="4" fill="#27333f"/><rect x="0" y="196" width="${w-12}" height="8" fill="#3a4654"/></g>`
    return `<svg class="train-photo" viewBox="0 -110 1000 540" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${tr('車両イメージ','Train illustration')}"><defs><linearGradient id="art-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#101923"/><stop offset="1" stop-color="#1d2a38"/></linearGradient></defs><rect y="-110" width="1000" height="540" fill="url(#art-sky)"/><rect y="204" width="1000" height="226" fill="#0c131b"/><rect y="214" width="1000" height="3" fill="${color}" opacity=".7"/>${Array.from({length:cars},(_,i)=>body(i)).join('')}</svg>`
  }
  /** Line group shown in the bottom bar; null follows the selected line. */
  let railGroup:string|null=null
  function renderCard(){
    const scroller=$('.line-buttons')
    const old=Number(scroller?.scrollLeft||0)
    const previous=scroller?.querySelector<HTMLElement>('[aria-pressed=true]')?.dataset.line
    const {line,start,train}=journey
    const host=titleLine(net,journey),code=mainCode(host.code),end=destIndex(journey)
    const label=displayLine(host.code)
    const origin=line.stops[start],destination=line.stops[end]
    const stock=formationLine(net,journey),options=formationOptions(line.code,journey.service),model=modelName(stock)
    const track=train?rowText(train,line):stationName(origin)
    const rawDest=train?.destination||destName(journey)
    const short=place(rawDest)
    const through=rawDest!==destination.name
    document.documentElement.style.setProperty('--route',line.color)
    const photoCode=stock.train.code,photo=commuterCard(photoCode,stock.train.series,stock.train.count)||privateCard(photoCode)||(photoCodes.has(photoCode)?'/art/photo/'+photoCode+'.webp':'')
    const title=lineName(host.code)
    const type=escape(boardingType(serviceName(journey)))
    const vehicleText=train?`<button data-do="trains" class="journey-source" title="${escape(train.number)} · ${type}">${icon('Radio',15)}<b>${escape(train.number)} · ${type}</b> <span>${basis(train)}${train.basis==='live'?'　'+jst(train.updatedAt):''}</span>${icon('ChevronRight',14)}</button>`:
      `<button data-do="pattern" class="journey-source run-choice ${journey.service?'fast':''}">${icon('Route',16)}<b>${type}</b>
        <span>${tr('種別・停車駅','Service & stops')}</span>${icon('ChevronDown',15)}</button>`
    $('#card').innerHTML=`<div class="card-heading">
        <button data-do="lines" id="choose-line">${badge(host,host.code)}
          <span class="line-name"><span class="operator-name">${operatorLabel(host.code)}</span><strong>${title}</strong><small lang="${tr('en','ja')}"> ${throughRoutes[line.code]?tr('直通運転','Through service')+' · '+escape(short):tr(label.en,label.name)}</small></span>${icon('ChevronDown',16)}</button>
        <button data-do="status" id="line-status">${jstatus(feed?.lines[line.code])}</button>
        ${action('collapse','X',tr('車両パネルを閉じる','Collapse train panel'),17,'hide-card')}
      </div>
      <div class="art">
        ${photo?`<img class="train-photo" src="${photo}" alt="${operatorName(net[stock.train.code]?stock.train.code:host.code)} ${model}${tr(' 車両イメージ',' train')}" fetchpriority="high">`:trainArt(stock.color,Math.min(stock.train.count,5))}
        ${!train&&options.length>1?`<button class="art-label formation-change" data-do="formation" aria-label="${tr('車型を選ぶ','Choose model')}: ${model}" title="${tr('車型を選ぶ','Choose model')}">`:'<div class="art-label">'}<strong>${model}</strong>${photoCode==='JY'?'<span>'+tr('八王子〜高麗川の車型','Hachioji–Komagawa stock')+'</span>':photoCode==='JD'?'<span>'+tr('大宮〜川越の車型','Omiya–Kawagoe stock')+'</span>':''}<span>${stock.train.count}${tr('両編成',' cars')}</span>${!train&&options.length>1?icon('ChevronDown',13)+'</button>':'</div>'}
        <button class="switch-model" data-do="trains" title="${tr('運行中の列車を選択','Pick a train on this line')}">${icon('TrainFront',15)}${tr('列車選択','Pick train')}${icon('ChevronRight',13)}</button>
      </div>
      <div class="choices">
        ${vehicleText}
        ${needsProxy(journey)?'<small class="formation-note">'+tr('専用車両未収録：代替モデルで再現します。','Dedicated train not modeled; a stand-in is used.')+'</small>':''}
        ${throughRoutes[line.code]?'<div class="journey-chain">'+escape(throughChain(line.code,journey.dir))+'</div>':''}
        <div class="journey">
          <div class="dots"><i></i><i></i></div>
          <button data-do="stations" class="choose" aria-label="${tr('出発駅','From')} ${stationName(origin)}" title="${escape(track)}">
            <span>${train?tr('現在地','At'):tr('出発駅','From')}</span>
            <strong class="${track.length>(isEnglish()?13:7)?'long':''}">${escape(track)}</strong>
            ${train?'':'<small>'+displayCode(origin.code)+'</small>'}${icon('ChevronDown',15)}
          </button>
          <button data-do="directions" class="choose" aria-label="${tr('行き先','To')} ${escape(short)}" title="${escape(short)}">
            <span>${tr('行き先','To')}</span><strong class="${short.length>(isEnglish()?13:6)?'long':''}">${escape(short)}${tr('<em> 行</em>','')}</strong>
            ${!through?'<small>'+displayCode(destination.code)+'</small>':''}${icon('ChevronDown',15)}
          </button>
          ${action('reverse','ArrowUpDown',tr('反対方面に切り替え','Reverse direction'),17)}
        </div>
        ${train&&through?'<span class="boundary">'+tr('シミュレーションは '+destination.name+' まで','Playable as far as '+stationName(destination),'可搭乘至'+stationName(destination))+'</span>':''}
        <div class="actions">
          <button class="btn light" data-do="ride">${icon('Armchair',19)}${tr('乗車する','Ride')}</button>
          <button class="btn amber" data-do="drive">${icon('Gauge',20,2.1)}${tr('運転する','Drive')}</button>
        </div>
      </div>`
    $('#selected-marker button').innerHTML=`<span class="mark-label">${train?icon('TrainFront',16):'<span>'+displayCode(origin.code)+'</span>'}<b>${train?escape(train.number):stationName(origin)}</b></span>`
    $('#selected-marker button').dataset.do=train?'trains':'board-current'
    const group=railGroup??operatorGroup(code)
    $('#railbar').innerHTML=`<button class="line-menu" data-do="lines">${icon('List',17)}<span>${tr('路線','Lines')}</span></button><div class="rail-groups">${[['G',tr('メトロ','Metro')],['A',tr('都営','Toei')],['J','JR'],['TQ',tr('東急','Tokyu')],['PR',tr('ほかの私鉄','Private rail')]].map(([g,name])=>`<button data-group="${g}" aria-pressed="${g===group}">${name}</button>`).join('')}</div><div class="line-buttons">${lines.filter(k=>operatorGroup(k)===group).map(k=>
      `<button data-line="${k}" title="${routeName(net[k])}" aria-label="${routeName(net[k])}" aria-pressed="${code===k}" class="${k==='A'?'toei':''}" style="--line:${net[k].color}">${badge(net[k],k)}</button>`).join('')}</div>`
    $('#expand').innerHTML=badge(host)+title+icon('ChevronRight',16)
    const list=$('.line-buttons')
    if(list.scrollWidth>list.clientWidth){
      if(code===previous)list.scrollLeft=old
      else{
        const current=$('[aria-pressed=true]',list) as HTMLElement|null
        if(current)list.scrollLeft=current.offsetLeft-list.offsetLeft-list.clientWidth/2+current.offsetWidth/2
      }
    }
  }
  function select(plan:Journey,fly:'none'|'center'|'fit'|'reveal'='none',reopen=true){
    if(reopen)close()
    if(!plan.train&&!plan.stockCode&&journey.line===plan.line&&!journey.train&&journey.stockCode)plan={...plan,stockCode:journey.stockCode}
    journey=plan
    if(reopen){
      $('#card').hidden=false;$('#expand').hidden=true
      $('#geography').classList.remove('reduced')
    }
    renderCard();map.setJourney(plan,fly)
  }
  function chooseStation(line:Line,start:number,fly:'none'|'center'|'reveal'='reveal'){
    const dir=start===line.stops.length-1?-1:start===0?1:journey.line===line?journey.dir:1
    fromStation(line,start,dir,fly)
  }
  function fromStation(line:Line,start:number,dir:Dir,fly:'none'|'center'|'reveal'){
    const wanted=line===journey.line?journey.service?.id:undefined
    const next=stationRun(line,start,dir,wanted)
    select(next,fly)
    if(wanted&&!next.service)toast(tr('この駅・方面では各駅停車に切り替えました。','Switched to local for this station and direction.'))
  }
  function chooseTrain(t:Vehicle){
    const line=net[t.line]
    if((t.destinationIndex-t.from)*t.dir<=0){
      chooseStation(line,t.from,'center')
      toast(tr('この列車は終着です。この駅から新しく出発できます。','This train has reached its last stop. Start a new trip from here.'));return
    }
    select({line,start:t.from,dir:t.dir,train:t},'center')
  }
  function clickStation(p:Pick){
    const graph=graphFor(net),marker=p.marker??graph.of(p)
    openStationPicker(graph,marker,modal,plan=>select(plan,'center'),map.solo?journey.line:undefined)
  }
  map.onPick=p=>p.train?chooseTrain(p.train):clickStation(p)
  map.onStation=clickStation
  map.onBlank=()=>{$('#layers').hidden=true}
  function layers(){
    const layer=$('#layers')
    layer.innerHTML=`<h3>${tr('地図の表示','Map layers')}</h3>${([['solo',tr('選択路線のみ','Selected line only'),map.solo],['city',tr('市街地','City map'),map.cityVisible],['labels',tr('駅名','Station names'),map.labels]] as const).map(([k,name,state])=>
     `<button class="check" data-toggle="${k}" role="switch" aria-checked="${state}"><span>${name}</span><i></i></button>`).join('')}
     <h3>${tr('列車の表示','Trains')}</h3><div class="pills">${[['all',tr('すべて','All')],['live',tr('実データ','Live')],['off',tr('なし','Off')]].map(([k,l])=>`<button data-show="${k}" aria-pressed="${map.trains===k}">${l}</button>`).join('')}</div>
     <button data-do="rail-atlas" class="link-row">${icon('MapIcon',16)}${tr('東京の鉄道実線形図','Tokyo rail atlas · real alignments')}</button>
     ${legend()}
     <button data-do="line-fit" class="link-row">${icon('Route',16)}${tr('路線全体を表示','Show whole line')}</button>`
    $('#map-key').hidden=map.trains==='off'
    $('#map-key span:last-child').hidden=map.trains==='live'
  }
  function sound(){
    prefs.muted=!prefs.muted
    if(!prefs.muted&&!prefs.volume)prefs.volume=.5
    savePrefs();tools();active?.applySettings()
    if(!active)toast(prefs.muted?tr('走行音をオフにしました','Sound off'):tr('乗車・運転時の走行音をオンにしました','Train sounds on'),1700)
  }
  function full(){
    (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>toast(tr('このブラウザでは全画面にできません','Full screen is unavailable in this browser.')))
  }
  function preference(k:keyof Preferences,v:string){
    Object.assign(prefs,{[k]:v==='true'?true:v==='false'?false:v})
    all('[data-pref="'+k+'"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.val===v)))
    savePrefs();tools();active?.applySettings()
  }
  function back(){
    request++;$('#loading').hidden=true
    active?.dispose();active=undefined
    $('#game').hidden=true;$('#hub').hidden=false
    map.player=undefined;$('#continue').hidden=true
    map.setVisible(true);close();tools()
  }
  function chart(line:Line,d:number,dir:Dir){
    $('#game').hidden=true;$('#hub').hidden=false;$('#continue').hidden=false
    map.setVisible(true);map.showPlayer(line,d,dir)
    tools()
  }
  function continueGame(){
    if(!active?.onMap||!map.player)return
    close()
    $('#continue').hidden=true;map.player=undefined
    map.setVisible(false);$('#game').hidden=false;$('#hub').hidden=true
    active.fromMap()
  }
  async function play(mode:Mode,plan=journey,landing?:import('./game.ts').Landing){
    close()
    if(plan===journey&&plan.train&&feed){
      plan={...plan,train:{...plan.train,progress:progressAt(plan.train,(Date.now()-feed.now)/1000)}}
    }
    const token=++request
    $('#continue').hidden=true;map.player=undefined
    $('#loading').hidden=false
    $('#preparing').textContent=lineName(titleLine(net,plan).code)+tr('　',' · ')+modelName(formationLine(net,plan))
    $('#loading-message').textContent=tr('車両を準備中','Preparing train')
    let audio=active?.audioContext
    if(!audio&&window.AudioContext){
      try{audio=new AudioContext({latencyHint:'interactive'})}catch{/* A muted trip is still playable. */}
    }
    void audio?.resume().catch(()=>{})
    active?.dispose(true);active=undefined
    try{
      await delay()
      const {Game}=await import('./game.ts')
      if(token!==request){void audio?.close();return}
      const game=new Game(net,plan,mode,audio,{
        back,chart,restart:(m,p,l)=>void play(m,p,l),
        settings:()=>openGameDialog(()=>{settings();tools()}),help:()=>openGameDialog(help),
        message:text=>$('#loading-message').textContent=displayText(text),
        full,sound,vehicles:()=>({vehicles,now:feed?.now??0})
      })
      active=game
      map.setVisible(false)
      $('#hub').hidden=true;$('#game').hidden=false
      await game.open(landing)
      if(token!==request)return
      $('#loading').hidden=true;tools()
      game.begin()
    }catch(e){
      if(token!==request)return
      if(!active)void audio?.close()
      back()
      const graphics=e instanceof Error&&/webgl|graphics context/i.test(e.message)
      const message=graphics?tr(
        'このブラウザで WebGL 2 を開始できません。別のタブを閉じ、端末の標準ブラウザで開き直してください。地図と運行情報はそのまま利用できます。',
        'WebGL 2 couldn’t start. Close unused tabs or open the game in your regular browser. The map and service status are still available.'):
        tr('車両や線路の読み込みに失敗しました。接続を確認してもう一度お試しください。','Some train or track assets failed to load. Check your connection and try again.')
      modal(tr('乗車を開始できません','Unable to start the trip'),`<p class="note">${message}</p>
        <button class="btn amber" id="retry-trip">${tr('もう一度試す','Try again')}</button>
        <button class="link-row" data-do="dismiss">${tr('路線マップへ戻る','Back to the map')}</button>`,'retry')
      $('#retry-trip').onclick=()=>void play(mode,plan)
    }
  }
  function execute(k:string){
    const {line,start,dir}=journey
    switch(k){
      case 'dismiss':close();break
      case 'continue':continueGame();break
      case 'map-home':map.home();break
      case 'collapse':$('#card').hidden=true;$('#expand').hidden=false;$('#geography').classList.add('reduced');map.invalidate();break
      case 'expand':$('#card').hidden=false;$('#expand').hidden=true;$('#geography').classList.remove('reduced');map.invalidate();break
      case 'search':search(net,journey);break
      case 'lines':modal(tr('路線を選択','Choose a line'),lineList(net,lineMenuCodes(),line.code,false,true),'lines');break
      case 'board-current':clickStation({line,index:start,marker:graphFor(net).of({line,index:start},dir)});break
      case 'stations':stationDialog(net,journey);break
      case 'directions':directions(journey);break
      case 'pattern':stoppingPattern(net,journey,plan=>select(plan,plan.service||plan.line!==line||plan.start!==start?'fit':'none'));break
      case 'reverse':{
        const flip=dir===1?-1:1
        const atEnd=terminal(line,flip)===start
        fromStation(line,atEnd?destIndex(journey):start,flip,'reveal');break
      }
      case 'formation':{
        if(journey.train||formationOptions(line.code,journey.service).length<2)break
        const current=formationLine(net,journey).train.code
        modal(tr('車型を選ぶ','Choose model'),formationOptions(line.code,journey.service).map(code=>{
          const stock=stockById(net,line,code);return `<button class="link-row" data-stock="${code}" aria-pressed="${current===code}"><b>${modelName(stock)}</b> · ${stock.train.count}${tr('両編成',' cars')} · ${operatorName(net[code]?code:hostCodeForStock(line.code))} ${current===code?'✓':''}</button>`
        }).join('')+'<p class="note">'+tr('シミュレーション用の車型です。実際の運用車両を示すものではありません。','Simulation model, not a live rolling-stock assignment.')+'</p>','formation')
        break
      }
      case 'trains':trainDialog(net,journey,vehicles);break
      case 'status':status();break
      case 'refresh':void poll();break
      case 'layers':layers();$('#layers').hidden=!$('#layers').hidden;break
      case 'locate':map.locate();break
      case 'fit':map.fit();break
      case 'rail-atlas':$('#layers').hidden=true;void import('./rail-atlas/atlas.ts').then(m=>{map.setVisible(false);return m.openRailAtlas(()=>map.setVisible(true))});break
      case 'line-fit':map.fit(line);close();break
      case 'in':map.zoom(1.5);break
      case 'out':map.zoom(1/1.5);break
      case 'settings':settings();tools();break
      case 'help':help();break
      case 'credits':credits();break
      case 'sound':sound();break
      case 'full':full();break
      case 'ride':case 'drive':void play(k);break
      case 'cancel-load':back();break
    }
  }
  app.addEventListener('click',ev=>{
    const el=ev.target as HTMLElement
    if(el===dlg){const b=dlg.getBoundingClientRect();if(ev.clientX<b.left||ev.clientX>b.right||ev.clientY<b.top||ev.clientY>b.bottom)close();return}
    if(!el.closest('#map-flags'))$('#layers').hidden=true
    const button=el.closest<HTMLButtonElement>('button')
    if(!button||button.disabled)return
    const a=button.dataset
    if(a.lang==='en'||a.lang==='ja'||a.lang==='zh-Hant')changeLanguage(a.lang)
    else if(a.do)execute(a.do)
    else if(a.stock&&!journey.train&&formationOptions(journey.line.code,journey.service).includes(a.stock))select({...journey,stockCode:a.stock})
    else if(a.group){railGroup=a.group;renderCard()}
    else if(a.family){
      const line=net[a.family],routes=[line,...Object.keys(throughRoutes).filter(r=>throughRoutes[r].includes(line.code)).map(r=>net[r])]
      openLineRoutes(line,routes,modal,route=>{railGroup=null;select({...home(route),hostCode:line.code},'fit')})
    }else if(a.line){railGroup=null;select(home(net[a.line]),'fit')}
    else if(a.branch)stationDialog(net,home(net[a.branch]))
    else if(a.boardStop){
      const [code,i]=a.boardStop.split(',');const line=net[code],graph=graphFor(net)
      openStationPicker(graph,graph.of({line,index:+i}),modal,plan=>select(plan,'center'))
    }else if(a.stop){
      const [code,index]=a.stop.split(',')
      const line=net[code],graph=graphFor(net),marker=graph.of({line,index:+index})
      if(!throughRoutes[code]&&marker.boardings.some(b=>b.host===line&&b.line!==line))
        openStationPicker(graph,marker,modal,plan=>select(plan,'center'),undefined,line)
      else chooseStation(line,Number(index),'center')
    }else if(a.service){const plan=home(net[a.service]);select(plan,'fit');trainDialog(net,plan,vehicles)}
    else if(a.vehicle){
      const t=vehicles.find(v=>v.id===a.vehicle)
      if(t)chooseTrain(t)
      else{trainDialog(net,journey,vehicles);toast(tr('列車一覧を更新しました','Train list updated'))}
    }else if(a.dir){
      fromStation(journey.line,journey.start,Number(a.dir) as Dir,'reveal')
    }else if(a.pref&&a.val)preference(a.pref as keyof Preferences,a.val)
    else if(a.toggle||a.show){
      if(a.toggle==='solo')map.solo=!map.solo
      if(a.toggle==='labels')map.labels=!map.labels
      if(a.toggle==='city')map.cityVisible=!map.cityVisible
      if(a.show)map.trains=a.show as typeof map.trains
      layers();map.invalidate()
    }
  })
  app.addEventListener('input',ev=>{
    const el=ev.target as HTMLInputElement
    if(el.dataset.range==='volume'){
      prefs.volume=Number(el.value)*.01;prefs.muted=prefs.volume===0
      $('#vol-val').textContent=el.value+'%';tools();savePrefs();active?.applySettings()
    }
  })
  window.addEventListener('keydown',ev=>{
    if(ev.metaKey||ev.ctrlKey||ev.altKey||ev.isComposing||document.querySelector('dialog[open]')||ev.composedPath().some(el=>el instanceof HTMLElement&&(el.isContentEditable||el.matches('input,textarea,select,[role=textbox]'))))return
    if(ev.shiftKey&&ev.code==='Slash')return // shortcut help owns ?
    const context=!$('#loading').hidden?'loading':active?.onMap?'chart':active?.walking?'platform':active?'ride':'map'
    const key=resolveBinding(context,ev.code,prefs.powerKey)
    if(context==='loading'){if(key==='back'&&!ev.repeat)back();return}
    if(key==='sound'){if(!ev.repeat)sound();return}
    if(key==='full'){if(!ev.repeat)full();return}
    if(key==='map-return'){if(!ev.repeat)continueGame();return}
    if(active&&!active.onMap){active.key(ev);return}
    if(key==='search'){ev.preventDefault();if(!ev.repeat)search(net,journey)}
    else if(key==='back'&&!ev.repeat)close()
    else if(key==='map-zoom-in'&&(ev.key==='+'||ev.code==='NumpadAdd'))map.zoom(1.55)
    else if(key==='map-zoom-out')map.zoom(1/1.55)
  })
  document.addEventListener('fullscreenchange',tools)
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)active?.autoPause()
    else if(Date.now()-lastRequest>15000)void poll()
  })
  enablePanelKeys(()=>!$('#loading').hidden?'loading':active?.onMap?'chart':active?.bindingContext(document.activeElement as HTMLElement|null)??'map',()=>active?.pausePointerForPanel()??(()=>{}))
  clock();setInterval(clock,500)
  renderCard();tools();void poll()
  // Dev server only (docs/qa/dev-spawn.md): ?qa-spawn=<id> starts through the ordinary ride or commerce
  // landing entry and lets Game.qaSpawn walk on. A production build replaces import.meta.env.DEV with false.
  if(import.meta.env.DEV){
    void (async()=>{
      const qa=await import('./dev/qa-spawn.ts')
      const spawn=qa.parseQaSpawn(location.search,import.meta.env.DEV)
      if(!spawn){if(new URLSearchParams(location.search).has(qa.QA_SPAWN_PARAM))console.warn('[qa-spawn] unknown id; known ids:',qa.qaSpawns.map(s=>s.id).join(', '));return}
      const start=qa.qaStart(net,spawn)
      if(!start){console.warn('[qa-spawn] no such stop',spawn.id);return}
      console.info('[qa-spawn]',spawn.id,'—',spawn.title)
      await play('ride',start.plan,start.landing)
      if(active)await active.qaSpawn(spawn)
    })().catch(e=>console.error('[qa-spawn]',e))
  }
}
init().catch(()=>{
  app.innerHTML=`<div id="boot" role="alert"><p>${tr('地図を読み込めませんでした。接続を確認してください。','Unable to load the map. Check your connection.')}</p>
    <a href="">${tr('再読み込み','Reload')}</a></div>`
})
