import {BoxGeometry,BufferGeometry,CanvasTexture,DoubleSide,Float32BufferAttribute,Group,InstancedMesh,Matrix4,Mesh,MeshBasicMaterial,MeshStandardMaterial,SRGBColorSpace,Vector3} from 'three'
import type {Train} from '../train/index.ts'
import type {TrainSpec} from '../train/fleet.ts'
import {type StockId,sampleFor} from './catalog.ts'
import {carNumber,carTier,sellableSeats} from './seats.ts'
type Box=[x:number,y:number,z:number,w:number,h:number,l:number]
/** Original procedural bodies; opaque lower sills, glazing separated by pillars,
 * independent opening door leaves. No operator assets/liveries copied as images. */
export function makeHighSpeedTrain(f:TrainSpec,destination:string,number:string,dir:number,low=false):Train{
 const id=f.code as StockId,route=id==='BX'?'BX':'NX'
 const sample=sampleFor(route,dir,number)!, count=f.count,w=f.width/2,h=f.height,floor=f.floor,L=f.length
 const shell=new MeshStandardMaterial({color:f.body,metalness:.25,roughness:.36,side:DoubleSide})
 const band=new MeshStandardMaterial({color:f.band,metalness:.24,roughness:.4,side:DoubleSide}),trim=new MeshStandardMaterial({color:f.accent,roughness:.45,side:DoubleSide})
 const dark=new MeshStandardMaterial({color:0x313940,roughness:.65}),deck=new MeshStandardMaterial({color:f.deck,roughness:.95}),wall=new MeshStandardMaterial({color:0xdfdbca,roughness:.82})
 const light=new MeshStandardMaterial({color:0xfff0c7,emissive:0xfff1cd,emissiveIntensity:.55})
 const window=new MeshStandardMaterial({color:0xa9c5d0,transparent:true,opacity:.16,metalness:.23,roughness:.16,depthWrite:false,side:DoubleSide})
 const windshield=new MeshStandardMaterial({color:0x223642,metalness:.38,roughness:.13,side:DoubleSide})
 const upholstery=new MeshStandardMaterial({color:f.seat,roughness:.93}),fabric=new MeshStandardMaterial({color:0xe2e1d7,roughness:.91})
 const cube=new BoxGeometry(1,1,1),geos=new Set<BufferGeometry>([cube]),m=new Matrix4()
 const cars:Group[]=[],saloon:Group[]=[],leaves:{object:Group;side:number;z:number}[]=[]
 const geometry=(p:number[],indices:number[])=>{const g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute(p,3));g.setIndex(indices);g.computeVertexNormals();geos.add(g);return g}
 function boxes(parent:Group,mat:MeshStandardMaterial,entries:Box[]){
  if(!entries.length)return
  const b=new InstancedMesh(cube,mat,entries.length)
  entries.forEach(([x,y,z,w,h,l],i)=>b.setMatrixAt(i,m.makeScale(w,h,l).setPosition(x,y,z)))
  b.computeBoundingSphere();parent.add(b)
 }
 // Closed annular shell on each cab, with a low, broad tip which grows into the
 // full-height saloon. Different longitudinal profiles for N700S, E5 and E7.
 const noseLength=id==='NX'?13.4:id==='NXV'?8.5:9.7
 function nose(g:Group,end:number){
  const rings=id==='NX'?[.04,.16,.3,.57,.8,1]:id==='NXV'?[.07,.26,.54,.83,.96,1]:[.08,.29,.48,.73,.92,1]
  const pos:number[]=[],idx:number[]=[],ang=24,axis=[0,.13,.36,.63,.83,1]
  rings.forEach((r,i)=>{const y0=.82,top=y0+(h-y0)*r
   for(let j=0;j<ang;j++){const a=2*Math.PI*j/ang,x=Math.sign(Math.cos(a))*Math.pow(Math.abs(Math.cos(a)),.64)*w*Math.min(1,Math.sqrt(r)*1.1),y=(y0+top)/2+Math.sign(Math.sin(a))*Math.pow(Math.abs(Math.sin(a)),.67)*(top-y0)/2
    pos.push(x,y,end*(12.43-axis[i]*noseLength))
    if(i){const a=(i-1)*ang+j,b=(i-1)*ang+(j+1)%ang,c=i*ang+j,d=i*ang+(j+1)%ang;idx.push(a,b,c,b,d,c)}
   }})
  const shellMesh=new Mesh(geometry(pos,idx),id==='NX'?band:shell);g.add(shellMesh)
  // Wrap a dark shallow windscreen around the sloping brow.
  const z=(u:number)=>end*(12.43-u*noseLength)
  const windshieldGeo=geometry([-.96,h*.77,z(.64),.96,h*.77,z(.64),1.04,h*.936,z(.84),-1.04,h*.936,z(.84),-.70,h*.952,z(.88),.70,h*.952,z(.88)],[0,1,2,0,2,3,3,2,4,2,5,4])
  g.add(new Mesh(windshieldGeo,windshield))
  boxes(g,light,[-1,1].map(s=>[s*.64,1.27,z(.22),.34,.065,.12]))
 }
 const label=document.createElement('canvas');label.width=640;label.height=88
 const ctx=label.getContext('2d')!,tex=new CanvasTexture(label);tex.colorSpace=SRGBColorSpace
 const labelMaterial=new MeshBasicMaterial({map:tex}),labelGeo=new BoxGeometry(1.22,.17,.018);geos.add(labelGeo)
 let last=''
 function sign(station:string){if(station===last)return;last=station;ctx.fillStyle='#172328';ctx.fillRect(0,0,640,88);ctx.fillStyle='#ecf0df';ctx.font='600 40px sans-serif';ctx.fillText(station+'　▷ '+destination,12,55,616);tex.needsUpdate=true}
 sign(sample.label)
 // Shared atlas, one visible row/letter nameplate mesh per detailed car.
 const atlas=document.createElement('canvas');atlas.width=512;atlas.height=512
 const ac=atlas.getContext('2d')!;ac.fillStyle='#213247';ac.fillRect(0,0,512,512);ac.fillStyle='#f9f5df';ac.font='bold 34px sans-serif';ac.textAlign='center'
 for(let r=4;r<=7;r++)for(let a=0;a<5;a++)ac.fillText(r+'ABCDE'[a],a*96+48,(r-4)*88+53)
 const rowTex=new CanvasTexture(atlas);rowTex.colorSpace=SRGBColorSpace;const rowMat=new MeshBasicMaterial({map:rowTex,side:DoubleSide})
 const rebuild:((on:boolean)=>void)[]=[]
 for(let i=0;i<count;i++){
  const g=new Group(),n=carNumber(id,i,dir);g.name=f.series+' car '+n;g.userData.carNumber=n
  cars.push(g);const d=new Group();d.name='passenger saloon';g.add(d);saloon.push(d)
  const end=i===0?-1:i===count-1?1:0,lo=end===-1?-12.43+noseLength:-12.43,hi=end===1?12.43-noseLength:12.43,mid=(lo+hi)/2,len=hi-lo
  if(end)nose(g,end)
  boxes(g,deck,[[0,floor-.13,mid,2*w-.09,.26,len]])
  boxes(g,id==='NX'?band:shell,[[0,h-.10,mid,2*w-.14,.2,len]])
  boxes(g,dark,[[-.78,.51,-8,.54,.67,1.87],[.78,.51,-8,.54,.67,1.87],[-.78,.51,8,.54,.67,1.87],[.78,.51,8,.54,.67,1.87],[0,.72,mid,2.05,.42,len*.61]])
  const doorZs=f.doors.filter(z=>z-.56>=lo&&z+.56<=hi)
  const sides:Box[]=[],stripes:Box[]=[],accents:Box[]=[],glazing:Box[]=[],bodyTop:Box[]=[]
  for(const side of [-1,1]){
   let a=lo;const sections:[number,number][]=[]
   for(const z of doorZs){sections.push([a,z-.55]);a=z+.55}
   sections.push([a,hi])
   for(const [a,b] of sections){
    if(b<=a)continue
    const z=(a+b)/2,length=b-a
    sides.push([side*(w-.035),1.40,z,.07,1.22,length])
    bodyTop.push([side*(w-.035),3.10,z,.075,.75,length])
    glazing.push([side*(w-.042),2.36,z,.045,.74,length])
    stripes.push([side*(w+.003),id==='NX'?1.96:id==='BX'?1.50:2.98,z,.018,id==='NX'?.1:id==='BX'?.24:.20,length])
    accents.push([side*(w+.005),id==='BX'?1.78:2.85,z,.018,.051,length])
    for(let x=a+.23;x<b;x+=1.04)sides.push([side*(w-.025),2.36,x,.068,.76,Math.min(.19,(b-x)*2)])
   }
   for(const z of doorZs){
    const leaf=new Group();leaf.position.set(side*(w-.045),0,z);g.add(leaf);leaves.push({object:leaf,side,z})
    boxes(leaf,shell,[[0,1.76,0,.072,.93,1.07],[0,2.91,0,.072,.30,1.07],[0,2.48,-.39,.072,.65,.29],[0,2.48,.39,.072,.65,.29]])
    boxes(leaf,window,[[0,2.48,0,.045,.65,.51]])
   }
  }
  boxes(g,shell,sides);boxes(g,id==='NX'?band:shell,bodyTop);boxes(g,id==='NX'?trim:band,stripes);boxes(g,trim,accents);boxes(g,window,glazing)
  const tier=carTier(id,n)
  // Reserved identifiers only attached to the sample rows that have an explicit
  // car diagram and a matching mesh. Other render-only seats are not bookable.
  const seats=sellableSeats(sample,n)
  const frame=dir===1?1:-1
  let built=false
  rebuild.push(on=>{d.visible=on;if(!on||built||low)return;built=true
   const seatsBoxes:Box[]=[],covers:Box[]=[]
   const cols=tier==='ordinary'?[-1.31,-.85,-.39,.76,1.22]:tier==='green'?[-1.18,-.64,.64,1.18]:[-1.1,.57,1.15]
   for(let r=1;r<=19;r++){
    const z=(r-10)*(tier==='ordinary'?1.02:1.16)*frame;if(z<lo+.6||z>hi-.6||doorZs.some(dz=>Math.abs(dz-z)<.94))continue
    for(const col of cols){const x=col*frame;seatsBoxes.push([x,floor+.46,z,.44,.14,.48],[x,floor+.83,z+.22,.435,.64,.126]);covers.push([x,floor+1.1,z+.147,.31,.18,.035])}
   }
   boxes(d,upholstery,seatsBoxes);boxes(d,fabric,covers)
   boxes(d,wall,[[-w+.42,h-.37,mid,.52,.11,len],[w-.42,h-.37,mid,.52,.11,len]])
   boxes(d,light,[[-.56,h-.22,mid,.13,.035,len*.92],[.56,h-.22,mid,.13,.035,len*.92]])
   for(const z of [lo+.05,hi-.05]){const display=new Mesh(labelGeo,labelMaterial);display.position.set(0,h-.47,z);d.add(display)}
   const pv:number[]=[],uv:number[]=[],ix:number[]=[]
   for(const s of seats){const a='ABCDE'.indexOf(s.letter),u=a*96/512,v=(s.row-4)*88/512,j=pv.length/3
    const l=s.x-.116,r=s.x+.116,b=floor+.89,t=b+.12,z=s.z+.137;pv.push(l,b,z,r,b,z,r,t,z,l,t,z);uv.push(u,1-v-80/512,u+96/512,1-v-80/512,u+96/512,1-v,u,1-v);ix.push(j,j+2,j+1,j,j+3,j+2)
    const anchor=new Group();anchor.name='seat '+s.id;anchor.position.set(s.x,floor+.53,s.z);anchor.userData.seatId=s.id;d.add(anchor)}
   if(pv.length){const labels=geometry(pv,ix);labels.setAttribute('uv',new Float32BufferAttribute(uv,2));d.add(new Mesh(labels,rowMat))}
  })
  d.visible=false
 }
 if(!low)rebuild[0](true)
 let index=0
 const dispose=()=>{for(const g of geos)g.dispose();for(const g of cars)g.traverse(o=>{if(o instanceof InstancedMesh)o.dispose()});for(const mat of [shell,band,trim,dark,deck,wall,light,window,windshield,upholstery,fabric,labelMaterial,rowMat])mat.dispose();tex.dispose();rowTex.dispose()}
 return {cars,carNumber:i=>carNumber(id,i,dir),green:()=>false,doorPositions:i=>f.doors.filter(z=>!(i===0&&z<0||i===count-1&&z>0)),length:L,width:f.width,height:h,floor,
   doors:f.doors,seats:Array.from({length:17},(_,i)=>[-1,1].map(side=>({side,z:(i-8)*1.02}))).flat(),
   cab:new Vector3(0,h-.64,-12.43+noseLength*.80),passenger:new Vector3(0,floor+1.63,3),
   gripStops:()=>undefined,setInteriorCar:i=>{if(rebuild[i]){saloon[index].visible=false;index=i;rebuild[i](true)}},
   setReflection:(strength)=>{shell.envMapIntensity=.30+strength*.12},refreshLanguage:()=>{last='';sign(sample.label)},
   update:(_s,_n,left,right,_time,station)=>{for(const l of leaves)l.object.position.z=l.z+(l.side<0?left:right)*1.10;sign(station||sample.label)},dispose}
}

