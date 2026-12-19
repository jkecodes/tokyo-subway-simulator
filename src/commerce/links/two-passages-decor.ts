import * as T from 'three'
import {cityDoor,carettaDoor} from './sio-floor.ts'
/** Original, shared geometry per material. Distinct ridged SIO ceiling and Forum metal cross-ribs.
 * No operator photos, no kiosk, no object occupying the centre of a player path. */
export function decoratePassage(scene:T.Scene,style:'sio'|'forum',guide:number[][],height:(x:number,z:number)=>number){
 const g=new T.Group(),geo=new T.BoxGeometry(),stacks=new Map<number,T.Matrix4[]>(),obj=new T.Object3D()
 const box=(color:number,x:number,z:number,y:number,w:number,h:number,d:number,yaw=0)=>{obj.position.set(x,height(x,z)+y,z);obj.rotation.set(0,yaw,0);obj.scale.set(w,h,d);obj.updateMatrix();const list=stacks.get(color)??[];list.push(obj.matrix.clone());stacks.set(color,list)}
 const L=[0];for(let i=1;i<guide.length;i++)L.push(L[i-1]+Math.hypot(guide[i][0]-guide[i-1][0],guide[i][1]-guide[i-1][1]))
 const site=(metres:number)=>{const i=L.findIndex(v=>v>metres),a=guide[i-1],b=guide[i],f=(metres-L[i-1])/(L[i]-L[i-1]);return {x:a[0]+(b[0]-a[0])*f,z:a[1]+(b[1]-a[1])*f,yaw:Math.atan2(b[0]-a[0],b[1]-a[1])}}
 for(let m=6;m<L.at(-1)!-4;m+=(style==='sio'?4.5:6)){const {x,z,yaw}=site(m)
   if(style==='sio'){box(0x78908d,x,z,2.97,4.0,.11,.19,yaw);box(0xd3ad72,x,z,2.91,3.15,.035,.055,yaw)}
   else {box(0x77838a,x,z,2.99,3.7,.13,.14,yaw);box(0x9eaaa9,x+.55*Math.cos(yaw),z-.55*Math.sin(yaw),.016,.045,.02,1.65,yaw)}
 }
 const txt:T.Texture[]=[],panels:T.MeshBasicMaterial[]=[],boards:T.PlaneGeometry[]=[]
 const plaque=(x:number,z:number,yaw:number,title:string,sub:string)=>{
 const c=document.createElement('canvas');c.width=768;c.height=164;const ctx=c.getContext('2d')!
 ctx.fillStyle=style==='sio'?'#1e4c55':'#343a41';ctx.fillRect(0,0,768,164);ctx.fillStyle='#e3bd79';ctx.fillRect(0,0,15,164);ctx.fillStyle='white';ctx.font='bold 49px "Noto Sans JP Variable",sans-serif';ctx.fillText(title,31,66,710);ctx.font='34px sans-serif';ctx.fillText(sub,31,125,710)
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;txt.push(t);const p=new T.PlaneGeometry(3.2,.69),mat=new T.MeshBasicMaterial({map:t,side:T.DoubleSide});panels.push(mat);boards.push(p)
 const m=new T.Mesh(p,mat);m.position.set(x,height(x,z)+2.26,z);m.rotation.y=yaw;g.add(m)}
 if(style==='sio')for(const [door,axis,ja,en] of [[cityDoor,[137,124],'汐留シティセンター','City Center · entrance'],[carettaDoor,[263,145],'カレッタ汐留','Caretta · plaza side']] as const){
   const [x,z]=door,yaw=Math.atan2(axis[0]-x,axis[1]-z),dx=Math.sin(yaw),dz=Math.cos(yaw)
   for(const side of [-1,1])box(0x696e6f,x+1.7*side*Math.cos(yaw),z-1.7*side*Math.sin(yaw),1.25,.13,2.5,.12,yaw)
   box(0x47646b,x-.22*dx,z-.22*dz,1.1,3.2,2.2,.06,yaw);plaque(x+.20*dx,z+.20*dz,yaw,ja,en)
 }
 const mats:T.Material[]=[],meshes:T.InstancedMesh[]=[]
 for(const [color,arr] of stacks){const mat=new T.MeshStandardMaterial({color,roughness:.65}),m=new T.InstancedMesh(geo,mat,arr.length);arr.forEach((v,i)=>m.setMatrixAt(i,v));g.add(m);meshes.push(m);mats.push(mat)}
 scene.add(g);return()=>{scene.remove(g);for(const m of meshes)m.dispose();for(const v of [...mats,...boards,...panels,...txt,geo])v.dispose();g.clear()}
}
