// Browser component acceptance with real course, station builder, maps and canvases. This does
// not boot a train, fetch PBR photo sets, or substitute for the full-game smoke on a GPU.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const base='http://127.0.0.1:'+Number(process.env.PORT||5287)
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({viewport:{width:768,height:480}})
 await page.route('**/__station_fixture__',r=>r.fulfill({contentType:'text/html',body:'<title>Station fixture</title><body style="margin:0;background:#202830">'}))
 await page.goto(base+'/__station_fixture__')
 for(const [code,name,dir] of [['G','銀座',1],['J','渋谷',-1]]){
  const v=await page.evaluate(async({code,name,dir})=>{
   const [{networkFrom},{Course},{Surfaces},{Station},{loadStationAtlas,stationSurvey},{stationStairSpec},T]=await Promise.all([
    import('/src/lines.ts'),import('/src/course.ts'),import('/src/scene/materials.ts'),import('/src/scene/station.ts'),import('/src/station-access/atlas.ts'),import('/src/station-access/geometry.ts'),import('/node_modules/.vite/deps/three.js')]);
   const [rail,tracks]=await Promise.all(['/data/rail.json','/data/courses.json'].map(p=>fetch(p).then(r=>r.json())));await loadStationAtlas()
   const net=networkFrom(rail),course=new Course(net[code],dir,tracks),st=course.stations.find(s=>s.stop.name===name),survey=stationSurvey(st.stop),scene=new T.Scene(),kit=new Surfaces();
   // Preserve all real signs and their CanvasTextures. Only PBR/photo surfaces that require
   // asynchronous image downloads are replaced by neutral materials in this isolated test.
   const original=kit.material.bind(kit);kit.material=(key,vertex)=>{if(!kit.has(key))kit.set(key,new T.MeshStandardMaterial());return original(key,vertex)};
   const station=new Station(course,kit,st,net,scene),key=st.stop.code+'_'+st.index+'_area',board=kit.material(key).map.image;
   let meshes=0,instances=0,boundBoards=0;scene.traverse(obj=>{if(obj.isMesh){meshes++;instances+=obj.count||0;if(obj.material.name===key)boundBoards+=obj.count||1}});
   const p=board.getContext('2d'),pixels=p.getImageData(0,0,board.width,board.height).data;
   let labelled=0,dots=0;for(let i=0;i<pixels.length;i+=4){if(pixels[i]===19&&pixels[i+1]===43&&pixels[i+2]===55)labelled++;if(pixels[i]===161&&pixels[i+1]===94&&pixels[i+2]===0)dots++}
   document.body.replaceChildren(board);board.style.width='768px';const stairs=stationStairSpec(course,st);const report={code:st.stop.code,exits:survey.exits.length,rings:survey.platforms.length,meshes,instances,boundBoards,labelled,dots,headroom:stairs.rise};station.dispose();kit.dispose();return report;
  },{code,name,dir});assert(v.meshes>1&&v.boundBoards>0&&v.labelled>100&&v.dots>4&&v.exits>1&&v.headroom>1.5);console.log(name,JSON.stringify(v));if(process.env.CAPTURE_DIR)await page.screenshot({path:process.env.CAPTURE_DIR+'/atlas-'+code+'.png'});
 }
}finally{await browser.close()}
