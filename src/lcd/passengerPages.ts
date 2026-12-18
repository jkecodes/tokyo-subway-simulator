// Original Canvas primitives. No screenshots, SVG paths, fonts or station tables from the reference app.
import { displayCode, displayLine, drawMark } from '../identity.ts';
import type { DualPanelInput } from './dualPanel.ts';
import type { Page } from './presentation.ts';

export const PAGE_GLYPHS = '停車駅路線図ホーム案内乗換のりかえ車両号ただいま現在位置ドア反対側こちら開きます足元にご注意くださいご乗車ありがとうございますお知らせ行先通過分行き';
type C = CanvasRenderingContext2D;
const ink = '#152737', muted = '#556674', paper = '#f6f8fa';
function text(c:C, s:string, x:number, y:number, size:number, max:number, color=ink,
  align:CanvasTextAlign='left', weight=700) {
  c.textBaseline='middle'; c.textAlign=align; c.fillStyle=color;
  c.font=weight+' '+size+'px "Noto Sans JP Variable",sans-serif';
  const width=c.measureText(s).width;
  if(width>max && max>0)c.font=weight+' '+(size*max/width)+'px "Noto Sans JP Variable",sans-serif';
  c.fillText(s,x,y);
}
function rect(c:C,x:number,y:number,w:number,h:number,paint:string,r=0) {
  c.fillStyle=paint;
  if(!r){c.fillRect(x,y,w,h);return;}
  c.beginPath();c.roundRect(x,y,w,h,r);c.fill();
}
function dot(c:C,x:number,y:number,r:number,color:string){
  c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=color;c.fill();
}
export function paintStockHeader(c:C,s:DualPanelInput,w:number,en:boolean,changing?:Pick<DualPanelInput,'focus'|'phase'>) {
  const dark = s.family==='e235', jp = !en, fg=dark?'#f4f6f7':ink, sub=dark?'#d4e2ec':muted;
  if (!changing) {
    if(s.family==='tokyu'){
      const g=c.createLinearGradient(0,0,0,100);
      g.addColorStop(0,'#fff');g.addColorStop(1,'#dce1e4');
      c.fillStyle=g;c.fillRect(0,0,w,100);
    } else rect(c,0,0,w,100,dark?'#222':'#e8edf1');
    const label=displayLine(s.hostCode??s.lineCode);
    text(c,jp?label.name:label.en,14,14,13,158,sub);
    text(c,jp?s.destJa+' ゆき':'For '+s.destEn,14,48,17,155,fg);
    if(s.carNumber)text(c,jp?s.carNumber+'号車':'Car '+s.carNumber,14,82,15,58,sub);
    if(s.service)text(c,jp?s.service.ja:s.service.en,79,82,14,92,fg);
    return;
  }
  const station=s.stations[changing.focus];if(!station)return;
  const phase=changing.phase;
  const lead=phase==='APPROACHING'?(jp?'まもなく':'Arriving at'):phase==='PASSING'?(jp?'通過':'Passing'):
    phase==='RUNNING'?(jp?'つぎは':'Next'):(jp?'ただいま':'Now at');
  text(c,lead,185,21,17,277,sub);
  text(c,jp?station.nameJa:station.nameEn,185,64,43,w-185-87,fg);
  drawMark(c,station.code,w-43,52,28,s.lineColor);
}
export function paintBody(c:C,page:Page,s:DualPanelInput,w:number,h:number,en:boolean) {
  const first=104, cx=w/2, focus=s.stations[s.focus];
  const name=focus ? en?focus.nameEn:focus.nameJa : '';
  rect(c,0,first,w,h-first,paper);
  const blue='#00698d';
  const titles={
    near:['停車駅','Upcoming stops'],full:['路線図','Route map'],platform:['ホーム案内','Platform guide'],
    door:['ドアのご案内','Doors'],transfer:['のりかえ','Transfers'],notice:['お知らせ','Information'],strip:['',''],
  };
  const title=titles[page][en?1:0];
  text(c,title,16,122,19,w*.5,blue);
  text(c,name,w-15,122,18,w*.46,ink,'right');
  rect(c,12,139,w-24,1,'#b9c6ce');
  if(page==='door') {
    const actual=s.doorSide??(s.family==='e235' && s.phase==='RUNNING'?s.guidanceSide:null);
    const known=actual!==null, same=actual==='both'||actual===s.displaySide;
    const opening=known && same ? Math.max(0,Math.min(1,s.doorOpening)) : 0;
    const msg=!known ? (en?'Door side unavailable':'ドアのご案内') : same
      ? (en?'Doors on this side':'こちら側のドアが開きます') : (en?'Doors on the opposite side':'反対側のドアが開きます');
    text(c,msg,cx,158,20,w-30,same?blue:ink,'center');
    if(!known)return;
    const y=179,dh=h-y-19,dw=156,x=cx-dw/2,leaf=dw/2;
    rect(c,x-4,y-3,dw+8,dh+6,'#45515d',5);rect(c,x,y,dw,dh,'#243340');
    c.save(); c.beginPath(); c.rect(x,y,dw,dh);c.clip();
    for(const i of [0,1]) {
      const lx=x+i*leaf+(i?1:-1)*opening*leaf*.90;
      rect(c,lx,y,leaf-1,dh,'#b1bdc8');rect(c,lx+13,y+9,leaf-27,dh*.51,'#40566b',5);
      rect(c,lx+13,y+dh*.76,leaf-27,4,'#dce6ea');
    }
    c.restore();
    if(!same){dot(c,cx,y+dh/2,16,'#ba3441');rect(c,cx-10,y+dh/2-3,20,6,'#fff');}
    return;
  }
  if(page==='platform') {
    const count=s.cars??0;
    if(count>0){
      const n=Math.min(20,count), pitch=(w-48)/n;
      for(let i=0;i<n;i++){
        const selected=i+1===s.carNumber,x=24+i*pitch;
        rect(c,x,188,pitch-2,42,selected?s.lineColor:'#a4b1bd',4);
        rect(c,x+2,191,pitch-6,7,'#465461',2);
        text(c,String(i+1),x+pitch/2,215,17,pitch-7,'#112130','center');
      }
      rect(c,20,235,w-40,8,'#e2bc52');rect(c,20,244,w-40,4,'#7d8e99');
      if(s.carNumber)text(c,en?'Your car: '+s.carNumber:'現在位置　'+s.carNumber+'号車',cx,271,20,w-38,ink,'center');
    }
    return;
  }
  if(page==='transfer') {
    // Every row is a game-network connection; do not invent an exit, platform number, or walking path.
    const n=s.connections.length;
    const cols=n>4?2:1;
    const perCol=Math.ceil(n/cols),dy=Math.min(38,(h-150)/Math.max(1,perCol)),cw=(w-30)/cols;
    s.connections.forEach((link,i)=>{
      const x=16+Math.floor(i/perCol)*cw, y=146+(i%perCol+.5)*dy;
      const r=Math.min(13,dy*.36);
      drawMark(c,link.code,x+r+1,y,r,link.color);
      const route=displayLine(link.code);
      text(c,en?route.en:route.name,x+2*r+11,y,Math.min(18,dy*.69),cw-2*r-18);
    });
    return;
  }
  if(page==='notice'){
    const route=displayLine(s.hostCode??s.lineCode);
    text(c,en?'Thank you for riding.':'ご乗車ありがとうございます',cx,202,30,w-55,ink,'center');
    text(c,en?route.en:route.name,cx,252,21,w-65,muted,'center');
    return;
  }
  if(page==='near'){
    const items=s.stations.slice(Math.max(0,s.focus)).filter(a=>a.called).slice(0,5);
    const dx=(w-22)/Math.max(1,items.length);
    if(items.length>1)rect(c,11+dx/2,192,dx*(items.length-1),9,s.lineColor);
    items.forEach((st,k)=>{
      const x=11+dx*(k+.5);
      dot(c,x,196,k===0?12:9,s.lineColor);dot(c,x,196,k===0?6:4,'#fff');
      text(c,displayCode(st.code),x,168,15,dx-7,ink,'center');
      text(c,en?st.nameEn:st.nameJa,x,232,20,dx-5,ink,'center');
      if(st.minutes!==undefined)text(c,st.minutes+(en?' min':'分'),x,265,16,dx-5,muted,'center');
    });
    return;
  }
  if(page==='full'){
    const total=s.stations.length;
    if(s.family==='e235' && s.lineCode==='J' && total>2 && s.stations[0].code===s.stations[total-1].code) {
      const rx=(w-80)/2,ry=(h-180)/2,cy=(h+139)/2;
      c.beginPath();c.ellipse(cx,cy,rx,ry,0,0,Math.PI*2);
      c.strokeStyle=s.lineColor;c.lineWidth=5;c.stroke();
      const count=total-1;
      for(let i=0;i<count;i++){
        const a=i*2*Math.PI/count-Math.PI/2,x=cx+rx*Math.cos(a),y=cy+ry*Math.sin(a);
        const here=i===s.focus%count;
        dot(c,x,y,here?8:3,here?'#d83450':ink);
      }
      text(c,en?displayLine(s.hostCode??s.lineCode).en:displayLine(s.hostCode??s.lineCode).name,cx,cy-13,19,w*.60,ink,'center');
      text(c,focus?displayCode(focus.code)+'　'+name:'',cx,cy+15,17,w*.60,muted,'center');
      return;
    }
    const nRows=Math.max(1,Math.ceil(total/18)), per=Math.ceil(total/nRows), dy=(h-148)/nRows;
    s.stations.forEach((st,i)=>{
      const k=i%per,row=Math.floor(i/per),pitch=(w-58)/Math.max(1,per-1),x=29+k*pitch, y=148+(row+.5)*dy;
      if(k && i<total)rect(c,x-pitch,y-2,pitch,4,i<s.passedBefore?'#acb8c1':s.lineColor);
      dot(c,x,y,i===s.focus?7:4,i<s.passedBefore?'#919ea9':s.lineColor);
      if(i===s.focus)dot(c,x,y,3,'#fff');
      if(k===0||i===total-1||i===s.focus||k===per-1)
        text(c,displayCode(st.code),x,y+Math.min(16,dy*.31),12,48,ink,'center');
    });
  }
}
