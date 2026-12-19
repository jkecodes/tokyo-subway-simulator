import {announcementText,type Line} from '../announce.ts'
/** The announcement as voiced: Japanese then English. The UI language never changes it. */
export const spokenLines=(lines:Line[])=>[lines[0],lines[1]]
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
  private quiet=()=>{}
  private spoke=false
  play(notice:Notice,ctx:AudioContext|undefined,volume:number){
    if(notice.key===this.last&&this.journey===notice.journey)return
    this.journey=notice.journey;this.last=notice.key;this.silence()
    if(!Number.isFinite(volume)||volume<=0)return
    // The cue still works on machines with no installed Japanese/English voice.
    this.quiet=attentionCue(ctx,volume)
    if(typeof speechSynthesis==='undefined'||typeof SpeechSynthesisUtterance==='undefined')return
    const lines=announcementText(notice.kind,notice.info)
    const voices=speechSynthesis.getVoices()
    // Like the real trains: always Japanese, then English, whatever language the UI is set to.
    for(const line of spokenLines(lines)){
      const u=new SpeechSynthesisUtterance(line.say??line.text)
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
}
