import * as T from 'three'
import {drawContext,inside,GROUND} from './structure.ts'
import {context as C} from './context.ts'
import {levels as L} from './levels.ts'
import {footprints} from '../shinjuku-commerce/footprints.ts'
import {drawLiftD} from './lift-d.ts'
type Mode='deck'|'arrivals'|'departures'|'slope'
/** Original passenger-facing finishes, not images or a reproduction of operator plans.
 * Keep objects beside the walk, not across an opening. Upper halls have no station gate.
 * Every sign is two single-sided faces back to back, each with its own readable text: a plane drawn
 * double-sided shows its text mirrored from behind (QA, p43). */
export function stationInterior(scene:T.Scene,mode:Mode,at?:(m:number,w?:number)=>number[],rise?:(x:number,z:number)=>number,len=0){
 const gr=new T.Group();scene.add(gr);const geo=new T.BoxGeometry(),materials=new Map<number,T.MeshStandardMaterial>()
 const batches=new Map<number,T.Matrix4[]>(),d=new T.Object3D(),loaded:T.InstancedMesh[]=[],signs:T.Mesh[]=[],textures:T.CanvasTexture[]=[]
 const cleanups:(()=>void)[]=[]
 // Lift D, its glass shaft and its doors on all three floors (p56), seen from every Busta scene.
 cleanups.push(drawLiftD(gr,mode==='arrivals'?4.5:mode==='departures'?9:undefined))
 function box(x:number,y:number,z:number,w:number,h:number,b:number,c:number,ang=0){
  d.position.set(x,y,z);d.scale.set(w,h,b);d.rotation.y=ang;d.updateMatrix()
  if(!batches.has(c))batches.set(c,[]);batches.get(c)!.push(d.matrix.clone())
 }
 function face(ja:string,en:string,color:string){
  const cv=document.createElement('canvas');cv.width=832;cv.height=160;const ctx=cv.getContext('2d')!;ctx.fillStyle=color;ctx.fillRect(0,0,832,160);ctx.fillStyle='#fff';ctx.font='bold 47px "Noto Sans JP Variable",sans-serif';ctx.fillText(ja,22,65,785);ctx.font='30px sans-serif';ctx.fillText(en,22,124,785);ctx.fillStyle='#c5d7af';ctx.fillRect(0,0,832,7)
  const tx=new T.CanvasTexture(cv);tx.colorSpace=T.SRGBColorSpace;textures.push(tx);return tx
 }
 /** A two-faced sign: the front reads ja/en facing `ang`, the back reads `back` (default: the same words).
  * `hang` is the soffit or ceiling it hangs from on two rods, when it is not on a wall or a bracket. */
 function board(x:number,y:number,z:number,ang:number,ja:string,en:string,color:string,width=3.8,o:{back?:[string,string,string];hang?:number}={}){
  const h=width*160/832,[bj,be,bc]=o.back??[ja,en,color]
  for(const [yaw,tx] of [[ang,face(ja,en,color)],[ang+Math.PI,face(bj,be,bc)]] as [number,T.CanvasTexture][]){
   const obj=new T.Mesh(new T.PlaneGeometry(width,h),new T.MeshBasicMaterial({map:tx,side:T.FrontSide}))
   obj.rotation.y=yaw;obj.position.set(x+Math.sin(yaw)*.012,y,z+Math.cos(yaw)*.012);obj.name='sign';signs.push(obj);gr.add(obj)
  }
  box(x,y,z,width+.06,h+.06,.018,0x33403f,ang)                                     // the frame between the faces
  if(o.hang!==undefined)for(const s of [-.36,.36]){const px=x+Math.cos(ang)*s*width,pz=z-Math.sin(ang)*s*width;box(px,(y+h/2+o.hang)/2,pz,.035,o.hang-y-h/2,.035,0x6f7777)}
 }
 /** The direct escalator from `from` m along: steps, glass balustrades with handrails, the truss below. */
 function escalator(at:(m:number,w?:number)=>number[],rise:(x:number,z:number)=>number,len:number,from:number){
  const p=at(0),q=at(len),ang=-Math.atan2(q[1]-p[1],q[0]-p[0])
  for(let i=0;i<len;i+=.38){if(i<from)continue
   const [x,z]=at(i),h=rise(x,z);box(x,h+.03,z,.355,.045,1.47,0x687579,ang);box(x,h+.061,z,.040,.013,1.44,0xe5c978,ang)
   const top=h-.06,bottom=h-1.15;box(x,(top+bottom)/2,z,.40,top-bottom,1.9,0x8d9294,ang)
   if(i%1.0<.38)for(const w of [-.85,.85]){const [a,b]=at(i,w);box(a,h+.52,b,.93,.90,.06,0xabbbbc,ang);box(a,h+1,b,.96,.11,.13,0x263735,ang)}}
 }
 if(mode==='deck'||mode==='slope'){
  scene.background=new T.Color(0xb8cbd4);scene.fog=new T.FogExp2(0xc6d2d6,.0042)
  cleanups.push(drawContext(scene,mode))
 }
 if(mode==='deck'){
  // Canopy bays over the terrace, carried by the station building (x < 58) or, over the tracks, by columns
  // rising from below beside the bridge's north parapet; no bay where a column would stand in the walk
  // (the east deck arm crosses at x 58–68).
  const walk=[...L.deck.floor,...footprints.terrace.floor].map(p=>p.map(r=>r.slice(0,-1)))
  const edge=(chain:number[][],x:number)=>{for(let i=1;i<chain.length;i++){const a=chain[i-1],b=chain[i];if(x<=b[0])return a[1]+(b[1]-a[1])*Math.max(0,(x-a[0])/(b[0]-a[0]))}return chain.at(-1)![1]}
  const north=[[4.1,5.0],[18.0,5.2],[48.9,4.2],[71.9,2.3],[97.2,1.3],[100.6,.6]],south=[[3.5,9.0],[18.1,9.2],[49.1,8.2],[72.1,6.3],[97.6,5.3],[101.4,4.5]]
  for(let x=9;x<96;x+=8){
   const n=edge(north,x),s=edge(south,x),post=x>58
   if(post&&walk.some(p=>inside(x,n-.45,p)))continue
   const z0=n-(post?.45:.03),z1=s+.3
   box(x,3.5,(z0+z1)/2,7.98,.13,z1-z0,0xc1cac7);box(x,3.37,(n+s)/2,.30,.035,1.1,0xf7ecd0)
   if(post){box(x,(GROUND+3.5)/2,n-.45,.22,3.5-GROUND,.22,0x8e979a);box(x,3.42,n-.45,.26,.12,.5,0x8e979a)}
  }
  // On the Takashimaya facade (x 103.4), facing the terrace.
  board(103.36,2.05,3,-Math.PI/2,'髙島屋　2階JR口','Takashimaya · 2F JR entrance','#394c4b')
  // Hung from the 3F deck soffit over the plaza, facing the JR gate; the back faces the plaza.
  board(1,3.1,14,Math.PI,'バスタ新宿　4F 出発','Busta · direct escalator / Lift D','#28665e',3.8,{back:['新南改札　JR線','JR New South Gate','#28665e'],hang:4.5-.4})
  // Blade sign on a bracket from the station building over the west arm: both directions read it.
  board(-61.62,2.8,-30,0,'甲州街道　南口方面','Koshu-kaido / South Exit','#354645',3.8,{back:['新南改札・バスタ新宿','New South Gate / Busta','#354645']})
  box(-61.6,3.25,-30,3.95,.08,.08,0x5e6868)
  // The direct escalator seen from 2F, from where its band leaves the walkable deck floor.
  if(at&&rise)escalator(at,rise,len,C.escalator.deckFrom)
 }else if(mode==='slope'&&at&&rise){
  escalator(at,rise,len,0)
 }else if(mode==='arrivals'){
  board(-20,6.9,25,Math.PI,'東京観光情報センター','Tokyo Tourist Information Center','#087384',3.65,{hang:4.5+3.1})
  board(13,7.12,16,0,'3F　高速バスおりば方面','Highway bus arrivals · pedestrian walkway','#216570',3.8,{hang:4.5+3.1})
  board(26,6.88,16,-Math.PI/2,'タクシーのりば方面','Toward taxi pick-up','#465662',3.8,{hang:4.5+3.1})
 }else if(mode==='departures'){
  // One sign with two faces (was two double-sided planes in the same place, each mirrored behind the other).
  board(45,11.5,8,0,'4F　高速バスのりば・待合室','Departures · highway bus waiting room','#478124',3.8,{back:['JR新南改札は2F　Dエレベーター','JR New South Gate on 2F · Lift D','#316d61'],hang:9+3.1})
  // Raised from 11.18 m: its lower edge stood 1.8 m above the 4F floor, inside the walker's head room.
  board(43,11.5,-20,0,'待合室　新宿高速バスターミナル','Expressway bus terminal · waiting room','#39772b',3.8,{hang:9+3.1})
 }
 for(const [color,ms]of batches){const m=new T.MeshStandardMaterial({color,roughness:.72});materials.set(color,m);const o=new T.InstancedMesh(geo,m,ms.length);ms.forEach((v,i)=>o.setMatrixAt(i,v));o.computeBoundingSphere();gr.add(o);loaded.push(o)}
 return ()=>{for(const c of cleanups)c();scene.remove(gr);for(const o of loaded)o.dispose();for(const m of materials.values())m.dispose();geo.dispose();for(const o of signs){o.geometry.dispose();(o.material as T.Material).dispose()}for(const t of textures)t.dispose()}
}
