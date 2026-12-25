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
export const QA_SETTLE={frames:90,calm:3,minFrames:3,seconds:60,hitch:2000,guard:180,frozen:.8,idle:.5} as const

/* p58 (issue #14, the two p57 real-time timeouts): a timeout with nothing loading now says which of three frame
 * distributions held it (data-settle-cause; docs/qa/dev-spawn.md, "Settle timeout causes (p58)"):
 *  - slow:    the median frame gap is at least the hitch limit (QA_SETTLE.hitch, 2 s): most frames are themselves
 *             hitches, the environment is too slow to be representative (p57 ginza-gate-props: median 9.1 s).
 *  - frozen:  the median is under 2 s, but the gaps over 2 s ("stalls") cover at least QA_SETTLE.frozen (80 %) of the
 *             window's wall time: the page drew a few normal frames between long freezes (p57 ikebukuro-exit-14:
 *             7 frames in 60.4 s, median 0.28 s, 3 stalls ≈ 59.4 s = 98 %). Not "occasional long frames": the settle
 *             loop samples every requestAnimationFrame (it awaits nothing else), so 7 samples are 7 frames drawn.
 *  - hitches: the median is under 2 s and the stalls cover less than 80 %: hitches keep coming back between otherwise
 *             normal frames, sooner than the 3 s of calm (at least 2 s of stall per under-3 s of calm, so ≥ 40 %).
 * Where the browser times long animation frames (Chromium), the reason adds how much of the window the main thread was
 * busy; under QA_SETTLE.idle (50 %) of the stall time it says the browser drew few frames while the page was idle. */
export type SettleHow='settled'|'timeout'|'paused'
export type SettleCause='calm'|'pending'|'slow'|'frozen'|'hitches'|'paused'|'closed'

/** Main-thread long frames seen in the window (long-animation-frame, or longtask without attribution): their total ms
 * and the longest with what ran in it. null: this browser times neither. */
export type SettleBusy={ms:number;longest?:{ms:number;what:string}}|null

/** What one runner frame saw: the game had made its hitch pause (now resumed), the loads still in flight, and the
 * long frames so far (optional; the runner's longFrames()). */
