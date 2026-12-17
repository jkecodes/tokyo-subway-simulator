// Dev-only fixture, imported by check-commuter-stock.mjs; no live operations or production UI.
import * as THREE from 'three'
import {makeTrain} from '../src/train/index'
import '@fontsource-variable/noto-sans-jp'
import {updateTrainVisionLcd} from '../src/lcd/updateTrainVisionLcd'
import type {DualSimulationSnapshot} from '../src/lcd/dualPanel'
import {loadNetwork} from '../src/lines'

export async function inspect(code:string) {
  const line=(await loadNetwork())[code], train=makeTrain(code,line.stops.at(-1)!.name,'Local',line.stops)
  const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(42, 1.5, .04, 300)
  const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
  renderer.setSize(840,560); document.body.replaceChildren(renderer.domElement)
  scene.background=new THREE.Color('#c7d7de')
  scene.add(new THREE.HemisphereLight(0xfffff5,0xbbc4c8,2))
  const sun=new THREE.DirectionalLight(0xffeee0,2.4);sun.position.set(5,9,-12);scene.add(sun)
  const lead=train.cars[0];scene.add(lead)
  // Only the lead model needs to be drawn; exercise both sides on all cars.
  train.update(15,2,0,0,1,line.stops[1].name)
  const stations=line.stops.map((stop,index)=>({stop,index,side:1 as const,d:index*900}))
  const sim:DualSimulationSnapshot={phase:'driving',speed:15,remaining:80,current:stations[0],
    target:stations[1],final:stations.at(-1)!,passing:undefined,calls:stations,course:{line,stations}}
  updateTrainVisionLcd(train,sim,1)
  await document.fonts.ready
  // Font subsetting invokes multiple asynchronous FontFaceSet.load calls.
  const start=performance.now()
  while(!updateTrainVisionLcd(train,sim,1)&&performance.now()-start<12000)
    await new Promise(resolve=>setTimeout(resolve,30))
  let lcd=0;lead.traverse(o=>{if(o.name.startsWith('Train Vision LCD / ')&&o.visible)lcd++})
  const point=(x:number,y:number,z:number,tx:number,ty:number,tz:number)=>{
    camera.position.set(x,y,z); camera.lookAt(tx,ty,tz); renderer.render(scene,camera)
  }
  const exterior=()=>{point(4.3,2.65,-train.length/2-5.6,0,1.58,-train.length/2+1)}
  const interior=()=>{point(-.2,train.floor+1.54,train.doors.at(-1)!-.34,0,train.floor+1.05,train.doors[0])}
  exterior()
  return {lcd,exterior,interior,dispose(){train.dispose();renderer.dispose();renderer.forceContextLoss()}}
}
