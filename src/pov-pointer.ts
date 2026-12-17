/** Only capture the player's mouse on an intentional primary press in the 3D viewport.
 * A denied/unsupported request leaves regular drag and all touch gestures available. */
export function bindPovPointer(canvas:HTMLCanvasElement,allowed:()=>boolean,rotate:(dx:number,dy:number)=>void,signal:AbortSignal){
  const doc=canvas.ownerDocument
  const win=doc.defaultView!
  const owns=()=>doc.pointerLockElement===canvas
  let wanted=false
  function release(){
    wanted=false
    if(owns())doc.exitPointerLock()
  }
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary||e.pointerType!=='mouse'||!allowed()||doc.pointerLockElement||
       doc.querySelector('dialog[open]')||typeof canvas.requestPointerLock!=='function')return
    wanted=true
    try{
      const result=canvas.requestPointerLock() as Promise<void>|undefined
      result?.then(()=>{if(!wanted||!allowed()||signal.aborted)release()}).catch(()=>{wanted=false})
    }catch{wanted=false}
  },{signal})
  doc.addEventListener('pointerlockchange',()=>{
    if(!owns()){wanted=false;return}
    if(!wanted||!allowed())release()
  },{signal})
  doc.addEventListener('pointerlockerror',()=>{wanted=false},{signal})
  doc.addEventListener('mousemove',e=>{
    if(!owns())return
    if(!wanted||!allowed()||doc.hidden||doc.querySelector('dialog[open]')){release();return}
    if(e.movementX||e.movementY)rotate(e.movementX,e.movementY)
  },{signal})
  doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&owns())release()},{signal})
  win.addEventListener('blur',release,{signal})
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden)release()},{signal})
  signal.addEventListener('abort',release,{once:true})
  return {owns,release,pendingOrOwned:()=>wanted||owns()}
}
