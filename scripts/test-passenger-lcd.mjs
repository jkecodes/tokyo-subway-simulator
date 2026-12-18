// Run with npm run dev running (PORT and optional CHROME). No live feed, external assets or screenshots committed.
import {chromium} from 'playwright';
import {existsSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:'+Number(process.env.PORT||5287);
const output=process.env.LCD_SCREENSHOTS;
if(output) mkdirSync(output,{recursive:true});
const browser=await chromium.launch({
  executablePath:process.env.CHROME || (existsSync(chromium.executablePath())?chromium.executablePath():undefined),
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--renderer-process-limit=2'],
});
try {
  const page=await browser.newPage({viewport:{width:1080,height:600},deviceScaleFactor:1});
  await page.route('**/api/live',r=>r.abort());
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.waitForSelector('#card');
  // Same Vite modules the real ride calls; use deterministic station/clock fixtures and a real detailed coach.
  await page.evaluate(async()=>{
    const [L,C,S,car,display]=await Promise.all([
      import('/src/lines.ts'),import('/src/course.ts'),import('/src/simulation.ts'),
      import('/src/train/index.ts'),import('/src/lcd/updateTrainVisionLcd.ts'),
    ]);
    // Reuse Vite's optimized Three.js module (including its class identity).
    const mount=await(await fetch('/src/lcd/trainVisionTexture.ts')).text();
    const threeURL=mount.match(/from\s+"([^"]*\/three\.js[^"]*)"/)?.[1];
    if(!threeURL)throw new Error('Three.js module not found in Vite output');
    const T=await import(threeURL);
    const [net,tracks]=await Promise.all([L.loadNetwork(),C.loadTracks()]);
    let now=0;display.setLcdClock(()=>now);
    const canvas=document.createElement('canvas');canvas.id='lcd-verification';
    Object.assign(canvas.style,{position:'fixed',inset:'0',zIndex:9999,width:'100vw',height:'100vh'});
    document.body.appendChild(canvas);
    const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});renderer.setSize(900,500,false);
    const scene=new T.Scene();scene.background=new T.Color(0xe7ebee);scene.add(new T.HemisphereLight(0xffffff,0x989898,2.5));
    const cam=new T.PerspectiveCamera(43,1080/600,.01,50);
    let train, sim, start, lastTex;
    window.loadLcdTrain=code=>{
      if(train){scene.remove(train.cars[0]);train.dispose();}
      const line=net[code], course=new C.Course(line,1,tracks);
      start=code==='M'?course.stations.findIndex(p=>p.stop.name==='大手町'):Math.min(3,course.stations.length-2);
      sim=new S.Simulation(course,{line,start:course.stations[start].i,dir:1},'ride');
      train=car.makeTrain(code,sim.final.stop.name,'01',line.stops);train.setInteriorCar(0);
      scene.add(train.cars[0]);lastTex=undefined;now=0;
    };
    window.lcdFrame=async(time,phase,open)=>{
      now=time;sim.phase=phase;sim.speed=phase==='driving'?12:0;sim.doors=open;
      sim.position=phase==='driving'?sim.target.d-(open===-1?70:500):sim.current.d;
      for(let i=0;i<140;i++){
        display.updateTrainVisionLcd(train,sim,1,net);
        const sign=train.cars[0].getObjectByName('Train Vision LCD / left');
        if(sign?.visible){lastTex=sign;break;}
        await new Promise(resolve=>setTimeout(resolve,90));
      }
      if(!lastTex)throw new Error('Font-ready passenger texture was not bound to the actual saloon');
      const geo=lastTex.geometry, attrs=geo.attributes.position;
      const pts=[0,1,2,3].map(i=>lastTex.localToWorld(new T.Vector3().fromBufferAttribute(attrs,i)));
      const center=pts.reduce((sum,p)=>sum.add(p),new T.Vector3()).multiplyScalar(.25);
      cam.position.copy(center);cam.position.x+=Math.sign(-center.x)*1.1;cam.position.z+=.2;cam.position.y-=.08;
      cam.lookAt(center);renderer.render(scene,cam);
      const tex=lastTex.material.map,ct=tex.image.getContext('2d'),bytes=ct.getImageData(0,104,1184,209).data;
      let h=2166136261;for(let i=0;i<bytes.length;i+=4)h=Math.imul(h^bytes[i],16777619);
      return {frame:(h>>>0).toString(16),rev:tex.version,next:sim.target.stop.name};
    };
  });
  for(const [code,sequence] of [
    ['M',[[1,'driving',0],[8.1,'driving',0],[15.1,'driving',0],[16,'driving',-1]]],
    ['J',[[1,'driving',0],[6.6,'driving',0],[12,'driving',0],[23,'driving',0],[34,'driving',0]]],
    ['JK',[[1,'driving',-1],[8,'driving',-1]]],
    ['TQ',[[1,'driving',0],[11.2,'driving',0],[32,'driving',0],[43,'driving',0],[54,'driving',0],[55,'driving',-1],[66,'driving',-1],[67,'open',.35],[67.5,'open',1]]],
  ]) {
    await page.evaluate(code=>window.loadLcdTrain(code),code);
    const samples=[];
    for(const [i,args] of sequence.entries()){
      const result=await page.evaluate(a=>window.lcdFrame(...a),args);
      samples.push(result);
      if(output)await page.locator('#lcd-verification').screenshot({path:output+'/'+code+'-'+i+'.png'});
    }
    const unique=new Set(samples.map(x=>x.frame)).size;
    assert.ok(unique>=Math.min(2,sequence.length),code+' stayed on one frame');
    assert.ok(samples.at(-1).rev>samples[0].rev,code+' texture was not uploaded');
    console.log(code,unique+'/'+samples.length+' distinct sampled passenger frames',samples);
  }
} finally {await browser.close();}
