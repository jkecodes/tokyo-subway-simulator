import {drawMark} from '../identity.ts'
import {lineName,place,tr} from '../i18n.ts'
import {endpoint,floorLabel,type MapEdge,type MapExit,type MapNode,type MapPlatform,type StationMapModel} from './model.ts'

export interface Player{x:number;z:number;floor:number}
/** A looking angle around the vertical axis (radians), the floor shown, and the zoom. */
export interface View{angle:number;floor:number|null;zoom:number;panX:number;panY:number}
export const PALETTE={ink:'#0a0a10',paper:'#f4f1e8',red:'#e5122d',paid:'#2fd0c0',unpaid:'#ffb02e',gate:'#e5122d',slab:'#f4f1e8'}
const SQUASH=Math.tan(Math.PI/6)   // 30° isometric foreshortening of the ground plane
const GAP=58                         // metres of picture between two drawn floors (real: 4 m; the map separates the layers)
const FONT='"Noto Sans JP Variable","Noto Sans JP",system-ui,sans-serif'
const CONDENSED='"Barlow Condensed","Noto Sans JP Variable",sans-serif'

type Pt=[number,number]
const hull=(pts:Pt[]):Pt[]=>{
  const p=[...pts].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);if(p.length<3)return p
  const cross=(o:Pt,a:Pt,b:Pt)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0])
  const lo:Pt[]=[],up:Pt[]=[]
  for(const q of p){while(lo.length>1&&cross(lo.at(-2)!,lo.at(-1)!,q)<=0)lo.pop();lo.push(q)}
  for(const q of [...p].reverse()){while(up.length>1&&cross(up.at(-2)!,up.at(-1)!,q)<=0)up.pop();up.push(q)}
  return [...lo.slice(0,-1),...up.slice(0,-1)]
}
const rect=(p:MapPlatform,w:number):Pt[]=>{
  const px=-p.az,pz=p.ax
  return [[1,1],[1,-1],[-1,-1],[-1,1]].map(([a,b])=>[p.x+p.ax*p.half*a+px*w/2*b,p.z+p.az*p.half*a+pz*w/2*b] as Pt)
}
const PLATFORM_WIDTH=13

interface Box{x:number;y:number;w:number;h:number}
const hit=(a:Box,b:Box)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y

