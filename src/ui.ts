import {TrainFront,TrainFrontTunnel, TramFront, Map as MapIcon, Activity, Volume2, VolumeOff, Fullscreen, Minimize, Megaphone,
 Settings2, Settings, CircleHelp, Compass, Layers, LocateFixed, Scan, Maximize, Plus, Minus, ChevronDown, ChevronUp, ArrowUpDown,
 ChevronRight, ChevronLeft, Search, X, List, Check, CheckCheck, ArrowRight, ArrowLeft, Radio, RadioTower, Circle,
 Gauge, Armchair, Users, Gamepad2, Pause, Play, FastForward, RotateCcw, RefreshCw, Info, Clock, WifiOff, DoorOpen, DoorClosed,
 Camera, Navigation, PersonStanding, MapPin, Keyboard, CircleAlert, Ellipsis, Eye, EyeOff, Zap, Move, ChevronsUp, ChevronsDown,
 ListFilter, Route, MousePointer2, PanelLeftClose, PanelLeftOpen, Sun, Moon, Sunset, CircleCheck, ExternalLink} from 'lucide'
import {type Line,type Feed,type Vehicle} from './lines.ts'
import {displayCode,displayText,markSvg,brandFamily,operatorSvg} from './identity.ts'
import {tr,operatorName,stationName} from './i18n.ts'

const icons={TrainFront,TrainFrontTunnel,TramFront,MapIcon,Activity,Volume2,VolumeOff,Fullscreen,Minimize,Megaphone,
 Settings2, Settings,CircleHelp,Compass,Layers,LocateFixed,Scan,Maximize,Plus,Minus,ChevronDown,ChevronUp,ArrowUpDown,
 ChevronRight,ChevronLeft,Search,X,List,Check,CheckCheck,ArrowRight,ArrowLeft,Radio,RadioTower,Circle,
 Gauge,Armchair,Users,Gamepad2,Pause,Play,FastForward,RotateCcw,RefreshCw,Info,Clock,WifiOff,DoorOpen,DoorClosed,
 Camera,Navigation,PersonStanding,MapPin,Keyboard,CircleAlert,Ellipsis,Eye,EyeOff,Zap,Move,ChevronsUp,ChevronsDown,
 ListFilter, Route, MousePointer2, PanelLeftClose, PanelLeftOpen, Sun, Moon, Sunset,CircleCheck,ExternalLink}
export type Icon=keyof typeof icons
export const icon=(name:Icon,size=18,width=1.85)=>`<svg aria-hidden="true" class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" fill="none">${icons[name].map(([tag,attrs])=>'<'+tag+' '+Object.entries(attrs).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')}</svg>`
export const $=<T extends HTMLElement=HTMLElement>(selector:string,root:ParentNode=document):T=>root.querySelector<T>(selector)!
export const all=<T extends HTMLElement=HTMLElement>(selector:string,root:ParentNode=document)=>[...root.querySelectorAll<T>(selector)]
export const action=(name:string,ico:Icon,title:string,size=19,cls='')=>`<button type="button" data-do="${name}" title="${title}" aria-label="${title}" class="ib ${cls}">${icon(ico,size)}</button>`
export const escape=(s:unknown)=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
export function badge(line:Line, code=line.code, cls=''){
  const label = displayCode(code)
  return `<span role="img" class="badge ${escape(cls)}" data-family="${brandFamily(code)}" aria-label="${escape(label)}">${markSvg(code,line.color)}</span>`
}
export const operatorLabel=(code:string)=>`${operatorSvg(code)}<span class="operator-text">${operatorName(code)}</span>`
export const identityNotice=()=>`<small>${tr('非公式・個人制作','Unofficial fan project')}</small>`
export const jstatus=(src?:Feed['lines'][string])=>{
  const kind=!src||src.stale?'unknown':src.status
  const label=src?.stale?tr('更新停止','Stale'):kind==='normal'?tr('平常運転','Normal'):kind==='disrupted'?tr('運行情報あり','Alert'):src?.closed?tr('運転終了','Ended'):tr('未取得','No data')
  return `<span class="status ${kind}" aria-label="${label}"><i></i>${label}</span>`
}
export const basis=(t:Vehicle)=>t.basis==='live'?tr('実位置・補間','Live (interpolated)'):t.basis==='timetable'?tr('時刻表推定','Timetable estimate'):tr('運行本数から推定','Frequency estimate')
export const rowText=(t:Vehicle,line:Line)=>stationName(line.stops[t.from])+(t.to===null?tr(' 停車中',' · Stopped'):' → '+stationName(line.stops[t.to]))
export const dataBadge=(t:Vehicle)=>`<em class="src ${t.basis}">${basis(t)}</em>`
export const volumeIcon=(muted:boolean)=>icon(muted?'VolumeOff':'Volume2',19)
export function clockText(t:string){return t.slice(0,5)+'<small>'+t.slice(5)+'</small>'}
export type Preferences={
  muted:boolean;volume:number;quality:'auto'|'high'|'low';light:'real'|'day'|'dusk'|'night';assist:boolean;shake:boolean;povBlur:boolean;povMap:boolean
  mascon:'slider'|'buttons';powerKey:'down'|'up'
}
export const defaults:Preferences={muted:false,volume:.74,quality:'auto',light:'real',assist:false,shake:true,povBlur:true,povMap:true,mascon:'slider',powerKey:'down'}
export function readPreferences(raw?:string|null):Preferences{
  try{
    const saved=JSON.parse((raw===undefined?localStorage.getItem('ts:prefs:v1'):raw)||'null')
    if(saved&&typeof saved==='object'&&!Array.isArray(saved)){
      // v1.1 stored the other preferences but had a fixed ↑ / W for power.
      const legacy=!('mascon' in saved||'powerKey' in saved)&&Object.keys(defaults).some(k=>k in saved)
      return {...defaults,...saved,mascon:legacy||saved.mascon==='buttons'?'buttons':'slider',
        powerKey:legacy||saved.powerKey==='up'?'up':'down'}
    }
  }catch{}
  return {...defaults}
}
export const prefs=readPreferences()
export function savePrefs(){try{localStorage.setItem('ts:prefs:v1',JSON.stringify(prefs))}catch{}}
let timer=0
/** p57: the toast on screen (`hold`: not to be replaced by a `yield` toast before `end`) and the one waiting behind it. */
let showing:{message:string;end:number;hold:boolean}|undefined,queued:{message:string;duration:number}|undefined
/**
 * One toast at a time. By default a new toast replaces the one on screen. `hold` (the fare receipt, fare-strip.ts) stays
 * its whole duration against `yield` toasts (the station area's place names): one of those arriving meanwhile waits and
 * shows when it ends; a plain toast on screen when a `hold` one comes is put back after it for the rest of its time.
 */
export function toast(message:string,duration=3100,mode?:'hold'|'yield'){
  const now=Date.now()
  if(mode==='yield'&&showing?.hold&&showing.end>now){queued={message,duration};return}
  queued=mode==='hold'&&showing&&!showing.hold&&showing.end>now?{message:showing.message,duration:Math.max(1500,showing.end-now)}:undefined
  showToast(message,duration,mode==='hold')
}
function showToast(message:string,duration:number,hold:boolean){
  const el=$('#toast')
  el.textContent=displayText(message);el.hidden=false;showing={message,end:Date.now()+duration,hold}
  window.clearTimeout(timer);timer=window.setTimeout(()=>{el.hidden=true;showing=undefined;const q=queued;queued=undefined;if(q)showToast(q.message,q.duration,false)},duration)
}
