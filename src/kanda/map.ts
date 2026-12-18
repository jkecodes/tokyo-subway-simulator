import {kandaData as data,journey} from './walk.ts'
import type {ComplexSurvey} from '../station-access/atlas.ts'
/** Original, north-up neighborhood diagram. Street centerlines and footprints are OSM.
 * S-type symbols represent the shared via-exit path; gates, not entrances, divide fare zones. */
export function paintKanda(p:CanvasRenderingContext2D,w:number,h:number,s:ComplexSurvey){
  p.save();p.scale(w/1024,h/600)
  p.fillStyle='#f8f6ef';p.fillRect(0,0,1024,600)
  const x=(n:number)=>300+(n-1892)*.91,z=(n:number)=>295+(n+1451)*.91
  p.save();p.beginPath();p.rect(0,0,590,540);p.clip()
  const stroke=(pts:number[][],close:boolean)=>{
    p.beginPath();pts.forEach(([a,b],i)=>i?p.lineTo(x(a),z(b)):p.moveTo(x(a),z(b)));if(close){p.closePath();p.fill()}else p.stroke()
  }
  p.fillStyle='#e4e1d7';for(const [,ring] of data.blocks)stroke(ring,true)
  for(const [,type,,path] of data.roads){p.strokeStyle=type==='primary'?'#c0997e':'#aeb7b8';p.lineWidth=type==='primary'?4.5:2;stroke(path,false)}
  p.fillStyle='#b5c5ba';for(const fp of s.platforms)stroke(fp.ring,true)
  const sec=journey('M2','R3');p.strokeStyle='#216685';p.lineWidth=4;stroke(sec.map(i=>data.nodes[i]),false)
  const important:Record<string,[number,number]>={'1':[-65,-11],'2':[-55,-12],'3':[45,-12],'4':[-52,-14],'5':[34,0],'6':[44,0],'北口':[-69,17],'東口':[57,14],'西口':[-70,-1],'南口':[46,20]}
  const seen=new Set<string>()
  p.font='bold 17px sans-serif';p.textBaseline='middle'
  for(const [label,a,b] of Object.values(data.exits)){
    const dx=x(a),dy=z(b);p.fillStyle='#7f4e12';p.beginPath();p.arc(dx,dy,3.4,0,Math.PI*2);p.fill()
    const offset=important[label];if(!offset||seen.has(label))continue;seen.add(label)
    p.strokeStyle='#775b3d';p.lineWidth=1.2;p.beginPath();p.moveTo(dx,dy);p.lineTo(dx+offset[0],dy+offset[1]);p.stroke()
    p.fillStyle='#f8f6ef';p.strokeStyle=p.fillStyle;p.lineWidth=4;p.textAlign=offset[0]>0?'left':'right';p.strokeText(label,dx+offset[0],dy+offset[1]);p.fillStyle='#392e25';p.fillText(label,dx+offset[0],dy+offset[1])
  }
  p.restore()
  p.fillStyle='#1b3038';p.fillRect(588,0,436,548);p.textAlign='left';p.textBaseline='middle'
  const line=(txt:string,y:number,size=20,color='#ffffff')=>{p.font='600 '+size+'px sans-serif';p.fillStyle=color;p.fillText(txt,615,y)}
  line('神田　KANDA',43,40);line('駅周辺・乗換 / Transfer map',88,24);line('↑ N',132,20,'#a9d3db')
  line('B2　銀座線 / Ginza',192,25);line('B2 改札 → B1 通路 → 1番出口',229,22,'#e9c391')
  line('1F　JR 北口 / North gate',294,25);line('他社線：出場 → 入場 / Tap out & in',331,19,'#e9c391')
  line('2F　JR ホーム / Platforms',393,25);line('1・4　京浜東北　　2・3　山手',431,20);line('5・6　中央快速',465,20)
  line('JR ⇄ JR：改札内 / Inside gates',505,19,'#b1debd')
  p.fillStyle='#f8f6ef';p.fillRect(0,548,1024,52);p.fillStyle='#36434a';p.font='17px sans-serif';p.fillText('© OpenStreetMap contributors · ODbL   ｜   代表経路 / Representative walk, not an accessibility guide',18,574)
  p.restore()
}
