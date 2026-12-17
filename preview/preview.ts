import '@fontsource-variable/noto-sans-jp'
import {MainTrainVisionCanvas,trainVisionLanguageAt} from '../src/lcd/mainTrainVisionCanvas.ts'
import type {LcdInput,LcdStop} from '../src/lcd/lcdTypes.ts'

const stops: LcdStop[] = [
  {id:'Y02',code:'Y02',nameJa:'地下鉄成増',nameEn:'Chikatetsu-narimasu',nameKana:'ちかてつなります'},
  {id:'Y03',code:'Y03',nameJa:'地下鉄赤塚',nameEn:'Chikatetsu-akatsuka',nameKana:'ちかてつあかつか'},
  {id:'Y04',code:'Y04',nameJa:'平和台',nameEn:'Heiwadai',nameKana:'へいわだい'},
  {id:'Y05',code:'Y05',nameJa:'氷川台',nameEn:'Hikawadai',nameKana:'ひかわだい'},
  {id:'Y06',code:'Y06',nameJa:'小竹向原',nameEn:'Kotake-mukaihara',nameKana:'こたけむかいはら',remainingSeconds:60},
  {id:'Y07',code:'Y07',nameJa:'千川',nameEn:'Senkawa',nameKana:'せんかわ',remainingSeconds:180},
  {id:'Y08',code:'Y08',nameJa:'要町',nameEn:'Kanamecho',nameKana:'かなめちょう',remainingSeconds:240},
  {id:'Y09',code:'Y09',nameJa:'池袋',nameEn:'Ikebukuro',nameKana:'いけぶくろ',remainingSeconds:310},
  {id:'Y10',code:'Y10',nameJa:'東池袋',nameEn:'Higashi-ikebukuro',nameKana:'ひがしいけぶくろ',remainingSeconds:390},
]
const base: LcdInput = {stops,currentStopIndex:3,nextStopIndex:4,phase:'RUNNING',activeDoorSide:null,languageIndex:0,lineColor:'#c1a470',lineCode:'Y',carNumber:8,simulatedClockSeconds:33445,displaySide:'left'}
const root = document.getElementById('screens')!
const fontFamily = 'Noto Sans JP Variable'
const cases = [
  {id:'station',label:'Station name',input:{...base,currentStopIndex:0,nextStopIndex:1},at:500},
  {id:'stops',label:'Stop list',input:base,at:9000},
  {id:'door',label:'Door direction',input:{...base,currentStopIndex:4,phase:'STOPPED',activeDoorSide:'left'},at:600},
] as const
const records:Record<string,{input:LcdInput,canvas:HTMLCanvasElement,renderer:MainTrainVisionCanvas}> = {}
const api = {
  async draw(id:string, at:number, patch:Partial<LcdInput> = {}) {
    const record=records[id]
    const input: LcdInput = {...record.input,...patch}
    await record.renderer.prepareFont(input)
    return record.renderer.draw(input,at)
  },
  fontFamily,
}
Object.assign(window,{lcdPreview:api})

async function preview() {
  for (const state of cases) {
    const figure = document.createElement('figure')
    const caption = document.createElement('figcaption')
    caption.textContent = state.label
    const canvas = document.createElement('canvas')
    canvas.id=state.id; canvas.width=1024; canvas.height=172
    figure.append(caption,canvas);root.append(figure)
    const renderer = new MainTrainVisionCanvas(canvas,{fontFamily})
    records[state.id] = {input:state.input,canvas,renderer}
    if (!(await api.draw(state.id,0)) || !(await api.draw(state.id,state.at))) {
      throw new Error('Canvas renderer did not draw: '+state.id)
    }
  }
  const play = document.querySelector<HTMLButtonElement>('#play')!
  const side = document.querySelector<HTMLButtonElement>('#side')!
  let playing=false
  let start=0
  let otherSide=false
  let doorClock=0
  const step=(now:number)=>{
    if(!playing)return
    if(!start)start=now
    const ms=now-start
    const station=records.station
    station.renderer.draw({...station.input,languageIndex:trainVisionLanguageAt(ms)},ms)
    requestAnimationFrame(step)
  }
  play.onclick=()=>{
    playing=!playing
    play.textContent=playing?'Pause language cycle':'Play language cycle'
    if(playing) {
      start=0
      records.station.renderer.reset()
      requestAnimationFrame(step)
    }
  }
  side.onclick=()=>{
    otherSide=!otherSide
    const door=records.door
    const changed={...door.input,activeDoorSide:otherSide?'right' as const:'left' as const}
    const token=++doorClock
    const move=(now:number)=>{
      if(token!==doorClock)return
      door.renderer.draw(changed,now)
      if(now<since+1200)requestAnimationFrame(move)
    }
    const since=performance.now()
    requestAnimationFrame(move)
  }
  play.disabled=side.disabled=false
  document.documentElement.dataset.ready='true'
}
preview().catch(e=>{document.querySelector('#error')!.textContent=String(e);throw e})
