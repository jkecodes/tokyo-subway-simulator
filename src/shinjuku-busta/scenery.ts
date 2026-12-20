import * as T from 'three'
type Mode='deck'|'arrivals'|'departures'|'slope'
/** Original passenger-facing finishes, not images or a reproduction of operator plans.
 * Keep objects beside the walk, not across an opening. Upper halls have no station gate. */
export function stationInterior(scene:T.Scene,mode:Mode,at?:(m:number,w?:number)=>number[],rise?:(x:number,z:number)=>number,len=0){
 const gr=new T.Group();scene.add(gr);const geo=new T.BoxGeometry(),materials=new Map<number,T.MeshStandardMaterial>()
 const batches=new Map<number,T.Matrix4[]>(),d=new T.Object3D(),loaded:T.InstancedMesh[]=[],signs:T.Mesh[]=[],textures:T.CanvasTexture[]=[]
 function box(x:number,y:number,z:number,w:number,h:number,b:number,c:number,ang=0){
  d.position.set(x,y,z);d.scale.set(w,h,b);d.rotation.y=ang;d.updateMatrix()
  if(!batches.has(c))batches.set(c,[]);batches.get(c)!.push(d.matrix.clone())
 }
 function board(x:number,y:number,z:number,ang:number,ja:string,en:string,color:string,width=3.8){
  const cv=document.createElement('canvas');cv.width=832;cv.height=160;const ctx=cv.getContext('2d')!;ctx.fillStyle=color;ctx.fillRect(0,0,832,160);ctx.fillStyle='#fff';ctx.font='bold 47px "Noto Sans JP Variable",sans-serif';ctx.fillText(ja,22,65,785);ctx.font='30px sans-serif';ctx.fillText(en,22,124,785);ctx.fillStyle='#c5d7af';ctx.fillRect(0,0,832,7)
  const tx=new T.CanvasTexture(cv);tx.colorSpace=T.SRGBColorSpace;textures.push(tx)
  const obj=new T.Mesh(new T.PlaneGeometry(width,width*160/832),new T.MeshBasicMaterial({map:tx,side:T.DoubleSide}));obj.rotation.y=ang;obj.position.set(x,y,z);signs.push(obj);gr.add(obj)
 }
 if(mode==='deck'){
  scene.background=new T.Color(0xb8cbd4);scene.fog=new T.FogExp2(0xc6d2d6,.006)
  for(let x=9;x<96;x+=8){box(x,3.5,7.85,7.98,.13,2.85,0xc1cac7);box(x,3.37,7.4,.30,.035,1.1,0xf7ecd0)}
  board(100.9,2.05,3,-Math.PI/2,'髙島屋　2階JR口','Takashimaya · 2F JR entrance','#394c4b')
  board(1,3.1,14,Math.PI,'バスタ新宿　4F 出発','Busta · direct escalator / Lift D','#28665e')
  board(-58,2.8,-34,0,'甲州街道　南口方面','Koshu-kaido / South Exit','#354645')
 }else if(mode==='slope'&&at&&rise){
  const p=at(0),q=at(len);const ang=-Math.atan2(q[1]-p[1],q[0]-p[0])
  for(let i=0;i<len;i+=.38){const [x,z]=at(i);const h=rise(x,z);box(x,h+.03,z,.355,.045,1.47,0x687579,ang);box(x,h+.061,z,.040,.013,1.44,0xe5c978,ang)
   if(i%1.0<.38)for(const w of [-.85,.85]){const [a,b]=at(i,w);box(a,h+.52,b,.93,.90,.06,0xabbbbc,ang);box(a,h+1,b,.96,.11,.13,0x263735,ang)}}
 }else if(mode==='arrivals'){
  board(-20,6.9,25,Math.PI,'東京観光情報センター','Tokyo Tourist Information Center','#087384',3.65)
  board(13,7.12,16,0,'3F　高速バスおりば方面','Highway bus arrivals · pedestrian walkway','#216570')
  board(26,6.88,16,-Math.PI/2,'タクシーのりば方面','Toward taxi pick-up','#465662')
 }else if(mode==='departures'){
  board(45,11.5,8,0,'4F　高速バスのりば・待合室','Departures · highway bus waiting room','#478124')
  board(45,11.5,8,Math.PI,'JR新南改札は2F　Dエレベーター','JR New South Gate on 2F · Lift D','#316d61')
  board(43,11.18,-20,0,'待合室　新宿高速バスターミナル','Expressway bus terminal · waiting room','#39772b')
 }
 for(const [color,ms]of batches){const m=new T.MeshStandardMaterial({color,roughness:.72});materials.set(color,m);const o=new T.InstancedMesh(geo,m,ms.length);ms.forEach((v,i)=>o.setMatrixAt(i,v));o.computeBoundingSphere();gr.add(o);loaded.push(o)}
 return ()=>{scene.remove(gr);for(const o of loaded)o.dispose();for(const m of materials.values())m.dispose();geo.dispose();for(const o of signs){o.geometry.dispose();(o.material as T.Material).dispose()}for(const t of textures)t.dispose()}
}
