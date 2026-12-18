import {paintKanda} from '../kanda/map.ts'
import type {ComplexSurvey} from './atlas.ts'
import {font} from '../scene/materials.ts'
/** Original, north-up orientation board. No claim that the dots connect to any particular stair;
 * omit overlapping labels before shrinking type. Grey footprints can include other operators. */
export function paintStationDiagram(p:CanvasRenderingContext2D,w:number,h:number,st:{name:string;x:number;y:number},s:ComplexSurvey){
  if(st.name==='神田')return paintKanda(p,w,h,s)
  p.fillStyle='#f7f6f0';p.fillRect(0,0,w,h);p.fillStyle='#132b37';p.fillRect(0,0,w,h*.15)
  p.textAlign='left';p.textBaseline='middle';p.font='700 '+h*.078+'px '+font;p.fillStyle='white';p.fillText(st.name+'　駅周辺図 / Station area',w*.025,h*.073,w*.88)
  p.fillStyle='#344450';p.font='600 '+h*.047+'px '+font;p.fillText('N ↑',w*.92,h*.23)
  let loX=st.x-35,hiX=st.x+35,loY=st.y-35,hiY=st.y+35
  for(const [x,y] of [...s.exits.map(e=>e.xy),...s.platforms.flatMap(v=>v.ring)]){
    loX=Math.min(loX,x);hiX=Math.max(hiX,x);loY=Math.min(loY,y);hiY=Math.max(hiY,y)
  }
  const factor=Math.min(w*.83/(hiX-loX),h*.54/(hiY-loY)),x0=w*.5-factor*(hiX+loX)/2,y0=h*.5-factor*(hiY+loY)/2
  for(const a of s.platforms){
    p.beginPath();a.ring.forEach(([x,y],i)=>i?p.lineTo(x0+factor*x,y0+factor*y):p.moveTo(x0+factor*x,y0+factor*y))
    p.closePath();p.fillStyle='#cad4d6';p.fill();p.lineWidth=2;p.strokeStyle='#778a90';p.stroke()
  }
  const radius=Math.max(3,h*.009),placed:[number,number,number][]=[]
  p.font='700 '+h*.039+'px '+font
  for(const e of s.exits){
    const x=x0+e.xy[0]*factor,y=y0+e.xy[1]*factor;p.fillStyle='#a15e00';p.beginPath();p.arc(x,y,radius,0,2*Math.PI);p.fill()
    if(!e.ref)continue
    const width=p.measureText(e.ref).width+5
    if(placed.some(([u,v,k])=>Math.abs(v-y)<h*.048&&x<u+k&&x+width>u))continue
    placed.push([x,y,width]);p.lineWidth=4;p.strokeStyle='#f7f6f0';p.strokeText(e.ref,x+radius+2,y);p.fillStyle='#222e32';p.fillText(e.ref,x+radius+2,y)
  }
  p.fillStyle='#253843';p.font='600 '+h*.043+'px '+font;p.fillText('● 出入口 / Entrances　 ▰ ホーム / Platforms',w*.025,h*.86)
  p.fillStyle='#46545a';p.font='500 '+h*.035+'px '+font;p.fillText('© OpenStreetMap contributors · ODbL　収録分のみ / Mapped features only',w*.025,h*.95)
}
