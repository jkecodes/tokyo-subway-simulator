import {stationSurvey} from '../station-access/atlas.ts'
import {paintStationDiagram} from '../station-access/diagram.ts'
import {boardLang,paintBoard} from '../platform-service/board.ts'
import type {Run} from '../platform-service/dispatch.ts'
import type {Course,Platform} from '../course.ts'
import {type Network,isToei,isThrough,type Line,type Stop,mainCode} from '../lines.ts'
import {canvasMap,font,latin,type Surfaces} from './materials.ts'
import {displayLine,drawMark,drawOperator} from '../identity.ts'
import {reviewedLevels} from '../station-realism/levels.ts'
import {isEnglish,tr} from '../i18n.ts'
type Ctx=CanvasRenderingContext2D
const text=(c:Ctx,t:string,x:number,y:number,size:number,col:string,w:number,align:CanvasTextAlign='center',weight=700,en=false)=>{
  c.fillStyle=col;c.font=weight+' '+size+'px '+(en?latin:font)
  c.textAlign=align;c.textBaseline='middle';c.fillText(t,x,y,w)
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
  const route=displayLine(line.code)
  const toei=isToei(line.code)
  const dark=toei?'#122e3e':'#111e35',ivory='#f4f6f0'
  const next=c.stations[st.index+1]?.stop
  const prev=c.stations[st.index-1]?.stop
  const last=c.stations.at(-1)!.stop
  const links=Object.values(net).filter(l=>l.stops.some(s=>s.name===st.stop.name)&&l.code!==line.code&&l.code!=='Mb'&&!isThrough(l.code))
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
  const number=st.platform??((c.dir===1)===lowerNumbers?'1':'2')
  const name=make('name',1536,320,(p,w,h)=>{
    const s=st.stop,side=-st.side
    p.fillStyle=ivory;p.fillRect(0,0,w,h)
    p.fillStyle=dark;p.fillRect(0,203,w,118)
    p.fillStyle=line.color;p.fillRect(0,184,w,19)
    disc(p,line,118,94,76,s.code)
    drawOperator(p,line.code,283,72,40)
    text(p,route.operator,283,138,22,dark,161,'center',650)
    text(p,s.name,w/2,75,91,dark,738)
    text(p,s.en,w/2,148,43,dark,738,'center',570,true)
    if(links.length){
      links.slice(0,4).reverse().forEach((l,i)=>disc(p,l,w-55-i*74,96,34,mainCode(l.code)))
    }
    function sideLabel(stop:Stop|undefined,dir:number,major:boolean){
      if(!stop)return
      const x=dir>0?w-147:147,align=dir>0?'right':'left'
      text(p,stop.name,x,240,45,'#fff',485,align,600)
      text(p,stop.en,x,288,27,'#e5ecf4',484,align,540,true)
      disc(p,line,dir>0?w-72:72,260,45,stop.code)
      if(major)arrow(p,w/2+dir*125,261,dir>0?0:Math.PI,44,line.color)
    }
    sideLabel(next,side,true);sideLabel(prev,-side,false)
  })
  const pole=make('column',256,1024,(p,w,h)=>{
    p.fillStyle=dark;p.fillRect(0,0,w,h)
    p.fillStyle=line.color;p.fillRect(0,0,w,34)
    disc(p,line,w/2,151,89,code)
    const size=Math.min(102,595/st.stop.name.length)
    ;[...st.stop.name].forEach((char,i)=>text(p,char,w/2,548+(i-(st.stop.name.length-1)/2)*size,size*.94,'#fff',183))
    text(p,st.stop.en,w/2,920,27,'#fff',232,'center',510,true)
    p.fillStyle=line.color;p.fillRect(0,989,w,35)
  },.71)
  const platform=make('platform',1280,256,(p,w,h)=>{
    p.fillStyle=dark;p.fillRect(0,0,w,h)
    p.fillStyle=line.color;p.fillRect(0,211,w,45);p.fillRect(0,0,174,h)
    text(p,number,87,120,184,'#121c26',150,'center',780,true)
    disc(p,line,279,107,75,line.code)
    text(p,(next?.name??last.name)+(next&&next.name!==last.name?'・'+last.name:'')+' 方面',386,69,62,'#fff',842,'left')
    text(p,'For '+(next?.en&&next.name!==last.name?next.en+' & ':'')+last.en,389,156,36,'#d7e4f6',842,'left',490,true)
    text(p,(levels?levels.platform+'  ·  ':'')+route.name,202,232,29,dark,520,'left',750)
    text(p,route.en,w-25,233,27,dark,544,'right',690,true)
  },1.23)
  const exit=make('exit',1024,256,(p,w,h)=>{
    p.fillStyle='#ffda27';p.fillRect(0,0,w,h)
    arrow(p,101,123,-Math.PI/2,71,'#101219')
    text(p,'出口',199,86,100,'#101219',310,'left')
    text(p,'Exit',207,192,51,'#101219',270,'left',620,true)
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
      const options=Object.values(net).filter(l=>l.stops.some(s=>s.name===item.stop.name)&&l.code!==line.code&&l.code!=='Mb'&&!isThrough(l.code))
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
    p.fillStyle=dark;p.fillRect(0,0,w,h)
    p.fillStyle=line.color;p.fillRect(0,0,100,h)
    text(p,'1',48,78,108,'#161a22',84)
    text(p,'号車　優先席',121,57,41,'#fff',358,'left')
    text(p,'Car 1   Priority Seats',125,113,27,'#d2dfed',344,'left',540,true)
  },.72)
  const operator=make('operator',640,174,(p,w,h)=>{
    p.fillStyle='#f5f5f0';p.fillRect(0,0,w,h)
    drawOperator(p,line.code,87,h/2,72)
    text(p,route.operator,393,63,63,dark,403,'center',760)
    text(p,route.operatorEn,393,128,32,dark,404,'center',580,true)
    for(const px of [10,w-10])for(const py of [10,h-10]){
      p.fillStyle='#788088';p.beginPath();p.arc(px,py,4,0,Math.PI*2);p.fill()
    }
  },.73)
  return {name,pole,platform,exit,map,led,stop,car,operator,area,tracks,directory,updateBoard,refreshLanguage,dispose:()=>kit.remove(keys)}
}
