import {announcementText} from '../announce.ts'
import type {announcementFor} from './journey.ts'
type Notice=NonNullable<ReturnType<typeof announcementFor>>

/** Two short synthesized tones, not a railway melody or a sample. Return an
 * immediate mute handle even if the second note hasn't started yet. */
export function attentionCue(ctx:AudioContext|undefined,volume:number){
  if(!ctx||ctx.state!=='running'||volume<=0)return ()=>{}
  const gain=ctx.createGain(),osc=ctx.createOscillator(),now=ctx.currentTime
  const peak=.09*Math.min(1,volume)
  gain.gain.setValueAtTime(0,now)
  for(const [dt,hz] of [[0,587.33],[.145,783.99]]){
    osc.frequency.setValueAtTime(hz,now+dt)
    gain.gain.setValueAtTime(0,now+dt)
    gain.gain.linearRampToValueAtTime(peak,now+dt+.013)
    gain.gain.linearRampToValueAtTime(0,now+dt+.12)
  }
  osc.connect(gain);gain.connect(ctx.destination)
  osc.onended=()=>{osc.disconnect();gain.disconnect()}
  osc.start(now);osc.stop(now+.28)
  return ()=>gain.disconnect()
}

export class PassengerPA {
  private last=''
  private journey?:Notice['journey']
  private caption?:HTMLElement
  private timer?:ReturnType<typeof setTimeout>
  private quiet=()=>{}
  private spoke=false
  private lines:ReturnType<typeof announcementText>=[]
  private lang(){return document.documentElement.lang.toLowerCase()}
  refresh(root:HTMLElement){
    if(!this.lines.length)return
    const parent=root.querySelector('#heads-up');if(!parent)return
    if(!this.caption?.isConnected){
      this.caption=document.createElement('div')
      this.caption.className='pa-caption';this.caption.setAttribute('role','status')
      this.caption.setAttribute('aria-atomic','true');parent.append(this.caption)
    }
    const code=this.lang(),index=code.startsWith('zh')?2:code.startsWith('en')?1:0
    const line=this.lines[index]
    this.caption.lang=line.lang;this.caption.textContent=line.text
  }
  play(notice:Notice,root:HTMLElement,ctx:AudioContext|undefined,volume:number){
    if(notice.key===this.last&&this.journey===notice.journey)return
    this.journey=notice.journey;this.last=notice.key;this.clear()
    this.lines=announcementText(notice.kind,notice.info)
    this.refresh(root)
    const n=this.caption?.textContent?.length??0
    this.timer=setTimeout(()=>this.clearCaption(),Math.min(24000,Math.max(8000,n*130)))
    if(!Number.isFinite(volume)||volume<=0)return
    // The cue still works on machines with no installed Japanese/English voice.
    this.quiet=attentionCue(ctx,volume)
    if(typeof speechSynthesis==='undefined'||typeof SpeechSynthesisUtterance==='undefined')return
    const voices=speechSynthesis.getVoices()
    for(const line of [this.lines[0],this.lines[this.lang().startsWith('zh')?2:1]]){
      const u=new SpeechSynthesisUtterance(line.text)
      u.lang=line.lang;u.volume=Math.min(volume,1);u.rate=line.lang==='ja-JP'?.95:.92
      const preferred=voices.find(v=>v.lang===u.lang)??voices.find(v=>v.lang.startsWith(u.lang.slice(0,2)))
      if(preferred)u.voice=preferred
      this.spoke=true;speechSynthesis.speak(u)
    }
  }
  silence(){
    this.quiet();this.quiet=()=>{}
    if(this.spoke){speechSynthesis.cancel();this.spoke=false}
  }
  private clearCaption(){
    if(this.timer!==undefined)clearTimeout(this.timer)
    this.timer=undefined;this.caption?.remove();this.caption=undefined;this.lines=[]
  }
  clear(){this.silence();this.clearCaption()}
}
