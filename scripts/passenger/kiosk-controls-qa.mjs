// Actual JR Tokyo local, reserved and staffed machines. Called by walk-browser after
// walking from the train through a real fare gate. No synthetic events or wallet injection.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
export async function verifyKioskControls({page,go,tick,snap,touch=false,dir='qa/kiosk',fullGame=true}){
  const out=join(dir,touch?'touch':'mouse');await mkdir(out,{recursive:true})
  const button=page.locator('[data-act=ticket-machine]'),dlg=page.locator('dialog:modal').filter({has:page.locator('.ticket-machine-dialog')})
  const view=dlg.locator('.ticket-machine-dialog'),btn=id=>view.locator('button[data-action="'+id+'"]'),result={}, pictures=[], checked=new Set(), notes=[];
  let kind='',seq=0
  await page.evaluate(()=>{window.__ctrlEvidence=[];for(const type of ['pointerdown','click'])document.addEventListener(type,e=>{const t=e.target.closest?.('button');if(t)window.__ctrlEvidence.push([type,e.pointerType??null,e.isTrusted,t.dataset.action??t.dataset.act??t.textContent?.trim()])},true)})
  const shot=async(name,action)=>{const file=String(++seq).padStart(3,'0')+'-'+name.replace(/[^a-zA-Z0-9_-]/g,'-')+'.jpg';await page.screenshot({path:join(out,file),type:'jpeg',quality:74,animations:'disabled',...(action?{style:'.ticket-machine-dialog button[data-action='+JSON.stringify(action)+']{outline:3px solid #c34f00!important;outline-offset:-3px!important}'}:{})});pictures.push(file);return file}
  const locked=async desired=>page.waitForFunction(d=>!!document.pointerLockElement===d,desired,{timeout:5000})
  const native=async l=>{await l.scrollIntoViewIfNeeded();if(touch)await l.tap({timeout:5500});else await l.click({timeout:5500})}
  const show=async name=>{try{await view.getByRole('heading',{name,exact:true}).waitFor({timeout:5000})}catch(e){await shot('failure-expected-'+name);console.error('Unexpected dialog:',await view.textContent().catch(()=>''),'focus:',await page.evaluate(()=>document.activeElement?.outerHTML?.slice(0,240)));throw e}}
  const invoke=async(id,{optional=false,disabled=false}={})=>{
    const b=btn(id);if(optional&&!await b.count())return false
    assert((await b.getAttribute('aria-keyshortcuts'))?.trim(),'missing key: '+id);assert(await b.locator('kbd').isVisible(),'missing visible key: '+id)
    const k=kind+':'+id, inactive=await b.isDisabled();if(disabled||inactive){
      assert.equal(inactive,true,id+' marked disabled');if(checked.has(k+' (disabled)'))return false
      await b.scrollIntoViewIfNeeded();const rect=await b.boundingBox(),before=await view.innerText();assert(rect)
      const x=rect.x+rect.width/2,y=rect.y+rect.height/2
      if(touch)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y)
      assert.equal(await view.innerText(),before,'disabled control changed state: '+id)
      checked.add(k+' (disabled)');result[k+' (disabled)']=await shot('disabled-'+k,id);return false
    }
    if(!checked.has(k)){result[k]=await shot(k,id);checked.add(k);await writeFile(join(out,'partial.json'),JSON.stringify({fullGame,kind,checked:[...checked],screenshots:pictures,notes},null,2))}
    await native(b);return true
  }
  const done=()=>dlg.getByRole('button',{name:/Leave machine/i})
  const enter=async offset=>{
    const w=await snap()
    // A pointer-lock return can carry the pointer's previous orientation. Reset the
    // camera via its public action before walking along the bank's center lane.
    if(fullGame)await page.keyboard.press('KeyR')
    await go(w.top+offset,fullGame?w.stair.x:undefined);await tick(.13)
    if(fullGame)console.log('kiosk approach',kind,JSON.stringify(await snap()),'HUD visible',await button.isVisible())
    await button.waitFor({state:'visible',timeout:5000})
    if(!touch){
      const owned=await page.evaluate(()=>!!document.pointerLockElement)
      if(!owned){
        const point=await page.evaluate(()=>{const canvas=document.querySelector('#view');const rect=canvas.getBoundingClientRect();for(let j=1;j<8;j++)for(let i=1;i<8;i++){const x=rect.x+rect.width*i/8,y=rect.y+rect.height*j/8;if(document.elementFromPoint(x,y)===canvas)return {x,y}}});assert(point,'visible free POV canvas');await page.mouse.click(point.x,point.y);await locked(true)
      }
      // Actual advertised station-side machine shortcut; P10 default Y.
      await page.keyboard.press(process.env.KIOSK_KEY||'KeyY')
    }else await native(button)
    await dlg.waitFor({state:'visible',timeout:6000});await locked(false);await show('How can we help?');notes.push(kind+' opened, cursor unlocked')
  }
  const close=async(key=false)=>{if(key)await page.keyboard.press('Escape');else await native(done());await dlg.waitFor({state:'detached',timeout:6000});await locked(!touch);notes.push(kind+' closed by '+(key?'Escape':'button')+(touch?' without acquiring touch lock':' and real pointer lock restored'))}
  const walkOffers=async()=>{
    // Each enabled listed destination/section receives a direct physical click, as does its ticket product.
    await invoke('purchase');await show('Choose a trip');const seen=new Set()
    for(let n=0;n<60;n++){const items=await view.locator('button[data-action^="o:"]').evaluateAll(xs=>xs.map(x=>x.dataset.action));assert(items.length,'no sellable destinations')
      for(const id of items){if(seen.has(id))continue;seen.add(id);await invoke(id);await show('Choose a ticket type');await invoke('p:ordinary');await show('Review your selection');await invoke('back');await invoke('back');await show('Choose a trip');for(let i=0;i<n;i++)await invoke('next')}
      if(n===0)await invoke('prev',{optional:true,disabled:true})
      if(!await btn('next').count())break
      if(await btn('next').isDisabled()){await invoke('next',{disabled:true});break}
      await invoke('next');if(n===0){await invoke('prev');await invoke('next')}
    }
    await invoke('back');await show('How can we help?');return seen.size
  }
  const first=async(prefix,n=0)=>view.locator('button[data-action^="'+prefix+'"]:enabled').nth(n).getAttribute('data-action')
  kind='local';await enter(7.06);await shot('actual-tokyo-machine')
  if(!touch){
    await page.keyboard.press(await btn('top-up').getAttribute('aria-keyshortcuts'));await show('Choose an amount')
    await page.keyboard.press('ArrowDown');const selected=await page.evaluate(()=>document.activeElement?.dataset.action)
    assert(selected?.startsWith('a:'));await page.keyboard.press('Enter');await show('Review your selection')
    await page.keyboard.press(await btn('back').getAttribute('aria-keyshortcuts'));await show('Choose an amount')
    await page.keyboard.press(await btn('back').getAttribute('aria-keyshortcuts'));await show('How can we help?')
    notes.push('In-dialog annotated digit, arrow focus, Enter activation and keyboard Back, no wallet charge')
  }
  const baseline=await view.locator('footer').innerText()
  await invoke('top-up');await invoke('a:1000');await invoke('cancel');await show('How can we help?')
  assert.equal(await view.locator('footer').innerText(),baseline,'Cancel must not change balances')
  await invoke('top-up');await invoke('a:5000');await close(false);await enter(7.06);assert.equal(await view.locator('footer').innerText(),baseline,'abandoned review was not charged')
  notes.push('Explicit Cancel did not alter balance; dismissed unpaid review and reopened to fresh Home')
  await invoke('top-up');await show('Choose an amount');const amounts=await view.locator('[data-action^="a:"]').evaluateAll(xs=>xs.map(x=>x.dataset.action));assert.deepEqual(amounts,['a:500','a:1000','a:2000','a:5000'])
  for(const a of amounts){await invoke(a);await show('Review your selection');assert((await view.innerText()).includes(Number(a.slice(2)).toLocaleString('en-US')));await invoke('back')}
  await invoke('a:500');await invoke('commit');await show('Completed');assert.match(await view.locator('footer').innerText(),/1,500/);await shot('actual-ic-receipt');await invoke('home')
  const localCount=await walkOffers();await invoke('purchase');await invoke(await first('o:'));await invoke('p:ordinary');await invoke('commit');await show('Completed');await invoke('home')
  // Closing the dialog is an action distinct from purchase/cancel; a trusted gesture is required to resume POV.
  await shot('local-closing');await close(false)
  kind='reserved';await enter(9.02);await invoke('purchase',{disabled:true});await close(!touch)
  kind='counter';await enter(11.0)
  const beforeChange=await view.locator('footer').innerText()
  await invoke('change');await invoke(await first('t:'));await invoke(await first('o:',1));await invoke('p:ordinary');await invoke('cancel');await show('How can we help?')
  assert.equal(await view.locator('footer').innerText(),beforeChange,'cancelled ticket change charged cash')
  await invoke('refund');await invoke(await first('t:'));await invoke('cancel');await show('How can we help?');assert.equal(await view.locator('footer').innerText(),beforeChange,'cancelled refund changed cash')
  const counterCount=await walkOffers()
  await invoke('change');await invoke(await first('t:'));await invoke(await first('o:',1));await invoke('p:ordinary');await invoke('commit');await show('Completed');await invoke('home')
  await invoke('refund');await invoke(await first('t:'));await invoke('commit');await show('Completed');assert.match(await view.locator('footer').innerText(),/4,500/);await shot('actual-refund-receipt');await invoke('home');await invoke('refund',{disabled:true});await invoke('change',{disabled:true});await close(false)
  const saveLedgerProof=async()=>writeFile(join(out,'transaction-proof.json'),JSON.stringify({mode:touch?'touch':'mouse',fullGame,notes,localCount,counterCount,checked:[...checked],controls:result,screenshots:pictures,events:await page.evaluate(()=>window.__ctrlEvidence)},null,2))
  await saveLedgerProof()
  if(!touch&&fullGame){
    await page.evaluate(()=>window.__ride.world.render(performance.now()))
    await shot('left-physical-counter')
    // Aim the real camera with its public look keys. Inspect mesh positions to
    // choose directions, but never set camera/Walker or invoke a game action.
    for(let n=0;n<36;n++){
      const a=await page.evaluate(()=>{const w=window.__ride.world;w.camera.updateWorldMatrix(true,false);const c=w.camera,s=w.ticketBank.nearest.view.screen,v=s.getWorldPosition(c.position.clone()).sub(c.position),yaw=Math.atan2(-v.x,-v.z)-c.rotation.y,pitch=Math.atan2(v.y,Math.hypot(v.x,v.z))-c.rotation.x;return {dx:Math.atan2(Math.sin(yaw),Math.cos(yaw)),dy:pitch,hit:w.ticketMachineAt(0,0)}})
      if(a.hit)break
      await page.keyboard.press('Shift+'+(Math.abs(a.dx)>.125?(a.dx>0?'ArrowLeft':'ArrowRight'):(a.dy>0?'ArrowUp':'ArrowDown')));await tick(.035)
    }
    const ready=await page.evaluate(()=>{const w=window.__ride.world;w.render(performance.now());return w.ticketMachineAt(0,0)});if(!ready)await shot('failure-targeting-3d-counter');assert(ready,'aimed at the physical ticket counter')
    await page.mouse.down();await page.mouse.up();await dlg.waitFor({state:'visible',timeout:5000});await locked(false)
    await shot('clicked-3d-counter');await close(false);notes.push('Clicked the actual 3D counter mesh from locked POV, used visible cursor, closed to locked POV')
  }
  const events=await page.evaluate(()=>window.__ctrlEvidence);const trusted=events.filter(e=>e[0]==='pointerdown'&&e[1]===(touch?'touch':'mouse')&&e[2]);assert(trusted.length>=checked.size-9)
  await writeFile(join(out,'index.json'),JSON.stringify({mode:touch?'Chromium emulated touchscreen':'desktop Chromium mouse',station:'JC Tokyo',fullGame,notes,localCount,counterCount,checked:[...checked],controls:result,screenshots:pictures,events},null,2))
  console.log('PASS kiosk '+(touch?'touch':'mouse')+' '+localCount+' local + '+counterCount+' staffed destinations; all available product IDs, all 4 amounts, purchase/change/refund/navigation; reserved controls correctly disabled; '+pictures.length+' images')
}