export interface SettleFrame{hitch?:boolean;pending?:readonly string[];busy?:SettleBusy}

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
  how?:SettleHow;private why='';cause?:SettleCause
  /** Stall time (the sum of the gaps over the hitch limit), the longest gap, the long frames reported (ms). */
  stallMs=0;maxGap=0;busy?:SettleBusy
  readonly start:number
  constructor(start:number){this.start=start;this.last=start;this.now=start;this.calmSince=start}
  /** One runner frame at `now`. Returns 'settled' when this frame completes the calm rule, 'timeout' when the window
   * is over, else undefined. */
  frame(now:number,f:SettleFrame={}):SettleHow|undefined{
    if(this.how)return this.how
    const gap=now-this.last;this.last=now;this.now=now;this.frames++
    if(this.gaps.length<2000)this.gaps.push(gap)
    const slow=gap>QA_SETTLE.hitch,pending=f.pending??[]
    if(slow){this.slowFrames++;this.stallMs+=gap}
    if(gap>this.maxGap)this.maxGap=gap
    if(f.busy!==undefined)this.busy=f.busy
    this.pending=pending
    if(pending.length)this.pendingSince??=now;else this.pendingSince=undefined
    if(slow||f.hitch){this.hitches++;this.lastHitch=now;this.calmFrames=0;this.calmSince=now}
    else if(pending.length){this.calmFrames=0;this.calmSince=now}
    else{
      this.calmFrames++
      const span=now-this.calmSince
      if(this.calmFrames>=QA_SETTLE.frames||span>=QA_SETTLE.calm*1000&&this.calmFrames>=QA_SETTLE.minFrames){
        this.how='settled';this.cause='calm';this.why='calm: '+this.calmFrames+' frames over '+s1(span)+', no hitch, nothing loading';return this.how
      }
    }
    if(now-this.start>=QA_SETTLE.seconds*1000){this.how='timeout';this.why=this.timeoutWhy();return this.how}
    return undefined
  }
  /** The window ended on a pause the runner may not resume: the tab was hidden, or anything else (the player). */
  paused(hidden:boolean){this.how='paused';this.cause='paused';this.why=hidden?'paused: tab-hidden':'paused: player';return this.how}
  /** The game went away during the window. */
  closed(){this.cause='closed';this.why='closed: the game closed during the window'}
  /** The median frame gap of the window (ms). */
  get median(){const g=[...this.gaps].sort((a,b)=>a-b);return g.length?g[g.length>>1]:0}
  /** The share of the window's wall time spent in stalls (gaps over the hitch limit), 0..1. */
  get stallShare(){const all=this.now-this.start;return all>0?this.stallMs/all:0}
  /** Which distribution held a timeout (see the top of this file). */
  private timeoutCause():SettleCause{
    if(this.pending.length)return 'pending'
    if(this.frames&&this.median>=QA_SETTLE.hitch)return 'slow'
    if(this.stallShare>=QA_SETTLE.frozen)return 'frozen'
    return 'hitches'
  }
  private timeoutWhy(){
    const all=this.now-this.start,c=this.cause=this.timeoutCause(),pct=Math.round(this.stallShare*100)+' %'
    if(c==='pending')return 'timeout: waiting for '+this.pending.join(', ')+' ('+s1(this.now-(this.pendingSince??this.now))+' of '+s1(all)+')'
    if(c==='slow')return 'timeout: environment too slow to be representative: median frame gap '+s1(this.median)+' ≥ 2 s ('+
      this.slowFrames+' of '+this.frames+' frames over 2 s, '+this.frames+' frames in '+s1(all)+')'+this.busyWhy()
    if(c==='frozen'){
      const drawn=this.median>0?Math.round(all/this.median):0
      return 'timeout: page frozen most of the window: '+this.slowFrames+' stalls over 2 s took '+s1(this.stallMs)+' of '+s1(all)+
        ' ('+pct+', longest '+s1(this.maxGap)+'); only '+this.frames+' frames drawn, median gap '+s1(this.median)+
        ' (at that median the page would have drawn about '+drawn+')'+this.busyWhy()
    }
    const age=this.lastHitch===undefined?'no hitch':'last hitch '+s1(this.now-this.lastHitch)+' ago'
    return 'timeout: hitches keep coming back between normal frames: '+age+', '+this.hitches+' hitches in '+s1(all)+
      ' (stalls '+pct+' of the window, median gap '+s1(this.median)+'); only '+this.calmFrames+' calm frames over '+s1(this.now-this.calmSince)+
      ' (needs '+QA_SETTLE.frames+', or '+QA_SETTLE.minFrames+' over '+QA_SETTLE.calm+' s)'+this.busyWhy()
  }
  /** What the long-frame timing says of the window, or nothing when the runner gave none (headless tests). */
  private busyWhy(){
    const b=this.busy,all=this.now-this.start
    if(b===undefined)return ''
    if(b===null)return '; no long-frame timing in this browser'
    const top=b.longest?' (longest '+s1(b.longest.ms)+': '+b.longest.what+')':''
    if(this.stallMs>0&&b.ms<this.stallMs*QA_SETTLE.idle)return '; main thread busy only '+s1(b.ms)+' of '+s1(all)+top+
      ': the browser drew few frames while the page was idle (tab or window throttled or covered, or a GPU process wait)'
    return '; main thread busy '+s1(b.ms)+' of '+s1(all)+top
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
      // p58: the stall time and its share of the window, the longest gap, the long frames, and (once ended) the cause.
      settleStallMs:String(Math.round(this.stallMs)),settleStallPct:String(Math.round(this.stallShare*100)),
      settleMaxGapMs:String(Math.round(this.maxGap)),
      settleBusyMs:this.busy===undefined||this.busy===null?'n/a':String(Math.round(this.busy.ms)),
      ...(this.cause?{settleCause:this.cause}:{}),
    }
  }
}

/** DEV-ONLY: the main thread's long frames from now on, where the browser times them (Chromium: long-animation-frame
 * with the scripts that ran in each; else longtask without them). `take()` drains what has been recorded so far
 * (takeRecords, so the frame that just ended is in), `stop()` disconnects. Never in a production build. */
export function longFrames(from:number){
  const PO=(globalThis as {PerformanceObserver?:typeof PerformanceObserver}).PerformanceObserver
  const types:readonly string[]=PO?.supportedEntryTypes??[]
  const type=types.includes('long-animation-frame')?'long-animation-frame':types.includes('longtask')?'longtask':''
  if(!PO||!type)return {take:():SettleBusy=>null,stop(){}}
  let ms=0,longest:{ms:number;what:string}|undefined
  const add=(list:readonly PerformanceEntry[])=>{
    for(const e of list){
      if(e.startTime+e.duration<from)continue
      ms+=e.duration
      if(!longest||e.duration>longest.ms)longest={ms:e.duration,what:what(e)}
    }
  }
  let obs:PerformanceObserver|undefined
  try{obs=new PO(l=>add(l.getEntries()));obs.observe({type,buffered:false})}catch{return {take:():SettleBusy=>null,stop(){}}}
  return {
    take:():SettleBusy=>{add(obs!.takeRecords());return {ms,longest}},
    stop(){obs?.disconnect()},
  }
}
/** The script that took most of a long animation frame (its invoker or function and file), else the frame's own work. */
function what(e:PerformanceEntry){
  const scripts=(e as PerformanceEntry&{scripts?:{duration:number;invoker?:string;sourceFunctionName?:string;sourceURL?:string}[]}).scripts
  if(!scripts)return e.entryType
  const s=[...scripts].sort((a,b)=>b.duration-a.duration)[0]
  if(!s||s.duration<e.duration/2)return 'style, layout, paint or a GPU wait (no script took most of it)'
  const file=(s.sourceURL??'').split('?')[0].split('/').pop()
  return [s.invoker||s.sourceFunctionName||'script',file].filter(Boolean).join(' · ')+' '+s1(s.duration)
}
