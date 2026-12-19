import {tr} from '../i18n.ts'
import {currentMap,project,type PositionSource} from './location.ts'
import {CAMERA_ARROW,DOT_R,RAIL_ARROW,layoutMap} from './map-layout.ts'
import './map.css'

const LAYER:Record<'building'|'road'|'footway'|'platform'|'corridor'|'house',{stroke:string;width:number;fill?:string}>={
  building:{stroke:'#ffffff22',width:1,fill:'#ffffff0c'},road:{stroke:'#ffffff2e',width:1},footway:{stroke:'#ffffff26',width:1},
  platform:{stroke:'#a9bfd480',width:1,fill:'#a9bfd41a'},corridor:{stroke:'#ffffff38',width:2},house:{stroke:'#d8a23acc',width:1.5,fill:'#d8a23a33'},
}
/** Draw at 8 Hz, pause entirely behind M/H or settings. No third-party tiles or DOM pointer target. */
export class PovMap{
  private last=-Infinity
  private el?:HTMLElement
  private canvas?:HTMLCanvasElement
  private head?:HTMLElement
  private foot?:HTMLElement
  constructor(private root:HTMLElement){}
  update(now:number,s:PositionSource,on:boolean){
    const hud=this.root.querySelector<HTMLElement>('#heads-up')
    if(!hud||hud.hidden)return
    if(!this.el?.isConnected){
      const slot=hud.querySelector('.right-tools')
      if(!slot)return
      this.el=document.createElement('figure');this.el.className='pov-map'
      this.head=document.createElement('div');this.canvas=document.createElement('canvas');this.foot=document.createElement('figcaption')
      const credit=document.createElement('small');credit.className='pov-map-credit';credit.textContent='© OpenStreetMap contributors'
      this.el.append(this.head,this.canvas,this.foot,credit);slot.append(this.el);this.last=-Infinity
    }
    this.el.hidden=!on||s.mode==='exterior'
    if(this.el.hidden||now-this.last<125)return
    this.last=now
    const cv=this.canvas!,g=cv.getContext('2d');if(!g)return
    const width=cv.clientWidth,height=cv.clientHeight;if(width<10||height<10)return
    const r=Math.min(window.devicePixelRatio||1,2),W=Math.round(width*r),H=Math.round(height*r)
    if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}
    const m=currentMap(s),k=width/m.span,p=(q:{x:number;z:number})=>project(q,m.center,k,width,height)
    const head=tr('現在地','You are here','目前位置')+' · '+m.key
    if(this.head!.textContent!==head)this.head!.textContent=head
    if(this.foot!.textContent!==m.caption)this.foot!.textContent=m.caption
    this.el.setAttribute('aria-label',head+' · '+m.caption)
    g.setTransform(r,0,0,r,0,0);g.clearRect(0,0,width,height)
    g.strokeStyle='#ffffff13';g.lineWidth=1
    // Stable world-anchored grid: useful while moving in a passage without verified geometry.
    const grid=m.span>200?250:10,step=grid*k
    g.beginPath()
    for(let x=((width/2-m.center.x*k)%step+step)%step;x<=width;x+=step){g.moveTo(x,0);g.lineTo(x,height)}
    for(let y=((height/2-m.center.z*k)%step+step)%step;y<=height;y+=step){g.moveTo(0,y);g.lineTo(width,y)}
    g.stroke()
    // Plan under the walk: buildings, streets, platforms, faint corridors, the exit headhouse.
    g.lineJoin='round';g.lineCap='round'
    for(const kind of ['building','road','footway','platform','corridor','house'] as const)for(const l of m.layers){
      if(l.kind!==kind||l.pts.length<2)continue
      const s=LAYER[kind];g.beginPath()
      l.pts.forEach((v,i)=>{const q=p(v);if(i)g.lineTo(q.x,q.y);else g.moveTo(q.x,q.y)})
      if(l.closed){g.closePath();if(s.fill){g.fillStyle=s.fill;g.fill()}}
      g.strokeStyle=s.stroke;g.lineWidth=kind==='road'?Math.max(1,Math.min(8,(l.width??6)*k)):s.width;g.stroke()
    }
    g.lineCap='butt'
    g.strokeStyle=m.color;g.lineWidth=3;g.lineJoin='round';g.beginPath()
    m.path.forEach((v,i)=>{const q=p(v);if(i)g.lineTo(q.x,q.y);else g.moveTo(q.x,q.y)});g.stroke()
    g.font='bold 10px system-ui,sans-serif';g.textBaseline='middle';g.textAlign='left'
    // All labels, the arrows and the scale are laid out as boxes first so nothing overlaps (#7).
    const L=layoutMap(m,width,height,k,t=>g.measureText(t).width,p)
    g.fillStyle='#e9f0f6'
    for(const q of L.dots){g.beginPath();g.arc(q.x,q.y,DOT_R,0,Math.PI*2);g.fill()}
    for(const b of L.labels){g.fillStyle='#101b29';g.fillRect(b.x,b.y,b.w,b.h);g.fillStyle='#e8f3fd';g.fillText(b.name,b.x+2,b.y+b.h/2)}
    const arrow=(angle:number,len:number,base:number,fill:string)=>{
      g.save();g.translate(width/2,height/2);g.rotate(angle)
      g.beginPath();g.moveTo(0,-len);g.lineTo(base,base);g.lineTo(0,base*.4);g.lineTo(-base,base);g.closePath()
      g.lineWidth=2;g.strokeStyle='#08111c';g.stroke();g.fillStyle=fill;g.fill();g.restore()
    }
    if(m.railAngle!==undefined)arrow(m.railAngle,RAIL_ARROW.len,RAIL_ARROW.base,m.color)
    arrow(m.angle,CAMERA_ARROW.len,CAMERA_ARROW.base,'#fff')
    g.fillStyle='#ebf2fb';if(L.north)g.fillText(L.north.text,L.north.tx,L.north.ty)
    const sc=L.scale
    g.textAlign='right';g.fillText(sc.text,sc.bx,sc.ty)
    g.strokeStyle='#c9d5e1';g.lineWidth=1;g.beginPath();g.moveTo(sc.bx-sc.px,sc.by-2);g.lineTo(sc.bx-sc.px,sc.by);g.lineTo(sc.bx,sc.by);g.lineTo(sc.bx,sc.by-2);g.stroke()
  }
}
