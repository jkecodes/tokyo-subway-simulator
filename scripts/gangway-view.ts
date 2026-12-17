import * as T from 'three'
import {makeTrain} from '../src/train/index'
import {loadNetwork} from '../src/lines'
const line=(await loadNetwork()).KD, t=makeTrain('KD',line.stops[1].name,'03',line.stops)
const scene=new T.Scene(),cam=new T.PerspectiveCamera(48,1.6,.04,80),gl=new T.WebGLRenderer({preserveDrawingBuffer:true,antialias:true})
gl.setSize(800,500);document.body.replaceChildren(gl.domElement);scene.background=new T.Color(0x839ba2)
scene.add(new T.HemisphereLight(0xfff7e9,0xa9bfd2,1.8))
const sun=new T.DirectionalLight(0xffe9c6,1.8);sun.position.set(3,8,2);scene.add(sun)
t.cars.forEach((c,i)=>{c.position.z=i*t.length;scene.add(c)})
const joint=t.length/2,ctx=gl.getContext()
Object.assign(window,{gangwayCheck:(direction:number)=>{
  const car=direction>0?0:1,far=t.cars[1-car]
  t.setInteriorCar(car)
  const y=t.floor+1.32,eye=new T.Vector3(.035,y,joint-direction*1.32)
  cam.position.copy(eye);cam.lookAt(0,y,joint+direction*8);scene.updateMatrixWorld(true)
  const caster=new T.Raycaster(eye,new T.Vector3(0,0,direction),.01,2.7)
  const hits=caster.intersectObjects(t.cars,true).filter(i=>i.object instanceof T.Mesh)
  const flags=hits.map(i=>(i.object as T.Mesh).material as T.Material)
  const frame=()=>{gl.render(scene,cam);const data=new Uint8Array(144*110*4);ctx.readPixels(328,195,144,110,ctx.RGBA,ctx.UNSIGNED_BYTE,data);return data}
  const actual=frame();far.visible=false;const hidden=frame();far.visible=true;gl.render(scene,cam)
  let changedPixels=0
  for(let i=0;i<actual.length;i+=4)if(Math.abs(actual[i]-hidden[i])+Math.abs(actual[i+1]-hidden[i+1])+Math.abs(actual[i+2]-hidden[i+2])>24)changedPixels++
  return {opaque:flags.filter(m=>!m.transparent).length,panes:flags.filter(m=>m.transparent).length,changedPixels}
}})
