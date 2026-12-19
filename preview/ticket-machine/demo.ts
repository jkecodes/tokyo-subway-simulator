import '@fontsource-variable/noto-sans-jp'
import * as THREE from 'three'
import {loadNetwork} from '../../src/lines.ts'
import {departures} from '../../src/services.ts'
import {createTicketMachineView} from '../../src/ticket-machine/controls.ts'
import {localize as t} from '../../src/ticket-machine/types.ts'
import type {MachineKind,TicketLocale,TicketAdapter,TicketOffer,TicketSnapshot} from '../../src/ticket-machine/types.ts'

const net=await loadNetwork(),line=net.C,origin=17,stop=line.stops[origin]
const offers:TicketOffer[]=departures(line,origin,-1).filter(s=>['local','limited'].includes(s.id)).map(s=>{
  const dest=line.stops[s.stopIndices[1]],category=s.id==='local'?'local':'limited-express'
  return {id:s.id,category,label:t(dest.name+' 行き', 'To '+dest.en,'往 '+dest.name),
    detail:category==='local'?t('普通','Local','普通'):t('特急','Limited express','特急'),
    products:category==='local'?[{id:'basic',label:t('普通乗車券','Local fare','普通乘車券'),seating:'none',price:210}]:
    [{id:'reserved',label:t('普通車指定席','Standard · reserved','普通車指定席'),seating:'reserved',price:750,seats:['2A','2B','2C','2D','3A','3B'].map((id,i)=>({id,label:'01 / '+id,available:i!==1}))}]}
})
const snapshot:TicketSnapshot={station:t(stop.name,stop.en,stop.name),balance:800,cash:5000,offers,topUps:[500,1000,2000],
  owned:[{id:'demo',label:t('見本のきっぷ','Sample ticket','示範車票'),canChange:true,canRefund:true}]}
const adapter:TicketAdapter={snapshot:()=>snapshot,dispatch:()=>({ok:true,message:t('操作例を確認しました。発券・決済は行いません。','Demo confirmed. No ticket issued or money moved.','操作示範完成，未出票，也未扣款。')})}
const canvas=document.querySelector<HTMLCanvasElement>('canvas.viewport')!,host=document.querySelector<HTMLElement>('#terminal')!
const kind=document.querySelector<HTMLSelectElement>('#kind')!,locale=document.querySelector<HTMLSelectElement>('#locale')!
const scene=new THREE.Scene();scene.background=new THREE.Color(0xecefe9)
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio,2))
const camera=new THREE.PerspectiveCamera(35,1,.1,20)
scene.add(new THREE.HemisphereLight(0xfff4dd,0x718483,2.3))
const light=new THREE.DirectionalLight(0xfff1dd,2.6);light.position.set(2,4,3);scene.add(light)
const floor=new THREE.Mesh(new THREE.PlaneGeometry(12,12),new THREE.MeshStandardMaterial({color:0xbfcac3,roughness:.93}));floor.rotation.x=-Math.PI/2;floor.position.y=-.005;scene.add(floor)
let view:ReturnType<typeof createTicketMachineView>
function choose(){
  if(view)view.dispose()
  view=createTicketMachineView(kind.value as MachineKind,adapter,locale.value as TicketLocale);scene.add(view.group);view.mount(host)
  document.documentElement.lang=locale.value;document.querySelector('#caption')!.textContent=t(
    '操作見本です。運行パターンはゲーム内データ、座席・金額は架空の見本です。実際の販売・設置場所を示しません。',
    'Interaction demo, not a shop. Trips come from playable routes; seats and prices are examples. No real sale or facility placement is implied.',
    '這是操作示範。班次來自可玩路線；票價與座位均為示意，不代表實際販售或設置地點。')[locale.value as TicketLocale]
  resize()
}
function resize(){
  const width=canvas.clientWidth,height=canvas.clientHeight;renderer.setSize(width,height,false);camera.aspect=width/height
  const dist=Math.max(3.6,(kind.value==='counter'?3.45:2.8)/camera.aspect);camera.position.set(dist*.25,1.43,dist);camera.lookAt(0,1.00,0);camera.updateProjectionMatrix()
}
const pointer=new THREE.Vector2(),ray=new THREE.Raycaster()
canvas.addEventListener('pointerup',e=>{const r=canvas.getBoundingClientRect();pointer.set(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height);ray.setFromCamera(pointer,camera);const uv=ray.intersectObject(view.screen)[0]?.uv;if(uv)view.activateUV(uv.x,uv.y)})
kind.onchange=choose;locale.onchange=choose;choose();new ResizeObserver(resize).observe(canvas)
renderer.setAnimationLoop(()=>renderer.render(scene,camera))
// Project a public mesh coordinate for reproducible physical pointer-input tests.
Object.assign(window,{projectTicketScreen:(u:number,v:number)=>{const sc=view.screen as THREE.Mesh<THREE.PlaneGeometry>,r=canvas.getBoundingClientRect()
 const {width,height}=sc.geometry.parameters,world=sc.localToWorld(new THREE.Vector3((u-.5)*width,(v-.5)*height,0)).project(camera)
 return {x:r.left+(world.x+1)*r.width/2,y:r.top+(1-world.y)*r.height/2}}})
