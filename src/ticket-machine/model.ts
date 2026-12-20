import {stationMesh} from '../scene/station-models.ts'
import * as T from 'three'
import {ticketButtonKeys} from '../controls/scopes.ts'
import type {MachineKind} from './types.ts'
import type {KioskPage} from './presenter.ts'
export const KIOSK_WIDTH=900,KIOSK_HEIGHT=620
export const schemes={
  local:{paint:0x237787,accent:'#147989',pale:'#e4f4f4'},
  reserved:{paint:0x127345,accent:'#126a46',pale:'#e7f4e9'},
  counter:{paint:0x156443,accent:'#205e48',pale:'#e7f1ea'},
}
type KeyRect={id:string;x:number;y:number;w:number;h:number;disabled?:boolean}
const font=(size:number,weight:number)=>weight+' '+size+'px "Noto Sans JP Variable","Hiragino Sans","Microsoft JhengHei",sans-serif'
/** Wrap without splitting surrogate pairs; binary search for readable type size. */
function print(ctx:CanvasRenderingContext2D,text:string,x:number,top:number,width:number,height:number,max:number,weight:number,color:string){
  if(!text)return
  let rows:string[]=[],size=max
  for(;size>=12;size-=1){
    ctx.font=font(size,weight);rows=['']
    for(const c of text){const i=rows.length-1;const next=rows[i]+c
      if(rows[i]&&ctx.measureText(next).width>width){rows.push(c)}else rows[i]=next}
    if(rows.length*size*1.25<=height)break
  }
  ctx.fillStyle=color;ctx.font=font(Math.max(12,size),weight);ctx.textBaseline='middle'
  const line=Math.max(12,size)*1.25, count=Math.max(1,Math.floor(height/line))
  rows.slice(0,count).forEach((r,i)=>ctx.fillText((rows.length>count&&i===count-1)?r.slice(0,-1)+'…':r,x,top+(height-Math.min(rows.length,count)*line)/2+line*(i+.5),width))
}
function surface(w:number,h:number){
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas 2D unavailable')
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace
  return {ctx,texture}
}
export function createMachineModel(kind:MachineKind){
  const {paint,accent,pale}=schemes[kind],group=new T.Group();group.name='ticket-facility:'+kind
  const mat=(color:number,metalness=.12,roughness=.5)=>new T.MeshStandardMaterial({color,metalness,roughness})
  const shell=mat(0xe2e3de),charcoal=mat(0x253032),trim=mat(0x91a3a0,.5),stripe=mat(paint),wood=mat(0xb99a74,.02,.8),glass=mat(0x8bb1b0,.25),blue=mat(0x385362),skin=mat(0xb98866)
  const mats:T.Material[]=[shell,charcoal,trim,stripe,wood,glass,blue,skin]
  function box(id:string,d:[number,number,number],p:[number,number,number],m:T.Material){
    const mesh=new T.Mesh(new T.BoxGeometry(...d),m);mesh.name=id;mesh.position.set(...p);group.add(mesh);return mesh
  }
  const touch=surface(KIOSK_WIDTH,KIOSK_HEIGHT),sign=surface(768,130)
  const face=(s:ReturnType<typeof surface>)=>new T.MeshBasicMaterial({map:s.texture,toneMapped:false})
  const screenMat=face(touch), signMat=face(sign);mats.push(screenMat,signMat)
  function plane(id:string,w:number,h:number,x:number,y:number,z:number,m:T.Material){
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),m);mesh.name=id;mesh.position.set(x,y,z);group.add(mesh);return mesh
  }
  const isDesk=kind==='counter'
  const sx=isDesk?.40:0,sy=isDesk?1.20:1.32,sz=isDesk?.44:.382
  if(isDesk){
    box('accessible-counter-base',[1.55,.79,.71],[0,.40,0],wood)
    box('countertop',[1.75,.07,.91],[0,.84,.02],trim)
    box('writing-shelf',[.52,.034,.24],[-.43,.90,.32],wood)
    box('back-wall',[1.75,1.92,.09],[0,.96,-.40],shell)
    box('window-frame-west',[.055,.80,.06],[-.83,1.3,.055],trim)
    box('window-frame-east',[.055,.80,.06],[.82,1.3,.055],trim)
    box('staff-uniform',[.32,.41,.15],[-.32,1.07,-.14],blue)
    const head=new T.Mesh(new T.SphereGeometry(.12,16,12),skin);head.name='staff';head.position.set(-.32,1.40,-.14);group.add(head)
    box('uniform-pocket',[.07,.05,.015],[-.24,1.16,-.05],trim)
    box('uniform-collar',[.13,.04,.012],[-.32,1.25,-.054],shell)
    box('uniform-tie',[.032,.14,.018],[-.32,1.16,-.047],charcoal)
    box('cap-brim',[.25,.018,.12],[-.32,1.47,-.03],charcoal)
    box('stationery-tray',[.28,.018,.09],[-.43,.93,.31],charcoal)
    box('customer-form',[.16,.005,.08],[-.44,.942,.315],shell)
    box('pass-through-opening',[.32,.026,.12],[-.32,.89,.09],trim)
    box('desk-kickplate',[1.53,.07,.025],[0,.06,.36],charcoal)
    box('staff-cap',[.25,.055,.21],[-.32,1.49,-.11],blue)
    box('terminal-case',[.67,.51,.08],[sx,sy,sz-.052],charcoal)
    box('window-cornice',[1.73,.25,.17],[0,1.83,.055],stripe)
  }else{
    const wide=kind==='reserved'?1.02:.88
    box('plinth',[wide-.035,.14,.64],[0,.07,0],charcoal)
    const body=stationMesh('ticket')
    if(body){
      const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.55})
      mats.push(material)
      // Local ownership: this view disposes all its geometry on exit.
      const housing=new T.Mesh(body.clone(),material)
      // Share colour updates when the player's quality setting changes.
      housing.geometry.setAttribute('color',body.getAttribute('color'))
      housing.name='ticket-kiosk-housing'
      housing.scale.set(wide,1.48,.686);housing.position.set(0,.87,.013)
      group.add(housing)
    }else{
      box('ticket-kiosk-housing',[wide,1.48,.66],[0,.87,0],shell)
      box('service-fascia',[wide-.035,.80,.06],[0,1.21,.326],charcoal)
      box('lower-service-panel',[wide-.1,.38,.022],[0,.44,.337],trim)
    }
    box('illuminated-category',[wide+.01,.22,.71],[0,1.73,0],stripe)
    box('low-access-shelf',[wide+.02,.07,.25],[0,.87,.39],trim)
    box('ticket-delivery-recess',[.27,.08,.029],[.13,.74,.348],charcoal)
    box('ticket-delivery-rim',[.27,.018,.055],[.13,.69,.36],stripe)
    box('ic-reader',[.19,.032,.15],[-.24,.92,.39],blue)
    box('receipt-slot',[.17,.026,.022],[.24,.97,.36],trim)
    box('contactless-tap-target',[.13,.005,.07],[-.24,.94,.39],trim)
    box('note-acceptor',[.20,.040,.05],[.12,.62,.35],charcoal)
    box('note-acceptor-indicator',[.11,.010,.01],[.12,.651,.377],stripe)
    box('coin-return',[.092,.07,.04],[-.24,.67,.35],charcoal)
    box('service-door-lock',[.028,.028,.025],[wide*.38,.50,.36],charcoal)
    for(let i=0;i<3;i++)box('lower-air-louvre-'+i,[.29,.009,.012],[-.12,.33+i*.027,.358],charcoal)
    if(kind==='reserved')box('booking-reference-reader',[.13,.11,.04],[.32,1.07,.36],glass)
  }
  const screen=plane('interactive-touchscreen',isDesk?.61:.70,isDesk?.42:.482,sx,sy,sz,screenMat)
  plane('service-sign',isDesk?1.49:.80,isDesk?.22:.14,0,isDesk?1.83:1.73,isDesk?.151:.36,signMat)
  let targets:KeyRect[]=[]
  let badge=''
  function paintPage(p:KioskPage){
    const {ctx:c}=touch;targets=[]
    if(badge!==p.kind){
      badge=p.kind;const z=sign.ctx;z.fillStyle=accent;z.fillRect(0,0,768,130);z.fillStyle='#fff';z.fillRect(12,16,6,98)
      print(z,p.kind,38,8,711,113,62,700,'white');sign.texture.needsUpdate=true
    }
    const rect=(x:number,y:number,w:number,h:number,r:number,fill:string)=>{c.fillStyle=fill;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}
    c.fillStyle='#eff3f1';c.fillRect(0,0,KIOSK_WIDTH,KIOSK_HEIGHT)
    c.fillStyle=accent;c.fillRect(0,0,900,78)
    print(c,p.kind,26,10,420,54,36,750,'#fff');print(c,p.station,480,12,390,50,27,550,'#fff')
    print(c,p.title,26,90,850,49,35,750,'#142a28');print(c,p.subtitle,26,145,850,67,25,500,'#304b48')
    const keyTag=(i:number,x:number,y:number)=>{const k=ticketButtonKeys[i];if(k){rect(x,y,28,28,4,'#d4e6de');print(c,k,x+6,y,19,28,17,700,'#163b31')}}
    const cards=p.buttons
    cards.forEach((b,i)=>{
      const x=26+(i%2)*432,y=224+Math.floor(i/2)*110
      rect(x,y,414,96,10,b.disabled?'#dbe2df':'#ffffff')
      rect(x,y,7,96,2,b.disabled?'#9ba6a2':accent)
      print(c,b.label,x+21,y+8,339,b.detail?42:78,29,730,b.disabled?'#52605d':'#152e2b')
      if(b.detail)print(c,b.detail,x+21,y+50,372,37,21,520,'#415851')
      keyTag(i,x+376,y+9);targets.push({id:b.id,x,y,w:414,h:96,disabled:b.disabled})
    })
    p.nav.forEach((b,i)=>{const x=26+i*184,y=464
      rect(x,y,168,61,7,b.disabled?'#e1e5e2':pale);print(c,b.label,x+10,y+5,119,51,21,650,b.disabled?'#717d79':accent);keyTag(cards.length+i,x+133,y+15);targets.push({id:b.id,x,y,w:168,h:61,disabled:b.disabled})
    })
    print(c,p.page,760,470,100,41,21,650,'#38514d')
    c.fillStyle='#243d38';c.fillRect(0,544,900,76)
    print(c,[p.balance,p.cash].filter(Boolean).join('   ·   '),26,552,642,58,23,600,'#fff');print(c,p.sim,694,552,186,57,18,600,'#c8e8d9')
    touch.texture.needsUpdate=true
  }
  return {group,screen,paintPage,hit(u:number,v:number){
      if(!Number.isFinite(u)||!Number.isFinite(v)||u<0||v<0||u>1||v>1)return
      const x=u*KIOSK_WIDTH,y=(1-v)*KIOSK_HEIGHT
      return targets.find(b=>!b.disabled&&x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h)?.id
    },dispose(){group.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()});mats.forEach(m=>m.dispose());touch.texture.dispose();sign.texture.dispose();group.removeFromParent()}}
}
