import {drawMark} from '../identity.ts'
import {place,tr} from '../i18n.ts'
import {PALETTE,type Player} from './render.ts'
import {floorLabel,type MapExit,type MapPlatform,type StationMapModel} from './model.ts'
import {SURROUND_RADIUS,type SurroundData} from './surround.ts'

const FONT='"Noto Sans JP Variable","Noto Sans JP",system-ui,sans-serif'
const CONDENSED='"Barlow Condensed","Noto Sans JP Variable",sans-serif'
const MAP={ground:'#ecebe3',block:'#d3cfc2',blockEdge:'#9b9686',curb:'#dedbd0',road:'#ffffff',roadEdge:'#a29d8e',foot:'#8c887a'}
interface Box{x:number;y:number;w:number;h:number}
const hit=(a:Box,b:Box)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y
export interface View2d{cx:number;cz:number;scale:number}
type Pt=[number,number]

/** North-up plan of the station's surroundings (Canvas 2D). World metres: +X east (right), +Z south (down). Streets, footprints, exits,
 * stations and landmarks are the game's data as loaded by `loadSurround`; the underground outline, the sidewalk band and the transfer
 * lines are marked schematic in the legend and in the picture. */
export class SurroundView{
  readonly view:View2d={cx:0,cz:0,scale:1}
  player?:Player;highlight?:string;/** Called when an exit is clicked. */onPick?:(key:string)=>void
  safeRight=Infinity;safeBottom=Infinity
  private ctx:CanvasRenderingContext2D;private W=1;private H=1;private dpr=1;private dirty=true;private raf=0;private disposed=false
  private hits:{key:string;x:number;y:number;r:number}[]=[]
  private roads=new Map<number,Path2D>();private feet=new Path2D();private blocks=new Path2D()
  private fitted=1;data?:SurroundData
  constructor(readonly canvas:HTMLCanvasElement,readonly model:StationMapModel){
    this.ctx=canvas.getContext('2d')!
    this.view.cx=model.centre.x;this.view.cz=model.centre.z
    const tick=(t:number)=>{if(this.disposed)return;this.raf=requestAnimationFrame(tick);if(this.dirty||this.player||this.highlight)this.paint(t);this.dirty=false}
    this.raf=requestAnimationFrame(tick)
  }
  dispose(){this.disposed=true;cancelAnimationFrame(this.raf)}
  invalidate(){this.dirty=true}
  /** Hand the loaded surroundings over; the street and footprint paths are built once and redrawn by transform. */
  setData(d:SurroundData){
    this.data=d;this.roads.clear();this.feet=new Path2D();this.blocks=new Path2D()
    for(const w of d.ways){
      if(w.path.length<2)continue
      if(w.width<=4){this.feet.moveTo(...w.path[0]);for(const p of w.path.slice(1))this.feet.lineTo(...p);continue}
      const bucket=Math.round(w.width),p=this.roads.get(bucket)??new Path2D()
      p.moveTo(...w.path[0]);for(const q of w.path.slice(1))p.lineTo(...q);this.roads.set(bucket,p)
    }
    for(const b of d.buildings){
      if(b.ring.length<3)continue
      this.blocks.moveTo(...b.ring[0]);for(const q of b.ring.slice(1))this.blocks.lineTo(...q);this.blocks.closePath()
    }
    this.dirty=true
  }
  resize(w:number,h:number,dpr=Math.min(window.devicePixelRatio||1,2)){
    this.W=w;this.H=h;this.dpr=dpr;this.canvas.width=Math.round(w*dpr);this.canvas.height=Math.round(h*dpr)
    // Fit the 500 m circle in the free part of the canvas (the side panel covers the rest).
    const free=Math.min(this.safeRight===Infinity?w:this.safeRight,w),side=Math.min(free,h)
    const next=side*.86/(SURROUND_RADIUS*2)
    if(this.view.scale===1||Math.abs(this.view.scale-this.fitted)<1e-6)this.view.scale=next
    this.fitted=next;this.dirty=true
  }
  /** Back to the 500 m picture centred on the station. */
  reset(){this.view.cx=this.model.centre.x;this.view.cz=this.model.centre.z;this.view.scale=this.fitted;this.dirty=true}
  zoom(f:number,at?:Pt){
    const v=this.view,s=Math.min(this.fitted*8,Math.max(this.fitted*.4,v.scale*f))
    if(at){const [wx,wz]=this.world(at[0],at[1]);v.scale=s;const [nx,nz]=this.world(at[0],at[1]);v.cx+=wx-nx;v.cz+=wz-nz}else v.scale=s
    this.dirty=true
  }
  pan(dx:number,dy:number){this.view.cx-=dx/this.view.scale;this.view.cz-=dy/this.view.scale;this.dirty=true}
  focusOn(x:number,z:number){this.view.cx=x;this.view.cz=z;this.dirty=true}
  /** Pan only as far as needed to bring a point into the middle 70% of the picture. */
  reveal(x:number,z:number){
    const [sx,sy]=this.screen(x,z),free=Math.min(this.safeRight,this.W),mx=free*.15,my=this.H*.15
    if(sx<mx||sx>free-mx||sy<my||sy>this.H-my)this.focusOn(x,z)
  }
  setPlayer(p?:Player){this.player=p;this.dirty=true}
  private cxPx(){return this.W/2-(this.safeRight===Infinity?0:(this.W-Math.min(this.safeRight,this.W))/2)}
  private screen(x:number,z:number):Pt{const v=this.view;return [this.cxPx()+(x-v.cx)*v.scale,this.H/2+(z-v.cz)*v.scale]}
  private world(sx:number,sy:number):Pt{const v=this.view;return [v.cx+(sx-this.cxPx())/v.scale,v.cz+(sy-this.H/2)/v.scale]}
  /** Exit under a screen point (CSS px), if any. */
  pick(sx:number,sy:number){
    let best:{key:string;d:number}|undefined
    for(const h of this.hits){const d=Math.hypot(h.x-sx,h.y-sy);if(d<=h.r+6&&(!best||d<best.d))best={key:h.key,d}}
    return best?.key
  }
  paint(time=0){
    const g=this.ctx,{W,H}=this,v=this.view,d=this.data
    g.setTransform(this.dpr,0,0,this.dpr,0,0);g.fillStyle=MAP.ground;g.fillRect(0,0,W,H)
    this.hits=[]
    if(d){
      // World layer: one transform, widths in metres.
      const px=1/v.scale
      g.save();g.setTransform(this.dpr*v.scale,0,0,this.dpr*v.scale,this.dpr*(this.cxPx()-v.cx*v.scale),this.dpr*(H/2-v.cz*v.scale))
      g.lineCap='round';g.lineJoin='round'
      const widths=[...this.roads.keys()].sort((a,b)=>a-b)
      // Sidewalk band (schematic): a pale strip either side of every street that is wide enough to have one.
      for(const w of widths)if(w>=6){g.strokeStyle=MAP.curb;g.lineWidth=w+6;g.stroke(this.roads.get(w)!)}
      g.fillStyle=MAP.block;g.fill(this.blocks);g.strokeStyle=MAP.blockEdge;g.lineWidth=Math.max(.5*px,.35);g.stroke(this.blocks)
      for(const w of widths){g.strokeStyle=MAP.roadEdge;g.lineWidth=w+Math.max(1.4*px,.9);g.stroke(this.roads.get(w)!)}
      for(const w of widths){g.strokeStyle=MAP.road;g.lineWidth=w;g.stroke(this.roads.get(w)!)}
      g.setLineDash([2.5*px*2,2.5*px*2]);g.strokeStyle=MAP.foot;g.lineWidth=Math.max(1.2*px,1.1);g.stroke(this.feet);g.setLineDash([])
      g.restore()
    }
    const c=this.screen(this.model.centre.x,this.model.centre.z)
    // The 500 m ring.
    g.save();g.strokeStyle=PALETTE.red;g.lineWidth=1.6;g.setLineDash([9,7]);g.globalAlpha=.8
    g.beginPath();g.arc(c[0],c[1],SURROUND_RADIUS*v.scale,0,Math.PI*2);g.stroke();g.restore()
    const placed:Box[]=[]
    this.underground(g)
    // Exit markers and the station mark keep their ground; labels go around them.
    for(const e of this.model.exits){const [x,y]=this.screen(e.x,e.z);placed.push({x:x-8,y:y-8,w:16,h:16})}
    {const [x,y]=this.screen(this.model.centre.x,this.model.centre.z);placed.push({x:x-11,y:y-11,w:22,h:22})}
    if(d){this.landmarks(g,d,placed);this.transfers(g,d,placed);this.stations(g,d,placed)}
    this.exits(g,placed)
    if(this.player)this.drawPlayer(g,this.player,time,placed)
    this.furniture(g,d)
  }
  private tag(g:CanvasRenderingContext2D,text:string,x:number,y:number,o:{fill?:string;ink?:string;edge?:string;size?:number;dash?:boolean;marks?:{code:string;color:string}[]}={}):Box{
    const size=o.size??12;g.font=`700 ${size}px ${FONT}`
    const m=(o.marks?.length??0)*(size+3),w=g.measureText(text).width+10+m,h=size+8
    return {x:Math.max(6,Math.min((this.safeRight===Infinity?this.W:this.safeRight)-w-6,x-w/2)),y:y-h/2,w,h}
  }
  private drawTag(g:CanvasRenderingContext2D,text:string,b:Box,o:{fill?:string;ink?:string;edge?:string;size?:number;dash?:boolean;marks?:{code:string;color:string}[]}={}){
    const size=o.size??12
    g.save();g.translate(b.x+b.w/2,b.y+b.h/2);g.transform(1,0,-.18,1,0,0)
    g.fillStyle=o.fill??PALETTE.ink;g.fillRect(-b.w/2,-b.h/2,b.w,b.h);g.lineWidth=1.6;g.strokeStyle=o.edge??PALETTE.paper
    if(o.dash)g.setLineDash([3,3]);g.strokeRect(-b.w/2,-b.h/2,b.w,b.h);g.restore()
    g.save();g.font=`700 ${size}px ${FONT}`;g.textBaseline='middle';g.textAlign='left';g.fillStyle=o.ink??PALETTE.paper
    let x=b.x+5
    for(const m of o.marks??[]){drawMark(g,m.code,x+size/2,b.y+b.h/2,size/2+1,m.color);x+=size+3}
    g.fillText(text,x,b.y+b.h/2+.5);g.restore()
  }
  /** Try spots around (x, y) until one is free; draws the tag there. */
  private label(g:CanvasRenderingContext2D,text:string,x:number,y:number,placed:Box[],o:Parameters<SurroundView['tag']>[4]={},offs:Pt[]=[[0,-20],[0,20],[34,0],[-34,0],[0,-38],[0,38],[44,-18],[-44,-18],[44,18],[-44,18]]){
    for(const [dx,dy] of offs){
      const b=this.tag(g,text,x+dx,y+dy,o)
      if(b.x<0||b.y<0||b.y+b.h>this.H||placed.some(p=>hit(p,b)))continue
      placed.push(b);this.drawTag(g,text,b,o);return b
    }
  }
  /** The station complex's platforms and walks, projected onto the street. Schematic: it is drawn from the plan, not surveyed. */
  private underground(g:CanvasRenderingContext2D){
    const m=this.model
    g.save();g.setLineDash([5,4])
    const seen=new Set<string>()
    for(const e of m.edges){
      const key=[e.a,e.b].sort().join('|');if(seen.has(key))continue;seen.add(key)
      const a=m.nodes.find(n=>n.id===e.a)??m.platforms.find(p=>p.id===e.a||'P:'+p.id===e.a),b=m.nodes.find(n=>n.id===e.b)??m.platforms.find(p=>p.id===e.b||'P:'+p.id===e.b)
      if(!a||!b)continue
      const pa=this.screen(a.x,a.z),pb=this.screen(b.x,b.z)
      g.strokeStyle='rgba(10,10,16,.16)';g.lineWidth=1.2;g.beginPath();g.moveTo(...pa);g.lineTo(...pb);g.stroke()
    }
    g.setLineDash([]);for(const p of m.platforms)this.platformOutline(g,p)
    g.restore()
  }
  private platformOutline(g:CanvasRenderingContext2D,p:MapPlatform){
    const px=-p.az,pz=p.ax,w=13/2
    const pts=([[1,1],[1,-1],[-1,-1],[-1,1]] as Pt[]).map(([a,b])=>this.screen(p.x+p.ax*p.half*a+px*w*b,p.z+p.az*p.half*a+pz*w*b))
    g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath()
    g.fillStyle=p.color+'55';g.fill();g.setLineDash([4,3]);g.strokeStyle=p.color;g.lineWidth=1.4;g.stroke();g.setLineDash([])
  }
  private landmarks(g:CanvasRenderingContext2D,d:SurroundData,placed:Box[]){
    for(const l of d.landmarks){
      const [sx,sy]=this.screen(l.x,l.z);if(sx<-80||sy<-80||sx>this.W+80||sy>this.H+80)continue
      const k=this.view.scale,c=Math.cos(l.yaw),s=Math.sin(l.yaw),hw=l.width/2,hd=l.depth/2
      const pts=([[-1,-1],[1,-1],[1,1],[-1,1]] as Pt[]).map(([a,b])=>this.screen(l.x+a*hw*c-b*hd*s,l.z+a*hw*s+b*hd*c))
      const col='#'+l.color.toString(16).padStart(6,'0')
      g.save();g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath()
      g.fillStyle=col+'aa';g.fill();g.strokeStyle='#2a3b57';g.lineWidth=1.8;g.stroke()
      g.translate(sx,sy);g.fillStyle='#2a3b57';g.beginPath();g.moveTo(0,-7);g.lineTo(6,0);g.lineTo(0,7);g.lineTo(-6,0);g.closePath();g.fill();g.restore()
      void k
      this.label(g,l.name,sx,sy,placed,{fill:'#2a3b57',edge:'#f4f1e8',size:11})
    }
  }
  private transfers(g:CanvasRenderingContext2D,d:SurroundData,placed:Box[]){
    for(const t of d.transfers){
      const a=this.screen(...t.fromXY),b=this.screen(...t.toXY)
      g.save();g.setLineDash([9,6]);g.lineCap='round'
      g.strokeStyle=PALETTE.ink;g.lineWidth=5;g.beginPath();g.moveTo(...a);g.lineTo(...b);g.stroke()
      g.strokeStyle=t.paid?PALETTE.paid:PALETTE.unpaid;g.lineWidth=3;g.beginPath();g.moveTo(...a);g.lineTo(...b);g.stroke();g.restore()
      const dist=t.walk??Math.round(t.distance)
      const text=tr(`乗換徒歩 ${dist} m${t.walk?'':'（直線・示意）'}`,`Walk ${dist} m${t.walk?'':' (straight line, schematic)'}`,`轉乘步行 ${dist} m${t.walk?'':'（直線・示意）'}`)
      this.label(g,text,(a[0]+b[0])/2,(a[1]+b[1])/2,placed,{fill:t.paid?PALETTE.paid:PALETTE.unpaid,ink:PALETTE.ink,edge:PALETTE.ink,size:11},[[0,0],[0,-18],[0,18],[0,-36],[0,36]])
    }
  }
  private stations(g:CanvasRenderingContext2D,d:SurroundData,placed:Box[]){
    const net=this.codeColour
    const mark=(codes:string[])=>codes.slice(0,3).map(code=>({code,color:net(code)}))
    const own=this.screen(this.model.centre.x,this.model.centre.z)
    // This station: a large black plate, never displaced.
    const name=tr(this.model.station,place(this.model.station),this.model.station)
    g.save();g.fillStyle=PALETTE.red;g.strokeStyle=PALETTE.ink;g.lineWidth=3;g.beginPath();g.arc(own[0],own[1],9,0,Math.PI*2);g.fill();g.stroke();g.restore()
    const marks=mark(this.model.platforms.flatMap(p=>p.lines).filter((c,i,a)=>a.indexOf(c)===i))
    const o={fill:PALETTE.red,edge:PALETTE.ink,size:15,marks}
    this.label(g,name,own[0],own[1],placed,o,[[0,-34],[0,34],[0,-56],[0,56],[110,-20],[-110,-20]])??(()=>{const box=this.tag(g,name,own[0],own[1]-34,o);placed.push(box);this.drawTag(g,name,box,o)})()
    for(const s of d.stations){
      const [x,y]=this.screen(s.x,s.z);if(x<-60||y<-60||x>this.W+60||y>this.H+60)continue
      g.save();g.fillStyle=PALETTE.ink;g.strokeStyle=PALETTE.paper;g.lineWidth=2.5;g.beginPath();g.arc(x,y,6,0,Math.PI*2);g.fill();g.stroke();g.restore()
      this.label(g,tr(s.name,s.en,s.name)+' · '+Math.round(s.distance)+' m',x,y,placed,{fill:PALETTE.ink,size:12,marks:mark(s.codes)})
    }
  }
  codeColour:(code:string)=>string=()=>'#8aa0b8'
  private exits(g:CanvasRenderingContext2D,placed:Box[]){
    const list=[...this.model.exits].sort((a,b)=>(a.key===this.highlight?1:0)-(b.key===this.highlight?1:0))
    for(const e of list){
      const [x,y]=this.screen(e.x,e.z),hi=this.highlight===e.key
      if(x<-20||y<-20||x>this.W+20||y>this.H+20)continue
      this.hits.push({key:e.key,x,y,r:hi?11:8})
      g.save()
      if(hi){const pulse=(performance.now()/900)%1;g.strokeStyle=`rgba(229,18,45,${1-pulse})`;g.lineWidth=3;g.beginPath();g.arc(x,y,14+pulse*20,0,Math.PI*2);g.stroke()}
      g.fillStyle=PALETTE.ink;g.beginPath();g.arc(x,y,hi?12:8.5,0,Math.PI*2);g.fill()
      g.fillStyle=e.linked?PALETTE.red:'#8a8a94';g.beginPath();g.arc(x,y,hi?9.5:6.2,0,Math.PI*2);g.fill()
      g.strokeStyle=hi?'#ffd23a':PALETTE.paper;g.lineWidth=hi?3:1.6;g.stroke();g.restore()
      const text=e.id
      if(hi){const b=this.tag(g,this.exitTitle(e),x,y-30,{size:13});placed.push(b);this.drawTag(g,this.exitTitle(e),b,{fill:PALETTE.red,edge:'#ffd23a',size:13});continue}
      // Exits with no number in the survey are marked but not labelled.
      if(e.id.startsWith('#'))continue
      this.label(g,text,x,y,placed,{fill:e.linked?PALETTE.paper:PALETTE.ink,ink:e.linked?PALETTE.ink:PALETTE.paper,edge:PALETTE.ink,size:11,dash:!e.linked},[[0,-21],[27,-4],[-27,-4],[0,21],[28,13],[-28,13],[0,-37],[0,37]])
    }
  }
  /** "出口 A1"; an unnumbered exit by its plain label (station-access/exits.ts), never its internal '#node' id. */
  exitTitle(e:MapExit){return e.names?tr('出口 '+e.names.ja,'Exit '+e.names.en,'出口 '+e.names.zh):tr('出口 '+e.id,'Exit '+e.id,'出口 '+e.id)}
  private drawPlayer(g:CanvasRenderingContext2D,p:Player,time:number,placed:Box[]){
    const [x,y]=this.screen(p.x,p.z),pulse=(time/900)%1
    g.save();g.strokeStyle=`rgba(229,18,45,${1-pulse})`;g.lineWidth=3;g.beginPath();g.arc(x,y,10+pulse*22,0,Math.PI*2);g.stroke()
    g.translate(x,y);g.fillStyle=PALETTE.ink;g.beginPath();g.moveTo(0,-14);g.lineTo(11,0);g.lineTo(0,14);g.lineTo(-11,0);g.closePath();g.fill()
    g.fillStyle=PALETTE.red;g.beginPath();g.moveTo(0,-11);g.lineTo(8,0);g.lineTo(0,11);g.lineTo(-8,0);g.closePath();g.fill();g.strokeStyle=PALETTE.paper;g.lineWidth=2;g.stroke();g.restore()
    const text=tr('現在地','You are here','目前位置')+(p.floor<0?' · '+floorLabel(p.floor)+tr('（地下）',' (underground)','（地下）'):'')
    this.label(g,text,x,y,placed,{fill:PALETTE.red,edge:PALETTE.paper,size:13},[[0,32],[0,-32],[0,54],[0,-54],[70,0],[-70,0]])
  }
  /** North arrow, scale bar and the data note. */
  private furniture(g:CanvasRenderingContext2D,d?:SurroundData){
    const base=Math.min(this.H,this.safeBottom)-72,left=18
    // North arrow: the map is always north-up.
    g.save();g.translate(left+22,base-96);g.fillStyle=PALETTE.ink;g.strokeStyle=PALETTE.paper;g.lineWidth=2
    g.beginPath();g.arc(0,0,22,0,Math.PI*2);g.fillStyle='#0a0a10dd';g.fill();g.stroke()
    g.fillStyle=PALETTE.red;g.beginPath();g.moveTo(0,-17);g.lineTo(7,6);g.lineTo(0,2);g.lineTo(-7,6);g.closePath();g.fill()
    g.fillStyle=PALETTE.paper;g.font=`700 12px ${CONDENSED}`;g.textAlign='center';g.fillText(tr('北','N','北'),0,-24+0);g.restore()
    // Scale bar: the largest round length under ~140 px.
    const k=this.view.scale,steps=[10,20,25,50,100,200,250,500,1000],len=[...steps].reverse().find(s=>s*k<=140)??10
    const w=len*k,y=base-34
    g.save();g.fillStyle='#0a0a10dd';g.fillRect(left-6,y-24,w+80,40)
    g.strokeStyle=PALETTE.paper;g.lineWidth=3;g.beginPath();g.moveTo(left,y);g.lineTo(left,y-8);g.moveTo(left,y);g.lineTo(left+w,y);g.lineTo(left+w,y-8);g.stroke()
    g.fillStyle=PALETTE.red;g.fillRect(left,y-3,w/2,3)
    g.fillStyle=PALETTE.paper;g.font=`700 14px ${CONDENSED}`;g.textBaseline='middle';g.textAlign='left';g.fillText(len>=1000?'1 km':len+' m',left+w+8,y-6);g.restore()
    // Data note.
    const note=!d?tr('周辺データを読み込み中…','Loading the surroundings…','載入周邊資料中…')
      :d.data==='urban'?tr('道路・建物: OSM 近隣パック（public/data/urban）','Streets and buildings: OSM neighbourhood packs (public/data/urban)','道路與建築：OSM 周邊資料包（public/data/urban）')
      :d.data==='basemap'?tr('道路: ズーム13基図の街路線のみ（建物データなし・示意）','Streets only: zoom-13 basemap lines (no building data; schematic)','僅道路：zoom-13 底圖街道線（無建築資料・示意）')
      :tr('この範囲の道路・建物データなし','No street or building data in this area','此範圍無道路與建築資料')
    g.save();g.font=`600 11.5px ${FONT}`;const tw=g.measureText(note).width+16
    g.fillStyle='#0a0a10cc';g.fillRect(left-6,base-11,tw+6,22);g.fillStyle=PALETTE.paper;g.textBaseline='middle';g.fillText(note,left+2,base);g.restore()
  }
}
