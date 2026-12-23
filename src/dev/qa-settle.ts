/**
 * DEV-ONLY: the settle judge of the QA spawn runner (src/dev/qa-runner.ts; docs/qa/dev-spawn.md, "Settle rule and
 * data-settled-reason (p57)"). Imported only by the runner, which Game imports only under `import.meta.env.DEV`.
 * It judges when the scene a spawn built has gone quiet enough for a screenshot. It changes nothing in the game:
 * no collision, gate, fare or player state; the runner only reads the answer and writes it on its tag.
 *
 * p57 (issue #14): real-time QA under SwiftShader ended `timeout` on ginza-gate-props and ikebukuro-exit-14. The p56
 * rule was "90 runner frames in a row, each under 2 s, within 30 s of ready". That is a frame count inside a wall-time
 * window, so it needs a sustained 3 fps or better: at 2 fps the 90 frames take 45 s, at 1 fps 90 s, and under 0.5 fps
 * every frame is itself a hitch (Game.frame pauses at dt > 2 s), so the count never grows. ikebukuro-exit-14 walked
 * 35 frames in 87 s (about 2.5 s a frame), so it could not settle under that rule whatever the scene did.
 * Now calm is also measured in wall time (QA_SETTLE.calm s with at least QA_SETTLE.minFrames frames, all under the
 * 2 s hitch limit, with no load in flight), and every ending carries a reason that says which condition held it.
 */

/** frames: a calm run this long settles at once (fast GPUs: about 1.5 s at 60 fps, as before).
 * calm/minFrames: or a calm span of `calm` s of wall time holding at least `minFrames` frames (slow GPUs: 2 fps
 * settles in 3 s, 1 fps in 3 s with 3 frames). seconds: the window after ready, then `timeout` (checked after each
 * frame, so one long frame can carry t-settled past it). hitch: a frame gap over this (ms) is a hitch, the same 2 s
 * as Game.frame's own hitch pause. guard: the hitch guard (resumes Game's hitch pause) for this long after ready. */
export const QA_SETTLE={frames:90,calm:3,minFrames:3,seconds:60,hitch:2000,guard:180} as const

export type SettleHow='settled'|'timeout'|'paused'

/** What one runner frame saw: the game had made its hitch pause (now resumed), and the loads still in flight. */
export interface SettleFrame{hitch?:boolean;pending?:readonly string[]}

const s1=(ms:number)=>(ms/1000).toFixed(1)+' s'

/** Counts one settle window. Feed it every runner frame (`frame`), then read `verdict` / `reason` / `data`. */
export class SettleMeter{
  /** Frames in the window, frames whose gap was over the hitch limit, hitches (slow frames and resumed hitch pauses). */
  frames=0;slowFrames=0;hitches=0
  /** The current calm run: frames since the last hitch or pending load, and when it began (ms, the clock's own). */
  calmFrames=0;calmSince:number
  /** When the last hitch was seen; loads in flight on the last frame and since when they have been. */
  lastHitch?:number;pending:readonly string[]=[];pendingSince?:number
  private last:number;private now:number;private gaps:number[]=[]
  how?:SettleHow;private why=''
  readonly start:number
  constructor(start:number){this.start=start;this.last=start;this.now=start;this.calmSince=start}
  /** One runner frame at `now`. Returns 'settled' when this frame completes the calm rule, 'timeout' when the window
   * is over, else undefined. */
  frame(now:number,f:SettleFrame={}):SettleHow|undefined{
    if(this.how)return this.how
    const gap=now-this.last;this.last=now;this.now=now;this.frames++
    if(this.gaps.length<2000)this.gaps.push(gap)
    const slow=gap>QA_SETTLE.hitch,pending=f.pending??[]
    if(slow)this.slowFrames++
    this.pending=pending
    if(pending.length)this.pendingSince??=now;else this.pendingSince=undefined
    if(slow||f.hitch){this.hitches++;this.lastHitch=now;this.calmFrames=0;this.calmSince=now}
    else if(pending.length){this.calmFrames=0;this.calmSince=now}
    else{
      this.calmFrames++
      const span=now-this.calmSince
      if(this.calmFrames>=QA_SETTLE.frames||span>=QA_SETTLE.calm*1000&&this.calmFrames>=QA_SETTLE.minFrames){
        this.how='settled';this.why='calm: '+this.calmFrames+' frames over '+s1(span)+', no hitch, nothing loading';return this.how
      }
    }
    if(now-this.start>=QA_SETTLE.seconds*1000){this.how='timeout';this.why=this.timeoutWhy();return this.how}
    return undefined
  }
  /** The window ended on a pause the runner may not resume: the tab was hidden, or anything else (the player). */
  paused(hidden:boolean){this.how='paused';this.why=hidden?'paused: tab-hidden':'paused: player';return this.how}
  /** The game went away during the window. */
  closed(){this.why='closed: the game closed during the window'}
  /** The median frame gap of the window (ms). */
  get median(){const g=[...this.gaps].sort((a,b)=>a-b);return g.length?g[g.length>>1]:0}
  private timeoutWhy(){
    const all=this.now-this.start
    if(this.pending.length)return 'timeout: waiting for '+this.pending.join(', ')+' ('+s1(this.now-(this.pendingSince??this.now))+' of '+s1(all)+')'
    if(this.frames&&this.slowFrames===this.frames)return 'timeout: every frame over 2 s ('+this.frames+' frames in '+s1(all)+', median '+s1(this.median)+')'
    const age=this.lastHitch===undefined?'no hitch':'last hitch '+s1(this.now-this.lastHitch)+' ago'
    return 'timeout: '+age+', '+this.hitches+' hitches in '+s1(all)+'; only '+this.calmFrames+' calm frames over '+s1(this.now-this.calmSince)+
      ' (needs '+QA_SETTLE.frames+', or '+QA_SETTLE.minFrames+' over '+QA_SETTLE.calm+' s)'
  }
  get reason(){return this.why}
  /** The counters for the tag (data-settle-*), refreshed every frame of the window. */
  get data(){
    return {
      settleFrames:String(this.frames),settleSlowFrames:String(this.slowFrames),settleHitches:String(this.hitches),
      settleCalmFrames:String(this.calmFrames),settleCalmMs:String(Math.round(this.now-this.calmSince)),
      settleHitchAgeMs:this.lastHitch===undefined?'none':String(Math.round(this.now-this.lastHitch)),
      settleMedianMs:String(Math.round(this.median)),
      settlePending:this.pending.length?this.pending.join(','):'none',
      settlePendingMs:this.pendingSince===undefined?'0':String(Math.round(this.now-this.pendingSince)),
    }
  }
}
