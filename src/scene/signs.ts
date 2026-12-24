import {platformExitNumbers} from '../wayfinding/exit-numbers.ts'
import {stationSurvey} from '../station-access/atlas.ts'
import {boardTracks,trackCells,tracksFor} from '../station-access/tracks.ts'
import {paintStationDiagram} from '../station-access/diagram.ts'
import {boardLang,paintBoard} from '../platform-service/board.ts'
import type {Run} from '../platform-service/dispatch.ts'
import type {Course,Platform} from '../course.ts'
import {type Network,isThrough,type Line,type Stop,mainCode} from '../lines.ts'
import {canvasMap,font,latin,type Surfaces} from './materials.ts'
import {displayLine,drawMark,drawOperator,hasStationNumber} from '../identity.ts'
import {acrossLabel,acrossLines,alightHeading,alightOnly,bandTagRoom,boardHeads,codeLine,directionPlan,englishList,fitText,markRow,sharedTrack,signHost,throughJunctions,throughMarks,throughTag,transferLines,type Junction} from './through-signs.ts'
import {latinName,operatorSignStyle,type OperatorSignStyle} from './operator-sign-style.ts'
import {reviewedLevels} from '../station-realism/levels.ts'
import {isEnglish,tr} from '../i18n.ts'
import {nameBoardNeighbours} from '../next-stop.ts'
type Ctx=CanvasRenderingContext2D
const text=(c:Ctx,t:string,x:number,y:number,size:number,col:string,w:number,align:CanvasTextAlign='center',weight=700,en=false)=>{
  c.fillStyle=col;c.font=weight+' '+size+'px '+(en?latin:font)
  c.textAlign=align;c.textBaseline='middle';c.fillText(t,x,y,w)
}
// Lettering in an operator's own typography (see operator-sign-style.ts).
const face=(c:Ctx,s:OperatorSignStyle,t:string,x:number,y:number,size:number,col:string,w:number,align:CanvasTextAlign='center',en=false,weight=en?s.latinWeight:s.jaWeight)=>{
  c.fillStyle=col;c.font=weight+' '+size+'px '+(en?s.latinFont:s.jaFont)
  c.textAlign=align;c.textBaseline='middle';c.fillText(t,x,y,w)
}
const measurer=(c:Ctx,s:OperatorSignStyle,en:boolean,weight=en?s.latinWeight:s.jaWeight)=>(t:string,size:number)=>{
  c.font=weight+' '+size+'px '+(en?s.latinFont:s.jaFont)
  return c.measureText(t).width
}
const junctionCache=new WeakMap<Network,Junction[]>()
const junctionsOf=(net:Network)=>{
  let j=junctionCache.get(net)
  if(!j){j=throughJunctions(net);junctionCache.set(net,j)}
  return j
}
function disc(c:Ctx,line:Line,x:number,y:number,r:number,txt:string){
  drawMark(c,txt,x,y,r*.96,line.color)
}
const arrow=(c:Ctx,x:number,y:number,dir:number,size:number,col:string)=>{
  c.save();c.translate(x,y);c.rotate(dir);c.fillStyle=col
  const p= new Path2D('M-1 -.16H.39L0 -.56L.29 -.83L1.04 0L.29 .83L0 .56L.39 .16H-1Z')
  c.scale(size,size);c.fill(p);c.restore()
}
export type BoardService={type:string;destination:Stop;pass:boolean}
export function signs(kit:Surfaces,c:Course,st:Platform,net:Network,queue?:(()=>string)[],_run?:BoardService){
  const keys:string[]=[]
  const code=st.stop.code,line=c.line
  // Stations on lines without official numbers (hasStationNumber false) carry no symbol frame on their own name and direction boards.
  const numbered=hasStationNumber(code)
  const route=displayLine(line.code)
  // Through service: the platform's own base line (FT at 代官山 is on TQ), the marks
  // of the lines joined here and the lines a passenger rides on without changing.
  const junctions=junctionsOf(net)
  const through=isThrough(line.code)
  const stopLine=through&&net[codeLine(code)]?codeLine(code):line.code
  const own=net[stopLine]??line
  const marks=throughMarks(junctions,line.code,st.stop)
  const colorOf=(stopCode:string)=>!through&&line.stops.some(s=>s.code===stopCode)?line.color:net[codeLine(stopCode)]?.color??line.color
  // Each operator family letters its own platform signs; shared per-line signs use the route's.
  // At a shared station the managing operator letters every platform (中目黒: Tokyu style).
  const sty=operatorSignStyle(signHost(stopLine,st.stop.name)),lineSty=operatorSignStyle(line.code)
  // Shared transfer-only station: the partner line is across the same island, not a through train.
  const across=acrossLines(stopLine,st.stop.name)
  const dark=sty.band,ivory=sty.ground
  // Physically adjacent platforms, not the next train's next call (see next-stop.ts).
  const board=nameBoardNeighbours(c.stations,st.index),next=board.next?.stop,prev=board.prev?.stop
  const last=c.stations.at(-1)!.stop
  const links=transferLines(net,junctions,line.code,st.stop.name)
  const here=c.frame(st.d),exitNos=platformExitNumbers(st.stop.name,here.x,here.z)
  const make=(id:string,w:number,h:number,draw:(ctx:Ctx,w:number,h:number)=>void,brightness=.97)=>{
    // These signs share a line and a lifetime with the material kit. Keep
    // station-specific canvases local so a discarded platform releases them.
    const shared=['stop','operator','car'].includes(id)

    const key=shared?'common_'+line.code+'_'+id:code+'_'+st.index+'_'+id
    if(!shared)keys.push(key)
    if(kit.has(key))return key
    // Static signs are painted once and read back for a WebGL texture.
    // Keep the 2D canvas out of the live scene's GPU command queue.
    const paint=()=>kit.has(key)?key:kit.sign(key,canvasMap(w,h,draw,true),brightness)
    if(queue)queue.push(paint)
    else paint()
    return key
  }
  const survey=stationSurvey(st.stop)
  const area=survey?make('area',1024,512,(p,w,h)=>paintStationDiagram(p,w,h,st.stop,survey),.85):undefined
  const levels=reviewedLevels(code)
  const paintLevels=(p:Ctx,w:number,h:number)=>{
    if(!levels)return
    p.fillStyle='#f4f4ec';p.fillRect(0,0,w,h);p.fillStyle='#152b37';p.fillRect(0,0,w,h*.21)
    text(p,st.stop.name+'  '+tr('駅の階層','Station levels','車站樓層'),w*.04,h*.105,h*.115,'white',w*.92,'left')
    for(const [i,row] of levels.rows.entries()){
      const yy=h*(.32+i*.18),hot=row.level===levels.platform
      if(hot){p.fillStyle='#d3e6e0';p.fillRect(0,yy-h*.08,w,h*.16)}
      text(p,row.level,w*.09,yy,h*.105,'#193b40',w*.15)
      text(p,tr(row.ja,row.en,row.zh),w*.195,yy,h*.066,'#273c3f',w*.77,'left')
      if(hot){p.fillStyle='#008168';p.fillRect(0,yy-h*.08,w*.016,h*.16)}
    }
    text(p,tr('色付き：このホーム階','Highlighted: this platform','底色：目前月台樓層'),w*.04,h*.94,h*.041,'#38575a',w*.91,'left')
  }
  const directory=levels?make('floor-directory',1024,512,paintLevels):undefined
  const lowerNumbers=['T','F','Y','N','Z','Mb'].includes(line.code)
  // The real 番線, as the HUD reads them (hud-tracks.ts): by st.i, the place in line.stops, never st.index (issue #9).
  const numbers=boardTracks(tracksFor(line,st.i,c.dir),st.platform??sharedTrack(stopLine,st.stop.name,next),(c.dir===1)===lowerNumbers?'1':'2')
  const alight=alightOnly(stopLine,st.stop.name,next)
  const name=make('name',1536,320,(p,w,h)=>{
    const s=st.stop,side=-st.side
    p.fillStyle=ivory;p.fillRect(0,0,w,h)
    p.fillStyle=dark;p.fillRect(0,203,w,118)
    p.fillStyle=own.color;p.fillRect(0,203-sty.stripe,w,sty.stripe)
    if(marks.length>1){
      // 直通駅: every joined line's number side by side, each over its operator tile.
      const row=markRow(marks.length,22,392,64,marks.length>2?10:22)
      marks.forEach((m,i)=>{
        const x=row.xs[i],r=row.r
        drawMark(p,m.stop,x,84-(64-r)*.4,r*.96,colorOf(m.stop))
        const label=displayLine(m.line)
        if(marks.length>2)drawOperator(p,m.line,x,164,12)
        else{
          drawOperator(p,m.line,x-r+12,164,12)
          face(p,sty,label.operator,x-r+30,164,17,dark,2*r-22,'left',false,sty.jaWeight-80)
        }
      })
    }else{
      // Without a symbol frame the operator mark takes the free left-hand place, centred in it.
      const ox=numbered?283:190,room=numbered?161:300
      if(numbered)disc(p,own,118,94,76,s.code)
      drawOperator(p,stopLine,ox,numbered?72:80,numbered?40:52)
      face(p,sty,displayLine(stopLine).operator,ox,numbered?138:152,numbered?22:26,dark,room,'center',false,sty.jaWeight-50)
    }
    const big=fitText([s.name],'','',measurer(p,sty,false),738,91,60,1)
    face(p,sty,s.name,w/2,75,big.size,dark,738)
    const en=latinName(sty,s.en),small=fitText([en],'','',measurer(p,sty,true),738,43,28,1)
    face(p,sty,en,w/2,148,small.size,dark,738,'center',true)
    if(links.length){
      links.slice(0,4).reverse().forEach((l,i)=>disc(p,l,w-55-i*74,96,34,mainCode(l.code)))
    }
    function sideLabel(stop:Stop|undefined,dir:number,major:boolean){
      if(!stop)return
      const x=dir>0?w-147:147,align=dir>0?'right':'left'
      face(p,sty,stop.name,x,240,45,sty.bandInk,485,align,false,sty.jaWeight-100)
      face(p,sty,latinName(sty,stop.en),x,288,27,sty.bandSub,484,align,true)
      if(hasStationNumber(stop.code))drawMark(p,stop.code,dir>0?w-72:72,260,45*.96,colorOf(stop.code))
      if(major)arrow(p,w/2+dir*125,261,dir>0?0:Math.PI,44,line.color)
    }
    sideLabel(next,side,true);sideLabel(prev,-side,false)
  })
  const pole=make('column',256,1024,(p,w,h)=>{
    p.fillStyle=dark;p.fillRect(0,0,w,h)
    p.fillStyle=own.color;p.fillRect(0,0,w,34)
    if(marks.length>1){
      // Stacked through-service numbers, top one is this platform's own line.
      const r=marks.length>2?46:62,step=2*r+14,top=172-(marks.length-1)*step/2
      marks.forEach((m,i)=>drawMark(p,m.stop,w/2,top+i*step,r*.96,colorOf(m.stop)))
    }else if(numbered)disc(p,own,w/2,151,89,code)
    else drawOperator(p,stopLine,w/2,151,66)
    const size=Math.min(102,595/st.stop.name.length)
    ;[...st.stop.name].forEach((char,i)=>face(p,sty,char,w/2,548+(i-(st.stop.name.length-1)/2)*size,size*.94,sty.bandInk,183))
    const en=latinName(sty,st.stop.en)
    face(p,sty,en,w/2,920,fitText([en],'','',measurer(p,sty,true),232,27,16,1).size,sty.bandInk,232,'center',true,sty.latinWeight-60)
    p.fillStyle=own.color;p.fillRect(0,989,w,35)
  },.71)
  // Direction board. On a through service it names the cross-line terminus
  // (渋谷・横浜方面) and the line the train runs onto, not just this line's end.
  const plan=directionPlan(net,junctions,line.code,c.stations.map(s=>s.stop),st.index)
  const heads:{name:string;en:string}[]=boardHeads(plan,next,last)
  const paintPlatform=(p:Ctx,w:number,h:number)=>{
    p.fillStyle=dark;p.fillRect(0,0,w,h)
    p.fillStyle=own.color;p.fillRect(0,211,w,45);p.fillRect(0,0,174,h)
    for(const n of trackCells(numbers))text(p,n.text,174*n.x,h*n.y,h*n.size,'#121c26',174*n.w,'center',780,true)
    if(numbered)disc(p,line,279,107,75,line.code)
    else drawOperator(p,stopLine,279,107,58)
    const ja=alight?fitText([alightHeading.ja],'','',measurer(p,sty,false),842,62,44,1):fitText(heads.map(s=>s.name),'・',' 方面',measurer(p,sty,false),842,62,44)
    ja.lines.forEach((t,i)=>face(p,sty,t,386,ja.lines.length>1?44+i*50:69,ja.size,sty.bandInk,842,'left'))
    const enText=alight?alightHeading.en:'For '+englishList(heads.map(s=>latinName(sty,s.en)))
    const en=fitText([enText],'','',measurer(p,sty,true),842,36,20,1)
    face(p,sty,enText,389,156,en.size,'#d7e4f6',842,'left',true,sty.latinWeight-80)
    face(p,sty,(levels?levels.platform+'  ·  ':'')+route.name,202,232,29,dark,520,'left',false,sty.jaWeight+50)
    if(plan?.via.length){
      // 直通 tag: partner marks and the line names in the player's language.
      const names=plan.via.map(v=>displayLine(v))
      const t=throughTag(names),label=tr(t.ja,t.en,t.zh)
      const en=isEnglish(),weight=en?sty.latinWeight+120:sty.jaWeight+50,room=bandTagRoom(plan.via.length)
      const measure=measurer(p,sty,en,weight),tag=fitText([label],'','',measure,room,27,16,1)
      face(p,sty,label,w-25,233,tag.size,dark,room,'right',en,weight)
      const left=w-25-Math.min(room,measure(label,tag.size))-14
      plan.via.forEach((v,i)=>{const m=net[v];if(m)drawMark(p,v,left-19-i*42,233,19,m.color)})
    }else if(across.length){
      // のりかえ tag: the line across the island, with its mark, in the player's language.
      const l=acrossLabel(across.map(v=>displayLine(v))),label=tr(l.ja,l.en,l.zh)
      const en=isEnglish(),weight=en?sty.latinWeight+120:sty.jaWeight+50,room=bandTagRoom(across.length)
      const measure=measurer(p,sty,en,weight),tag=fitText([label],'','',measure,room,27,16,1)
      face(p,sty,label,w-25,233,tag.size,dark,room,'right',en,weight)
      const left=w-25-Math.min(room,measure(label,tag.size))-14
      across.forEach((v,i)=>{const m=net[v];if(m)drawMark(p,v,left-19-i*42,233,19,m.color)})
    }else face(p,sty,route.en,w-25,233,27,dark,544,'right',true,sty.latinWeight+120)
  }
  const platform=make('platform',1280,256,paintPlatform,1.23)
  const exit=make('exit',1024,256,(p,w,h)=>{
    p.fillStyle='#ffda27';p.fillRect(0,0,w,h)
    arrow(p,101,123,-Math.PI/2,71,'#101219')
    // The nearest numbered exits, as the real boards list them (出口 A7〜A10・C1〜C4); plain 出口 where none is surveyed.
    if(exitNos){
      text(p,'出口',199,76,78,'#101219',140,'left')
      text(p,'Exit',350,80,44,'#101219',110,'left',620,true)
      text(p,exitNos,199,180,70,'#101219',262,'left',800,true)
    }else{
      text(p,'出口',199,86,100,'#101219',310,'left')
      text(p,'Exit',207,192,51,'#101219',270,'left',620,true)
    }
    p.fillStyle='#101219';p.fillRect(475,35,5,186)
    if(links.length){
      text(p,'のりかえ',539,73,50,dark,395,'left')
      links.slice(0,4).forEach((l,i)=>disc(p,l,590+i*111,167,48,l.code))
    }else{
      text(p,'改札口',545,82,74,dark,380,'left')
      text(p,'Ticket Gates',549,181,43,dark,391,'left',520,true)
    }
  },1.18)
  const map=make('map',2048,512,(p,w,h)=>{
    p.fillStyle='#eef1ed';p.fillRect(0,0,w,h)
    p.fillStyle=dark;p.fillRect(0,0,w,88)
    disc(p,line,63,44,36,line.code)
    text(p,route.name,116,42,43,'#fff',430,'left')
    drawOperator(p,line.code,w/2-146,44,34)
    text(p,route.operator,w/2+34,42,35,'#f4f7f5',284,'center',700)
    text(p,route.en,w-39,46,33,'#fff',552,'right',600,true)
    const order=st.side===1?[...c.stations].reverse():c.stations
    const delta=(w-125)/(order.length-1)
    p.fillStyle=line.color;p.fillRect(62,320,w-125,24)
    order.forEach((item,i)=>{
      const x=i*delta+62
      const hot=item.index===st.index
      if(hot){
        p.fillStyle='#e54929';p.beginPath();p.moveTo(x,292);p.lineTo(x-21,268);p.lineTo(x+21,268);p.fill()
      }
      const size=Math.min(31,143/item.stop.name.length)
      ;[...item.stop.name].forEach((a,k)=>text(p,a,x,138+k*size,size,hot?'#b72718':'#101923',delta-4))
      disc(p,line,x,331,Math.min(34,delta*.4),item.stop.code)
      const options=transferLines(net,junctions,line.code,item.stop.name)
      options.slice(0,3).forEach((l,k)=>disc(p,l,x,392+k*43,20,l.code))
    })
  },.79)
  const led=make('led',1024,256,(p,w,h)=>paintBoard(p,w,h,line,[],'ja'),1.32)
  let boardKey=''
  const updateBoard=(runs:Run[],now:number,warn?:'passing'|'terminus')=>{
    if(!kit.has(led))return
    const lang=boardLang(now),key=Math.floor(now/60)+':'+lang+':'+(warn??'')+':'+runs.slice(0,2).map(r=>r.id+':'+Math.floor(r.dep/60)).join('/')
    if(key===boardKey)return
    const texture=kit.material(led).map!,canvas=texture.image as HTMLCanvasElement
    paintBoard(canvas.getContext('2d')!,canvas.width,canvas.height,line,runs,lang,now,warn)
    texture.needsUpdate=true;boardKey=key
  }
  const stopBoard=(p:Ctx,w:number,h:number)=>{
    p.fillStyle='#f4f4e9';p.fillRect(0,0,w,h)
    p.fillStyle='#18202c';p.fillRect(5,5,246,246)
    if(isEnglish()){
      text(p,'停',128,74,119,'#f2f1e9',213)
      text(p,'STOP',128,169,70,'#f2f1e9',215,'center',800,true)
    }else text(p,'停',128,112,166,'#f2f1e9',213)
    p.fillStyle=line.color;p.fillRect(0,214,256,42)
  }
  // JR Kanda has three islands, not one platform per line. Physical number and direction
  // are sourced; original lettering, marks and colour draw from the game's identities.
  const tracks=st.stop.name==='神田'&&['J02','JK27','JC02'].includes(code)?
    ['東京・横浜','東京・品川','上野・池袋','上野・大宮','新宿・高尾','東京'].map((dest,i)=>{
      const family=['JK','J','J','JK','JC','JC'][i],owner=net[family]
      return make('face-'+(i+1),768,224,(p,w,h)=>{
        p.fillStyle='#eaece4';p.fillRect(0,0,w,h);p.fillStyle=owner.color;p.fillRect(0,h*.83,w,h*.17)
        text(p,String(i+1),w*.11,h*.40,h*.68,'#202728',w*.2)
        text(p,'神田　Kanda',w*.57,h*.25,h*.31,'#111a1c',w*.74)
        text(p,dest+' 方面',w*.57,h*.63,h*.22,'#26353a',w*.71)
      },.94)
    }):[]
  const stop=make('stop',256,256,stopBoard,.74)
  const refreshLanguage=()=>{
    // Queued signs pick up the current language when first painted.
    if((plan?.via.length||across.length)&&kit.has(platform)){
      const t=kit.material(platform).map!,c=t.image as HTMLCanvasElement
      paintPlatform(c.getContext('2d')!,c.width,c.height);t.needsUpdate=true
    }
    if(directory&&kit.has(directory)){
      const t=kit.material(directory).map!,c=t.image as HTMLCanvasElement
      paintLevels(c.getContext('2d')!,c.width,c.height);t.needsUpdate=true
    }
    if(!kit.has(stop))return
    const texture=kit.material(stop).map!
    const canvas=texture.image as HTMLCanvasElement
    stopBoard(canvas.getContext('2d')!,canvas.width,canvas.height)
    texture.needsUpdate=true
  }
  const car=make('car',512,160,(p,w,h)=>{
    p.fillStyle=lineSty.band;p.fillRect(0,0,w,h)
    p.fillStyle=line.color;p.fillRect(0,0,100,h)
    text(p,'1',48,78,108,'#161a22',84)
    text(p,'号車　優先席',121,57,41,'#fff',358,'left')
    text(p,'Car 1   Priority Seats',125,113,27,'#d2dfed',344,'left',540,true)
  },.72)
  const operator=make('operator',640,174,(p,w,h)=>{
    p.fillStyle=lineSty.ground;p.fillRect(0,0,w,h)
    drawOperator(p,line.code,87,h/2,72)
    face(p,lineSty,route.operator,393,63,63,lineSty.ink,403,'center',false,lineSty.jaWeight+60)
    face(p,lineSty,route.operatorEn,393,128,32,lineSty.ink,404,'center',true)
    for(const px of [10,w-10])for(const py of [10,h-10]){
      p.fillStyle='#788088';p.beginPath();p.arc(px,py,4,0,Math.PI*2);p.fill()
    }
  },.73)
  return {name,pole,platform,exit,map,led,stop,car,operator,area,tracks,directory,updateBoard,refreshLanguage,dispose:()=>kit.remove(keys)}
}
