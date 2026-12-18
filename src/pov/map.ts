import {tr} from '../i18n.ts'
import {currentMap,project,type PositionSource} from './location.ts'
import './map.css'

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
    g.strokeStyle=m.color;g.lineWidth=3;g.lineJoin='round';g.beginPath()
    m.path.forEach((v,i)=>{const q=p(v);if(i)g.lineTo(q.x,q.y);else g.moveTo(q.x,q.y)});g.stroke()
    g.font='bold 10px system-ui,sans-serif';g.textBaseline='middle';g.textAlign='left'
    const occupied:{x:number;y:number;w:number}[]=[]
    // The north marker owns the top-left corner; reserve it so labels never print over it.
    if(m.geographic)occupied.push({x:2,y:8,w:g.measureText('N ↑').width+8})
    for(const v of m.marks){
      const q=p(v);if(q.x<3||q.x>width-3||q.y<3||q.y>height-3)continue
      g.fillStyle='#e9f0f6';g.beginPath();g.arc(q.x,q.y,3.2,0,Math.PI*2);g.fill()
      const w=g.measureText(v.name).width+5,x=Math.min(width-w-2,Math.max(2,q.x+5))
      // Prefer above the point; fall back to below it when something (e.g. the N marker) is in the way.
      const y=[q.y-8,q.y+9].map(y=>Math.min(height-8,Math.max(8,y)))
        .find(y=>!occupied.some(a=>Math.abs(a.y-y)<13&&x<a.x+a.w&&x+w>a.x))
      if(y===undefined)continue
      occupied.push({x,y,w});g.fillStyle='#101b29';g.fillRect(x,y-6,w,12);g.fillStyle='#e8f3fd';g.fillText(v.name,x+2,y)
    }
    const arrow=(angle:number,len:number,base:number,fill:string)=>{
      g.save();g.translate(width/2,height/2);g.rotate(angle)
      g.beginPath();g.moveTo(0,-len);g.lineTo(base,base);g.lineTo(0,base*.4);g.lineTo(-base,base);g.closePath()
      g.lineWidth=2;g.strokeStyle='#08111c';g.stroke();g.fillStyle=fill;g.fill();g.restore()
    }
    if(m.railAngle!==undefined)arrow(m.railAngle,13,3.5,m.color)
    arrow(m.angle,8,4.5,'#fff')
    g.fillStyle='#ebf2fb';if(m.geographic)g.fillText('N ↑',5,8)
    const bar=m.span>200?200:m.span>=100?20:5,bx=width-5,by=height-5
    g.textAlign='right';g.fillText(bar+' m',bx,by-7)
    g.strokeStyle='#c9d5e1';g.lineWidth=1;g.beginPath();g.moveTo(bx-bar*k,by-2);g.lineTo(bx-bar*k,by);g.lineTo(bx,by);g.lineTo(bx,by-2);g.stroke()
  }
}