export class StationMapView{
  readonly view:View={angle:Math.PI/4+.35,floor:null,zoom:1,panX:0,panY:0}
  player?:Player;highlight?:string;/** Ids (gate first, exit last) of the walk to draw as the chosen route. */route?:string[]
  private hits:{key:string;x:number;y:number;r:number}[]=[]
  private ctx:CanvasRenderingContext2D;private W=1;private H=1;private dpr=1
  /** Labels stay left of this x (the side panel covers the rest). */ safeRight=Infinity;private focus=0;private levels:number[];private radius=1;private limit=Infinity;private disposed=false;private raf=0;private dirty=true
  constructor(readonly canvas:HTMLCanvasElement,readonly model:StationMapModel){
    this.ctx=canvas.getContext('2d')!;this.levels=model.floors
    // The picture is fitted to the circle around the plan so rotating never rescales it. Surveyed exits far
    // outside the station would shrink everything, so they are left off the picture (the list still has them).
    const dist=(x:number,z:number)=>Math.hypot(x-model.centre.x,z-model.centre.z)
    let core=40
    for(const p of model.platforms)for(const [x,z] of rect(p,PLATFORM_WIDTH))core=Math.max(core,dist(x,z))
    for(const n of model.nodes)core=Math.max(core,dist(n.x,n.z))
    for(const e of model.exits)if(e.linked)core=Math.max(core,dist(e.x,e.z)+6)
    this.limit=Math.max(260,core*1.25)
    let r=core
    for(const e of model.exits)if(dist(e.x,e.z)<=this.limit)r=Math.max(r,dist(e.x,e.z)+6)
    this.radius=r
    const tick=(t:number)=>{
      if(this.disposed)return;this.raf=requestAnimationFrame(tick)
      // Choosing a floor eases the layers together and zooms in a little; "all" eases them apart again.
      const want=this.view.floor===null?0:1
      if(Math.abs(want-this.focus)>.002){this.focus+=(want-this.focus)*.2;this.dirty=true}else if(this.focus!==want){this.focus=want;this.dirty=true}
      if(this.dirty||this.player||this.route)this.paint(t);this.dirty=false
    }
    this.raf=requestAnimationFrame(tick)
  }
  /** An exit too far from the station to be pictured with it. */
  isFar(e:MapExit){return Math.hypot(e.x-this.model.centre.x,e.z-this.model.centre.z)>this.limit}
  dispose(){this.disposed=true;cancelAnimationFrame(this.raf)}
  invalidate(){this.dirty=true}
  resize(w:number,h:number,dpr=Math.min(window.devicePixelRatio||1,2)){
    this.W=w;this.H=h;this.dpr=dpr;this.canvas.width=Math.round(w*dpr);this.canvas.height=Math.round(h*dpr);this.dirty=true
  }
  setFloor(f:number|null){this.view.floor=f;this.dirty=true}
  rotate(rad:number){this.view.angle+=rad;this.dirty=true}
  zoom(f:number){this.view.zoom=Math.min(3,Math.max(.5,this.view.zoom*f));this.dirty=true}
  setPlayer(p?:Player){this.player=p;this.dirty=true}
  private index(floor:number){const i=this.levels.indexOf(floor);return i<0?0:i}
  /** Picture position of a plan point on a floor. */
  private at(x:number,z:number,floor:number):Pt{
    const {model,view}=this
    const dx=x-model.centre.x,dz=z-model.centre.z,c=Math.cos(view.angle),s=Math.sin(view.angle)
    const u=dx*c-dz*s,v=dx*s+dz*c,k=this.scale(),up=(this.index(floor)-(this.levels.length-1)/2)*GAP*(1-.6*this.focus)
    return [this.W/2+view.panX+u*k,this.H/2+view.panY+(v*SQUASH-up)*k]
  }
  private scale(){
    const span=Math.max(this.radius*2,this.radius*2*SQUASH+(this.levels.length-1)*GAP)
    return Math.min(this.W,this.H)*.86/span*this.view.zoom*1.05*(1+.45*this.focus)
  }
  private depth(x:number,z:number){
    const dx=x-this.model.centre.x,dz=z-this.model.centre.z
    return dx*Math.sin(this.view.angle)+dz*Math.cos(this.view.angle)
  }
  private alphaFor(floor:number){const f=this.view.floor;return f===null||f===floor?1:.1}
  paint(time=0){
    const g=this.ctx,{W,H}=this
    g.setTransform(this.dpr,0,0,this.dpr,0,0);g.clearRect(0,0,W,H)
    this.backdrop(g);this.hits=[]
    const placed:Box[]=[]
    const k=this.scale()
    const youBox=this.player?this.youBox(g,this.player):undefined
    if(youBox)placed.push(youBox)
    for(const [i,floor] of this.levels.entries()){
      this.slab(g,floor,i)
      const a=this.alphaFor(floor)
      g.save();g.globalAlpha=a
      this.corridors(g,floor,k)
      const items=[
        ...this.model.platforms.filter(p=>p.floor===floor).map(p=>({d:this.depth(p.x,p.z),f:()=>this.platform(g,p,k)})),
        ...this.model.nodes.filter(n=>n.floor===floor&&n.kind!=='unpaid'&&n.kind!=='concourse').map(n=>({d:this.depth(n.x,n.z),f:()=>this.node(g,n,k)})),
      ].sort((p,q)=>p.d-q.d)
      for(const it of items)it.f()
      g.restore()
    }
    this.connectors(g,k);this.routeLayer(g,k)
    // Labels last, platforms before exits so the more useful text wins the free space.
    for(const floor of this.levels){
      if(this.alphaFor(floor)<1)continue
      for(const p of this.model.platforms.filter(p=>p.floor===floor))this.platformLabel(g,p,placed)
    }
    for(const n of this.model.nodes)if(n.label&&this.alphaFor(n.floor)===1)this.gateLabel(g,n,placed)
    const exits=[...this.model.exits].sort((a,b)=>(a.linked===b.linked?0:a.linked?-1:1)||this.depth(b.x,b.z)-this.depth(a.x,a.z))
    for(const e of exits)if(!this.isFar(e))this.exit(g,e,placed)
    if(this.player)this.drawPlayer(g,this.player,time,youBox!)
  }
  private backdrop(g:CanvasRenderingContext2D){
    const {W,H}=this
    g.fillStyle=PALETTE.ink;g.fillRect(0,0,W,H)
    // Original diagonal red slashes, drawn here; not taken from any game.
    g.save();g.fillStyle='#b80f25'
    g.beginPath();g.moveTo(W*.58,0);g.lineTo(W*.74,0);g.lineTo(W*.38,H);g.lineTo(W*.22,H);g.closePath();g.globalAlpha=.55;g.fill()
    g.beginPath();g.moveTo(W*.80,0);g.lineTo(W*.84,0);g.lineTo(W*.46,H);g.lineTo(W*.42,H);g.closePath();g.globalAlpha=.35;g.fill()
    g.restore()
    g.save();g.fillStyle='#ffffff14'
    for(let y=8;y<H;y+=14)for(let x=((y/14)%2)*7;x<W;x+=14){g.beginPath();g.arc(x,y,1.1,0,Math.PI*2);g.fill()}
    g.restore()
  }
  /** One translucent layer per floor: the hull of everything on it, padded. */
  private slab(g:CanvasRenderingContext2D,floor:number,li:number){
    const m=this.model,pts:Pt[]=[],pad=16
    const add=(x:number,z:number)=>{for(let a=0;a<8;a++)pts.push([x+Math.cos(a*Math.PI/4)*pad,z+Math.sin(a*Math.PI/4)*pad])}
    for(const p of m.platforms)if(p.floor===floor)for(const [x,z] of rect(p,PLATFORM_WIDTH))add(x,z)
    for(const n of m.nodes)if(n.floor===floor)add(n.x,n.z)
    for(const e of m.exits)if(e.floor===floor&&!this.isFar(e)&&(e.linked||floor===0))add(e.x,e.z)
    if(pts.length<3)return
    const poly=hull(pts).map(([x,z])=>this.at(x,z,floor))
    const sel=this.view.floor===floor,dim=this.view.floor!==null&&!sel
    g.save()
    g.beginPath();poly.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath()
    g.fillStyle=sel?'rgba(244,241,232,.42)':dim?'rgba(244,241,232,.04)':'rgba(244,241,232,.15)';g.fill()
    g.lineWidth=sel?3:1.6;g.strokeStyle=sel?PALETTE.red:dim?'rgba(244,241,232,.14)':'rgba(244,241,232,.8)';g.stroke()
    // Floor tag on the slab's left-most corner: a skewed black plate with the floor name.
    if(!dim){
      const [x,y]=poly.reduce((a,b)=>b[0]<a[0]?b:a)
      g.translate(x,y);g.transform(1,0,-.28,1,0,0)
      g.font=`700 ${15}px ${CONDENSED}`;const t=floorLabel(floor),w=g.measureText(t).width+18
      g.fillStyle=sel?PALETTE.red:PALETTE.ink;g.fillRect(-w-4,-12,w,22)
      g.strokeStyle=PALETTE.paper;g.lineWidth=1.5;g.strokeRect(-w-4,-12,w,22)
      g.fillStyle=PALETTE.paper;g.textAlign='center';g.textBaseline='middle';g.fillText(t,-w/2-4,0)
    }
    g.restore();void li
  }
  private flat(e:MapEdge){const a=this.nodeAt(e.a),b=this.nodeAt(e.b);return a&&b&&a.floor===b.floor?[a,b] as const:undefined}
  private nodeAt(id:string){return endpoint(this.model,id)}
  private corridors(g:CanvasRenderingContext2D,floor:number,k:number){
    g.lineCap='round';g.lineJoin='round'
    for(const e of this.model.edges){
      const f=this.flat(e);if(!f||f[0].floor!==floor)continue
      const [a,b]=f,pa=this.at(a.x,a.z,floor),pb=this.at(b.x,b.z,floor)
      const unpaid=a.side==='unpaid'||b.side==='unpaid'
      const w=Math.max(3,5.5*k)
      g.strokeStyle=PALETTE.ink;g.lineWidth=w+3.5;g.beginPath();g.moveTo(...pa);g.lineTo(...pb);g.stroke()
      g.strokeStyle=unpaid?PALETTE.unpaid:PALETTE.paid;g.lineWidth=w;g.beginPath();g.moveTo(...pa);g.lineTo(...pb);g.stroke()
      if(e.kind==='passage'){g.strokeStyle=PALETTE.ink;g.lineWidth=1.2;g.setLineDash([5,5]);g.beginPath();g.moveTo(...pa);g.lineTo(...pb);g.stroke();g.setLineDash([])}
    }
    // Concourse and public-passage nodes: small discs so a floor's rooms read as such.
    for(const n of this.model.nodes){
      if(n.floor!==floor||(n.kind!=='concourse'&&n.kind!=='unpaid'))continue
      const [x,y]=this.at(n.x,n.z,floor),r=Math.max(4,6.5*k)
      g.fillStyle=PALETTE.ink;g.beginPath();g.arc(x,y,r+2,0,Math.PI*2);g.fill()
      g.fillStyle=n.kind==='unpaid'?PALETTE.unpaid:PALETTE.paid;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()
    }
  }
  private platform(g:CanvasRenderingContext2D,p:MapPlatform,k:number){
    const top=rect(p,PLATFORM_WIDTH).map(([x,z])=>this.at(x,z,p.floor))
    const thick=Math.max(3,3.2*k)
    const down=top.map(([x,y])=>[x,y+thick] as Pt)
    const path=(pts:Pt[])=>{g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath()}
    g.save()
    g.fillStyle='#15151c';path(down);g.fill()
    for(let i=0;i<4;i++){const j=(i+1)%4;g.beginPath();g.moveTo(...top[i]);g.lineTo(...top[j]);g.lineTo(...down[j]);g.lineTo(...down[i]);g.closePath();g.fillStyle=p.color;g.globalAlpha*=.55;g.fill();g.globalAlpha/=.55}
    path(top);g.fillStyle=p.color;g.fill()
    // Track-side stripe: a lighter band down the long axis so the platform reads as a platform, not a bar.
    const mid=(a:Pt,b:Pt):Pt=>[(a[0]+b[0])/2,(a[1]+b[1])/2]
    g.strokeStyle='rgba(255,255,255,.65)';g.lineWidth=1.5;g.setLineDash([6,5]);g.beginPath();g.moveTo(...mid(top[0],top[1]));g.lineTo(...mid(top[3],top[2]));g.stroke();g.setLineDash([])
    g.lineWidth=2;g.strokeStyle=this.highlight===p.id?PALETTE.red:PALETTE.paper;path(top);g.stroke()
    g.restore()
    if(p.handBuilt){/* hand-built plan marker is in the legend */}
  }
  private node(g:CanvasRenderingContext2D,n:MapNode,k:number){
    const [x,y]=this.at(n.x,n.z,n.floor),s=Math.max(4,5.5*k)
    g.save();g.translate(x,y)
    if(n.kind==='gate'){
      // Fare gate: a red square with a bar through it.
      g.fillStyle=PALETTE.ink;g.fillRect(-s-2,-s-2,2*s+4,2*s+4);g.fillStyle=PALETTE.gate;g.fillRect(-s,-s,2*s,2*s)
      g.fillStyle=PALETTE.paper;g.fillRect(-s*.7,-1.2,s*1.4,2.4)
    }else if(n.kind==='stair'){
      g.fillStyle=PALETTE.ink;g.beginPath();g.arc(0,0,s*.7+1.5,0,Math.PI*2);g.fill();g.fillStyle=PALETTE.paper;g.beginPath();g.arc(0,0,s*.7,0,Math.PI*2);g.fill()
    }else if(n.kind==='junction'||n.kind==='exitFoot'){
      g.fillStyle=PALETTE.ink;g.beginPath();g.arc(0,0,s*.55+1.5,0,Math.PI*2);g.fill();g.fillStyle=n.kind==='exitFoot'?PALETTE.unpaid:PALETTE.paid;g.beginPath();g.arc(0,0,s*.55,0,Math.PI*2);g.fill()
    }
    g.restore()
  }
  /** Stairs and escalators join two floors: a ribbon between the two pictured points. */
  private connectors(g:CanvasRenderingContext2D,k:number){
    const sel=this.view.floor
    for(const e of this.model.edges){
      const a=this.nodeAt(e.a),b=this.nodeAt(e.b);if(!a||!b||a.floor===b.floor)continue
      const pa=this.at(a.x,a.z,a.floor),pb=this.at(b.x,b.z,b.floor)
      const on=sel===null||sel===a.floor||sel===b.floor
      g.save();g.globalAlpha=on?1:.12;g.lineCap='round'
      const w=Math.max(3,5*k)
      g.strokeStyle=PALETTE.ink;g.lineWidth=w+4;g.beginPath();g.moveTo(...pa);g.lineTo(...pb);g.stroke()
      g.strokeStyle=e.kind==='escalator'?PALETTE.red:PALETTE.paper;g.lineWidth=w;g.beginPath();g.moveTo(...pa);g.lineTo(...pb);g.stroke()
      // Step ticks (stairs) or a travelling chevron (escalator).
      const dx=pb[0]-pa[0],dy=pb[1]-pa[1],len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len,n=Math.max(2,Math.round(len/9))
      g.strokeStyle=PALETTE.ink;g.lineWidth=1.4
      for(let i=1;i<n;i++){const t=i/n,x=pa[0]+dx*t,y=pa[1]+dy*t;g.beginPath();g.moveTo(x+nx*w*.5,y+ny*w*.5);g.lineTo(x-nx*w*.5,y-ny*w*.5);g.stroke()}
      if(e.kind==='escalator'){
        const x=pa[0]+dx*.5,y=pa[1]+dy*.5;g.fillStyle=PALETTE.paper;g.beginPath();g.moveTo(x+dx/len*5,y+dy/len*5);g.lineTo(x-dx/len*3+nx*4,y-dy/len*3+ny*4);g.lineTo(x-dx/len*3-nx*4,y-dy/len*3-ny*4);g.closePath();g.fill()
      }
      g.restore()
    }
  }
  /** Exit marker under a picture point (CSS px), if any. */
  pick(sx:number,sy:number){
    let best:{key:string;d:number}|undefined
    for(const h of this.hits){const d=Math.hypot(h.x-sx,h.y-sy);if(d<=h.r+6&&(!best||d<best.d))best={key:h.key,d}}
    return best?.key
  }
  /** The chosen walk from a fare gate to an exit, drawn over the corridors. */
  private routeLayer(g:CanvasRenderingContext2D,k:number){
    const r=this.route;if(!r||r.length<2)return
    const pts=r.map(id=>this.nodeAt(id)).filter((p):p is NonNullable<typeof p>=>!!p).map(p=>this.at(p.x,p.z,p.floor))
    if(pts.length<2)return
    g.save();g.lineCap='round';g.lineJoin='round'
    const w=Math.max(4,6*k),line=()=>{g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke()}
    g.strokeStyle=PALETTE.ink;g.lineWidth=w+6;line()
    g.strokeStyle='#ffffff';g.lineWidth=w+1;line()
    g.strokeStyle=PALETTE.red;g.lineWidth=Math.max(2.5,w*.55);g.setLineDash([10,8]);g.lineDashOffset=-(performance.now()/40)%18;line();g.setLineDash([])
    g.restore();this.dirty=true
  }
  private place(box:Box,placed:Box[]){return !placed.some(b=>hit(b,box))}
  private tag(g:CanvasRenderingContext2D,text:string,x:number,y:number,opts:{fill?:string;ink?:string;edge?:string;size?:number;mark?:{code:string;color:string}}={}):Box{
    const size=opts.size??12
    g.font=`700 ${size}px ${FONT}`
    const m=opts.mark?size+4:0,w=g.measureText(text).width+10+m,h=size+8
    return {x:Math.max(6,Math.min(this.safeRight-w-6,x-w/2)),y:y-h/2,w,h}
  }
  private drawTag(g:CanvasRenderingContext2D,text:string,box:Box,opts:{fill?:string;ink?:string;edge?:string;size?:number;mark?:{code:string;color:string};dash?:boolean}={}){
    const size=opts.size??12,skew=.22
    g.save();g.translate(box.x+box.w/2,box.y+box.h/2);g.transform(1,0,-skew,1,0,0)
    const w=box.w,h=box.h
    g.fillStyle=opts.fill??PALETTE.ink;g.fillRect(-w/2,-h/2,w,h)
    g.lineWidth=1.8;g.strokeStyle=opts.edge??PALETTE.paper;if(opts.dash)g.setLineDash([3,3]);g.strokeRect(-w/2,-h/2,w,h);g.setLineDash([])
    g.restore()
    g.save();g.font=`700 ${size}px ${FONT}`;g.textBaseline='middle';g.textAlign='left';g.fillStyle=opts.ink??PALETTE.paper
    const m=opts.mark?size+4:0
    if(opts.mark)drawMark(g,opts.mark.code,box.x+7+size/2,box.y+box.h/2,size/2+1.5,opts.mark.color)
    g.fillText(text,box.x+5+m+(opts.mark?3:0),box.y+box.h/2+.5);g.restore()
  }
  private platformLabel(g:CanvasRenderingContext2D,p:MapPlatform,placed:Box[]){
    const [x,y]=this.at(p.x,p.z,p.floor)
    const text=tr(p.towards+'方面','For '+place(p.towards),'往'+p.towards)
    const name=lineName(p.code)
    const full=name+' · '+text
    const probe=this.tag(g,full,0,0,{mark:{code:p.code,color:p.color}})
    const e1=this.at(p.x+p.ax*p.half,p.z+p.az*p.half,p.floor),e2=this.at(p.x-p.ax*p.half,p.z-p.az*p.half,p.floor)
    const side=(e:Pt,o:Pt):Pt=>{const dx=e[0]-o[0],dy=e[1]-o[1],l=Math.hypot(dx,dy)||1;return [e[0]+dx/l*(probe.w/2+12),e[1]+dy/l*(probe.h/2+8)]}
    const spots:Pt[]=[side(e1,[x,y]),side(e2,[x,y]),[x,y-30],[x,y+30],[x,y-52],[x,y+52],[x,y-74],[x,y+74]]
    for(const [cx,cy] of spots){
      const b=this.tag(g,full,cx,cy,{mark:{code:p.code,color:p.color}})
      if(!this.place(b,placed))continue
      placed.push(b);this.drawTag(g,full,b,{fill:PALETTE.ink,mark:{code:p.code,color:p.color}})
      // Leader from the platform to its label.
      g.save();g.strokeStyle=PALETTE.paper;g.lineWidth=1;g.beginPath();g.moveTo(x,y);g.lineTo(Math.min(b.x+b.w,Math.max(b.x,x)),Math.min(b.y+b.h,Math.max(b.y,y)));g.stroke();g.restore()
      return
    }
  }
  private gateLabel(g:CanvasRenderingContext2D,n:MapNode,placed:Box[]){
    const t=n.label==='Hachiko'?tr('ハチ公改札','Hachiko gate','忠犬八公閘門'):n.label==='Dogenzaka'?tr('道玄坂改札','Dogenzaka gate','道玄坂閘門'):''
    if(!t)return
    const [x,y]=this.at(n.x,n.z,n.floor)
    for(const dy of [-22,22,-40,40]){
      const b=this.tag(g,t,x,y+dy,{size:11});if(!this.place(b,placed))continue
      placed.push(b);this.drawTag(g,t,b,{fill:PALETTE.red,edge:PALETTE.ink,size:11});return
    }
  }
  private exit(g:CanvasRenderingContext2D,e:MapExit,placed:Box[]){
    const a=this.alphaFor(e.floor)
    const [x,y]=this.at(e.x,e.z,e.floor)
    const hi=this.highlight===e.key
    if(a===1)this.hits.push({key:e.key,x,y,r:hi?10:8})
    g.save();g.globalAlpha=a*(e.linked?1:.8)
    // Marker: a ring on the floor with a short mast, so exits stand clear of the slab.
    g.strokeStyle=PALETTE.ink;g.lineWidth=5;g.beginPath();g.moveTo(x,y);g.lineTo(x,y-9);g.stroke()
    g.strokeStyle=hi?PALETTE.red:PALETTE.paper;g.lineWidth=2;g.beginPath();g.moveTo(x,y);g.lineTo(x,y-9);g.stroke()
    g.fillStyle=PALETTE.ink;g.beginPath();g.arc(x,y,5,0,Math.PI*2);g.fill()
    g.fillStyle=e.linked?PALETTE.red:'#8a8a94';g.beginPath();g.arc(x,y,3.4,0,Math.PI*2);g.fill()
    if(a===1||hi){
      const text=e.id.startsWith('#')?'·':e.id
      for(const [dx,dy] of [[0,-20],[22,-8],[-22,-8],[0,-34],[26,-26],[-26,-26],[0,12]]){
        const b=this.tag(g,text,x+dx,y+dy,{size:11})
        if(!hi&&!this.place(b,placed))continue
        placed.push(b);this.drawTag(g,text,b,{fill:e.linked?PALETTE.paper:PALETTE.ink,ink:e.linked?PALETTE.ink:PALETTE.paper,edge:hi?PALETTE.red:e.linked?PALETTE.ink:PALETTE.paper,size:11,dash:!e.linked});break
      }
    }
    g.restore()
  }
  private youBox(g:CanvasRenderingContext2D,p:Player):Box{
    const [x,y]=this.at(p.x,p.z,p.floor)
    g.save();g.font=`700 13px ${FONT}`;const w=g.measureText(tr('現在地','You are here','目前位置')).width+16;g.restore()
    return {x:x-w/2,y:y-64,w,h:22}
  }
  private drawPlayer(g:CanvasRenderingContext2D,p:Player,time:number,box:Box){
    const [x,y]=this.at(p.x,p.z,p.floor),pulse=(time/900)%1
    g.save()
    // A dashed drop line to the street makes the depth readable.
    const [gx,gy]=this.at(p.x,p.z,this.levels[0]);g.strokeStyle='rgba(255,255,255,.45)';g.setLineDash([3,4]);g.beginPath();g.moveTo(x,y);g.lineTo(gx,gy);g.stroke();g.setLineDash([])
    g.strokeStyle=`rgba(229,18,45,${1-pulse})`;g.lineWidth=3;g.beginPath();g.arc(x,y,10+pulse*22,0,Math.PI*2);g.stroke()
    g.translate(x,y-14);g.fillStyle=PALETTE.ink;g.beginPath();g.moveTo(0,-14);g.lineTo(11,0);g.lineTo(0,14);g.lineTo(-11,0);g.closePath();g.fill()
    g.fillStyle=PALETTE.red;g.beginPath();g.moveTo(0,-11);g.lineTo(8,0);g.lineTo(0,11);g.lineTo(-8,0);g.closePath();g.fill()
    g.strokeStyle=PALETTE.paper;g.lineWidth=2;g.stroke()
    g.restore()
    this.drawTag(g,tr('現在地','You are here','目前位置'),box,{fill:PALETTE.red,edge:PALETTE.paper,size:13})
  }
}
